/**
 * Cartas y constantes de reglas. Único lugar que hay que tocar para rebalancear.
 *
 * Una carta es un número 0–12 (criatura, su valor) o una letra (especial).
 * @typedef {number | 'P' | 'B' | 'K' | 'O'} Card
 */

export const HIGHEST = 12;
export const PEARL = 'P';
export const BUBBLE = 'B';
export const CURRENT = 'K';
export const OCTOPUS = 'O';

/** Hay tantas copias como el número: doce 12, once 11… un solo 1, y un único 0. Lo valioso es lo que más se repite. */
export const creatureCopies = (value) => Math.max(1, value);

export const SPECIAL_COPIES = Object.freeze({ [PEARL]: 6, [BUBBLE]: 3, [CURRENT]: 3, [OCTOPUS]: 3 });

export const PEARL_POINTS = 5;
/** Premio a la mejor inmersión de la ronda. */
export const CHEST_POINTS = 10;
/** Lo que el pulpo le quita al líder. */
export const OCTOPUS_POINTS = 10;
/** Cartas seguidas que obliga a sacar la corriente. */
export const CURRENT_CARDS = 2;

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
  P: { name: 'Perla', text: `+${PEARL_POINTS} puntos` },
  B: { name: 'Burbuja', text: 'Perdona una repetida' },
  K: { name: 'Corriente', text: `Te arrastra: ${CURRENT_CARDS} cartas seguidas` },
  O: { name: 'Pulpo', text: `Roba ${OCTOPUS_POINTS} puntos al líder` },
});

/** @param {Card} card */
export const isCreature = (card) => typeof card === 'number';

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
