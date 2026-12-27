/**
 * Ritmo de la mesa. Lo comparten la animación y el anfitrión, para que nadie decida tarde.
 * Sacar una carta es el corazón del juego: sube, tiembla, amaga y se da vuelta.
 */
export const DRAW = Object.freeze({ rise: 420, feint: 340, flip: 220, show: 900, fly: 220 });
export const DURATION = Object.freeze({
  turn: 1500, tier: 1300, seabed: 1500, saved: 1300, current: 1000, octopus: 1100, prize: 1500, dragged: 1000, shuffle: 1700,
});
export const SETTLE = 250;

/**
 * Cuánto duele perder. Repetir un 12 se veía venir; repetir un 3 es una crueldad.
 * 0 = esperable (8 a 12) · 1 = dura (4 a 7) · 2 = cruel (2 y 3).
 */
export const cruelty = (card) => (card <= 3 ? 2 : card <= 7 ? 1 : 0);
/** Fases de la derrota según crueldad: se juntan, silencio, se quiebran, la mirada, mordida cerrada. */
export const LOSS = Object.freeze([
  { meet: 420, hold: 300, shatter: 220, stare: 0, shut: 450, total: 3100 },
  { meet: 620, hold: 950, shatter: 280, stare: 0, shut: 600, total: 4500 },
  { meet: 900, hold: 1700, shatter: 420, stare: 950, shut: 1100, total: 7000 },
]);

/** Cuánto se celebra subir: 0 a 3 según los puntos asegurados. */
export const glory = (points) => (points >= 120 ? 3 : points >= 60 ? 2 : points >= 25 ? 1 : 0);
export const SAFE_RISE = 1150;
const SAFE = Object.freeze([2000, 2500, 3000, 3700]);
/** La IA juega más rápido, y mucho más si el jugador pide saltarla. */
const BOT_RATE = 0.6;
const SKIP_RATE = 0.12;

/** Suspenso antes de revelar: crece con lo que hay en juego. */
export const suspense = (depth) => 280 + Math.min(depth, 7) * 120;
/** Desde aquí la carta amaga antes de mostrarse. */
export const hasFeint = (depth) => depth >= 3;

export const drawTime = ({ depth }) =>
  DRAW.rise + suspense(depth) + (hasFeint(depth) ? DRAW.feint : 0) + DRAW.flip + DRAW.show + DRAW.fly;

/** Duración de un evento a ritmo normal (ms). */
export function eventTime(event) {
  if (event.type === 'draw') return drawTime(event);
  if (event.type === 'lost') return LOSS[cruelty(event.card)].total;
  if (event.type === 'safe') return SAFE[glory(event.points)];
  return DURATION[event.type];
}

/** Con más gente en la mesa todo va más rápido, para que la espera no se haga larga. */
const pace = (players) => (players <= 4 ? 1 : players <= 6 ? 0.88 : players <= 8 ? 0.76 : 0.68);

export const rateOf = (player, players, skipping = false) =>
  (skipping ? SKIP_RATE : pace(players) * (player?.bot ? BOT_RATE : 1));

/** Lo que tarda una pantalla en mostrar estos eventos (ms). */
export function animationTime(state, skipping = false) {
  return state.events.reduce((sum, event) => {
    const player = state.players.find((other) => other.id === event.id);
    return sum + eventTime(event) * rateOf(player, state.players.length, skipping);
  }, SETTLE);
}
