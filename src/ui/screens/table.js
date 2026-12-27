/** La mesa: un buzo a la vez, los demás miran. Anima cada paso y recoge la decisión. */
import { buzz, duck, heartbeat, play, setDepth } from '../../audio/synth.js';
import { BUBBLE, CARD_INFO, CURRENT, CURRENT_CARDS, OCTOPUS, OCTOPUS_POINTS, SEABED, TIERS, TREASURE_POINTS, isCreature, isTreasure, multiplier } from '../../core/cards.js';
import { Backlog } from '../../core/backlog.js';
import { cardsLeft, findPlayer, haul, ranking, turnOrder } from '../../core/engine.js';
import { applyEvent, clearTable, describe } from '../../core/replay.js';
import { DURATION, LOSS, SAFE_RISE, SETTLE, cruelty, eventTime, glory, rateOf } from '../../core/timing.js';
import { Effects } from '../../gfx/fx.js';
import { EMOTES } from '../../session/online.js';
import { app } from '../app.js';
import { confirm, rules, settings } from '../dialogs.js';
import { avatar, bigCard, button, cardName, deckPile, fill, h, icon, iconButton, miniCard, pulse, rollNumber, wait } from '../dom.js';
import { Reveal } from '../reveal.js';
import { showHome } from './home.js';
import { REJECTED, leaveRoom, showLobby } from './lobby.js';
import { roundSummary, showResults } from './results.js';

const QUESTIONS = ['¿Una más?', '¿Te la juegas?', '¿Bajas otra vez?', '¿Subes con lo tuyo?', '¿Hasta dónde llegas?'];
/** Si se acumulan más pasos que estos, se salta al presente. */
const MAX_BEHIND = 12;
/** El ídolo merece su propia fanfarria. */
const BEST_TREASURE = 'T20';
/** Nombre de cada zona, según el multiplicador que se alcanza. */
const ZONES = { 2: 'Penumbra', 3: 'Abismo', 4: 'La Fosa' };
const GLORY = ['', '¡Bien!', '¡Gran captura!', '¡Legendaria!'];
const REPLY_TIME = 5000;

export function showTable(session) {
  new Table(session).open();
}

/** Mano completa, ordenada para leerla de un vistazo. */
const handOf = (player) => [...player.creatures].sort((a, b) => a - b)
  .concat(player.treasures, Array(player.bubbles).fill(BUBBLE));

class Table {
  #session;
  /** Lo que se ve ahora: va unos instantes detrás del estado real mientras anima. */
  #shown;
  #backlog;
  #busy = false;
  /** Cartas que la corriente todavía obliga a sacar. */
  #forced = 0;
  #closed = false;
  /** Hasta cuándo esperar respuesta a la decisión enviada; luego se puede volver a intentar. */
  #sentUntil = 0;
  #heartLevel = 0;
  #followed = null;
  #closeSummary = null;
  #closePause = null;
  #closeAim = null;
  #timerTick = -1;
  #askedTick = -1;

  constructor(session) {
    this.#session = session;
    this.#shown = structuredClone(session.view.game);
    this.#build();
  }

