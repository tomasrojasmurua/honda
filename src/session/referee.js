/**
 * Árbitro: lleva una partida en el tiempo. Mueve a la IA, vigila el reloj y resuelve
 * cada paso. Lo usa la partida local y, en línea, el teléfono del anfitrión.
 */
import { decide } from '../core/bot.js';
import {
  choose, createGame, divers, findPlayer, isStepReady, resolveStep, startRound, useSonar,
} from '../core/engine.js';
import { randomSeed, seededRng } from '../core/rng.js';
import { animationTime } from '../core/timing.js';

const TICK = 100;
const ROUND_BREAK = 12_000;
const GRACE = 1200;

export class Referee {
  #timer = null;
  #tasks = [];
  #now = 0;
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
    /** Quienes ya quieren seguir a la próxima inmersión. */
    this.ready = [];
    this.game = game ?? createGame({ seats, rounds }, rng);
  }

  start() {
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
    for (const id of ids) if (!before.has(id)) this.#planBot(findPlayer(this.game, id), 1500);
    if (this.game.phase === 'roundEnd') this.#maybeNextRound();
  }

  /** Aplica la acción de una persona. @returns {boolean} si tuvo efecto */
  act(id, action) {
    if (this.#stopped || (this.pausedBy && action.type !== 'resume')) return false;
    switch (action.type) {
      case 'pause': this.pause(id); return true;
      case 'resume': this.resume(); return true;
      case 'choose': return this.#choose(id, action);
      case 'sonar': {
        if (!this.#isCurrent(action) || !useSonar(this.game, id, this.rng)) return false;
        this.onChange();
        return true;
      }
      case 'next': {
        if (this.game.phase !== 'roundEnd' || !this.#isCurrent(action) || this.ready.includes(id)) return false;
        this.ready.push(id);
        if (!this.#maybeNextRound()) this.onChange();
        return true;
      }
      default: return false;
    }
  }

  /** Una acción que llegó tarde (de un paso anterior) no cuenta. */
  #isCurrent = (action) => action.tick === this.game.tick;

  #choose(id, action) {
    if (!this.#isCurrent(action) || findPlayer(this.game, id)?.choice) return false;
    if (!choose(this.game, id, action.choice)) return false;
    this.onChange();
    if (isStepReady(this.game)) this.#after(200, () => this.#resolve());
    return true;
  }

  #resolve() {
    if (!isStepReady(this.game)) return;
    resolveStep(this.game, this.rng);
    this.#beginStep();
  }

  #beginStep() {
    const { game } = this;
    this.#tasks = [];
    this.ready = [];
    const shown = animationTime(game.events);
    if (game.phase === 'choose') {
      const watching = !divers(game).some((player) => this.#isHuman(player));
      for (const player of divers(game)) {
        if (!this.#isHuman(player)) this.#planBot(player, shown + (watching ? 100 : 200 + this.rng() * 600));
      }
      if (this.limit) this.#after(shown + this.limit * 1000 + GRACE, () => this.#timeUp());
    } else if (game.phase === 'roundEnd' && this.limit) {
      this.#after(shown + ROUND_BREAK, () => this.#nextRound());
    }
    this.onChange();
  }

  /** Se acabó el tiempo: quien no decidió sube y conserva lo suyo. */
  #timeUp() {
    for (const player of divers(this.game)) if (!player.choice) choose(this.game, player.id, 'up');
    this.#resolve();
  }

  #maybeNextRound() {
    const waiting = this.game.players.some((player) => this.#isHuman(player) && !this.ready.includes(player.id));
    if (waiting) return false;
    this.#nextRound();
    return true;
  }

  #nextRound() {
    if (this.game.phase !== 'roundEnd') return;
    startRound(this.game, this.rng);
    this.#beginStep();
  }

  #isHuman = (player) => !player.bot && !this.#away.has(player.id);

  #planBot(player, delay) {
    if (!player) return;
    const { tick } = this.game;
    this.#after(delay, () => {
      const current = this.game.tick === tick && this.game.phase === 'choose';
      if (!current || player.status !== 'diving' || player.choice || this.#isHuman(player)) return;
      const move = decide(this.game, player, this.rng);
      if (move === 'sonar') {
        this.act(player.id, { type: 'sonar', tick });
        this.#planBot(player, 1100);
      } else {
        this.act(player.id, { type: 'choose', choice: move, tick });
      }
    });
  }

  #after(delay, run) {
    this.#tasks.push({ at: this.#now + delay, run });
  }

  /** El reloj propio se detiene en pausa y no salta si el teléfono se durmió. */
  #advance() {
    if (this.pausedBy) return;
    this.#now += TICK;
    const due = this.#tasks.filter((task) => task.at <= this.#now);
    this.#tasks = this.#tasks.filter((task) => task.at > this.#now);
    for (const task of due) if (!this.#stopped) task.run();
  }
}
