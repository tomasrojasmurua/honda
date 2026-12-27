/** La mesa: muestra la partida, anima cada paso y recoge las decisiones. */
import { play, buzz, setDepth } from '../../audio/synth.js';
import { BUBBLE, PEARL, SEABED, isCreature, multiplier } from '../../core/cards.js';
import { findPlayer, haul, risk } from '../../core/engine.js';
import { applyEvent, clearTable, describe } from '../../core/replay.js';
import { DURATION, OWN_DRAW, SETTLE } from '../../core/timing.js';
import { EMOTES } from '../../session/online.js';
import { store } from '../../store.js';
import { app } from '../app.js';
import { confirm, rules, settings } from '../dialogs.js';
import { avatar, bigCard, button, cardName, fill, h, icon, iconButton, miniCard, pulse, wait } from '../dom.js';
import { showHome } from './home.js';
import { leaveRoom, showLobby } from './lobby.js';
import { roundSummary, showResults } from './results.js';

const SOUND = { saved: 'bubble', current: 'current', octopus: 'octopus', seabed: 'chest', chest: 'chest' };

export function showTable(session) {
  new Table(session).open();
}

class Table {
  #session;
  /** Lo que se ve ahora: va unos instantes detrás del estado real mientras anima. */
  #shown;
  #busy = false;
  #closed = false;
  #choice = null;
  #closeSummary = null;
  #closePause = null;
  #timerTick = -1;

  constructor(session) {
    this.#session = session;
    this.#shown = structuredClone(session.view.game);
    const { round, step } = this.#shown;
    this.#fresh = round === 1 && step === 1;
    this.#build();
  }

  #fresh;

