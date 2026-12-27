import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decide, decideTarget } from '../src/core/bot.js';
import { fullDeck, multiplier } from '../src/core/cards.js';
import {
  cardsLeft, choose, createGame, diver, findPlayer, haul, pickTarget, publicState, ranking, restoreGame, risk, startRound, turnOrder, unseenCards,
} from '../src/core/engine.js';
import { applyEvent, clearTable } from '../src/core/replay.js';
import { seededRng } from '../src/core/rng.js';

const rng = seededRng(7);
const ids = ['a', 'b', 'c'];

/** Partida nueva con el mazo controlado: `next` está en orden de salida. */
function table(next, hand = {}) {
  const state = createGame({ seats: ids.map((id) => ({ id, name: id, avatar: 0 })), rounds: 3 }, rng);
  Object.assign(findPlayer(state, 'a'), hand);
  state.deck = [...next].reverse();
  return state;
}
const down = (state, id = state.turn) => assert.ok(choose(state, id, 'down', rng));
const up = (state, id = state.turn) => assert.ok(choose(state, id, 'up', rng));
const types = (state) => state.events.map((event) => event.type);
const get = findPlayer;

test('hay tantas copias como el número, y un solo 0', () => {
  const deck = fullDeck();
  for (let value = 1; value <= 12; value++) assert.equal(deck.filter((card) => card === value).length, value);
  assert.equal(deck.filter((card) => card === 0).length, 1);
  assert.equal(deck.length, 79 + 15);
  for (const card of ['T2', 'T4', 'T6', 'T8', 'T10', 'T20']) assert.equal(deck.filter((other) => other === card).length, 1);
  for (const card of ['B', 'K', 'O']) assert.equal(deck.filter((other) => other === card).length, 3);
  assert.deepEqual([3, 4, 5, 6, 7, 8].map(multiplier), [1, 2, 2, 3, 3, 4]);
});

test('bucea uno a la vez y nadie más puede decidir', () => {
  const state = table([5, 6, 7]);
  assert.equal(state.turn, 'a');
  assert.ok(!choose(state, 'b', 'down', rng));
  assert.ok(!choose(state, 'a', 'up', rng), 'sin cartas no se puede subir');
  assert.ok(!choose(state, 'a', 'volar', rng));
  down(state); up(state);
  assert.equal(get(state, 'a').total, 5);
  assert.equal(state.turn, 'b');
  assert.deepEqual(types(state), ['safe', 'turn']);
});

test('cada ronda empieza otro jugador', () => {
  const state = table([1, 2, 3]);
  for (let i = 0; i < 3; i++) { down(state); up(state); }
  assert.equal(state.phase, 'roundEnd');
  startRound(state);
  assert.deepEqual(turnOrder(state).map((player) => player.id), ['b', 'c', 'a']);
  assert.equal(state.turn, 'b');
});

test('la bota no suma, pero cuenta como distinta', () => {
  const state = table([0], { creatures: [5, 6, 7], dives: 3 });
  down(state);
  assert.deepEqual(types(state), ['draw', 'tier']);
  up(state);
  assert.equal(get(state, 'a').banked, 36);
});

test('repetir pierde todo; la burbuja salva una vez', () => {
  const state = table([3, 3, 3], { bubbles: 1 });
  down(state); down(state);
  assert.deepEqual(types(state), ['draw', 'saved']);
  down(state);
  assert.deepEqual(types(state), ['draw', 'lost', 'turn']);
  assert.equal(get(state, 'a').total, 0);
});

test('los tesoros suman aparte sin multiplicarse; 4 especies avisan', () => {
  const state = table([1, 'T10', 2, 3, 'T20', 4]);
  for (let i = 0; i < 6; i++) down(state);
  assert.deepEqual(types(state), ['draw', 'tier']);
  up(state);
  assert.equal(get(state, 'a').banked, (1 + 2 + 3 + 4) * 2 + 10 + 20);
});

