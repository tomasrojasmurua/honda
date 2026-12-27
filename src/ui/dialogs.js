/** Ventanas compartidas: reglas, ajustes, perfil y confirmación. */
import { AVATARS, NAME_MAX } from '../config.js';
import { CARD_INFO, CHEST_POINTS, PEARL_POINTS } from '../core/cards.js';
import { play, updateMusic } from '../audio/synth.js';
import { save, store } from '../store.js';
import { app } from './app.js';
import { avatar, button, fill, h, icon, miniCard } from './dom.js';

const RULES = [
  { title: 'Baja', art: () => [miniCard(3), miniCard(7), miniCard(9)],
    text: 'Cada carta es una criatura. Suma su número.' },
  { title: 'No repitas', art: () => [miniCard(7), miniCard(5), h('div.wrong', {}, miniCard(7))],
    text: 'Si sale una que ya tienes, pierdes la captura.' },
  { title: 'Sube a tiempo', art: () => [4, 6, 8].map((from, i) => h('div.tier', {}, h('b', {}, `×${i + 2}`), `${from} distintas`)),
    text: 'Subir guarda tus puntos. Más especies, más multiplican.' },
  { title: 'Especiales', art: () => h('ul.specials', {}, ...['P', 'B', 'K', 'O'].map((card) =>
    h('li', {}, miniCard(card), h('span', {}, h('b', {}, CARD_INFO[card].name), { P: `+${PEARL_POINTS} puntos`, B: 'Perdona una repetida', K: 'El rival líder saca otra', O: 'Roba una criatura' }[card])))),
    text: '' },
  { title: 'Dos secretos', art: () => h('ul.specials', {},
    h('li', {}, h('div.chest.open'), h('span', {}, h('b', {}, `Cofre +${CHEST_POINTS}`), 'Para el último en subir, si sube solo')),
    h('li', {}, h('div.badge', {}, icon('sonar')), h('span', {}, h('b', {}, 'Sonar'), 'Mira tu próxima carta. Una vez por partida'))),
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
  ['music', 'Música', 'music'], ['sound', 'Sonido', 'sound'], ['buzz', 'Vibración', 'buzz'], ['risk', 'Ver riesgo', 'help'],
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
