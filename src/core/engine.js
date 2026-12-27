/**
 * Motor de HONDO: reglas puras, sin DOM, red ni relojes.
 *
 * El estado es JSON plano. Los buzos se sumergen de a uno: el de turno baja o sube
 * hasta quedar a salvo o perder, y sigue el próximo. Cada decisión deja en
 * `state.events` lo ocurrido, en orden, para que la interfaz lo anime.
 *
 * @typedef {import('./cards.js').Card} Card
 * @typedef {import('./rng.js').Rng} Rng
 *
 * @typedef {'waiting' | 'diving' | 'safe' | 'lost'} DiverStatus
 * @typedef {'down' | 'up'} Choice
 *
 * @typedef {object} Player
 * @property {string} id
 * @property {string} name
 * @property {number} avatar
 * @property {string | null} bot Nivel de IA, o null si es humano.
 * @property {number} total Puntos asegurados en la partida.
 * @property {number[]} history Puntos de cada inmersión.
 * @property {number[]} creatures
 * @property {number} pearls
 * @property {number} bubbles
 * @property {number} stolen Puntos robados con el pulpo, también en juego.
 * @property {number} dives Cartas sacadas en esta inmersión.
 * @property {DiverStatus} status
 * @property {number} banked Puntos asegurados en esta inmersión.
 * @property {number} sonar Usos restantes en la partida.
 * @property {Card | null} next Carta revelada por el sonar.
 *
 * @typedef {object} GameState
 * @property {'choose' | 'roundEnd' | 'gameEnd'} phase
 * @property {number} tick Aumenta con cada resolución; identifica `events`.
 * @property {number} round
 * @property {number} rounds
 * @property {string | null} turn Quién está buceando.
 * @property {Player[]} players
 * @property {Card[]} deck Secreto: solo lo tiene el anfitrión.
 * @property {Card[]} discard
 * @property {object[]} events
 */

import {
  BUBBLE, CHEST_POINTS, CURRENT, CURRENT_CARDS, OCTOPUS, OCTOPUS_POINTS, PEARL, PEARL_POINTS, SEABED,
  fullDeck, isCreature, multiplier,
} from './cards.js';
import { shuffle } from './rng.js';

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 6;

/** Puntos en juego de un buzo (se pierden si repite). @param {Player} player */
export function haul(player, mult = multiplier(player.creatures.length)) {
  const base = player.creatures.reduce((sum, value) => sum + value, 0);
  return (base + player.pearls * PEARL_POINTS) * mult + player.stolen;
}

export const findPlayer = (state, id) => state.players.find((player) => player.id === id);
export const diver = (state) => findPlayer(state, state.turn);

/** Bolsa vacía con la que se espera cada inmersión. */
export const emptyBag = () => ({
  creatures: [], pearls: 0, bubbles: 0, stolen: 0, dives: 0, status: 'waiting', banked: 0, next: null,
});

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
    phase: 'choose', tick: 0, round: 0, rounds, turn: null,
    players: seats.map(({ id, name, avatar, bot = null }) => ({
      id, name, avatar, bot, total: 0, history: [], sonar: 1, ...emptyBag(),
    })),
    deck: [], discard: [], events: [],
  };
  startRound(state, rng);
  return state;
}

/** Orden de turnos de la ronda: cada vez empieza el siguiente jugador. */
export function turnOrder(state) {
  const first = (state.round - 1) % state.players.length;
  return [...state.players.slice(first), ...state.players.slice(0, first)];
}

export function startRound(state, rng) {
  state.round += 1;
  state.tick += 1;
  state.phase = 'choose';
  state.deck = shuffle(fullDeck(), rng);
  state.discard = [];
  state.events = [];
  for (const player of state.players) Object.assign(player, emptyBag());
  nextTurn(state);
}

/** ¿Puede este jugador decidir ahora? Sin cartas solo se puede bajar. @param {Choice} choice */
export function canChoose(state, id, choice) {
  if (state.phase !== 'choose' || state.turn !== id) return false;
  return choice === 'down' || (choice === 'up' && diver(state).dives > 0);
}

/** Aplica la decisión del buzo de turno. Devuelve false si no corresponde. */
export function choose(state, id, choice, rng) {
  if (!canChoose(state, id, choice)) return false;
  const player = diver(state);
  state.tick += 1;
  state.events = [];
  if (choice === 'up') surface(state, player);
  else plunge(state, player, rng);
  if (player.status !== 'diving') nextTurn(state);
  return true;
}