test('corriente para uno mismo: tres cartas seguidas, y se corta al perder', () => {
  const state = table(['K', 5, 6, 7]);
  down(state);
  assert.deepEqual(state.aim, { card: 'K', options: ['a', 'b', 'c'], left: 0 });
  assert.ok(!choose(state, 'a', 'down', rng), 'primero hay que elegir');
  assert.ok(!pickTarget(state, 'b', 'a', rng), 'elige quien bucea');
  assert.ok(pickTarget(state, 'a', 'a', rng));
  assert.deepEqual(types(state), ['current', 'draw', 'draw', 'draw']);
  const doomed = table(['K', 5, 6, 7], { creatures: [5] });
  down(doomed);
  pickTarget(doomed, 'a', 'a', rng);
  assert.deepEqual(types(doomed), ['current', 'draw', 'lost', 'turn']);
});

test('corriente para un rival: su próxima inmersión parte con tres cartas', () => {
  const state = table(['K', 9, 1, 2, 3]);
  down(state);
  assert.ok(pickTarget(state, 'a', 'b', rng));
  assert.equal(get(state, 'b').drag, 3);
  down(state); up(state);
  down(state);
  assert.deepEqual(types(state), ['dragged', 'draw', 'draw', 'draw']);
  assert.equal(get(state, 'b').drag, 0);
});

test('la corriente no va a quien ya tiene una ni a quien no volverá a bucear', () => {
  const state = table(['K'], {});
  state.round = state.rounds;
  get(state, 'b').drag = 3;
  get(state, 'c').status = 'safe';
  state.deck = [7, 6, 5, 'K'];
  down(state);
  assert.equal(state.aim, null);
  assert.deepEqual(get(state, 'a').creatures, [5, 6, 7]);
});

test('una corriente en medio de otra conserva las cartas pendientes', () => {
  const state = table(['K', 5, 'O', 6, 7]);
  get(state, 'b').total = 30;
  get(state, 'c').total = 4;
  down(state);
  pickTarget(state, 'a', 'a', rng);
  assert.deepEqual(state.aim, { card: 'O', options: ['b', 'c'], left: 1 });
  assert.ok(!pickTarget(state, 'a', 'a', rng), 'el pulpo no te roba a ti');
  pickTarget(state, 'a', 'c', rng);
  assert.deepEqual(types(state), ['octopus', 'draw']);
  assert.equal(get(state, 'c').total, 0);
  assert.equal(haul(get(state, 'a')), 5 + 6 + 4);
});

test('ocho especies tocan fondo y suben solas con ×4', () => {
  const state = table([8], { creatures: [1, 2, 3, 4, 5, 6, 7], dives: 7 });
  down(state);
  assert.deepEqual(types(state), ['draw', 'seabed', 'safe', 'turn']);
  assert.equal(get(state, 'a').banked, 36 * 4);
});

test('la corona es de la mejor inmersión, salvo empate', () => {
  const state = table([9, 4, 2]);
  for (let i = 0; i < 3; i++) { down(state); up(state); }
  assert.equal(get(state, 'a').total, 19);
  const tied = table([9, 9, 2]);
  for (let i = 0; i < 3; i++) { down(tied); up(tied); }
  assert.ok(!types(tied).includes('prize'));
});

test('un solo mazo: baja de una ronda a otra y se baraja solo al agotarse', () => {
  const state = table([9, 4, 2, 7, 1]);
  for (let i = 0; i < 3; i++) { down(state); up(state); }
  startRound(state);
  assert.equal(state.deck.length, 2);
  assert.deepEqual([...state.discard].sort(), [2, 4, 9]);
  down(state); down(state);
  assert.equal(state.deck.length, 0);
  assert.ok(!types(state).includes('shuffle'));
  down(state);
  assert.deepEqual(state.events[0], { type: 'shuffle', id: 'b', left: 3 });
  assert.equal(state.deck.length, 2, 'las cartas en mano no vuelven al mazo');
});

test('si todas las cartas están en mano, el buzo sube a salvo', () => {
  const state = table([]);
  state.discard = [];
  down(state);
  assert.deepEqual(types(state), ['safe', 'turn']);
});

