import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Backlog } from '../src/core/backlog.js';
import { cleanCode, makeCode, roomSecrets, seal, unseal } from '../src/net/channel.js';
import { packet, splitPackets } from '../src/net/mqtt.js';
import { Referee } from '../src/session/referee.js';

test('los paquetes MQTT sobreviven a cortes en cualquier byte', () => {
  const big = new Uint8Array(300).fill(7);
  const stream = new Uint8Array([...packet(0x30, big), ...packet(0xd0)]);
  for (let cut = 0; cut <= stream.length; cut++) {
    const first = splitPackets(stream.slice(0, cut));
    const second = splitPackets(new Uint8Array([...first.rest, ...stream.slice(cut)]));
    const all = [...first.packets, ...second.packets];
    assert.deepEqual(all.map((item) => item.body.length), [300, 0]);
  }
});

test('solo quien tiene el código puede leer la sala', async () => {
  const mine = await roomSecrets('ABCDE');
  const other = await roomSecrets('ABCDF');
  const sealed = await seal(mine.key, JSON.stringify({ hola: 'ñandú' }));
  assert.deepEqual(await unseal(mine.key, sealed), { hola: 'ñandú' });
  await assert.rejects(unseal(other.key, sealed));
  assert.notEqual(mine.topic, other.topic);
});

test('los códigos son legibles y se limpian al escribirlos', () => {
  for (let i = 0; i < 200; i++) assert.match(makeCode(), /^[2-9A-HJ-NP-Z]{5}$/);
  assert.equal(cleanCode(' ab-c 2 z9 '), 'ABC2Z');
});

/** Adelanta el reloj simulado hasta que se cumpla `done`. */
function until(mock, done, max = 600_000) {
  for (let time = 0; time < max && !done(); time += 100) mock.timers.tick(100);
  assert.ok(done(), 'no terminó a tiempo');
}
const seats = [{ id: 'a', name: 'Ana', avatar: 0 }, { id: 'b', name: 'Beto', avatar: 1 }];

test('una partida solo de IA termina sola; la pausa la congela', (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'Date'] });
  const bots = seats.map((seat) => ({ ...seat, bot: 'normal' }));
  const referee = new Referee({ seats: bots, rounds: 3, limit: 10, onChange() {} });
  referee.start();
  referee.pause('a');
  const { tick } = referee.game;
  t.mock.timers.tick(60_000);
  assert.equal(referee.game.tick, tick);
  referee.resume();
  until(t.mock, () => referee.game.phase === 'gameEnd');
  referee.stop();
});

test('si alguien no responde, el reloj baja una vez y luego lo hace subir; si se va, juega la IA', (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'Date'] });
  const referee = new Referee({ seats, rounds: 3, limit: 10, onChange() {} });
  referee.start();
  until(t.mock, () => referee.game.turn === 'b', 60_000);
  assert.ok(referee.game.players[0].dives >= 1);
  until(t.mock, () => referee.game.phase === 'roundEnd', 60_000);
  referee.setAway(['a', 'b']);
  until(t.mock, () => referee.game.phase === 'gameEnd');
  referee.stop();
});

test('una decisión ajena, repetida o atrasada se ignora', (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'Date'] });
  const referee = new Referee({ seats, rounds: 3, limit: 0, onChange() {} });
  referee.start();
  const { tick } = referee.game;
  const dive = (id, at) => referee.act(id, { type: 'choose', choice: 'down', tick: at });
  assert.ok(!dive('b', tick));
  assert.ok(!dive('a', tick - 1));
  assert.ok(dive('a', tick));
  assert.ok(!dive('a', tick));
  referee.stop();
});

test('saltar acelera solo el turno de la IA', (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'Date'] });
  const referee = new Referee({ seats: [{ ...seats[0], bot: 'normal' }, seats[1]], rounds: 3, limit: 0, onChange() {} });
  referee.start();
  referee.skip();
  until(t.mock, () => referee.game.turn === 'b', 12_000);
  assert.equal(referee.skipping, false);
  referee.skip();
  assert.equal(referee.skipping, false);
  referee.stop();
});

test('un estado repetido en plena animación no se muestra dos veces', () => {
  const backlog = new Backlog(4);
  assert.equal(backlog.offer({ tick: 5 }), 'new');
  assert.equal(backlog.next().tick, 5); // empieza a animarse
  assert.equal(backlog.offer({ tick: 5 }), 'same'); // el anfitrión repite
  assert.equal(backlog.size, 0);
  assert.equal(backlog.offer({ tick: 6 }), 'new');
  assert.equal(backlog.offer({ tick: 6 }), 'same');
  assert.equal(backlog.offer({ tick: 1 }), 'restart');
  assert.deepEqual([backlog.next().tick, backlog.next()], [1, undefined]);
});
