/**
 * Motor de HONDO: reglas puras, sin DOM, red ni relojes.
 *
 * El estado es JSON plano. Todos deciden a la vez y `resolveStep` aplica el paso,
 * dejando en `state.events` lo ocurrido, en orden, para que la interfaz lo anime.
 *
 * @typedef {import('./cards.js').Card} Card
 * @typedef {import('./rng.js').Rng} Rng
 *
 * @typedef {'diving' | 'safe' | 'lost'} DiverStatus
 * @typedef {'down' | 'up'} Choice
 *
 * @typedef {object} Player
 * @property {string} id
 * @property {string} name
 * @property {number} avatar
 * @property {string | null} bot Nivel de IA, o null si es humano.
 * @property {number} total
 * @property {number[]} history Puntos de cada inmersión.
 * @property {number[]} creatures
 * @property {number} pearls
 * @property {number} bubbles
 * @property {DiverStatus} status
 * @property {number} banked Puntos asegurados en esta inmersión.
 * @property {number} sonar Usos restantes en la partida.
 * @property {Card | null} next Carta revelada por el sonar.
 * @property {Choice | 'hidden' | null} choice
 *
 * @typedef {object} GameState
 * @property {'choose' | 'roundEnd' | 'gameEnd'} phase
 * @property {number} tick Aumenta con cada resolución; identifica `events`.
 * @property {number} round
 * @property {number} rounds
 * @property {number} step
 * @property {Player[]} players
 * @property {Card[]} deck Secreto: solo lo tiene el anfitrión.
 * @property {Card[]} discard
 * @property {number} lastSafeStep
 * @property {string[]} lastSafe Quienes subieron en `lastSafeStep`.
 * @property {object[]} events
 */

import {
  BUBBLE, CHEST_POINTS, CURRENT, OCTOPUS, PEARL, PEARL_POINTS, SEABED,
  fullDeck, isCreature, multiplier,
} from './cards.js';
import { shuffle } from './rng.js';

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 6;

/** Puntos en juego de un buzo (se pierden si repite). @param {Player} player */
export function haul(player) {
  const base = player.creatures.reduce((sum, value) => sum + value, 0);
  return (base + player.pearls * PEARL_POINTS) * multiplier(player.creatures.length);
}

export const findPlayer = (state, id) => state.players.find((player) => player.id === id);
export const divers = (state) => state.players.filter((player) => player.status === 'diving');

/** Todos los que bucean ya decidieron. */
export const isStepReady = (state) =>
  state.phase === 'choose' && divers(state).every((player) => player.choice);

/**
 * @param {{seats: {id: string, name: string, avatar: number, bot?: string | null}[], rounds: number}} setup
 * @param {Rng} rng
 * @returns {GameState}
 */
export function createGame({ seats, rounds }, rng) {
  if (seats.length < MIN_PLAYERS || seats.length > MAX_PLAYERS) {
    throw new RangeError(`Se juega de ${MIN_PLAYERS} a ${MAX_PLAYERS}`);
  }
  const state = {
    phase: 'choose', tick: 0, round: 0, rounds, step: 0,
    players: seats.map(({ id, name, avatar, bot = null }) => ({
      id, name, avatar, bot, total: 0, history: [], sonar: 1, ...emptyBag(),
    })),
    deck: [], discard: [], lastSafeStep: 0, lastSafe: [], events: [],
  };
  startRound(state, rng);
  return state;
}

function emptyBag() {
  return { creatures: [], pearls: 0, bubbles: 0, status: 'diving', banked: 0, next: null, choice: null };
}

/** Empieza una inmersión. La primera carta es obligatoria y se reparte de inmediato. */
export function startRound(state, rng) {
  state.round += 1;
  state.step = 0;
  state.phase = 'choose';
  state.deck = shuffle(fullDeck(), rng);
  state.discard = [];
  state.lastSafeStep = 0;
  state.lastSafe = [];
  for (const player of state.players) Object.assign(player, emptyBag(), { choice: 'down' });
  resolveStep(state, rng);
}

/** Registra una decisión. Devuelve false si no corresponde. @param {Choice} choice */
export function choose(state, id, choice) {
  const player = findPlayer(state, id);
  if (state.phase !== 'choose' || player?.status !== 'diving') return false;
  if (choice !== 'down' && choice !== 'up') return false;
  player.choice = choice;
  return true;
}

/** Revela la próxima carta del jugador y la reserva para él. */
export function useSonar(state, id, rng) {
  const player = findPlayer(state, id);
  if (state.phase !== 'choose' || player?.status !== 'diving') return false;
  if (player.sonar < 1 || player.next !== null || player.choice) return false;
  player.sonar -= 1;
  player.next = draw(state, rng);
  return true;
}

/** Resuelve el paso: primero suben los que aseguran; luego bajan los demás por turno de asiento. */
export function resolveStep(state, rng) {
  if (!isStepReady(state)) throw new Error('Faltan decisiones');
  state.step += 1;
  state.tick += 1;
  state.events = [];

  const active = divers(state);
  for (const player of active) if (player.choice === 'up') surface(state, player);
  for (const player of active) {
    if (player.choice === 'down' && player.status === 'diving') takeCard(state, player, rng);
  }
  for (const player of state.players) player.choice = null;
  if (divers(state).length === 0) endRound(state);
}

