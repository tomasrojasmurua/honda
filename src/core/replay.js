/**
 * Reproduce los eventos de un paso sobre el estado anterior, uno a uno,
 * para que la mesa cambie al ritmo de la animación.
 */
import { BUBBLE, OCTOPUS, PEARL, isCreature } from './cards.js';
import { findPlayer, haul } from './engine.js';

/** Vacía las manos al empezar una inmersión. */
export function clearTable(state, round) {
  state.round = round;
  for (const player of state.players) {
    Object.assign(player, { creatures: [], pearls: 0, bubbles: 0, status: 'diving', banked: 0, next: null, choice: null });
  }
}

export function applyEvent(state, event) {
  const player = findPlayer(state, event.id);
  switch (event.type) {
    case 'draw':
      player.next = null;
      if (event.card === PEARL) player.pearls += 1;
      else if (event.card === BUBBLE) player.bubbles += 1;
      else if (isCreature(event.card) && !player.creatures.includes(event.card)) player.creatures.push(event.card);
      break;
    case 'octopus':
      if (event.target) {
        const rival = findPlayer(state, event.target);
        rival.creatures = rival.creatures.filter((value) => value !== event.card);
        player.creatures.push(event.card);
      }
      break;
    case 'saved': player.bubbles -= 1; break;
    case 'lost': player.status = 'lost'; break;
    case 'safe':
      player.status = 'safe';
      player.banked = haul(player);
      player.next = null;
      break;
    case 'chest': player.banked += event.points; break;
  }
}

/** Texto breve de lo ocurrido, desde el punto de vista de `meId`. */
export function describe(state, event, meId, nameOf) {
  const mine = event.id === meId;
  const who = findPlayer(state, event.id).name;
  const target = event.target && (event.target === meId ? 'ti' : findPlayer(state, event.target).name);
  switch (event.type) {
    case 'saved': return mine ? '¡La burbuja te salvó!' : `Burbuja salva a ${who}`;
    case 'lost': return mine ? `¡${nameOf(event.card)} repetida!` : `${who} repitió`;
    case 'seabed': return mine ? '¡Tocaste fondo!' : `¡${who} tocó fondo!`;
    case 'chest': return mine ? '¡El cofre es tuyo!' : `Cofre para ${who}`;
    case 'current': return target ? `Corriente arrastra a ${target}` : 'Corriente sin efecto';
    case 'octopus':
      if (!target) return 'El pulpo no halló nada';
      return mine ? `Robas ${nameOf(event.card)} a ${target}` : `${who} roba ${nameOf(event.card)} a ${target}`;
    default: return '';
  }
}
