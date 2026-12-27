/** Simula partidas de IA para vigilar el balance: `npm run balance`. */
import { choose, createGame, diver, ranking, startRound, useSonar } from '../src/core/engine.js';
import { decide } from '../src/core/bot.js';
import { seededRng } from '../src/core/rng.js';

const GAMES = 3000;

function play(levels, seed) {
  const rng = seededRng(seed);
  const seats = levels.map((bot, i) => ({ id: `${i}`, name: bot, avatar: 0, bot }));
  const state = createGame({ seats, rounds: 5 }, rng);
  const count = { draw: 0, lost: 0, seabed: 0, tier: 0 };
  while (state.phase !== 'gameEnd') {
    if (state.phase === 'roundEnd') { startRound(state, rng); continue; }
    const player = diver(state);
    let move = decide(state, player, rng);
    if (move === 'sonar') { useSonar(state, player.id, rng); move = decide(state, player, rng); }
    choose(state, player.id, move, rng);
    for (const event of state.events) if (event.type in count) count[event.type] += 1;
  }
  return { state, count };
}

for (const table of [
  ['dificil', 'normal'], ['dificil', 'facil'], ['normal', 'facil'],
  ['dificil', 'normal', 'normal', 'facil'], Array(6).fill('normal'),
]) {
  const wins = Array(table.length).fill(0);
  const sum = { draw: 0, lost: 0, seabed: 0, tier: 0 };
  const hauls = [];
  let top = 0;
  for (let seed = 1; seed <= GAMES; seed++) {
    const { state, count } = play(table, seed);
    const first = ranking(state).filter((entry) => entry.place === 1);
    for (const { player } of first) wins[+player.id] += 1 / first.length;
    for (const key in sum) sum[key] += count[key];
    for (const player of state.players) hauls.push(...player.history);
    top += first[0].player.total;
  }
  hauls.sort((a, b) => a - b);
  const share = (value) => `${(value / hauls.length * 100).toFixed(1)}%`;
  console.log(table.join(' · '));
  console.log('  victorias %', wins.map((w) => (w / GAMES * 100).toFixed(1)).join(' / '));
  console.log(`  cartas/inmersión ${(sum.draw / hauls.length).toFixed(1)}  pierde ${share(sum.lost)}  sube de multiplicador ${share(sum.tier)}  fondo ${share(sum.seabed)}  media ${(hauls.reduce((a, b) => a + b, 0) / hauls.length).toFixed(0)}  p90 ${hauls[Math.floor(hauls.length * 0.9)]}  ganador ${(top / GAMES).toFixed(0)}`);
}