  open() {
    this.#session.addEventListener('change', this.#onChange);
    this.#session.addEventListener('emote', this.#onEmote);
    this.#session.addEventListener('rejected', this.#onRejected);
    document.addEventListener('visibilitychange', this.#onHidden);
    app.show({ element: this.el, onback: () => this.#menu(), onclose: () => this.#close() });
    if (this.#fresh) {
      clearTable(this.#shown, 0); // para animar también el primer reparto
      this.#shown.tick = -1;
    }
    this.#render();
    this.#onChange();
  }

  #close() {
    this.#closed = true;
    this.#session.removeEventListener('change', this.#onChange);
    this.#session.removeEventListener('emote', this.#onEmote);
    this.#session.removeEventListener('rejected', this.#onRejected);
    document.removeEventListener('visibilitychange', this.#onHidden);
    setDepth(0);
  }

  get #me() { return findPlayer(this.#shown, this.#session.meId); }

  // --- Estructura fija ---
  #build() {
    const { online, meId } = this.#session;
    this.title = h('h2');
    this.timer = h('div.timer', { hidden: true }, h('i'));
    this.cells = new Map(this.#shown.players.filter(({ id }) => id !== meId).map((player) => [player.id, this.#cell(player)]));
    this.rail = h('ol.rail', { ariaHidden: 'true' }, ...Array.from({ length: SEABED }, (_, i) => {
      const depth = i + 1;
      const boost = multiplier(depth) !== multiplier(depth - 1);
      return h(`li${boost ? '.tier' : ''}`, {}, boost && h('b', {}, `×${multiplier(depth)}`), h('span'));
    }));
    this.slot = h('div.slot');
    this.banner = h('div.banner', { role: 'status', hidden: true });
    this.points = h('div.points');
    this.hand = h('div.hand');
    this.sonar = iconButton('sonar', 'Sonar: ver tu próxima carta', () => this.#useSonar());
    this.up = button('Subir', () => this.#decide('up'), { kind: 'coral', icon: 'up', note: ' ' });
    this.down = button('Bajar', () => this.#decide('down'), { kind: 'main', icon: 'down', note: ' ' });
    this.actions = h('div.actions', {}, this.sonar, this.up, this.down);
    this.message = h('p.message', { hidden: true });
    this.el = h('div.screen.table', {},
      h('header.top', {}, iconButton('pause', 'Pausa', () => this.#menu()), this.title,
        online ? iconButton('chat', 'Reaccionar', () => this.#emotes()) : iconButton('help', 'Reglas', () => this.#menu(true))),
      h('div.rivals', {}, ...[...this.cells.values()].map((cell) => cell.el)),
      h('div.arena', {}, this.rail, this.slot, this.banner),
      h('section.dock.panel', {}, this.timer, this.points, this.hand, this.actions, this.message));
  }

  #cell(player) {
    const total = h('b'), chip = h('span.chip'), mark = h('span.mark');
    const el = h('button.rival', { type: 'button', onclick: () => this.#inspect(player.id) },
      h('div.face', {}, avatar(player.avatar), mark), h('span.name', {}, player.name), total, chip);
    return { el, total, chip, mark };
  }

  // --- Pintado ---
  #render() {
    const { round, rounds, players } = this.#shown;
    const me = this.#me;
    this.title.textContent = `Inmersión ${Math.max(1, round)}/${rounds}`;
    for (const player of players) if (player !== me) this.#renderRival(player);
    this.#renderRail();
    this.#renderHand(me);
    this.#renderActions();
    const depth = me.creatures.length;
    app.scene.setDepth(round === 0 ? null : depth);
    app.scene.setDiver(round === 0 ? 'hidden' : me.status, me.avatar);
    setDepth(depth / SEABED);
  }

  #renderRival(player) {
    const { el, total, chip, mark } = this.cells.get(player.id);
    const live = findPlayer(this.#session.view.game, player.id);
    el.dataset.status = player.status;
    total.textContent = player.total;
    chip.textContent = player.status === 'lost' ? '0' : `+${player.status === 'safe' ? player.banked : haul(player)}`;
    const away = !player.bot && this.#session.view.members.some((member) => member.id === player.id && !member.online);
    const symbol = away ? 'wifi' : player.status === 'safe' ? 'up' : player.status === 'lost' ? 'lost'
      : player.next !== null ? 'sonar' : !this.#busy && live?.choice ? 'check' : null;
    mark.replaceChildren(...(symbol ? [icon(symbol)] : []));
    el.setAttribute('aria-label', `${player.name}: ${total.textContent} en total, ${chip.textContent} en juego`);
  }

  #renderRail() {
    const me = this.#me;
    [...this.rail.children].forEach((item, i) => {
      item.classList.toggle('reached', me.creatures.length > i);
      const here = this.#shown.players.filter((player) => player.status === 'diving' && player.creatures.length === i + 1);
      item.lastChild.replaceChildren(...here.map((player) => h(player === me ? 'i.me' : 'i', { style: { '--c': `var(--suit-${player.avatar})` } })));
    });
  }

  #renderHand(me) {
    const count = me.creatures.length;
    const mult = multiplier(count);
    const label = { diving: 'en juego', safe: 'a salvo', lost: 'perdidos' }[me.status];
    const value = me.status === 'safe' ? me.banked : haul(me);
    this.points.dataset.status = me.status;
    fill(this.points,
      h('strong', {}, value), h('span', {}, label), mult > 1 && h('b.mult', {}, `×${mult}`),
      h('span.total', {}, `Total ${me.total}`));
    const cards = [...me.creatures].sort((a, b) => a - b)
      .concat(Array(me.pearls).fill(PEARL), Array(me.bubbles).fill(BUBBLE));
    this.hand.classList.toggle('lost', me.status === 'lost');
    this.hand.style.setProperty('--n', cards.length);
    this.hand.replaceChildren(...cards.map((card) => Object.assign(miniCard(card), { title: cardName(card) })));
  }

  #renderActions() {
    const { game, ready } = this.#session.view;
    const me = this.#me;
    const live = findPlayer(game, this.#session.meId);
    const canAct = !this.#busy && game.phase === 'choose' && live?.status === 'diving' && !this.#choice && game.tick === this.#shown.tick;
    const danger = Math.round(risk(this.#shown, me) * 100);
    const shielded = me.bubbles > 0;
    for (const control of [this.up, this.down, this.sonar]) control.disabled = !canAct;
    this.sonar.disabled ||= me.sonar < 1 || me.next !== null;
    this.sonar.hidden = me.sonar < 1 && me.next === null;
    this.up.querySelector('small').textContent = `+${haul(me)}`;
    this.down.querySelector('small').textContent = !store.risk ? 'Otra carta' : shielded ? 'Protegido' : `Riesgo ${danger}%`;
    this.down.dataset.risk = !store.risk || shielded ? '' : danger >= 35 ? 'high' : danger >= 20 ? 'mid' : '';
    this.up.classList.toggle('chosen', this.#choice === 'up');
    this.down.classList.toggle('chosen', this.#choice === 'down');

    const out = me.status !== 'diving' && !this.#busy;
    this.actions.hidden = out;
    this.message.hidden = !out;
    this.message.textContent = game.phase === 'roundEnd' && ready.length ? 'Esperando a los demás…'
      : me.status === 'safe' ? 'A salvo. Mira cómo les va.' : 'Captura perdida. Mira cómo les va.';
    this.#renderSonar(me);
    this.#renderTimer(canAct);
  }

  #renderSonar(me) {
    const showing = this.slot.dataset.peek;
    if (me.next !== null && !this.#busy && showing !== String(me.next)) {
      this.slot.dataset.peek = me.next;
      this.slot.replaceChildren(bigCard(me.next), h('span.peek', {}, 'Tu próxima carta'));
      pulse(this.slot, 'reveal');
      play('sonar');
    } else if (me.next === null && showing !== undefined && !this.#busy) {
      delete this.slot.dataset.peek;
      this.slot.replaceChildren();
    }
  }

  /** El reloj corre desde que terminan las animaciones, igual que en el anfitrión. */
  #renderTimer(canAct) {
    const { limit, game, pausedBy } = this.#session.view;
    this.timer.hidden = !limit || !canAct;
    if (this.timer.hidden) return;
    const bar = this.timer.firstChild;
    bar.style.animationPlayState = pausedBy ? 'paused' : 'running';
    if (this.#timerTick === game.tick) return;
    this.#timerTick = game.tick;
    bar.style.animationDuration = `${limit}s`;
    pulse(bar, 'run');
  }

  // --- Decisiones ---
  #decide(choice) {
    this.#choice = choice;
    buzz(12);
    this.#session.act({ type: 'choose', choice });
    if (!this.#closed) this.#renderActions();
  }

  #useSonar() {
    this.#session.act({ type: 'sonar' });
  }

  // --- Cambios que llegan ---
  #onChange = () => {
    if (this.#closed) return;
    const { game, pausedBy } = this.#session.view;
    if (!game) return showLobby(this.#session);
    if (!findPlayer(game, this.#session.meId)) return showLobby(this.#session);
    this.#syncPause(pausedBy);
    if (this.#busy) return;
    if (game.tick < this.#shown.tick) { // revancha
      this.#shown = structuredClone(game);
      clearTable(this.#shown, 0);
      this.#shown.tick = -1;
      this.#closeSummary?.();
    }
    if (game.tick !== this.#shown.tick) return void this.#animate(structuredClone(game));
    this.#shown = structuredClone(game);
    this.#render();
    this.#closeSummary?.update?.();
  };

  async #animate(next) {
    this.#busy = true;
    this.#choice = null;
    this.#closeSummary?.();
    const missed = next.tick - this.#shown.tick > 2;
    if (!missed) {
      if (next.round !== this.#shown.round) await this.#startRound(next);
      this.#renderActions();
      for (const event of next.events) {
        if (this.#closed) return;
        await this.#playEvent(next, event);
      }
      await wait(SETTLE * 0.6);
    }
    if (this.#closed) return;
    this.#busy = false;
    this.slot.replaceChildren();
    delete this.slot.dataset.peek;
    this.banner.hidden = true;
    this.#shown = next;
    this.#render();
    if (next.phase === 'roundEnd') this.#closeSummary = roundSummary(this.#session, next);
    if (next.phase === 'gameEnd') return showResults(this.#session, next);
    this.#onChange();
  }

  async #startRound(next) {
    const totals = new Map(next.players.map((player) => [player.id, player.total]));
    clearTable(this.#shown, next.round);
    for (const player of this.#shown.players) player.total = totals.get(player.id);
    this.#shown.discard = [];
    app.scene.setDepth(null, true);
    this.#render();
    play('dive');
    this.#say(next.round === next.rounds ? '¡Última inmersión!' : `Inmersión ${next.round}`);
    await wait(SETTLE);
  }

  async #playEvent(next, event) {
    const mine = event.id === this.#session.meId;
    const peeked = mine && this.slot.dataset.peek !== undefined;
    applyEvent(this.#shown, event);
    if (event.type === 'draw') {
      if (mine) await this.#drawMine(event.card, peeked);
      else await this.#drawRival(event);
      return;
    }
    const text = describe(next, event, this.#session.meId, cardName);
    if (text) this.#say(text, event.type === 'lost' && mine ? 'bad' : mine ? 'good' : '');
    this.#effect(event, mine);
    this.#render();
    await wait(DURATION[event.type]);
  }

  async #drawMine(card, peeked) {
    const me = this.#me;
    delete this.slot.dataset.peek;
    if (!peeked) {
      this.slot.replaceChildren(h('div.flipper', {}, h('div.back'), bigCard(card)));
      play('flip');
      await wait(330);
    }
    if (isCreature(card)) play('catch', me.creatures.length);
    if (card === PEARL) play('pearl');
    if (card === BUBBLE) play('bubble');
    buzz(8);
    await wait(OWN_DRAW - 260);
    this.slot.firstElementChild?.classList.add('taken');
    this.slot.querySelector('.peek')?.remove();
    await wait(180);
    this.#render();
  }

  async #drawRival({ id, card }) {
    const { el } = this.cells.get(id);
    const flash = miniCard(card);
    flash.classList.add('flash');
    el.append(flash);
    play('rival');
    this.#render();
    setTimeout(() => flash.remove(), 900);
    await wait(DURATION.draw - 60);
  }

  #effect(event, mine) {
    const { scene } = app;
    const el = mine ? this.points : this.cells.get(event.id)?.el;
    if (SOUND[event.type]) play(SOUND[event.type]);
    if (event.type === 'current') scene.streaks();
    if (event.type === 'octopus' && event.target) {
      scene.ink();
      if (event.target === this.#session.meId) buzz([30, 40, 30]);
    }
    if (event.type === 'saved' && mine) scene.burst(30);
    if (event.type === 'safe') play(mine ? 'safe' : 'rival');
    if (event.type === 'lost') {
      if (mine) { play('lost'); scene.hit(); buzz([60, 40, 120]); pulse(this.hand, 'shake'); } else play('octopus');
    }
    if (event.type === 'chest') this.slot.replaceChildren(h('div.chest.open.big'));
    if (el) pulse(el, event.type === 'lost' ? 'shake' : 'bounce');
  }

  #say(text, tone = '') {
    this.banner.textContent = text;
    this.banner.dataset.tone = tone;
    this.banner.hidden = false;
    pulse(this.banner, 'pop');
  }

  // --- Ventanas ---
  #inspect(id) {
    const player = findPlayer(this.#shown, id);
    const cards = [...player.creatures].sort((a, b) => a - b)
      .concat(Array(player.pearls).fill(PEARL), Array(player.bubbles).fill(BUBBLE));
    app.modal(player.name, h('div.stack.center', {},
      h('div.cards', {}, ...(cards.length ? cards.map(miniCard) : [h('p', {}, 'Sin cartas todavía')])),
      h('p', {}, `Total ${player.total}`)));
  }

  #menu(showRules = false) {
    const { online } = this.#session;
    if (!online) this.#session.act({ type: 'pause' });
    const resume = () => { if (!online) this.#session.act({ type: 'resume' }); };
    if (showRules) return rules(resume);
    if (this.#closePause) return;
    let close = () => {};
    close = app.modal(online ? 'Menú' : 'Pausa', h('div.stack', {},
      button('Continuar', () => close(), { kind: 'main', icon: 'play' }),
      online && button('Pausar para todos', () => { close(); this.#session.act({ type: 'pause' }); }, { icon: 'pause' }),
      button('Reglas', () => rules(), { icon: 'help' }),
      button('Ajustes', () => settings(() => this.#renderActions()), { icon: 'gear' }),
      button('Salir', () => confirm('¿Salir?', online ? 'La IA jugará por ti. Puedes volver con el código.' : 'Se pierde esta partida.', 'Salir', () => this.#leave()), { icon: 'leave' })),
    { onclose: resume });
  }

  #leave() {
    if (this.#session.online) return leaveRoom(this.#session);
    this.#session.leave();
    showHome();
  }

  /** En línea la pausa es de todos: aparece y desaparece en cada teléfono. */
  #syncPause(pausedBy) {
    if (!this.#session.online) return;
    if (!pausedBy) { this.#closePause?.(); this.#closePause = null; this.#renderTimer(!this.timer.hidden); return; }
    if (this.#closePause) return;
    this.#renderTimer(!this.timer.hidden);
    const who = pausedBy === this.#session.meId ? 'ti' : findPlayer(this.#shown, pausedBy)?.name ?? 'alguien';
    this.#closePause = app.modal('Pausa', h('div.stack.center', {},
      h('p', {}, `En pausa por ${who}`),
      button('Continuar', () => this.#session.act({ type: 'resume' }), { kind: 'main', icon: 'play' }),
      button('Salir', () => this.#leave(), { icon: 'leave' })), { dismissible: false });
  }

  #emotes() {
    const close = app.modal('Reacciona', h('div.emotes', {}, ...EMOTES.map((text, i) =>
      button(text, () => { close(); this.#session.emote(i); }))));
  }

  #onEmote = ({ detail: { from, text } }) => {
    const host = from === this.#session.meId ? this.points : this.cells.get(from)?.el;
    if (!host) return;
    const bubble = h('span.speech', {}, text);
    host.querySelector('.speech')?.remove();
    host.append(bubble);
    play('emote');
    setTimeout(() => bubble.remove(), 2400);
  };

  #onRejected = () => { leaveRoom(this.#session); app.toast('El anfitrión te sacó'); };

  #onHidden = () => {
    if (document.hidden && !this.#session.online && !this.#closed && !this.#session.view.pausedBy
      && this.#session.view.game.phase !== 'gameEnd') this.#menu();
  };
}
