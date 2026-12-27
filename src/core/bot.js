/**
 * IA. Decide solo con información pública, igual que una persona.
 * Compara lo que ya tiene con el valor esperado de sacar una carta más.
 */
import { BUBBLE, CHEST_POINTS, CURRENT, OCTOPUS, OCTOPUS_POINTS, PEARL, isCreature } from './cards.js';
import { haul, risk, unseenCards } from './engine.js';

/**
 * noise: error al valorar. sonar: si sabe usarlo.
 * race: cuánto se adapta al marcador y al cofre.
 */
export const LEVELS = Object.freeze({
  facil: { name: 'Fácil', noise: 0.5, sonar: false, race: 0 },
  normal: { name: 'Normal', noise: 0.18, sonar: true, race: 0.5 },
  dificil: { name: 'Difícil', noise: 0, sonar: true, race: 1 },
});

/** Valor esperado de bajar una vez y poder subir después. */
function expectedDive(state, player) {
  const pool = unseenCards(state);
  if (!pool.length) return 0;
  const now = haul(player);
  const danger = player.bubbles > 0 ? 0 : risk(state, player);
  const outcome = (card) => {
    if (isCreature(card)) {
      if (!player.creatures.includes(card)) return haul({ ...player, creatures: [...player.creatures, card] });
      return player.bubbles > 0 ? now : 0;
    }
    if (card === PEARL) return haul({ ...player, pearls: player.pearls + 1 });
    if (card === BUBBLE) return now * 1.12;
    if (card === OCTOPUS) return now + OCTOPUS_POINTS;
    if (card === CURRENT) return now * (1 - danger) ** 2 * 1.25;
    return now;
  };
  return pool.reduce((sum, card) => sum + outcome(card), 0) / pool.length;
}

/** Cuánto conviene arriesgar según el marcador. */
function raceFactor(state, player) {
  const target = Math.max(...state.players.filter((other) => other !== player).map((rival) => rival.total));
  const roundsLeft = state.rounds - state.round;
  const gap = target - (player.total + haul(player));
  const lastToDive = !state.players.some((other) => other.status === 'waiting');
  if (roundsLeft === 0 && gap >= 0) return lastToDive ? 5 : 1.8;
  if (gap > 40 * (roundsLeft + 1)) return 1.2;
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

  const bestSoFar = Math.max(0, ...state.players.map((other) => other.banked));
  const chest = now <= bestSoFar && bestSoFar - now < 15 ? CHEST_POINTS * 0.4 * level.race : 0;
  const factor = 1 + (raceFactor(state, player) - 1) * level.race;
  const wobble = 1 + (rng() * 2 - 1) * level.noise;
  const dive = (expectedDive(state, player) * 1.04 + chest) * factor * wobble;

  const worthPeeking = now >= 30 || state.round === state.rounds;
  if (level.sonar && player.sonar > 0 && worthPeeking && danger > 0.2) return 'sonar';
  return dive > now ? 'down' : 'up';
}
