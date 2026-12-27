/** @typedef {() => number} Rng Devuelve un número en [0, 1). */

/** Generador determinista (mulberry32): misma semilla, misma partida. @returns {Rng} */
export function seededRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Semilla impredecible para partidas reales. */
export const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];

/** Fisher–Yates; baraja en el lugar. @template T @param {T[]} list @param {Rng} rng */
export function shuffle(list, rng) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}
