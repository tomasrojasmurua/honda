/**
 * Cartas y constantes de reglas. Único lugar que hay que tocar para rebalancear.
 *
 * Una carta es un número 0–12 (criatura, su valor) o una letra (especial).
 * @typedef {number | 'T2' | 'T4' | 'T6' | 'T8' | 'T10' | 'T20' | 'B' | 'K' | 'O'} Card
 */

export const HIGHEST = 12;
export const BUBBLE = 'B';
export const CURRENT = 'K';
export const OCTOPUS = 'O';

/** Hay tantas copias como el número: doce 12, once 11… un solo 1, y un único 0. Lo valioso es lo que más se repite. */
export const creatureCopies = (value) => Math.max(1, value);

/** Tesoros: suman aparte, sin multiplicarse. */
export const TREASURE_POINTS = Object.freeze({ T2: 2, T4: 4, T6: 6, T8: 8, T10: 10, T20: 20 });

export const SPECIAL_COPIES = Object.freeze({
  T2: 1, T4: 1, T6: 1, T8: 1, T10: 1, T20: 1, [BUBBLE]: 3, [CURRENT]: 3, [OCTOPUS]: 3,
});

/** Premio a la mejor inmersión de la ronda. */
export const PRIZE_POINTS = 10;
/** Lo que el pulpo le quita a su víctima. */
export const OCTOPUS_POINTS = 10;
/** Cartas seguidas que obliga a sacar la corriente. */
export const CURRENT_CARDS = 3;

/** Especies distintas con las que se toca fondo y se sube automáticamente. */
export const SEABED = 8;

/** Multiplicador por cantidad de especies, de mayor a menor. */
export const TIERS = Object.freeze([
  { from: 8, mult: 4 },
  { from: 6, mult: 3 },
  { from: 4, mult: 2 },
  { from: 0, mult: 1 },
]);

/** @type {Readonly<Record<string, {name: string, text: string}>>} */
export const CARD_INFO = Object.freeze({
  0: { name: 'Bota', text: '0 puntos, pero cuenta como distinta' },
  1: { name: 'Estrella', text: '1 punto' },
  2: { name: 'Cangrejo', text: '2 puntos' },
  3: { name: 'Pez globo', text: '3 puntos' },
  4: { name: 'Caballito', text: '4 puntos' },
  5: { name: 'Tortuga', text: '5 puntos' },
  6: { name: 'Medusa', text: '6 puntos' },
  7: { name: 'Manta', text: '7 puntos' },
  8: { name: 'Morena', text: '8 puntos' },
  9: { name: 'Tiburón', text: '9 puntos' },
  10: { name: 'Pez farol', text: '10 puntos' },
  11: { name: 'Calamar', text: '11 puntos' },
  12: { name: 'Cachalote', text: '12 puntos' },
  T2: { name: 'Doblón', text: '+2 puntos' },
  T4: { name: 'Ánfora', text: '+4 puntos' },
  T6: { name: 'Brújula', text: '+6 puntos' },
  T8: { name: 'Máscara', text: '+8 puntos' },
  T10: { name: 'Cofre', text: '+10 puntos' },
  T20: { name: 'Ídolo', text: '+20 puntos' },
  B: { name: 'Burbuja', text: 'Perdona una repetida' },
  K: { name: 'Corriente', text: `${CURRENT_CARDS} cartas seguidas: para ti o un rival` },
  O: { name: 'Pulpo', text: `Roba ${OCTOPUS_POINTS} puntos a quien elijas` },
});

/** @param {Card} card */
export const isCreature = (card) => typeof card === 'number';
/** @param {Card} card */
export const isTreasure = (card) => card in TREASURE_POINTS;

/** Mazo completo, sin barajar. @returns {Card[]} */
export function fullDeck() {
  const deck = [];
  for (let value = 0; value <= HIGHEST; value++) {
    for (let i = 0; i < creatureCopies(value); i++) deck.push(value);
  }
  for (const [card, copies] of Object.entries(SPECIAL_COPIES)) {
    for (let i = 0; i < copies; i++) deck.push(card);
  }
  return deck;
}

/** @param {number} species */
export const multiplier = (species) => TIERS.find((tier) => species >= tier.from).mult;
