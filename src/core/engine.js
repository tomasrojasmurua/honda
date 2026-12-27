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
 * @property {Card[]} treasures
 * @property {number} bubbles
 * @property {number} stolen Puntos robados con el pulpo, también en juego.
 * @property {number} dives Cartas sacadas en esta inmersión.
 * @property {number} drag Cartas que un rival te obligó a sacar al empezar tu próxima inmersión.
 * @property {DiverStatus} status
 * @property {number} banked Puntos asegurados en esta inmersión.
 *
 * @typedef {object} GameState
 * @property {'choose' | 'roundEnd' | 'gameEnd'} phase
 * @property {number} tick Aumenta con cada resolución; identifica `events`.
 * @property {number} round
 * @property {number} rounds
 * @property {string | null} turn Quién está buceando.
 * @property {{card: Card, options: string[], left: number} | null} aim El buzo debe elegir a quién va la carta.
 * @property {Player[]} players
 * @property {Card[]} deck Secreto: solo lo tiene el anfitrión.
 * @property {Card[]} discard
 * @property {object[]} events
 */

import {
  BUBBLE, CURRENT, CURRENT_CARDS, OCTOPUS, OCTOPUS_POINTS, PRIZE_POINTS, SEABED, SPECIAL_COPIES, TREASURE_POINTS,
  fullDeck, isCreature, isTreasure, multiplier,
} from './cards.js';
import { shuffle } from './rng.js';

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 10;

/** Puntos en juego de un buzo (se pierden si repite). @param {Player} player */
export function haul(player, mult = multiplier(player.creatures.length)) {
  const creatures = player.creatures.reduce((sum, value) => sum + value, 0);
  const treasures = player.treasures.reduce((sum, card) => sum + TREASURE_POINTS[card], 0);
  return creatures * mult + treasures + player.stolen;
}

export const findPlayer = (state, id) => state.players.find((player) => player.id === id);
export const diver = (state) => findPlayer(state, state.turn);

/** Bolsa vacía con la que se espera cada inmersión. */
export const emptyBag = () => ({
  creatures: [], treasures: [], bubbles: 0, stolen: 0, dives: 0, status: 'waiting', banked: 0,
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
    phase: 'choose', tick: 0, round: 0, rounds, turn: null, aim: null,
    players: seats.map(({ id, name, avatar, bot = null }) => ({
      id, name, avatar, bot, total: 0, history: [], drag: 0, ...emptyBag(),
    })),
    deck: shuffle(fullDeck(), rng), discard: [], events: [],
  };
  startRound(state);
  return state;
}

/** Orden de turnos de la ronda: cada vez empieza el siguiente jugador. */
export function turnOrder(state) {
  const first = (state.round - 1) % state.players.length;
  return [...state.players.slice(first), ...state.players.slice(0, first)];
}

/** Las cartas usadas van al descarte: el mazo sigue bajando de una ronda a otra. */
export function startRound(state) {
  state.round += 1;
  state.tick += 1;
  state.phase = 'choose';
  state.discard.push(...state.players.flatMap(heldCards));
  state.events = [];
  for (const player of state.players) Object.assign(player, emptyBag());
  nextTurn(state);
}

/** ¿Puede este jugador decidir ahora? Sin cartas solo se puede bajar. @param {Choice} choice */
export function canChoose(state, id, choice) {
  if (state.phase !== 'choose' || state.turn !== id || state.aim) return false;
  return choice === 'down' || (choice === 'up' && diver(state).dives > 0);
}

/** Aplica la decisión del buzo de turno. Devuelve false si no corresponde. */
export function choose(state, id, choice, rng) {
  if (!canChoose(state, id, choice)) return false;
  const player = diver(state);
  state.tick += 1;
  state.events = [];
  if (choice === 'up') surface(state, player);
  else {
    const cards = Math.max(1, player.drag);
    if (player.drag) state.events.push({ type: 'dragged', id, cards });
    player.drag = 0;
    plunge(state, player, cards, rng);
  }
  if (player.status !== 'diving') nextTurn(state);
  return true;
}

/** Elige a quién va la corriente o el pulpo, y sigue con las cartas que quedaran por sacar. */
export function pickTarget(state, id, target, rng) {
  const { aim } = state;
  if (state.phase !== 'choose' || state.turn !== id || !aim?.options.includes(target)) return false;
  const player = diver(state);
  state.tick += 1;
  state.events = [];
  state.aim = null;
  const forced = aim.card === CURRENT ? sendCurrent(state, player, findPlayer(state, target)) : robPlayer(state, player, findPlayer(state, target));
  plunge(state, player, aim.left + forced, rng);
  if (player.status !== 'diving') nextTurn(state);
  return true;
}