test('al perder queda registrado cuántas iguales había', () => {
  const state = table([3, 9, 3, 12], { creatures: [3], dives: 1 });
  down(state);
  const lost = state.events.find((event) => event.type === 'lost');
  assert.deepEqual([lost.copies, lost.of], [2, 4]);
});

test('una corriente que se rebaraja a sí misma no se encadena sin fin', () => {
  const state = table(['K']);
  state.discard = [];
  state.round = state.rounds;
  for (const id of ['b', 'c']) get(state, id).status = 'safe';
  down(state);
  assert.ok(state.events.length < 40);
});

test('el azar es parejo: cada carta sale según sus copias, para cualquier asiento', () => {
  const seen = { a: {}, b: {} };
  const games = 30_000;
  const random = seededRng(2026);
  for (let i = 0; i < games; i++) {
    const state = createGame({ seats: ids.map((id) => ({ id, name: id, avatar: 0 })), rounds: 3 }, random);
    for (const id of ['a', 'b']) {
      assert.ok(choose(state, id, 'down', random));
      const { card } = state.events.find((event) => event.type === 'draw');
      seen[id][card] = (seen[id][card] ?? 0) + 1;
      if (state.aim) pickTarget(state, id, state.aim.options.at(-1), random);
      if (state.turn === id) choose(state, id, 'up', random);
    }
  }
  for (const id of ['a', 'b']) {
    for (let value = 1; value <= 12; value++) {
      assert.ok(Math.abs(seen[id][value] / games - value / 94) < 0.01, `${id} · ${value}`);
    }
  }
});

/** Juega una partida completa de IA. `each` recibe el estado tras cada decisión. */
function simulate(seed, each = () => {}) {
  const random = seededRng(seed);
  const seats = Array.from({ length: 2 + (seed % 9) }, (_, i) => (
    { id: `${i}`, name: `${i}`, avatar: i, bot: ['facil', 'normal', 'dificil'][i % 3] }));
  let state = createGame({ seats, rounds: 3 }, random);
  each(state);
  for (let guard = 0; state.phase !== 'gameEnd'; guard++) {
    assert.ok(guard < 1200, 'partida infinita');
    if (state.phase === 'roundEnd') { startRound(state); each(state); continue; }
    if (guard % 5 === 0) state = restoreGame(JSON.parse(JSON.stringify(publicState(state))), random);
    const player = diver(state);
    assert.ok(state.aim ? pickTarget(state, player.id, decideTarget(state, player, random), random)
      : choose(state, player.id, decide(state, player, random), random));
    each(state);
  }
  return state;
}

test('1.000 partidas de IA: las cartas siempre cuadran y todas terminan', () => {
  const sorted = (cards) => cards.map(String).sort().join();
  for (let seed = 1; seed <= 1000; seed++) {
    const end = simulate(seed, (state) => {
      assert.equal(sorted(unseenCards(state)), sorted(state.deck));
      const draws = state.events.filter((event) => event.type === 'draw');
      if (draws.length) assert.equal(draws.at(-1).left, cardsLeft(state));
      for (const player of state.players) {
        assert.equal(new Set(player.creatures).size, player.creatures.length);
        assert.ok(player.total >= 0);
      }
    });
    assert.equal(ranking(end)[0].place, 1);
  }
});

test('la repetición animada llega siempre al mismo estado que el motor', () => {
  const view = (state) => state.players.map(({ creatures, treasures, drag, bubbles, stolen, dives, status, banked, total }) => (
    { creatures, treasures, drag, bubbles, stolen, dives, status, banked, total }));
  for (let seed = 1; seed <= 300; seed++) {
    let shown = null;
    simulate(seed, (state) => {
      if (!shown) { shown = structuredClone(state); clearTable(shown, 1); }
      if (shown.round !== state.round) clearTable(shown, state.round);
      for (const event of state.events) applyEvent(shown, event);
      assert.deepEqual(view(shown), view(state));
    });
  }
});
