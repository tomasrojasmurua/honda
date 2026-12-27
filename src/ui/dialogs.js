/** Ventanas compartidas: reglas, ajustes, perfil y confirmación. */
import { AVATARS, NAME_MAX } from '../config.js';
import { CARD_INFO, PRIZE_POINTS } from '../core/cards.js';
import { play, updateMusic } from '../audio/synth.js';
import { save, store } from '../store.js';
import { app } from './app.js';
import { avatar, button, deckPile, fill, h, icon, miniCard } from './dom.js';

const RULES = [
  { title: 'Baja', art: () => [miniCard(3), miniCard(7), miniCard(12)],
    text: 'Es tu turno: saca cartas y suma sus números. Los demás miran.' },
  { title: 'No repitas', art: () => [miniCard(7), miniCard(12), h('div.wrong', {}, miniCard(12))],
    text: 'Si sale una que ya tienes, lo pierdes todo.' },
  { title: 'Lo caro se repite', art: () => [[1, 1], [6, 6], [12, 12]].map(([card, copies]) =>
    h('div.copies', {}, miniCard(card), h('b', {}, `×${copies}`))),
    text: 'Hay un solo 1, seis 6 y doce 12. El 0 es único.' },
  { title: 'Sube a tiempo', art: () => [4, 6, 8].map((from, i) => h('div.tier', {}, h('b', {}, `×${i + 2}`), `${from} distintas`)),
    text: 'Subir asegura tus puntos. Más especies, más multiplican.' },
  { title: 'Tesoros', art: () => h('div.cards', {}, ...['T2', 'T4', 'T6', 'T8', 'T10', 'T20'].map(miniCard)),
    text: 'Suman aparte, sin multiplicarse. El Ídolo es el mejor.' },
  { title: 'Acciones', art: () => h('ul.specials', {}, ...['B', 'K', 'O'].map((card) =>
    h('li', {}, miniCard(card), h('span', {}, h('b', {}, CARD_INFO[card].name), CARD_INFO[card].text)))),
    text: '' },
  { title: 'Corona y mazo', art: () => h('ul.specials', {},
    h('li', {}, h('div.crown'), h('span', {}, h('b', {}, `Corona +${PRIZE_POINTS}`), 'Para la mejor inmersión de la ronda')),
    h('li', {}, deckPile(60), h('span', {}, h('b', {}, 'Un solo mazo'), 'Las cartas que salen no vuelven hasta que se acaba'))),
    text: '' },
];

export function rules(onclose) {
  save({ seenRules: true });
  let page = 0;
  const body = h('div.rules');
  const close = app.modal('Cómo se juega', body, { onclose });
  const paint = () => {
    const { title, art, text } = RULES[page];
    const last = page === RULES.length - 1;
    fill(body,
      h('h3', {}, title), h('div.art', {}, art()), text && h('p', {}, text),
      h('div.dots', { ariaLabel: `${page + 1} de ${RULES.length}` }, ...RULES.map((_, i) => h(i === page ? 'i.on' : 'i'))),
      h('div.row', {},
        button('Atrás', () => { page -= 1; paint(); }, { disabled: page === 0 }),
        button(last ? '¡Listo!' : 'Sigue', () => { if (last) return close(); page += 1; paint(); }, { kind: 'main' })),
    );
  };
  paint();
}

const SWITCHES = [
  ['music', 'Música', 'music'], ['sound', 'Sonido', 'sound'], ['buzz', 'Vibración', 'buzz'],
];

export function settings(onchange) {
  app.modal('Ajustes', h('div.stack', {}, ...SWITCHES.map(([key, label, name]) => {
    const toggle = button(label, () => {
      save({ [key]: !store[key] });
      toggle.setAttribute('aria-checked', store[key]);
      if (key === 'music') updateMusic();
      if (key === 'sound') play('safe');
      onchange?.();
    }, { kind: 'switch', icon: name, role: 'switch', ariaChecked: String(store[key]) });
    toggle.append(h('i.knob'));
    return toggle;
  })));
}

/** Nombre y buzo. `ondone` solo se llama si quedó un nombre válido. */
export function profile(ondone) {
  let choice = store.avatar;
  const name = h('input', { value: store.name, maxLength: NAME_MAX, placeholder: 'Tu nombre', autocomplete: 'nickname', ariaLabel: 'Tu nombre', enterKeyHint: 'done' });
  const crew = h('div.crew', { role: 'radiogroup', ariaLabel: 'Buzo' });
  const paint = () => crew.replaceChildren(...Array.from({ length: AVATARS }, (_, i) => h(`button.pick${i === choice ? '.on' : ''}`, {
    type: 'button', role: 'radio', ariaChecked: String(i === choice), ariaLabel: `Buzo ${i + 1}`,
    onclick: () => { choice = i; play('tap'); paint(); },
  }, avatar(i))));
  paint();
  const form = h('form.stack', {
    onsubmit: (event) => {
      event.preventDefault();
      const value = name.value.trim();
      if (!value) return name.focus();
      save({ name: value, avatar: choice });
      close();
      ondone?.();
    },
  }, crew, name, button('Listo', () => {}, { kind: 'main', type: 'submit' }));
  const close = app.modal('Tu buzo', form);
}

export function confirm(title, text, yes, onyes) {
  const close = app.modal(title, h('div.stack', {}, text && h('p', {}, text), h('div.row', {},
    button('No', () => close()),
    button(yes, () => { close(); onyes(); }, { kind: 'coral' }))));
}
