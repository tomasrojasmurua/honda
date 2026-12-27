/**
 * Sala online. Todos comparten un canal y un teléfono hace de anfitrión: corre el árbitro
 * y publica el estado completo de la sala con cada cambio. Si el anfitrión desaparece,
 * otro jugador toma su lugar con un `term` mayor y la partida sigue.
 *
 * Mensajes: state, beat (anfitrión → todos) · hello, ping, act, sync, bye (→ anfitrión) · emote · full
 * `beat` es un latido liviano con el número del último estado: a quien le falte, lo pide con `sync`.
 */
import { AVATARS, LIMIT_OPTIONS, NAME_MAX, ROUND_OPTIONS, VERSION } from '../config.js';
import { MAX_PLAYERS, MIN_PLAYERS, findPlayer, publicState, restoreGame } from '../core/engine.js';
import { randomSeed, seededRng } from '../core/rng.js';
import { Channel, makeCode } from '../net/channel.js';
import { makeBots } from './local.js';
import { Referee } from './referee.js';

const PULSE = 1000;
const HEARTBEAT = 3000;
const RESEND = 1500;
const SYNC_GAP = 800;
const EMOTE_GAP = 500;
const AWAY = { game: 12_000, lobby: 45_000 };
const TAKEOVER = { game: 12_000, lobby: 60_000 };
const TAKEOVER_STAGGER = 4000;
/** Si el propio reloj saltó más que esto, el teléfono estuvo dormido. */
const SLEEP_GAP = 5000;
const STALE_ROOM = 3 * 60 * 60 * 1000;
export const EMOTES = Object.freeze(['¡Baja!', '¡Sube!', '¡Jaja!', '¡Uf!', '¡Nooo!', '¡Crack!']);

const cleanProfile = ({ name, avatar } = {}) => ({
  name: String(name ?? '').trim().slice(0, NAME_MAX) || 'Buzo',
  avatar: Number.isInteger(avatar) && avatar >= 0 && avatar < AVATARS ? avatar : 0,
});

export class OnlineSession extends EventTarget {
  online = true;
  #channel;
  #referee = null;
  #pulse = 0;
  #lastTick = Date.now();
  #lastBeat = 0;
  #lastHost = Date.now();
  #lastHello = 0;
  #seen = new Map();
  #pending = null;
  #left = false;
  #lastSync = 0;
  #lastEmote = 0;
  /** Lo último que se avisó a la interfaz, para no redibujar sin motivo. */
  #signature = '';

  static create(meId, profile) {
    const room = {
      version: VERSION, term: 1, seq: 0, host: meId, stage: 'lobby', settings: { rounds: 5, limit: 20 },
      members: [{ id: meId, ...cleanProfile(profile), bot: null, online: true }],
      game: null, ready: [], pausedBy: null, stamp: Date.now(),
    };
    return new OnlineSession(makeCode(), meId, profile, room).#connect();
  }

  static join(code, meId, profile) {
    return new OnlineSession(code, meId, profile, null).#connect();
  }

  constructor(code, meId, profile, room) {
    super();
    this.code = code;
    this.meId = meId;
    this.profile = cleanProfile(profile);
    this.room = room;
  }

