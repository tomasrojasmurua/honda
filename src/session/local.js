/** Partida contra la IA, sin red. Misma interfaz que `OnlineSession`. */
import { shuffle } from '../core/rng.js';
import { AVATARS } from '../config.js';
import { Referee } from './referee.js';

const BOT_NAMES = ['Coral', 'Ancla', 'Bruma', 'Marea', 'Salitre', 'Boya', 'Percebe', 'Quilla', 'Arena', 'Sargazo', 'Timón', 'Espuma'];
export const ME = 'yo';

/** Rivales de IA con nombre y avatar libres. */
export function makeBots(count, level, taken = []) {
  const free = (options, used) => shuffle(options.filter((option) => !used.includes(option)), Math.random);
  const names = free(BOT_NAMES, taken.map((seat) => seat.name));
  const avatars = free([...Array(AVATARS).keys()], taken.map((seat) => seat.avatar));
  return Array.from({ length: count }, (_, i) => ({
    id: `ia-${names[i]}`, name: names[i], avatar: avatars[i % avatars.length] ?? i, bot: level,
  }));
}

export class LocalSession extends EventTarget {
  online = false;
  isHost = true;
  meId = ME;
  #setup;

  /** @param {{profile: {name: string, avatar: number}, rivals: number, level: string, rounds: number}} setup */
  constructor(setup) {
    super();
    this.#setup = setup;
    this.rematch();
  }

  rematch() {
    this.referee?.stop();
    const { profile, rivals, level, rounds } = this.#setup;
    const me = { id: ME, ...profile };
    this.referee = new Referee({
      seats: [me, ...makeBots(rivals, level, [me])],
      rounds,
      limit: 0,
      onChange: () => this.dispatchEvent(new Event('change')),
    });
    this.referee.start();
  }

  get view() {
    const { game, pausedBy, ready, skipping } = this.referee;
    return { game, pausedBy, ready, skipping, limit: 0, members: [] };
  }

  act(action) {
    this.referee.act(ME, { ...action, tick: action.tick ?? this.referee.game.tick });
  }

  /** Acelera la inmersión de la IA que está jugando. */
  skip() {
    this.referee.skip();
  }

  leave() {
    this.referee.stop();
  }
}