  open() {
    this.#session.addEventListener('change', this.#onChange);
    this.#session.addEventListener('emote', this.#onEmote);
    this.#session.addEventListener('rejected', this.#onRejected);
    document.addEventListener('visibilitychange', this.#onHidden);
    app.keepAwake(true);
    app.show({ element: this.el, onback: () => this.#menu(), onclose: () => this.#close(), onresize: () => this.#aimScene() });
    this.#aimScene();
    this.#backlog = new Backlog(this.#shown.tick === 1 ? 0 : this.#shown.tick);
    this.#renderDeck(cardsLeft(this.#shown));
    if (this.#shown.tick === 1) this.#rewind();
    else if (this.#active) app.scene.place(this.#active.avatar, this.#active.dives, this.#loot());
    this.#render();
    this.#onChange();
  }

  #close() {
    this.#closed = true;
    app.numb(false);
    app.keepAwake(false);
    heartbeat(0);
    this.#session.removeEventListener('change', this.#onChange);
    this.#session.removeEventListener('emote', this.#onEmote);
    this.#session.removeEventListener('rejected', this.#onRejected);
    document.removeEventListener('visibilitychange', this.#onHidden);
    setDepth(0);
  }

  /** Vuelve al instante previo al primer turno, para animarlo. */
  #rewind() {
    clearTable(this.#shown, this.#shown.round);
    this.#shown.tick = 0;
  }

  get #me() { return findPlayer(this.#shown, this.#session.meId); }
  /** Quien bucea ahora en pantalla. */
  get #active() { return findPlayer(this.#shown, this.#shown.turn); }
  get #myTurn() { return this.#shown.turn === this.#session.meId; }

  #rate(player) {
    return rateOf(player, this.#shown.players.length, this.#session.view.skipping || this.#backlog?.size > 3);
  }

  #loot() {
    return [...(this.#active?.creatures ?? [])];
  }

  #aimScene() {
    const { x, y } = app.locate(this.arena);
    const frame = app.root.getBoundingClientRect();
    app.scene.focus((x + 8) * app.unit / frame.width, y * app.unit / frame.height);
  }

  // --- Estructura fija ---
  #build() {
    const { online, meId } = this.#session;
    this.title = button('', () => this.#standings(), { kind: 'title', ariaLabel: 'Ver posiciones' });
    this.timer = h('div.timer', { hidden: true }, h('i'));
    this.cells = new Map(this.#shown.players.filter(({ id }) => id !== meId).map((player) => [player.id, this.#cell(player)]));
    this.rail = h('ol.rail', { ariaHidden: 'true' }, ...Array.from({ length: SEABED }, (_, i) => {
      const boost = multiplier(i + 1) !== multiplier(i);
      return h(`li${boost ? '.boost' : ''}`, {}, boost && h('b', {}, `×${multiplier(i + 1)}`));
    }));
    this.stageBox = h('div.show');
    this.reveal = new Reveal(this.stageBox);
    this.banner = h('div.banner', { role: 'status', hidden: true });
    this.pile = deckPile(0);
    this.left = h('b');
    this.deck = h('div.deck', { role: 'img' }, this.pile, this.left);
    this.arena = h('div.arena', {}, this.rail, this.deck, this.stageBox, this.banner);

    this.value = h('strong', {}, '0');
    this.label = h('span');
    this.mult = h('b.mult');
    this.purse = h('span.total');
    this.points = h('div.points', {}, this.value, this.label, this.mult, this.purse);
    this.hand = h('div.hand');
    this.question = h('p.question');
    this.up = button('Subir', () => this.#decide('up'), { kind: 'coral', icon: 'up', note: ' ' });
    this.down = button('Bajar', () => this.#decide('down'), { kind: 'main', icon: 'down', note: ' ' });
    this.actions = h('div.actions', {}, this.up, this.down);
    this.audience = h('div.actions', {},
      ...(online ? [0, 1].map((i) => button(EMOTES[i], () => this.#session.emote(i))) : [button('Saltar', () => this.#session.skip(), { icon: 'play' })]));
    this.dock = h('section.dock.panel', {}, h('div.bulbs'), this.timer, this.points, this.hand, this.question, this.actions, this.audience);
    this.el = h('div.screen.table', {},
      h('header.top', {}, iconButton('pause', 'Pausa', () => this.#menu()), this.title,
        online ? iconButton('chat', 'Reaccionar', () => this.#emotes()) : iconButton('help', 'Reglas', () => this.#menu(true))),
      h('div.rivals', {}, ...[...this.cells.values()].map((cell) => cell.el)),
      this.arena, this.dock);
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
    this.title.textContent = `Ronda ${round}/${rounds}`;
    this.#followTurn();
    for (const player of players) if (player.id !== this.#session.meId) this.#renderRival(player);
    this.#renderDock();
    this.#renderActions();
  }

  /** Con mucha gente la fila se desliza sola hasta quien bucea. */
  #followTurn() {
    const el = this.cells.get(this.#shown.turn)?.el;
    if (!el || this.#followed === this.#shown.turn) return;
    this.#followed = this.#shown.turn;
    const row = el.parentElement;
    row.scrollTo({ left: el.offsetLeft - (row.clientWidth - el.offsetWidth) / 2, behavior: 'smooth' });
  }

  /** El mazo pierde grosor con cada carta que sale. */
  #renderDeck(left) {
    if (this.left.textContent === String(left)) return;
    this.pile.style.setProperty('--i', deckPile(left).style.getPropertyValue('--i'));
    this.left.textContent = left;
    this.deck.dataset.low = left <= 15;
    this.deck.setAttribute('aria-label', `Quedan ${left} cartas en el mazo`);
    pulse(this.left, 'bounce');
  }

  #renderRival(player) {
    const { el, total, chip, mark } = this.cells.get(player.id);
    el.dataset.status = player.status;
    total.textContent = player.total;
    chip.textContent = { waiting: '…', lost: '0', safe: `+${player.banked}`, diving: `+${haul(player)}` }[player.status];
    const away = !player.bot && this.#session.view.members.some((member) => member.id === player.id && !member.online);
    const symbol = away ? 'wifi' : player.drag ? 'whirl' : { safe: 'up', lost: 'lost', diving: 'down' }[player.status];
    mark.replaceChildren(...(symbol ? [icon(symbol)] : []));
    el.setAttribute('aria-label', `${player.name}: ${player.total} en total, ${chip.textContent} en esta ronda`);
  }

  /** Mano y puntos de quien bucea. `value` permite mostrar los puntos antes de multiplicar. */
  #renderDock(value) {
    const player = this.#active;
    if (!player) return;
    const species = player.creatures.length;
    this.#setValue(value ?? (player.status === 'safe' ? player.banked : player.status === 'lost' ? 0 : haul(player)));
    this.label.textContent = { diving: 'en juego', safe: 'a salvo', lost: 'perdido' }[player.status];
    this.points.dataset.status = player.status;
    this.mult.hidden = player.status === 'lost' || multiplier(species) < 2 || value !== undefined;
    this.mult.textContent = `×${multiplier(species)}`;
    this.purse.textContent = this.#myTurn ? `Total ${player.total}` : `Tú ${this.#me.total}`;
    this.dock.dataset.heat = player.status !== 'diving' ? 0 : species >= 6 ? 3 : species >= 4 ? 2 : species >= 2 ? 1 : 0;

    const cards = handOf(player);
    this.hand.classList.toggle('lost', player.status === 'lost');
    this.hand.style.setProperty('--n', cards.length);
    const before = [...this.hand.children].map((card) => card.dataset.card).join();
    if (before !== cards.join()) {
      this.hand.replaceChildren(...cards.map((card) => {
        const el = miniCard(card);
        el.dataset.card = card;
        el.title = cardName(card);
        return el;
      }));
    }
    [...this.rail.children].forEach((item, i) => item.classList.toggle('reached', species > i));
    setDepth(Math.min(1, player.dives / 9));
  }

  #setValue(to) {
    const from = Number(this.value.textContent);
    if (from === to) return;
    const time = Math.min(900, 260 + Math.abs(to - from) * 14) * this.#rate(this.#active);
    let steps = 0;
    rollNumber(this.value, to, time, () => { if (to > from && steps++ % 2 === 0) play('coin'); });
    pulse(this.value, to > from ? 'gainful' : 'drained');
  }

  #renderActions() {
    const { game } = this.#session.view;
    const player = this.#active;
    const mine = this.#myTurn && player.status === 'diving';
    const canAct = mine && !this.#busy && Date.now() > this.#sentUntil && !this.#backlog.size && game.phase === 'choose' && game.tick === this.#shown.tick;
    this.#renderAim(canAct && game.aim);
    this.actions.hidden = !mine;
    this.audience.hidden = mine || !player;
    this.dock.classList.toggle('mine', mine);
    if (!player) return;

    const dry = player.dives === 0;
    for (const control of [this.up, this.down]) control.disabled = !canAct || !!game.aim;
    this.up.disabled ||= dry;
    if (!this.#busy) { // mientras se revela una carta, nada debe delatarla
      this.up.querySelector('small').textContent = dry ? '–' : `+${haul(player)}`;
      this.down.querySelector('small').textContent = player.drag ? `${player.drag} seguidas` : dry ? '¡Al agua!' : 'Una más';
    }
    this.question.textContent = this.#forced > 0 ? `Corriente: ${this.#forced === 1 ? 'queda 1 carta' : `quedan ${this.#forced} cartas`}`
      : !mine ? this.#watchText(player) : this.#busy ? '' : this.#ask(player);
    if (canAct && this.#askedTick !== game.tick) { this.#askedTick = game.tick; pulse(this.question, 'pop'); }

    this.#beat(canAct ? Number(this.dock.dataset.heat) : 0);
    this.#renderTimer(canAct);
  }

  /** La gran pregunta. Si falta una especie para multiplicar más, tienta con eso. */
  #ask(player) {
    if (this.#session.view.game.aim) return 'Elige a quién';
    if (player.drag) return `¡Corriente! Bajas ${player.drag} de una`;
    if (player.dives === 0) return '¿Listo para bajar?';
    const next = TIERS.find((tier) => tier.from === player.creatures.length + 1);
    if (next) return `Una distinta más y vale ×${next.mult}`;
    return QUESTIONS[this.#shown.tick % QUESTIONS.length];
  }

  #watchText(player) {
    if (player.status === 'safe') return player.id === this.#session.meId ? '¡Estás a salvo!' : `${player.name} está a salvo`;
    if (player.status === 'lost') return player.id === this.#session.meId ? 'Se lo tragó el fondo' : `${player.name} lo perdió todo`;
    if (!this.#busy && this.#session.view.game.aim) return `${player.name} elige a quién…`;
    if (this.#nextUp === this.#session.meId) return `${player.name} bucea · ¡sigues tú!`;
    return this.#busy ? `Turno de ${player.name}` : `${player.name} lo está pensando…`;
  }

  /** Quién va después en esta ronda. */
  get #nextUp() {
    return turnOrder(this.#shown).find((player) => player.status === 'waiting')?.id;
  }

  #beat(level) {
    if (level === this.#heartLevel) return;
    this.#heartLevel = level;
    heartbeat(level);
  }

  /** Ventana para elegir a quién va la corriente o el pulpo. */
  #renderAim(aim) {
    if (!aim) return this.#closeAim?.();
    if (this.#closeAim) return;
    const steal = aim.card === OCTOPUS;
    const choice = (id) => {
      const player = findPlayer(this.#shown, id);
      const me = id === this.#session.meId;
      return h('button.target', { type: 'button', onclick: () => this.#sendTo(id) },
        avatar(player.avatar), h('span', {}, me ? 'Yo, ahora' : player.name), h('b', {}, me ? `${CURRENT_CARDS} cartas` : `${player.total}`));
    };
    const close = app.modal(steal ? '¿A quién le robas?' : '¿Para quién?', h('div.stack', {},
      h('p', {}, steal ? `Te llevas hasta ${OCTOPUS_POINTS} puntos suyos` : `${CURRENT_CARDS} cartas seguidas: tú ahora, o un rival en su próximo turno`),
      h(`div.targets${aim.options.length > 5 ? '.many' : ''}`, {}, ...aim.options.map(choice))), { dismissible: false, onclose: () => { this.#closeAim = null; } });
    this.#closeAim = close;
    buzz([20, 40, 20]);
  }

  #sendTo(target) {
    play('tap');
    this.#sent();
    this.#session.act({ type: 'target', target });
    this.#closeAim?.();
  }

  /** Espera la respuesta; si no llega, vuelve a ofrecer la decisión. */
  #sent() {
    this.#sentUntil = Date.now() + REPLY_TIME;
    setTimeout(() => { if (!this.#closed && !this.#busy) this.#renderActions(); }, REPLY_TIME + 50);
    buzz(14);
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

  #decide(choice) {
    this.#sent();
    this.#beat(0);
    this.#session.act({ type: 'choose', choice });
    if (!this.#closed && !this.#busy) this.#renderActions();
  }

  // --- Cambios que llegan ---
  #onChange = () => {
    if (this.#closed) return;
    const { game, pausedBy } = this.#session.view;
    if (!game || !findPlayer(game, this.#session.meId)) return showLobby(this.#session);
    this.#syncPause(pausedBy);

    const news = this.#backlog.offer(game);
    if (news === 'restart') { // revancha
      this.#shown = structuredClone(game);
      this.#rewind();
      this.#renderDeck(cardsLeft(game));
      this.#closeSummary?.();
    }
    if (news !== 'same') {
      if (!this.#busy) this.#playBacklog();
      return;
    }
    if (this.#busy) return;
    this.#shown = structuredClone(game);
    this.#render();
    this.#closeSummary?.update?.();
  };

  async #playBacklog() {
    this.#busy = true;
    this.#closeSummary?.();
    for (let next = this.#backlog.next(); next; next = this.#backlog.next()) {
      this.#sentUntil = 0;
      const behind = next.tick - this.#shown.tick;
      if (behind !== 1 || this.#backlog.size > MAX_BEHIND) this.#jumpTo(next);
      else await this.#animateSafely(next);
      if (this.#closed) return;
      this.#shown = next;
    }
    this.#busy = false;
    this.banner.hidden = true;
    this.#render();
    const { phase } = this.#shown;
    if (phase === 'roundEnd') this.#closeSummary = roundSummary(this.#session, this.#shown);
    if (phase === 'gameEnd') return showResults(this.#session, this.#shown);
    this.#onChange();
  }

  /** Quedó atrás (el teléfono durmió): muestra el presente sin animar. */
  #jumpTo(next) {
    this.#shown = next;
    this.#renderDeck(cardsLeft(next));
    this.reveal.clear();
    if (this.#active) app.scene.place(this.#active.avatar, this.#active.dives, this.#loot());
  }

  /** Una animación que falla nunca debe detener la partida. */
  async #animateSafely(next) {
    try {
      await this.#animate(next);
    } catch (error) {
      console.error(error);
      this.el.classList.remove('tense');
      this.#jumpTo(next);
    } finally {
      this.#forced = 0;
    }
  }

  async #animate(next) {
    this.#forced = this.#shown.aim?.left ?? 0;
    this.#closeAim?.();
    if (next.round !== this.#shown.round) clearTable(this.#shown, next.round);
    this.#beat(0);
    for (let i = 0; i < next.events.length; i++) {
      if (this.#closed) return;
      await this.#playEvent(next.events[i], next.events[i + 1]);
    }
    await wait(SETTLE * this.#rate(this.#active) * 0.6);
  }

  async #playEvent(event, following) {
    const player = findPlayer(this.#shown, event.id);
    const rate = this.#rate(player);
    applyEvent(this.#shown, event);
    if (event.type === 'draw') this.#forced = Math.max(0, this.#forced - 1);
    if (event.type === 'current' && event.target === event.id) this.#forced += CURRENT_CARDS;
    if (event.type === 'dragged') this.#forced = event.cards;
    if (event.type === 'draw') return this.#playDraw(event, following, player, rate);

    const mine = event.id === this.#session.meId;
    const text = describe(this.#shown, event, this.#session.meId, cardName);
    const time = eventTime(event) * rate;
    const say = (tone) => { if (text) this.#say(text, tone); };
    switch (event.type) {
      case 'turn': return this.#playTurn(player, time, text, mine);
      case 'lost': return this.#playLoss(event, rate, text);
      case 'safe': return this.#playSafe(event, player, rate, text);
      case 'tier':
        play('tier');
        buzz([30, 30, 60]);
        this.#render();
        return this.reveal.slam(`×${event.mult}`, time, rate, ZONES[event.mult]);
      case 'seabed':
        say('good');
        play('tier');
        this.#render();
        return this.reveal.slam(`×${multiplier(SEABED)}`, time, rate, ZONES[4]);
      case 'shuffle':
        say('good');
        play('shuffle');
        buzz([15, 30, 15, 30, 15]);
        this.#renderDeck(event.left);
        pulse(this.pile, 'riffle');
        break;
      case 'dragged':
      case 'current':
        say('bad');
        app.scene.streaks();
        play('current');
        app.shake(0.5);
        break;
      case 'octopus':
        say(mine ? 'good' : '');
        if (event.target) app.scene.ink();
        play('octopus');
        if (event.target === this.#session.meId) buzz([30, 40, 30]);
        break;
      case 'saved':
        say('good');
        app.scene.burst(40);
        break;
      case 'prize':
        say('good');
        play('chest');
        this.stageBox.replaceChildren(h('div.rays'), h('div.crown'));
        this.stageBox.dataset.tone = 'good';
        app.fx.coins(...Object.values(app.locate(this.stageBox)), 40, this.#purseSpot());
        break;
    }
    this.#render();
    await wait(time);
    if (event.type === 'prize') this.reveal.clear();
  }

  /** Dónde caen las monedas: el contador de puntos. */
  #purseSpot = () => app.locate(this.value);

  async #playTurn(player, time, text, mine) {
    this.reveal.clear();
    rollNumber(this.value, 0, 0);
    app.scene.jump(player.avatar);
    this.#render();
    this.#say(text, mine ? 'good' : '');
    if (mine) buzz([30, 50, 30]);
    await wait(time * 0.38);
    play('dive');
    await wait(time * 0.62);
    this.banner.hidden = true;
  }

  async #playDraw({ card, depth, left }, following, player, rate) {
    const bust = following?.type === 'lost', saved = following?.type === 'saved';
    const boosts = following?.type === 'tier' || following?.type === 'seabed';
    const outcome = bust ? 'bust' : saved ? 'saved' : isCreature(card) || isTreasure(card) ? 'good' : 'special';
    const mult = multiplier(player.creatures.length - (boosts ? 1 : 0));
    const label = { [BUBBLE]: 'Escudo', [CURRENT]: '¡Corriente!', [OCTOPUS]: '¡Pulpo!' }[card]
      ?? (saved ? '¡Uf!' : `+${TREASURE_POINTS[card] ?? card}`);
    this.banner.hidden = true;
    this.el.classList.add('tense');
    this.#renderActions();
    this.#renderDeck(left);
    app.scene.dive(player.dives);
    play('plunge');
    await this.reveal.play({
      card, outcome, depth, label, rate, from: app.locate(this.pile), purse: this.#purseSpot,
      onshow: () => {
        this.el.classList.remove('tense');
        if (bust) return this.#markTwin(card);
        app.scene.setLoot(this.#loot());
        this.#renderDock(boosts ? haul(player, mult) : undefined);
        if (player.id !== this.#session.meId) this.#renderRival(player);
        if (card === BEST_TREASURE) { play('tier'); app.shake(1); }
        if (card === BUBBLE) this.#say(CARD_INFO[card].text, 'good');
      },
    });
  }

  /** La gemela que ya tenía se enciende en rojo. */
  #markTwin(card) {
    this.dock.dataset.heat = 0;
    this.hand.querySelector(`[data-card="${card}"]`)?.classList.add('twin');
  }

  async #playLoss(event, rate, text) {
    const cruel = cruelty(event.card);
    const { stare, shut, total, meet, hold, shatter } = LOSS[cruel];
    const full = rate > 0.3;
    const twin = this.hand.querySelector(`[data-card="${event.card}"]`) ?? this.hand;
    const { y } = app.locate(this.arena);
    duck(total / 1000 * rate);
    app.numb(cruel > 0 && full);
    try {
      await this.reveal.doom({ ...event, cruel, twin: app.locate(twin), rate });
      if (stare && full) { app.fx.stare(y, stare * rate / 1000); play('stare'); }
      await wait(stare * rate);
      this.reveal.clear();
      if (full) app.fx.bite(y, shut * rate / 1000);
      await wait(full ? Effects.BITE_CLOSE : 0);
      app.scene.hurt(cruel === 2);
      if (full) { play('chomp'); app.shake(1.8 + cruel * 0.7); buzz(cruel === 2 ? [400, 80, 200, 80, 120] : [220, 60, 120]); }
      if (full && cruel === 2) app.fx.glass(...Object.values(app.locate(this.arena)));
      await wait(shut * rate);
    } finally {
      app.numb(false);
    }
    if (this.#closed) return;
    this.points.dataset.status = 'lost';
    this.#setValue(0);
    this.label.textContent = 'perdido';
    if (cruel === 2 && full) play('grief');
    await wait(500 * rate);
    this.#render();
    this.#say(event.points > 0 ? `${text} ${event.points}` : text, 'bad');
    pulse(this.hand, 'shake');
    await wait(Math.max(0, total - meet - hold - shatter - stare - Effects.BITE_CLOSE - shut - 500) * rate);
  }

  /** Sube con lo suyo: la fiesta crece con los puntos. */
  async #playSafe(event, player, rate, text) {
    const party = glory(event.points);
    const rest = (eventTime(event) - SAFE_RISE) * rate;
    this.reveal.clear();
    app.scene.surface();
    play('rise');
    this.#render();
    this.#say(`${text} +${event.points}`, 'good');
    await wait(SAFE_RISE * rate);
    if (rate < 0.3) return wait(rest);
    const goal = player.id === this.#session.meId ? this.purse : this.cells.get(player.id).total;
    app.fx.coins(...Object.values(app.locate(this.arena)), Math.min(60, 8 + Math.round(event.points / 2)), app.locate(goal));
    play(party === 3 ? 'legend' : 'chest');
    buzz([20, 30, 20, 30, 40]);
    setTimeout(() => pulse(goal, 'bounce'), 700);
    if (party === 0) return wait(rest);
    this.banner.hidden = true;
    if (party > 1) app.fx.rain(rest / 1000 * 0.8);
    return this.reveal.slam(`+${event.points}`, rest, rate, GLORY[party]);
  }

  #say(text, tone = '') {
    this.banner.textContent = text;
    this.banner.dataset.tone = tone;
    this.banner.hidden = false;
    pulse(this.banner, 'pop');
  }

  // --- Ventanas ---
  #standings() {
    app.modal('Posiciones', h('ol.scores', {}, ...ranking(this.#shown).map(({ player, place }) =>
      h(`li${player.id === this.#session.meId ? '.me' : ''}`, {}, h('b', {}, place), avatar(player.avatar), h('span', {}, player.name), h('strong', {}, player.total)))));
  }

  #inspect(id) {
    const player = findPlayer(this.#shown, id);
    const cards = handOf(player);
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
    const close = app.modal(online ? 'Menú' : 'Pausa', h('div.stack', {},
      button('Continuar', () => close(), { kind: 'main', icon: 'play' }),
      online && button('Pausar para todos', () => { close(); this.#session.act({ type: 'pause' }); }, { icon: 'pause' }),
      button('Reglas', () => rules(), { icon: 'help' }),
      button('Ajustes', () => settings(), { icon: 'gear' }),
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
    this.#beat(0);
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

  #onRejected = ({ detail }) => { leaveRoom(this.#session); app.toast(REJECTED[detail]); };

  #onHidden = () => {
    if (document.hidden && !this.#session.online && !this.#closed && !this.#session.view.pausedBy
      && this.#session.view.game.phase !== 'gameEnd') this.#menu();
  };
}