  async #connect() {
    this.#channel = await Channel.open(this.code);
    this.#channel.addEventListener('message', ({ detail }) => this.#receive(detail.message, detail.retained));
    this.#channel.addEventListener('status', () => {
      if (this.#left) return; // un relevo que conecta tarde no debe volver a anotarme
      if (this.connected) {
        this.#lastHost = Date.now();
        if (this.isHost) this.#publish(); else this.#hello();
      }
      this.#changed();
    });
    this.#pulse = setInterval(() => this.#tick(), PULSE);
    document.addEventListener('visibilitychange', this.#onVisible);
    addEventListener('online', this.#onVisible);
    return this;
  }

  // --- Lo que ve la interfaz ---
  get connected() { return this.#channel.connected; }
  get isHost() { return this.room?.host === this.meId; }
  get me() { return this.room?.members.find((member) => member.id === this.meId); }

  get view() {
    if (this.#referee) {
      const { game, ready, pausedBy, limit } = this.#referee;
      return { game, ready, pausedBy, limit, members: this.room.members };
    }
    const { game = null, ready = [], pausedBy = null, settings, members = [] } = this.room ?? {};
    return { game, ready, pausedBy, limit: settings?.limit ?? 0, members };
  }

  // --- Acciones del jugador ---
  act(action) {
    const { game } = this.view;
    if (!game) return;
    const full = { ...action, tick: action.tick ?? game.tick };
    if (this.isHost) return void this.#referee?.act(this.meId, full);
    // Solo la decisión se reenvía hasta que llegue; una pausa no debe pisarla.
    if (full.type === 'choose' || full.type === 'target') this.#pending = { action: full, at: Date.now() };
    this.#channel.send({ type: 'act', from: this.meId, action: full });
  }

  emote(index) {
    if (Date.now() - this.#lastEmote < EMOTE_GAP) return;
    this.#lastEmote = Date.now();
    this.#channel.send({ type: 'emote', from: this.meId, index });
    this.#showEmote(this.meId, index);
  }

  leave() {
    if (this.#left) return;
    this.#left = true;
    const alone = !this.#heirs().length;
    if (this.isHost && alone) this.#channel.forget();
    else this.#channel.send({ type: 'bye', from: this.meId });
    this.#referee?.stop();
    clearInterval(this.#pulse);
    document.removeEventListener('visibilitychange', this.#onVisible);
    removeEventListener('online', this.#onVisible);
    this.#channel.close();
  }

  // --- Acciones del anfitrión en la sala ---
  configure(settings) {
    if (!this.isHost) return;
    const { rounds, limit } = { ...this.room.settings, ...settings };
    if (!ROUND_OPTIONS.includes(rounds) || !LIMIT_OPTIONS.includes(limit)) return;
    this.room.settings = { rounds, limit };
    this.#publish();
  }

  addBot(level = 'normal') {
    if (!this.isHost || this.room.members.length >= MAX_PLAYERS) return;
    this.room.members.push({ ...makeBots(1, level, this.room.members)[0], online: true });
    this.#publish();
  }

  kick(id) {
    if (!this.isHost || id === this.meId) return;
    this.room.members = this.room.members.filter((member) => member.id !== id);
    this.#channel.send({ type: 'full', to: id, reason: 'kick' });
    this.#publish();
  }

  get canStart() { return this.isHost && this.room.members.length >= MIN_PLAYERS; }

  startGame() {
    if (!this.canStart) return;
    const { rounds, limit } = this.room.settings;
    this.room.stage = 'game';
    this.#runReferee({ seats: this.room.members, rounds, limit });
  }

  /** Otra partida con quienes siguen aquí. */
  rematch() {
    if (!this.isHost) return;
    const present = this.room.members.filter((member) => member.online);
    if (present.length >= MIN_PLAYERS) this.room.members = present;
    this.startGame();
  }

  backToLobby() {
    if (!this.isHost) return;
    this.#referee?.stop();
    this.#referee = null;
    Object.assign(this.room, { stage: 'lobby', game: null, ready: [], pausedBy: null });
    this.#publish();
  }

  // --- Anfitrión ---
  #runReferee(options) {
    this.#referee?.stop();
    this.#referee = new Referee({ ...options, onChange: () => this.#publish() });
    this.#syncAway();
    this.#referee.start();
  }

  #publish() {
    if (!this.isHost) return;
    if (this.#referee) {
      const { game, ready, pausedBy } = this.#referee;
      Object.assign(this.room, { game: publicState(game), ready, pausedBy });
    }
    this.room.seq += 1;
    this.room.stamp = Date.now();
    this.#lastBeat = Date.now();
    this.#channel.send({ type: 'state', room: this.room }, { retain: true });
    this.#changed();
  }

  /** Sigo aquí, y este es el último estado que publiqué. */
  #beat() {
    const { term, seq, host } = this.room;
    this.#lastBeat = Date.now();
    this.#channel.send({ type: 'beat', term, seq, host });
  }

  #hearBeat({ term, seq, host }) {
    const { room } = this;
    if (!room) return;
    if (term < room.term) return void (this.isHost && this.#publish());
    if (this.isHost && term === room.term && host >= this.meId) return;
    const known = term === room.term && host === room.host;
    if (known) this.#lastHost = Date.now();
    if (known && seq <= room.seq) return;
    if (Date.now() - this.#lastSync < SYNC_GAP) return;
    this.#lastSync = Date.now();
    this.#channel.send({ type: 'sync', from: this.meId });
  }

  #syncAway() {
    const { game } = this.#referee;
    const present = new Set(this.room.members.filter((member) => member.online).map((member) => member.id));
    this.#referee.setAway(game.players.filter((player) => !player.bot && !present.has(player.id)).map((player) => player.id));
  }

  #hostReceive(message) {
    const { from } = message;
    if (typeof from !== 'string') return;
    this.#seen.set(from, Date.now());
    const member = this.room.members.find((other) => other.id === from);
    switch (message.type) {
      case 'hello':
        if (message.version !== VERSION) return void this.#channel.send({ type: 'full', to: from, reason: 'version' });
        return this.#welcome(from, member, cleanProfile(message.profile));
      case 'sync':
        if (Date.now() - this.#lastSync < SYNC_GAP) return;
        this.#lastSync = Date.now();
        return this.#publish();
      case 'ping':
        if (member && !member.online) this.#setOnline(member, true);
        return;
      case 'act':
        if (member) this.#referee?.act(from, message.action ?? {});
        return;
      case 'bye':
        if (member) this.#dismiss(member);
    }
  }

  #welcome(id, member, profile) {
    if (member) {
      Object.assign(member, profile);
      return this.#setOnline(member, true);
    }
    if (this.room.members.length >= MAX_PLAYERS) {
      const bot = this.room.stage === 'lobby' && this.room.members.find((other) => other.bot);
      if (!bot) return void this.#channel.send({ type: 'full', to: id, reason: 'full' });
      this.room.members.splice(this.room.members.indexOf(bot), 1);
    }
    this.room.members.push({ id, ...profile, bot: null, online: true });
    this.#publish();
  }

  #dismiss(member) {
    const playing = this.#referee && this.#referee.game.phase !== 'gameEnd' && findPlayer(this.#referee.game, member.id);
    if (playing) return this.#setOnline(member, false);
    this.room.members = this.room.members.filter((other) => other !== member);
    this.#publish();
  }

  #setOnline(member, online) {
    member.online = online;
    if (this.#referee) this.#syncAway();
    this.#publish();
  }

  // --- Invitado ---
  #hello() {
    this.#lastHello = Date.now();
    this.#channel.send({ type: 'hello', from: this.meId, version: VERSION, profile: this.profile });
  }

  #adopt(room, retained) {
    if (retained && Date.now() - room.stamp > STALE_ROOM) return;
    if (room.version !== VERSION) return void this.#reject('version');
    const current = this.room;
    if (current) {
      const older = room.term < current.term || (room.term === current.term && room.host > current.host);
      if (older) return void (this.isHost && this.#publish());
      if (room.term === current.term && room.host === current.host && room.seq <= current.seq) return;
    }
    if (this.isHost && room.host !== this.meId) {
      this.#referee?.stop();
      this.#referee = null;
    }
    this.room = room;
    if (!retained) this.#lastHost = Date.now();
    if (this.#pending && this.#pending.action.tick !== room.game?.tick) this.#pending = null;
    // El anfitrión recargó la página: retoma su propia sala.
    if (room.host === this.meId && !this.#referee) return this.#takeOver();
    this.#changed();
    const listed = this.me;
    if (!listed?.online) this.#hello();
  }

  /** Personas conectadas que podrían ser anfitrión, en orden de llegada. */
  #heirs() {
    return (this.room?.members ?? []).filter((member) =>
      !member.bot && member.online && member.id !== this.room.host);
  }

  #takeOver() {
    const { room } = this;
    const previous = room.members.find((member) => member.id === room.host);
    if (previous && previous.id !== this.meId) previous.online = false;
    room.term += 1;
    room.host = this.meId;
    const me = this.me;
    if (me) me.online = true;
    else room.members.push({ id: this.meId, ...this.profile, bot: null, online: true });
    const now = Date.now();
    for (const member of room.members) this.#seen.set(member.id, now);
    if (room.stage === 'game' && room.game) {
      const rng = seededRng(randomSeed());
      this.#runReferee({ game: restoreGame(room.game, rng), limit: room.settings.limit, rng });
    } else {
      this.#publish();
    }
  }

  // --- Común ---
  #receive(message, retained) {
    if (this.#left) return;
    if (message.type === 'state') return this.#adopt(message.room, retained);
    if (message.type === 'beat') return this.#hearBeat(message);
    if (message.type === 'emote') return this.#showEmote(message.from, message.index);
    if (message.type === 'full' && message.to === this.meId) {
      return this.#reject(message.reason);
    }
    if (this.isHost) return this.#hostReceive(message);
    if (message.type === 'bye' && message.from === this.room?.host) {
      this.#lastHost = Date.now() - TAKEOVER[this.room.stage]; // se despidió: el relevo es casi inmediato
    }
  }

  #reject(reason) {
    this.dispatchEvent(new CustomEvent('rejected', { detail: reason }));
  }

  #showEmote(from, index) {
    if (EMOTES[index]) this.dispatchEvent(new CustomEvent('emote', { detail: { from, text: EMOTES[index] } }));
  }

  #tick() {
    const now = Date.now();
    const slept = now - this.#lastTick > SLEEP_GAP;
    this.#lastTick = now;
    if (slept) {
      this.#lastHost = now;
      for (const id of this.#seen.keys()) this.#seen.set(id, now);
    }
    if (!this.connected) { this.#lastHost = now; return; }
    if (this.isHost) return this.#hostTick(now);
    this.#guestTick(now);
  }

  #hostTick(now) {
    if (now - this.#lastBeat >= HEARTBEAT) this.#beat();
    const patience = AWAY[this.room.stage];
    for (const member of this.room.members) {
      const silent = now - (this.#seen.get(member.id) ?? now) > patience;
      if (silent && member.online && !member.bot && member.id !== this.meId) this.#setOnline(member, false);
    }
  }

  #guestTick(now) {
    if (now - this.#lastHello >= HEARTBEAT) {
      if (this.me?.online) {
        this.#lastHello = now;
        this.#channel.send({ type: 'ping', from: this.meId });
      } else {
        this.#hello();
      }
    }
    if (this.#pending && now - this.#pending.at > RESEND) {
      const settled = this.room?.game?.turn !== this.meId;
      if (settled) this.#pending = null;
      else {
        this.#pending.at = now;
        this.#channel.send({ type: 'act', from: this.meId, action: this.#pending.action });
      }
    }
    this.#watchHost(now);
  }

  #watchHost(now) {
    const { room } = this;
    if (!room || this.isHost) return;
    const order = this.#heirs().findIndex((member) => member.id === this.meId);
    if (order < 0) return;
    if (now - this.#lastHost > TAKEOVER[room.stage] + order * TAKEOVER_STAGGER) this.#takeOver();
  }

  #onVisible = () => {
    if (document.visibilityState === 'hidden') return;
    this.#lastHost = Date.now();
    this.#channel.wake();
    if (!this.isHost) this.#hello();
  };

  #changed() {
    if (this.#left) return;
    const { host, stage, settings, members, game, ready, pausedBy } = this.room ?? {};
    const signature = JSON.stringify([this.connected, host, stage, settings, members, game, ready, pausedBy]);
    if (signature === this.#signature) return;
    this.#signature = signature;
    this.dispatchEvent(new Event('change'));
  }
}
