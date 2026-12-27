/** Portada, preparación contra la IA y entrada a una sala. */
import { RIVAL_OPTIONS, ROUND_OPTIONS } from '../../config.js';
import { LEVELS } from '../../core/bot.js';
import { CODE_LENGTH, cleanCode } from '../../net/channel.js';
import { LocalSession } from '../../session/local.js';
import { save, store } from '../../store.js';
import { app } from '../app.js';
import { profile, rules, settings } from '../dialogs.js';
import { avatar, button, h, iconButton, segmented } from '../dom.js';
import { createRoom, joinRoom } from './lobby.js';
import { showTable } from './table.js';

/** Pide el perfil la primera vez y luego continúa. */
const withName = (next) => (store.name ? next() : profile(() => { refresh(); next(); }));
let refresh = () => {};

export function showHome() {
  app.scene.rest();
  const badge = h('button.profile', { type: 'button', ariaLabel: 'Editar tu buzo', onclick: () => profile(refresh) });
  refresh = () => badge.replaceChildren(avatar(store.avatar), h('span', {}, store.name || 'Tu buzo'));
  refresh();
  app.show({
    element: h('div.screen.home', {},
      h('header.top', {}, badge, iconButton('gear', 'Ajustes', () => settings())),
      h('h1.logo', { ariaLabel: 'Hondo' }),
      h('nav', { ariaLabel: 'Menú' },
        button('Jugar vs IA', () => withName(setupSolo), { kind: 'main', icon: 'robot' }),
        button('Crear sala', () => withName(createRoom), { kind: 'coral', icon: 'people' }),
        h('div.row', {},
          button('Unirse', () => withName(() => askCode()), { icon: 'link' }),
          button('Reglas', () => rules(), { icon: 'help' }))),
      store.best > 0 && h('p.record', {}, `Récord ${store.best} · Victorias ${store.wins}`)),
  });
}

function setupSolo() {
  if (!RIVAL_OPTIONS.includes(store.rivals)) save({ rivals: 3 });
  const close = app.modal('Contra la IA', h('div.stack', {},
    segmented('Rivales', RIVAL_OPTIONS.map((n) => [n, String(n)]), store.rivals, (rivals) => save({ rivals })),
    segmented('Nivel', Object.entries(LEVELS).map(([key, { name }]) => [key, name]), store.level, (level) => save({ level })),
    segmented('Rondas', ROUND_OPTIONS.map((n) => [n, String(n)]), store.rounds, (rounds) => save({ rounds })),
    button('¡Al agua!', () => { close(); firstTime(startSolo); }, { kind: 'main', icon: 'down' })));
}

const firstTime = (next) => (store.seenRules ? next() : rules(next));

function startSolo() {
  const { name, avatar: face, rivals, level, rounds } = store;
  showTable(new LocalSession({ profile: { name, avatar: face }, rivals, level, rounds }));
}

export function askCode(code = '') {
  const input = h('input.code', {
    value: code, placeholder: 'CÓDIGO', maxLength: CODE_LENGTH + 2, autocomplete: 'off', autocapitalize: 'characters',
    spellcheck: false, ariaLabel: 'Código de la sala', enterKeyHint: 'go',
    oninput: () => { input.value = cleanCode(input.value); },
  });
  const form = h('form.stack', {
    onsubmit: (event) => {
      event.preventDefault();
      const value = cleanCode(input.value);
      if (value.length < CODE_LENGTH) return input.focus();
      close();
      joinRoom(value);
    },
  }, input, button('Entrar', () => {}, { kind: 'main', type: 'submit' }));
  const close = app.modal('Unirse a sala', form);
  input.focus();
}

/** Enlace de invitación: ?sala=CÓDIGO */
export function openInvite(code) {
  showHome();
  withName(() => joinRoom(code));
}
