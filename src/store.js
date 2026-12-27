/** Preferencias y perfil guardados en este teléfono. Funciona aunque no haya almacenamiento. */
const KEY = 'hondo';
const DEFAULTS = Object.freeze({
  name: '', avatar: 0, music: true, sound: true, buzz: true, risk: true,
  seenRules: false, rivals: 3, level: 'normal', rounds: 5, best: 0, wins: 0,
});

function read() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) ?? {};
  } catch {
    return {};
  }
}

export const store = { ...DEFAULTS, ...read() };

export function save(changes) {
  Object.assign(store, changes);
  try {
    localStorage.setItem(KEY, JSON.stringify(store));
  } catch { /* sin almacenamiento: vale solo por esta visita */ }
}

/**
 * Identidad para las salas: estable en este teléfono, así se puede volver a una partida.
 * Una segunda pestaña recibe otra, para que no se confundan.
 */
export async function playerId() {
  const fresh = () => crypto.getRandomValues(new Uint32Array(2)).join('-');
  if (!store.id) save({ id: fresh() });
  if (!navigator.locks) return store.id;
  return new Promise((resolve) => {
    navigator.locks.request('hondo-id', { ifAvailable: true }, (lock) => {
      resolve(lock ? store.id : fresh());
      return lock ? new Promise(() => {}) : undefined;
    }).catch(() => resolve(store.id));
  });
}
