import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fullDeck, multiplier } from '../src/core/cards.js';
import {
  choose, createGame, findPlayer, haul, publicState, ranking, restoreGame,
  resolveStep, risk, startRound, unseenCards, useSonar,
} from '../src/core/engine.js';
import { decide } from '../src/core/bot.js';
import { applyEvent, clearTable } from '../src/core/replay.js';
import { seededRng } from '../src/core/rng.js';

const rng = seededRng(7);
const seats = ['a', 'b', 'c'].map((id) => ({ id, name: id, avatar: 0 }));

/** Partida con manos y próximas cartas controladas. `next` está en orden de salida. */
function table(hands, next = []) {
  const state = createGame({ seats: seats.slice(0, Object.keys(hands).length), rounds: 3 }, rng);
  for (const [id, hand] of Object.entries(hands)) {
    Object.assign(findPlayer(state, id), { creatures: [], pearls: 0, bubbles: 0, status: 'diving', choice: null }, hand);
  }
  state.deck = [...next].reverse();
  state.discard = [];
  state.phase = 'choose';
  state.lastSafe = [];
  state.lastSafeStep = 0;
  return state;
}
const play = (state, moves) => {
  for (const [id, move] of Object.entries(moves)) assert.ok(choose(state, id, move));
  resolveStep(state, rng);
};
const types = (state) => state.events.map((event) => event.type);

test('el mazo tiene 67 cartas y los multiplicadores suben en 4, 6 y 8', () => {
  assert.equal(fullDeck().length, 67);
  assert.deepEqual([3, 4, 5, 6, 7, 8].map(multiplier), [1, 2, 2, 3, 3, 4]);
});

test('subir asegura la captura con perlas y multiplicador', () => {
  const state = table({ a: { creatures: [1, 2, 3, 4], pearls: 1 }, b: { creatures: [5] } }, [6]);
  play(state, { a: 'up', b: 'down' });
  assert.equal(findPlayer(state, 'a').banked, 30);
  assert.equal(findPlayer(state, 'a').status, 'safe');
});

test('repetir pierde todo; la burbuja salva una vez', () => {
  const state = table({ a: { creatures: [3], bubbles: 1 }, b: { creatures: [4] } }, [3, 4]);
  play(state, { a: 'down', b: 'down' });
  assert.equal(findPlayer(state, 'a').status, 'diving');
  assert.equal(findPlayer(state, 'a').bubbles, 0);
  assert.equal(findPlayer(state, 'b').status, 'lost');
});

test('la corriente arrastra al rival con más puntos', () => {
  const state = table({ a: { creatures: [1] }, b: { creatures: [9] }, c: { creatures: [2] } }, ['K', 9, 5]);
  play(state, { a: 'down', b: 'down', c: 'down' });
  assert.deepEqual(types(state), ['draw', 'current', 'draw', 'lost', 'draw']);
  assert.equal(findPlayer(state, 'b').status, 'lost');
});

test('el pulpo roba la mejor criatura que falta', () => {
  const state = table({ a: { creatures: [9] }, b: { creatures: [9, 7, 2] } }, ['O', 1]);
  play(state, { a: 'down', b: 'down' });
  assert.deepEqual(findPlayer(state, 'a').creatures, [9, 7]);
  assert.deepEqual(findPlayer(state, 'b').creatures, [9, 2, 1]);
});

test('ocho especies tocan fondo y suben solas con ×4', () => {
  const state = table({ a: { creatures: [1, 2, 3, 4, 5, 6, 7] }, b: { creatures: [1] } }, [8, 2]);
  play(state, { a: 'down', b: 'down' });
  assert.equal(findPlayer(state, 'a').banked, 36 * 4);
});

test('el cofre es del último en subir, solo si subió sin compañía', () => {
  const alone = table({ a: { creatures: [5] }, b: { creatures: [6] } }, [7]);
  play(alone, { a: 'up', b: 'down' });
  play(alone, { b: 'up' });
  assert.equal(findPlayer(alone, 'b').banked, 23);
  assert.equal(alone.phase, 'roundEnd');

  const together = table({ a: { creatures: [5] }, b: { creatures: [6] } });
  play(together, { a: 'up', b: 'up' });
  assert.ok(!types(together).includes('chest'));
});

test('el sonar reserva la carta y el riesgo pasa a ser exacto', () => {
  const state = table({ a: { creatures: [5] }, b: { creatures: [6] } }, [5, 1]);
  assert.ok(useSonar(state, 'a', rng));
  assert.ok(!useSonar(state, 'a', rng), 'solo una vez');
  assert.equal(risk(state, findPlayer(state, 'a')), 1);
  play(state, { a: 'up', b: 'down' });
  assert.equal(findPlayer(state, 'a').banked, 5);
});

test('rechaza decisiones inválidas', () => {
  const state = table({ a: { creatures: [5] }, b: { creatures: [6], status: 'safe' } });
  assert.ok(!choose(state, 'b', 'down'));
  assert.ok(!choose(state, 'nadie', 'down'));
  assert.ok(!choose(state, 'a', 'volar'));
});

test('1.000 partidas de IA: las cartas siempre cuadran y todas terminan', () => {
  const sorted = (cards) => cards.map(String).sort().join();
  for (let seed = 1; seed <= 1000; seed++) {
    const random = seededRng(seed);
    const bots = Array.from({ length: 2 + (seed % 5) }, (_, i) => (
      { id: `${i}`, name: `${i}`, avatar: i, bot: ['facil', 'normal', 'dificil'][i % 3] }));
    let state = createGame({ seats: bots, rounds: 3 }, random);
    for (let guard = 0; state.phase !== 'gameEnd'; guard++) {
      assert.ok(guard < 300, 'partida infinita');
      assert.equal(sorted(unseenCards(state)), sorted(state.deck));
      if (state.phase === 'roundEnd') { startRound(state, random); continue; }
      if (guard % 4 === 0) state = restoreGame(JSON.parse(JSON.stringify(publicState(state))), random);
      for (const player of state.players) {
        if (player.status !== 'diving') continue;
        let move = decide(state, player, random);
        if (move === 'sonar') {
          assert.ok(useSonar(state, player.id, random));
          move = decide(state, player, random);
        }
        choose(state, player.id, move);
      }
      resolveStep(state, random);
    }
    for (const player of state.players) {
      assert.equal(player.total, player.history.reduce((a, b) => a + b, 0));
      assert.equal(new Set(player.creatures).size, player.creatures.length);
      assert.ok(haul(player) >= 0);
    }
    assert.equal(ranking(state)[0].place, 1);
  }
});

test('la repetición animada llega siempre al mismo estado que el motor', () => {
  const view = (state) => state.players.map(({ creatures, pearls, bubbles, status, banked }) => (
    { creatures, pearls, bubbles, status, banked }));
  for (let seed = 1; seed <= 300; seed++) {
    const random = seededRng(seed);
    const bots = ['x', 'y', 'z', 'w'].map((id) => ({ id, name: id, avatar: 0, bot: 'normal' }));
    const state = createGame({ seats: bots, rounds: 3 }, random);
    const shown = structuredClone(state);
    clearTable(shown, 1);
    while (true) {
      if (shown.round !== state.round) clearTable(shown, state.round);
      for (const event of state.events) applyEvent(shown, event);
      assert.deepEqual(view(shown), view(state));
      if (state.phase === 'gameEnd') break;
      if (state.phase === 'roundEnd') { startRound(state, random); continue; }
      for (const player of state.players) {
        if (player.status === 'diving') choose(state, player.id, random() < 0.75 ? 'down' : 'up');
      }
      resolveStep(state, random);
    }
  }
});