function nextTurn(state) {
  const player = turnOrder(state).find((other) => other.status === 'waiting');
  state.turn = player?.id ?? null;
  if (!player) return endRound(state);
  player.status = 'diving';
  state.events.push({ type: 'turn', id: player.id });
}

/** Carta de arriba. Solo cuando no queda ninguna se vuelve a barajar el descarte. */
function draw(state, player, rng) {
  if (state.deck.length === 0) {
    state.deck = shuffle(state.discard, rng);
    state.discard = [];
    state.events.push({ type: 'shuffle', id: player.id, left: state.deck.length });
  }
  return state.deck.pop();
}

/** Saca `left` cartas seguidas. Se detiene si hay que elegir a quién va una de ellas. */
function plunge(state, player, left, rng) {
  let chained = 0;
  while (left > 0 && player.status === 'diving') {
    // Todas las cartas están en manos de alguien: no queda más que subir.
    if (state.deck.length + state.discard.length === 0) return surface(state, player);
    left -= 1;
    const card = draw(state, player, rng);
    player.dives += 1;
    state.events.push({ type: 'draw', id: player.id, card, depth: player.creatures.length, left: state.deck.length });
    if (isCreature(card)) meetCreature(state, player, card);
    else if (isTreasure(card)) player.treasures.push(card);
    else if (card === BUBBLE) player.bubbles += 1;
    else {
      state.discard.push(card);
      const options = targets(state, player, card);
      if (options.length > 1) {
        state.aim = { card, options: options.map((other) => other.id), left };
        return;
      }
      if (card === OCTOPUS) robPlayer(state, player, options[0]);
      // Una corriente rebarajada no puede encadenarse sin fin.
      else if (chained++ < SPECIAL_COPIES[CURRENT]) left += sendCurrent(state, player, options[0]);
    }
  }
}

/** A quiénes puede ir una carta de acción. */
function targets(state, player, card) {
  const rivals = state.players.filter((other) => other !== player);
  if (card === OCTOPUS) return rivals.filter((rival) => rival.total > 0);
  // La corriente espera a su víctima: debe quedarle una inmersión y no tener otra pendiente.
  const canWait = (rival) => !rival.drag && (rival.status === 'waiting' || state.round < state.rounds);
  return [player, ...rivals.filter(canWait)];
}

/** Devuelve cuántas cartas debe sacar ahora el propio jugador. */
function sendCurrent(state, player, target) {
  state.events.push({ type: 'current', id: player.id, target: target.id });
  if (target === player) return CURRENT_CARDS;
  target.drag = CURRENT_CARDS;
  return 0;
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
  // Cuántas iguales quedaban al sacarla: mide la mala suerte.
  const copies = state.deck.filter((card) => card === value).length + 1;
  state.events.push({ type: 'lost', id: player.id, card: value, points: haul(player), copies, of: state.deck.length + 1 });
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
  state.events.push({ type: 'safe', id: player.id, points: player.banked });
}

/** Pulpo: la víctima entrega puntos asegurados, que quedan en juego para quien roba. */
function robPlayer(state, player, target) {
  const points = Math.min(OCTOPUS_POINTS, target?.total ?? 0);
  if (target) {
    target.total -= points;
    player.stolen += points;
  }
  state.events.push({ type: 'octopus', id: player.id, target: target?.id ?? null, points });
  return 0;
}

/** La corona premia la mejor inmersión de la ronda, si no hay empate. */
function endRound(state) {
  const best = Math.max(...state.players.map((player) => player.banked));
  const winners = state.players.filter((player) => player.banked === best);
  if (best > 0 && winners.length === 1) {
    winners[0].banked += PRIZE_POINTS;
    winners[0].total += PRIZE_POINTS;
    state.events.push({ type: 'prize', id: winners[0].id, points: PRIZE_POINTS });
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

/** Cartas frente a un jugador. @param {Player} player @returns {Card[]} */
const heldCards = (player) => [
  ...player.creatures,
  ...player.treasures,
  ...Array(player.bubbles).fill(BUBBLE),
];

/** Cartas que ya se ven en la mesa. @returns {Card[]} */
function visibleCards(state) {
  return state.players.flatMap(heldCards).concat(state.discard);
}

/** Cartas que faltan por salir, deducidas solo de información pública. @returns {Card[]} */
export function unseenCards(state) {
  const left = fullDeck();
  for (const card of visibleCards(state)) left.splice(left.indexOf(card), 1);
  return left;
}

/** Probabilidad (0–1) de repetir en la próxima carta, sin contar burbujas. La usa la IA. */
export function risk(state, player) {
  const unseen = unseenCards(state);
  const pool = unseen.length ? unseen : state.discard;
  if (!pool.length) return 0;
  return pool.filter((card) => player.creatures.includes(card)).length / pool.length;
}

/** Cuántas cartas quedan en el mazo. También sirve con el estado público. */
export const cardsLeft = (state) => unseenCards(state).length;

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
