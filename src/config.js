/** Ajustes técnicos del juego. */

/**
 * Relevos públicos MQTT para las salas online. Se usan todos a la vez:
 * si uno falla, la partida sigue por el otro. Para usar uno propio, cambia esta lista.
 */
const PUBLIC_RELAYS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'];

/** En desarrollo, `npm run relay` + `?relevo=local` evita depender de internet. */
export function relays(location = globalThis.location) {
  const local = ['localhost', '127.0.0.1'].includes(location?.hostname);
  const wantsLocal = local && new URLSearchParams(location.search).get('relevo') === 'local';
  return wantsLocal ? ['ws://localhost:9001/mqtt', 'ws://localhost:9002/mqtt'] : PUBLIC_RELAYS;
}

/** Cambiar con cada publicación: evita mezclar versiones distintas en una sala. */
export const VERSION = 8;

export const NAME_MAX = 8;
export const AVATARS = 10;
export const RIVAL_OPTIONS = Object.freeze([1, 2, 3, 5, 7, 9]);
export const ROUND_OPTIONS = Object.freeze([3, 5, 7]);
/** Segundos para decidir en partidas online. */
export const LIMIT_OPTIONS = Object.freeze([10, 20, 40]);
