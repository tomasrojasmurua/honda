/**
 * Pasos recibidos que falta mostrar. El anfitrión repite el estado cada pocos segundos,
 * también en plena animación: cada paso debe entrar una sola vez.
 */
export class Backlog {
  #latest;
  #steps = [];

  /** @param {number} tick Último paso ya mostrado. */
  constructor(tick) {
    this.#latest = tick;
  }

  get size() { return this.#steps.length; }

  /**
   * @param {import('./engine.js').GameState} game
   * @returns {'new' | 'same' | 'restart'} restart: es otra partida, que empezó de cero.
   */
  offer(game) {
    if (game.tick === this.#latest) return 'same';
    const restart = game.tick < this.#latest;
    if (restart) this.#steps = [];
    this.#latest = game.tick;
    this.#steps.push(structuredClone(game));
    return restart ? 'restart' : 'new';
  }

  next() { return this.#steps.shift(); }
}
