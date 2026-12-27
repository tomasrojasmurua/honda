/** Resumen entre inmersiones y podio final. */
import { play } from '../../audio/synth.js';
import { ranking } from '../../core/engine.js';
import { save, store } from '../../store.js';
import { app } from '../app.js';
import { avatar, button, fill, h, icon } from '../dom.js';
import { showHome } from './home.js';
import { leaveRoom, showLobby } from './lobby.js';
import { showTable } from './table.js';

const scoreRow = (meId) => ({ player, place }) => h(`li${player.id === meId ? '.me' : ''}`, {},
  h('b', {}, place), avatar(player.avatar), h('span', {}, player.name),
  h(`em${player.status === 'lost' ? '.bad' : ''}`, {}, `+${player.history.at(-1)}`), h('strong', {}, player.total));

/** Devuelve la función de cierre, con `update` para refrescar quién está listo. */
export function roundSummary(session, game) {
  let sent = false;
  const footer = h('div.stack');
  const next = () => { sent = true; session.act({ type: 'next', tick: game.tick }); update(); };
  function update() {
    footer.replaceChildren(sent
      ? h('p.status', {}, 'Esperando a los demás…')
      : button('Siguiente ronda', next, { kind: 'main', icon: 'down' }));
  }
  update();
  const close = app.modal(`Ronda ${game.round}/${game.rounds}`, h('div.stack', {},
    h('ol.scores', {}, ...ranking(game).map(scoreRow(session.meId))), footer), { dismissible: false });
  return Object.assign(close, { update });
}

export function showResults(session, game) {
  const table = ranking(game);
  const mine = table.find(({ player }) => player.id === session.meId);
  const winners = table.filter(({ place }) => place === 1);
  const won = mine.place === 1;
  const record = mine.player.total > store.best;
  save({ best: Math.max(store.best, mine.player.total), wins: store.wins + (won ? 1 : 0) });
  play(won ? 'win' : 'safe');
  if (won) setTimeout(() => app.fx.sparks(98, 90, 120, undefined, 320), 250);

  const podium = [table[1], table[0], table[2]].filter(Boolean).map(({ player, place }) =>
    h(`div.step.p${place}`, {}, place === 1 && icon('crown'), avatar(player.avatar), h('span', {}, player.name), h('b', {}, player.total)));
  const exit = () => { if (session.online) leaveRoom(session); else { session.leave(); showHome(); } };
  const footer = h('div.stack');

  const paint = () => fill(footer,
    session.isHost
      ? button('Revancha', () => session.rematch(), { kind: 'main', icon: 'play' })
      : h('p.status', {}, 'El anfitrión puede pedir revancha'),
    h('div.row', {},
      session.online && session.isHost && button('Sala', () => session.backToLobby(), { icon: 'people' }),
      button('Menú', exit, { icon: 'back' })));
  const onchange = () => {
    const current = session.view.game;
    if (!current) return showLobby(session);
    if (current.phase !== 'gameEnd') return showTable(session);
    paint();
  };
  paint();

  app.scene.rest();
  session.addEventListener('change', onchange);
  app.show({
    element: h('div.screen.results', {},
      h('h2.panel', {}, won ? '¡Ganaste!' : winners.length > 1 ? '¡Empate!' : `Gana ${winners[0].player.name}`),
      record && h('p.newrecord', {}, `¡Récord! ${mine.player.total}`),
      h('div.podium', {}, ...podium),
      h('section.panel.stack', {}, table.length > 3 && h('ol.scores', {}, ...table.slice(3).map(scoreRow(session.meId))), footer)),
    onback: exit,
    onclose: () => session.removeEventListener('change', onchange),
  });
}
