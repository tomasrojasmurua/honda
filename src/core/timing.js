/** Ritmo de la mesa. Lo comparten la animación y el anfitrión, para que nadie decida tarde. */
export const DURATION = Object.freeze({
  draw: 250, safe: 300, saved: 750, lost: 800, current: 850, octopus: 900, seabed: 900, chest: 1200,
});
export const OWN_DRAW = 720;
export const SETTLE = 450;

/** Tiempo máximo que tarda cualquier pantalla en mostrar estos eventos (ms). */
export const animationTime = (events) =>
  events.reduce((sum, event) => sum + DURATION[event.type], 0) + (events.length ? OWN_DRAW + SETTLE : 0);
