/** Utilidades mínimas de interfaz. Todo texto entra como texto, nunca como HTML. */
import { CARD_INFO, fullDeck } from '../core/cards.js';
import { play, unlock } from '../audio/synth.js';
import { ICONS } from './icons.js';

/** h('button.btn', { onclick }, 'Hola') → elemento. */
export function h(selector, props = {}, ...children) {
  const [tag, ...classes] = selector.split('.');
  const element = document.createElement(tag || 'div');
  if (classes.length) element.className = classes.join(' ');
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key === 'style') for (const [name, v] of Object.entries(value)) element.style.setProperty(name, v);
    else if (key.startsWith('on')) element[key] = value;
    else if (key in element && key !== 'list') element[key] = value;
    else element.setAttribute(key, value === true ? '' : value);
  }
  return fill(element, ...children);
}

/** Reemplaza el contenido; los hijos condicionales (`x && h(...)`) falsos se omiten. */
export function fill(element, ...children) {
  element.replaceChildren(...children.flat().filter((child) => child || child === 0));
  return element;
}

export const icon = (name) => h('i.icon', { ariaHidden: 'true' }, ICONS[name]);

/** Botón con sonido. kind: main | coral | plain | ghost */
export function button(label, onclick, { kind = 'plain', icon: name, note, ...props } = {}) {
  return h(`button.btn.${kind}`, {
    type: 'button',
    onclick: (event) => { unlock(); play('tap'); onclick(event); },
    ...props,
  }, name && icon(name), label && h('span', {}, label, note && h('small', {}, note)));
}

export const iconButton = (name, label, onclick, props = {}) =>
  button('', onclick, { kind: 'square', icon: name, ariaLabel: label, title: label, ...props });

export const avatar = (index, className = '') =>
  h(`div.avatar${className && `.${className}`}`, { style: { '--i': index } });

const DECK_SIZE = fullDeck().length;
const ORDER = Object.keys(CARD_INFO);
/** Fila de la carta en las hojas de sprites. */
export const cardIndex = (card) => ORDER.indexOf(String(card));
const cardStyle = (card) => ({ style: { '--i': cardIndex(card) } });
export const cardName = (card) => CARD_INFO[card].name;
export const bigCard = (card) => h('div.card', { ...cardStyle(card), role: 'img', ariaLabel: cardName(card) });
/** Solo la figura, sin carta: calza justo encima de `bigCard`. */
export const heroOf = (card) => h('div.hero', { ...cardStyle(card), ariaHidden: 'true' });
export const miniCard = (card) => h('div.mini', { ...cardStyle(card), role: 'img', ariaLabel: cardName(card) });

/** El mazo: su grosor muestra cuántas cartas quedan. */
export const deckPile = (left, full = DECK_SIZE) => h('div.pile', { style: { '--i': Math.ceil((left / full) * 10) } });

/** Selector de una opción. options: [valor, etiqueta][] */
export function segmented(label, options, value, onpick) {
  const group = h('div.segmented', { role: 'radiogroup', ariaLabel: label });
  const paint = (current) => group.replaceChildren(...options.map(([option, text]) => button(text, () => {
    paint(option);
    onpick(option);
  }, { kind: option === current ? 'on' : 'off', role: 'radio', ariaChecked: String(option === current) })));
  paint(value);
  return h('div.field', {}, h('span.label', {}, label), group);
}

export const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Reinicia una animación CSS por clase. */
export function pulse(element, className) {
  element.classList.remove(className);
  void element.offsetWidth;
  element.classList.add(className);
}

const rolls = new WeakMap();

/** Cuenta de un número a otro, como una caja registradora. */
export function rollNumber(element, to, ms, onstep) {
  const from = Number(element.textContent) || 0;
  const start = performance.now();
  const turn = Symbol('cuenta'); // una cuenta nueva reemplaza a la anterior
  rolls.set(element, turn);
  if (ms <= 0) { element.textContent = to; return; }
  let last = from;
  const step = (now) => {
    if (!element.isConnected || rolls.get(element) !== turn) return;
    const t = Math.min(1, (now - start) / Math.max(1, ms));
    const value = Math.round(from + (to - from) * (1 - (1 - t) ** 2));
    if (value !== last) { element.textContent = last = value; onstep?.(); }
    if (t < 1) requestAnimationFrame(step); else element.textContent = to;
  };
  requestAnimationFrame(step);
}
