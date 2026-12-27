/**
 * Árbitro: lleva una partida en el tiempo. Mueve a la IA, vigila el reloj y aplica
 * cada decisión. Lo usa la partida local y, en línea, el teléfono del anfitrión.
 */
import { decide, decideTarget } from '../core/bot.js';
import { choose, createGame, diver, pickTarget, startRound } from '../core/engine.js';
import { randomSeed, seededRng } from '../core/rng.js';
import { animationTime } from '../core/timing.js';

const TICK = 100;
/** Lo máximo que avanza el reloj de una vez: en segundo plano el navegador llama una vez por segundo. */
const MAX_STEP = 1100;
const ROUND_BREAK = 12_000;
const GRACE = 1200;

export class Referee {
  #timer = null;
  #tasks = [];
  #now = 0;
  #last = 0;
  #away = new Set();
  #stopped = false;

  /**
   * @param {object} options
   * @param {object[]} [options.seats] Jugadores de una partida nueva.
   * @param {number} [options.rounds]
   * @param {import('../core/engine.js').GameState} [options.game] Partida que se retoma.
   * @param {number} options.limit Segundos para decidir; 0 = sin reloj.
   * @param {() => void} options.onChange
   */
  constructor({ seats, rounds, game, limit, onChange, rng = seededRng(randomSeed()) }) {
    this.rng = rng;
    this.limit = limit;
    this.onChange = onChange;
    this.pausedBy = null;
    /** La IA de turno juega a toda velocidad. */
    this.skipping = false;
    /** Quienes ya quieren seguir a la próxima ronda. */
    this.ready = [];
    this.game = game ?? createGame({ seats, rounds }, rng);
  }

  start() {
    this.#last = Date.now();
    this.#timer = setInterval(() => this.#advance(), TICK);
    this.#beginStep();
  }

  stop() {
    this.#stopped = true;
    clearInterval(this.#timer);
  }

  pause(id) {
    if (this.pausedBy || this.game.phase === 'gameEnd') return;
    this.pausedBy = id;
    this.onChange();
  }

  resume() {
    if (!this.pausedBy) return;
    this.pausedBy = null;
    this.onChange();
  }

  /** Jugadores ausentes: la IA juega por ellos hasta que vuelvan. */
  setAway(ids) {
    const before = this.#away;
    this.#away = new Set(ids);
    const { turn, phase } = this.game;
    if (this.#away.has(turn) && !before.has(turn)) this.#planBot(1500);
    if (phase === 'roundEnd') this.#maybeNextRound();
  }

  /** Acelera el turno actual si lo juega la IA. */
  skip() {
    const player = diver(this.game);
    if (!player || this.#isHuman(player) || this.skipping) return;
    this.skipping = true;
    for (const task of this.#tasks) task.at = Math.min(task.at, this.#now + TICK);
    this.onChange();
  }

  /** Aplica la acción de una persona. @returns {boolean} si tuvo efecto */
  act(id, action) {
    if (this.#stopped || (this.pausedBy && action.type !== 'resume')) return false;
    if (action.type === 'pause') { this.pause(id); return true; }
    if (action.type === 'resume') { this.resume(); return true; }
    if (action.tick !== this.game.tick) return false; // llegó tarde, de un paso anterior
    switch (action.type) {
      case 'choose':
        if (!choose(this.game, id, action.choice, this.rng)) return false;
        this.#beginStep();
        return true;
      case 'target':
        if (!pickTarget(this.game, id, action.target, this.rng)) return false;
        this.#beginStep();
        return true;
      case 'next':
        if (this.game.phase !== 'roundEnd' || this.ready.includes(id)) return false;
        this.ready.push(id);
        if (!this.#maybeNextRound()) this.onChange();
        return true;
      default: return false;
    }
  }

  #beginStep() {
    const { game } = this;
    this.#tasks = [];
    this.ready = [];
    const shown = animationTime(game, this.skipping);
    if (game.events.some((event) => event.type === 'turn')) this.skipping = false;
    if (game.phase === 'choose') {
      if (!this.#isHuman(diver(game))) this.#planBot(shown + (this.skipping ? 0 : 500 + this.rng() * 900));
      else if (this.limit) this.#after(shown + this.limit * 1000 + GRACE, () => this.#timeUp());
    } else if (game.phase === 'roundEnd' && this.limit) {
      this.#after(shown + ROUND_BREAK, () => this.#nextRound());
    }
    this.onChange();
  }

  /** Se acabó el tiempo: sube y conserva lo suyo; si aún no bajaba, baja. */
  #timeUp() {
    const { turn, tick, aim } = this.game;
    if (aim) return this.#aimFor(diver(this.game));
    if (!this.act(turn, { type: 'choose', choice: 'up', tick })) this.act(turn, { type: 'choose', choice: 'down', tick });
  }

  #maybeNextRound() {
    const waiting = this.game.players.some((player) => this.#isHuman(player) && !this.ready.includes(player.id));
    if (waiting) return false;
    this.#nextRound();
    return true;
  }

  #nextRound() {
    if (this.game.phase !== 'roundEnd') return;
    startRound(this.game);
    this.#beginStep();
  }

  #isHuman = (player) => !player.bot && !this.#away.has(player.id);

  #planBot(delay) {
    const { tick } = this.game;
    this.#after(delay, () => {
      const player = diver(this.game);
      if (this.game.tick !== tick || !player || this.#isHuman(player)) return;
      if (this.game.aim) return this.#aimFor(player);
      this.act(player.id, { type: 'choose', choice: decide(this.game, player, this.rng), tick });
    });
  }

  #aimFor(player) {
    this.act(player.id, { type: 'target', target: decideTarget(this.game, player, this.rng), tick: this.game.tick });
  }

  #after(delay, run) {
    this.#tasks.push({ at: this.#now + delay, run });
  }

  /** El reloj propio se detiene en pausa y no salta si el teléfono se durmió. */
  #advance() {
    const now = Date.now();
    const elapsed = Math.min(MAX_STEP, Math.max(0, now - this.#last));
    this.#last = now;
    if (this.pausedBy) return;
    this.#now += elapsed;
    const due = this.#tasks.filter((task) => task.at <= this.#now);
    this.#tasks = this.#tasks.filter((task) => task.at > this.#now);
    for (const task of due) if (!this.#stopped) task.run();
  }
}
