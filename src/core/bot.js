/**
 * IA. Decide solo con información pública, igual que una persona.
 * Compara lo que ya tiene con el valor esperado de sacar una carta más.
 */
import { BUBBLE, CHEST_POINTS, CURRENT, OCTOPUS, PEARL, PEARL_POINTS, isCreature, multiplier } from './cards.js';
import { divers, haul, risk, unseenCards } from './engine.js';

/**
 * noise: error al valorar. sonar: si sabe usarlo.
 * race: cuánto se adapta al marcador y al cofre.
 */
export const LEVELS = Object.freeze({
  facil: { name: 'Fácil', noise: 0.5, sonar: false, race: 0 },
  normal: { name: 'Normal', noise: 0.18, sonar: true, race: 0.5 },
  dificil: { name: 'Difícil', noise: 0, sonar: true, race: 1 },
});

const value = (creatures, pearls) =>
  (creatures.reduce((sum, v) => sum + v, 0) + pearls * PEARL_POINTS) * multiplier(creatures.length);

/** Valor esperado de bajar una vez y poder subir después. */
function expectedDive(state, player) {
  const pool = player.next === null ? unseenCards(state) : [player.next];
  if (!pool.length) return 0;
  const now = haul(player);
  let sum = 0;
  for (const card of pool) {
    if (isCreature(card)) {
      if (!player.creatures.includes(card)) sum += value([...player.creatures, card], player.pearls);
      else if (player.bubbles > 0) sum += now;
    } else if (card === PEARL) sum += value(player.creatures, player.pearls + 1);
    else if (card === BUBBLE) sum += now * 1.12;
    else if (card === OCTOPUS) sum += now * 1.1;
    else if (card === CURRENT) sum += now;
  }
  return sum / pool.length;
}

/** Cuánto conviene arriesgar según el marcador de la última inmersión. */
function raceFactor(state, player) {
  const rivals = state.players.filter((other) => other !== player);
  const target = Math.max(...rivals.map((rival) =>
    rival.total + (rival.status === 'safe' ? rival.banked : 0)));
  const roundsLeft = state.rounds - state.round;
  const gap = target - (player.total + haul(player));
  if (roundsLeft === 0 && gap >= 0) return 1.8;
  if (gap > 45 * (roundsLeft + 1)) return 1.2;
  return 1;
}

/**
 * @param {import('./engine.js').GameState} state
 * @param {import('./engine.js').Player} player
 * @param {import('./rng.js').Rng} rng
 * @returns {'down' | 'up' | 'sonar'}
 */
export function decide(state, player, rng) {
  const level = LEVELS[player.bot] ?? LEVELS.normal;
  const now = haul(player);
  if (now === 0) return 'down';

  const danger = player.bubbles > 0 ? 0 : risk(state, player);
  if (player.next !== null) return danger > 0 ? 'up' : 'down';
  if (danger === 0) return 'down';

  const last = divers(state).length === 1;
  const chest = last ? 0 : CHEST_POINTS * 0.35 * level.race;
  const factor = 1 + (raceFactor(state, player) - 1) * level.race;
  const wobble = 1 + (rng() * 2 - 1) * level.noise;
  const dive = (expectedDive(state, player) * 1.04 + chest) * factor * wobble;

  const worthPeeking = now >= 40 || state.round === state.rounds;
  if (level.sonar && player.sonar > 0 && worthPeeking && danger > 0.2) return 'sonar';
  return dive > now ? 'down' : 'up';
}