function draw(state, rng) {
  if (state.deck.length === 0) {
    state.deck = shuffle(state.discard, rng);
    state.discard = [];
  }
  return state.deck.pop();
}

function takeCard(state, player, rng) {
  const card = player.next ?? draw(state, rng);
  player.next = null;
  state.events.push({ type: 'draw', id: player.id, card });
  if (isCreature(card)) return meetCreature(state, player, card);
  if (card === PEARL) player.pearls += 1;
  if (card === BUBBLE) player.bubbles += 1;
  if (card === CURRENT) dragRival(state, player, rng);
  if (card === OCTOPUS) stealCreature(state, player);
}

function meetCreature(state, player, value) {
  if (!player.creatures.includes(value)) {
    player.creatures.push(value);
    return checkSeabed(state, player);
  }
  state.discard.push(value);
  if (player.bubbles > 0) {
    player.bubbles -= 1;
    state.discard.push(BUBBLE);
    state.events.push({ type: 'saved', id: player.id, card: value });
    return;
  }
  player.status = 'lost';
  state.events.push({ type: 'lost', id: player.id, card: value, points: haul(player) });
}

function checkSeabed(state, player) {
  if (player.creatures.length < SEABED) return;
  state.events.push({ type: 'seabed', id: player.id });
  surface(state, player);
}

function surface(state, player) {
  player.status = 'safe';
  player.banked = haul(player);
  if (player.next !== null) {
    state.discard.push(player.next);
    player.next = null;
  }
  if (state.lastSafeStep !== state.step) {
    state.lastSafeStep = state.step;
    state.lastSafe = [];
  }
  state.lastSafe.push(player.id);
  state.events.push({ type: 'safe', id: player.id, points: player.banked });
}

/** Corriente: el rival con más puntos en juego saca una carta extra. */
function dragRival(state, player, rng) {
  state.discard.push(CURRENT);
  const target = divers(state)
    .filter((rival) => rival !== player && haul(rival) > 0)
    .sort((a, b) => haul(b) - haul(a))[0];
  state.events.push({ type: 'current', id: player.id, target: target?.id ?? null });
  if (target) takeCard(state, target, rng);
}

/** Pulpo: roba a cualquier rival bajo el agua la criatura de más valor que te falte. */
function stealCreature(state, player) {
  state.discard.push(OCTOPUS);
  let best = null;
  for (const rival of divers(state)) {
    if (rival === player) continue;
    for (const value of rival.creatures) {
      if (!player.creatures.includes(value) && value > (best?.value ?? 0)) best = { rival, value };
    }
  }
  state.events.push({ type: 'octopus', id: player.id, target: best?.rival.id ?? null, card: best?.value ?? null });
  if (!best) return;
  best.rival.creatures.splice(best.rival.creatures.indexOf(best.value), 1);
  player.creatures.push(best.value);
  checkSeabed(state, player);
}

function endRound(state) {
  if (state.lastSafe.length === 1) {
    const player = findPlayer(state, state.lastSafe[0]);
    player.banked += CHEST_POINTS;
    state.events.push({ type: 'chest', id: player.id, points: CHEST_POINTS });
  }
  for (const player of state.players) {
    player.total += player.banked;
    player.history.push(player.banked);
  }
  state.phase = state.round >= state.rounds ? 'gameEnd' : 'roundEnd';
}

/** Clasificación: total y, en empate, mejor inmersión. */
export function ranking(state) {
  const best = (player) => Math.max(0, ...player.history);
  const sorted = [...state.players].sort((a, b) => b.total - a.total || best(b) - best(a));
  let place = 0;
  return sorted.map((player, index) => {
    const previous = sorted[index - 1];
    const tied = previous && previous.total === player.total && best(previous) === best(player);
    if (!tied) place = index + 1;
    return { player, place, best: best(player) };
  });
}

/** Cartas que ya se ven en la mesa. @returns {Card[]} */
function visibleCards(state) {
  return state.players.flatMap((player) => [
    ...player.creatures,
    ...Array(player.pearls).fill(PEARL),
    ...Array(player.bubbles).fill(BUBBLE),
    ...(player.next === null ? [] : [player.next]),
  ]).concat(state.discard);
}

/** Cartas que faltan por salir, deducidas solo de información pública. @returns {Card[]} */
export function unseenCards(state) {
  const left = fullDeck();
  for (const card of visibleCards(state)) left.splice(left.indexOf(card), 1);
  return left;
}

/** Probabilidad (0–1) de repetir en la próxima carta, sin contar burbujas. */
export function risk(state, player) {
  if (player.next !== null) return player.creatures.includes(player.next) ? 1 : 0;
  const unseen = unseenCards(state);
  const pool = unseen.length ? unseen : state.discard;
  if (!pool.length) return 0;
  return pool.filter((card) => player.creatures.includes(card)).length / pool.length;
}

/** Copia para enviar a los demás: sin el orden del mazo ni lo que eligió cada uno. */
export const publicState = (state) => ({
  ...state,
  deck: [],
  players: state.players.map((player) => ({ ...player, choice: player.choice && 'hidden' })),
});

/**
 * Convierte un estado público en uno jugable. Nadie conocía el orden del mazo, así que
 * rebarajar lo que falta es equivalente: permite cambiar de anfitrión a mitad de partida.
 */
export function restoreGame(state, rng) {
  const game = structuredClone(state);
  game.deck = shuffle(unseenCards(game), rng);
  for (const player of game.players) player.choice = null;
  return game;
}
