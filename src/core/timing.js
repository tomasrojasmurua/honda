/**
 * Ritmo de la mesa. Lo comparten la animación y el anfitrión, para que nadie decida tarde.
 * Sacar una carta es el corazón del juego: sube, tiembla, amaga y se da vuelta.
 */
export const DRAW = Object.freeze({ rise: 420, feint: 340, flip: 220, show: 900, fly: 220 });
export const DURATION = Object.freeze({
  turn: 1500, tier: 1100, seabed: 1200, lost: 3000, saved: 1300, safe: 2100, current: 1000, octopus: 1100, prize: 1500, dragged: 1000, shuffle: 1700,
});
export const SETTLE = 250;
/** La IA juega más rápido, y mucho más si el jugador pide saltarla. */
const BOT_RATE = 0.6;
const SKIP_RATE = 0.12;

/** Suspenso antes de revelar: crece con lo que hay en juego. */
export const suspense = (depth) => 280 + Math.min(depth, 7) * 120;
/** Desde aquí la carta amaga antes de mostrarse. */
export const hasFeint = (depth) => depth >= 3;

export const drawTime = ({ depth }) =>
  DRAW.rise + suspense(depth) + (hasFeint(depth) ? DRAW.feint : 0) + DRAW.flip + DRAW.show + DRAW.fly;

export const rateOf = (player, skipping = false) => (skipping ? SKIP_RATE : player?.bot ? BOT_RATE : 1);

/** Lo que tarda una pantalla en mostrar estos eventos (ms). */
export function animationTime(state, skipping = false) {
  return state.events.reduce((sum, event) => {
    const player = state.players.find((other) => other.id === event.id);
    const time = event.type === 'draw' ? drawTime(event) : DURATION[event.type];
    return sum + time * rateOf(player, skipping);
  }, SETTLE);
}
