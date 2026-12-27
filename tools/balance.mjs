/** Simula partidas de IA para vigilar el balance: `npm run balance`. */
import { choose, createGame, isStepReady, ranking, resolveStep, startRound, useSonar } from '../src/core/engine.js';
import { decide } from '../src/core/bot.js';
import { seededRng } from '../src/core/rng.js';

const GAMES = 3000;

function play(levels, seed) {
  const rng = seededRng(seed);
  const seats = levels.map((bot, i) => ({ id: `${i}`, name: bot, avatar: 0, bot }));
  const state = createGame({ seats, rounds: 5 }, rng);
  const stats = { steps: 0, lost: 0, seabed: 0, dives: 0, hauls: [] };
  const count = () => {
    stats.steps += 1;
    for (const event of state.events) if (event.type in stats) stats[event.type] += 1;
  };
  count();
  while (state.phase !== 'gameEnd') {
    if (state.phase === 'roundEnd') { startRound(state, rng); count(); continue; }
    for (const player of state.players.filter((p) => p.status === 'diving')) {
      let move = decide(state, player, rng);
      if (move === 'sonar') { useSonar(state, player.id, rng); move = decide(state, player, rng); }
      choose(state, player.id, move);
    }
    if (isStepReady(state)) { resolveStep(state, rng); count(); }
  }
  for (const player of state.players) stats.hauls.push(...player.history);
  return { state, stats };
}

for (const table of [
  ['dificil', 'normal'], ['dificil', 'facil'], ['normal', 'facil'],
  ['dificil', 'normal', 'normal', 'facil'], Array(6).fill('normal'),
]) {
  const wins = Array(table.length).fill(0);
  let steps = 0, lost = 0, seabed = 0;
  const hauls = [], totals = [];
  for (let seed = 1; seed <= GAMES; seed++) {
    const { state, stats } = play(table, seed);
    const top = ranking(state).filter((entry) => entry.place === 1);
    for (const { player } of top) wins[+player.id] += 1 / top.length;
    steps += stats.steps; lost += stats.lost; seabed += stats.seabed; hauls.push(...stats.hauls);
    totals.push(top[0].player.total);
  }
  hauls.sort((a, b) => a - b);
  const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;
  console.log(table.join(' · '));
  console.log('  victorias %', wins.map((w) => (w / GAMES * 100).toFixed(1)).join(' / '));
  console.log(`  pasos/inmersión ${(steps / GAMES / 5).toFixed(1)}  pierde ${(lost / hauls.length * 100).toFixed(0)}%  fondo ${(seabed / hauls.length * 100).toFixed(1)}%  captura media ${mean(hauls).toFixed(0)}  p90 ${hauls[Math.floor(hauls.length * 0.9)]}  ganador ${mean(totals).toFixed(0)}`);
}
