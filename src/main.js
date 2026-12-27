import { cleanCode } from './net/channel.js';
import { loadImages } from './gfx/images.js';
import { app } from './ui/app.js';
import { openInvite, showHome } from './ui/screens/home.js';

const PRELOAD = ['heroes', 'cards', 'minis', 'back', 'avatars', 'deck', 'logo', 'crown'];

async function boot() {
  // Todo listo antes de empezar: ninguna carta aparece a medio cargar.
  await Promise.all([app.start(), document.fonts.load('10px Hondo'), loadImages(PRELOAD)]);
  const code = cleanCode(new URLSearchParams(location.search).get('sala'));
  if (code) openInvite(code); else showHome();
  document.getElementById('loading').remove();
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').catch(() => { /* jugar sin conexión es opcional */ });
  }
}

boot().catch((error) => {
  console.error(error);
  document.getElementById('loading').textContent = 'No se pudo cargar. Recarga la página.';
});
