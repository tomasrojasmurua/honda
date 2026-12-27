/**
 * Reproduce los eventos de un paso sobre el estado anterior, uno a uno,
 * para que la mesa cambie al ritmo de la animación.
 */
import { BUBBLE, CURRENT_CARDS, PEARL, isCreature } from './cards.js';
import { emptyBag, findPlayer, haul } from './engine.js';

/** Vacía las manos al empezar una ronda. */
export function clearTable(state, round) {
  state.round = round;
  state.turn = null;
  for (const player of state.players) Object.assign(player, emptyBag());
}

export function applyEvent(state, event) {
  const player = findPlayer(state, event.id);
  switch (event.type) {
    case 'turn':
      state.turn = event.id;
      player.status = 'diving';
      break;
    case 'draw':
      player.dives += 1;
      if (event.card === PEARL) player.pearls += 1;
      else if (event.card === BUBBLE) player.bubbles += 1;
      else if (isCreature(event.card) && !player.creatures.includes(event.card)) player.creatures.push(event.card);
      break;
    case 'octopus':
      if (event.target) findPlayer(state, event.target).total -= event.points;
      player.stolen += event.points;
      break;
    case 'saved': player.bubbles -= 1; break;
    case 'lost': player.status = 'lost'; break;
    case 'safe':
      player.status = 'safe';
      player.banked = haul(player);
      player.total += player.banked;
      break;
    case 'chest':
      player.banked += event.points;
      player.total += event.points;
      break;
  }
}

/** Texto breve de lo ocurrido, desde el punto de vista de `meId`. */
export function describe(state, event, meId, nameOf) {
  const mine = event.id === meId;
  const who = findPlayer(state, event.id).name;
  switch (event.type) {
    case 'turn': return mine ? '¡Tu turno!' : `Baja ${who}`;
    case 'saved': return mine ? '¡La burbuja te salvó!' : `La burbuja salva a ${who}`;
    case 'lost': return `¡${nameOf(event.card)} repetida!`;
    case 'safe': return mine ? '¡A salvo!' : `${who} se salva`;
    case 'seabed': return '¡Tocó fondo!';
    case 'chest': return mine ? '¡Mejor inmersión: el cofre es tuyo!' : `Cofre para ${who}`;
    case 'shuffle': return 'Mazo agotado: ¡a barajar!';
    case 'current': return `¡Corriente! ${CURRENT_CARDS} cartas seguidas`;
    case 'octopus': {
      if (!event.target) return 'El pulpo no halló nada';
      const from = event.target === meId ? 'ti' : findPlayer(state, event.target).name;
      return `El pulpo roba ${event.points} a ${from}`;
    }
    default: return '';
  }
}
