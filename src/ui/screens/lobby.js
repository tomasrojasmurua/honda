/** Sala de espera: código, invitación por WhatsApp, jugadores y opciones. */
import { LIMIT_OPTIONS, ROUND_OPTIONS } from '../../config.js';
import { MAX_PLAYERS, findPlayer } from '../../core/engine.js';
import { OnlineSession } from '../../session/online.js';
import { playerId, store } from '../../store.js';
import { app } from '../app.js';
import { confirm, rules } from '../dialogs.js';
import { avatar, button, fill, h, icon, iconButton, segmented } from '../dom.js';
import { showHome } from './home.js';
import { showTable } from './table.js';

export const REJECTED = {
  kick: 'El anfitrión te sacó',
  full: 'La sala está llena',
  version: 'Versiones distintas: recarguen todos la página',
};
const SEARCH_TIME = 10_000;
const profileOf = () => ({ name: store.name, avatar: store.avatar });

const inviteLink = (code) => {
  const url = new URL(location.href);
  url.hash = '';
  url.searchParams.set('sala', code);
  return url.href;
};
const setAddress = (code) => {
  const url = new URL(location.href);
  if (code) url.searchParams.set('sala', code); else url.searchParams.delete('sala');
  try { history.replaceState(history.state, '', url); } catch { /* vista incrustada */ }
};

export const createRoom = () => open(async (id) => OnlineSession.create(id, profileOf()));
export const joinRoom = (code) => open(async (id) => OnlineSession.join(code, id, profileOf()));

async function open(connect) {
  try {
    const session = await connect(await playerId());
    setAddress(session.code);
    showLobby(session);
  } catch (error) {
    console.error(error);
    app.toast('El modo online necesita https');
  }
}

export function leaveRoom(session) {
  session.leave();
  setAddress(null);
  showHome();
}

export function showLobby(session) {
  const element = h('div.screen.lobby');
  let searching = true;
  const giveUp = setTimeout(() => { searching = false; if (!isListed()) paint(); }, SEARCH_TIME);

  const isListed = () => !!session.me;
  const exit = () => confirm('¿Salir de la sala?', '', 'Salir', () => leaveRoom(session));
  const onchange = () => {
    const { room } = session;
    const seated = room?.game && findPlayer(room.game, session.meId);
    if (room?.stage === 'game' && seated) return showTable(session);
    paint();
  };
  const onrejected = ({ detail }) => {
    leaveRoom(session);
    app.toast(REJECTED[detail] ?? REJECTED.full);
  };
  session.addEventListener('change', onchange);
  session.addEventListener('rejected', onrejected);

  function paint() {
    fill(element,
      h('header.top', {}, iconButton('back', 'Salir', exit), h('h2', {}, 'Sala'), iconButton('help', 'Reglas', () => rules())),
      isListed() ? roomView() : searchView(),
    );
  }

  function searchView() {
    return h('section.panel.stack.center', {},
      h('div.code', {}, session.code),
      h('p', {}, !session.connected ? (searching ? 'Conectando…' : 'Sin conexión. Revisa tu internet.') : searching ? 'Buscando la sala…' : 'No hay respuesta. ¿Está bien el código? Seguimos intentando.'),
      button('Volver', () => leaveRoom(session)));
  }

  function roomView() {
    const { members, settings, stage, host } = session.room;
    const hostName = members.find((member) => member.id === host)?.name ?? 'el anfitrión';
    const message = `¡Baja conmigo en HONDO! Sala ${session.code}: ${inviteLink(session.code)}`;
    return h('div.stack', {},
      h('section.panel.stack.invite', {},
        h('div.code', { ariaLabel: `Código ${[...session.code].join(' ')}` }, session.code),
        h('div.row', {},
          h('a.btn.whatsapp', { href: `https://wa.me/?text=${encodeURIComponent(message)}`, target: '_blank', rel: 'noopener' }, icon('chat'), h('span', {}, 'WhatsApp')),
          iconButton('copy', 'Copiar invitación', () => copy(message)))),
      h('section.panel.stack', {},
        h('ul.members', {}, ...members.map((member) => memberRow(member, host)),
          session.isHost && members.length < MAX_PLAYERS && h('li.add', {}, button('Sumar IA', () => session.addBot(store.level), { icon: 'plus', kind: 'ghost' })))),
      session.isHost && h('section.panel.stack', {},
        segmented('Rondas', ROUND_OPTIONS.map((n) => [n, String(n)]), settings.rounds, (rounds) => session.configure({ rounds })),
        segmented('Segundos por turno', LIMIT_OPTIONS.map((n) => [n, String(n)]), settings.limit, (limit) => session.configure({ limit }))),
      !session.connected ? h('p.status', {}, icon('wifi'), ' Reconectando…')
        : session.isHost ? button(session.canStart ? '¡Al agua!' : 'Falta un jugador', () => session.startGame(), { kind: 'main', icon: 'down', disabled: !session.canStart })
          : h('p.status', {}, stage === 'game' ? 'Partida en curso. Entras en la próxima.' : `Esperando a que ${hostName} empiece…`));
  }

  function memberRow(member, host) {
    const { id, name, avatar: face, bot, online } = member;
    return h(`li${online ? '' : '.away'}`, {}, avatar(face), h('span', {}, name),
      id === host && icon('crown'), bot && icon('robot'), !online && icon('wifi'),
      session.isHost && id !== host && iconButton('close', `Quitar a ${name}`, () => session.kick(id)));
  }

  app.scene.rest();
  paint();
  app.keepAwake(true);
  app.show({
    element,
    onback: exit,
    onclose: () => {
      app.keepAwake(false);
      clearTimeout(giveUp);
      session.removeEventListener('change', onchange);
      session.removeEventListener('rejected', onrejected);
    },
  });
}

async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
    app.toast('Invitación copiada');
  } catch {
    app.toast('No se pudo copiar');
  }
}