/** Revela la próxima carta del jugador y la reserva para él. */
export function useSonar(state, id, rng) {
  if (!canChoose(state, id, 'down')) return false;
  const player = diver(state);
  if (player.sonar < 1 || player.next !== null) return false;
  player.sonar -= 1;
  player.next = draw(state, rng);
  return true;
}

function nextTurn(state) {
  const player = turnOrder(state).find((other) => other.status === 'waiting');
  state.turn = player?.id ?? null;
  if (!player) return endRound(state);
  player.status = 'diving';
  state.events.push({ type: 'turn', id: player.id });
}

function draw(state, rng) {
  if (state.deck.length === 0) {
    state.deck = shuffle(state.discard, rng);
    state.discard = [];
  }
  return state.deck.pop();
}

/** Saca una carta, y las que la corriente obligue a sacar después. */
function plunge(state, player, rng) {
  for (let left = 1; left > 0 && player.status === 'diving'; left--) {
    const peeked = player.next !== null;
    const card = player.next ?? draw(state, rng);
    player.next = null;
    player.dives += 1;
    state.events.push({ type: 'draw', id: player.id, card, depth: player.creatures.length, peeked });
    if (isCreature(card)) meetCreature(state, player, card);
    else if (card === PEARL) player.pearls += 1;
    else if (card === BUBBLE) player.bubbles += 1;
    else if (card === OCTOPUS) robLeader(state, player);
    else if (card === CURRENT) {
      state.discard.push(CURRENT);
      state.events.push({ type: 'current', id: player.id });
      left += CURRENT_CARDS;
    }
  }
}

function meetCreature(state, player, value) {
  if (!player.creatures.includes(value)) return keepCreature(state, player, value);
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

function keepCreature(state, player, value) {
  const before = multiplier(player.creatures.length);
  player.creatures.push(value);
  const species = player.creatures.length;
  if (species >= SEABED) {
    state.events.push({ type: 'seabed', id: player.id });
    surface(state, player);
  } else if (multiplier(species) > before) {
    state.events.push({ type: 'tier', id: player.id, mult: multiplier(species) });
  }
}

function surface(state, player) {
  player.status = 'safe';
  player.banked = haul(player);
  player.total += player.banked;
  if (player.next !== null) {
    state.discard.push(player.next);
    player.next = null;
  }
  state.events.push({ type: 'safe', id: player.id, points: player.banked });
}

/** Pulpo: el rival con más puntos asegurados te entrega algunos, que quedan en juego. */
function robLeader(state, player) {
  state.discard.push(OCTOPUS);
  const leader = state.players
    .filter((rival) => rival !== player && rival.total > 0)
    .sort((a, b) => b.total - a.total)[0];
  const points = Math.min(OCTOPUS_POINTS, leader?.total ?? 0);
  if (leader) {
    leader.total -= points;
    player.stolen += points;
  }
  state.events.push({ type: 'octopus', id: player.id, target: leader?.id ?? null, points });
}

/** El cofre premia la mejor inmersión de la ronda, si no hay empate. */
function endRound(state) {
  const best = Math.max(...state.players.map((player) => player.banked));
  const winners = state.players.filter((player) => player.banked === best);
  if (best > 0 && winners.length === 1) {
    winners[0].banked += CHEST_POINTS;
    winners[0].total += CHEST_POINTS;
    state.events.push({ type: 'chest', id: winners[0].id, points: CHEST_POINTS });
  }
  for (const player of state.players) player.history.push(player.banked);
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

/** Probabilidad (0–1) de repetir en la próxima carta, sin contar burbujas. La usa la IA. */
export function risk(state, player) {
  if (player.next !== null) return player.creatures.includes(player.next) ? 1 : 0;
  const unseen = unseenCards(state);
  const pool = unseen.length ? unseen : state.discard;
  if (!pool.length) return 0;
  return pool.filter((card) => player.creatures.includes(card)).length / pool.length;
}

/** Copia para enviar a los demás: sin el orden del mazo. */
export const publicState = (state) => ({ ...state, deck: [] });

/**
 * Convierte un estado público en uno jugable. Nadie conocía el orden del mazo, así que
 * rebarajar lo que falta es equivalente: permite cambiar de anfitrión a mitad de partida.
 */
export function restoreGame(state, rng) {
  const game = structuredClone(state);
  game.deck = shuffle(unseenCards(game), rng);
  return game;
}
