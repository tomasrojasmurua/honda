import { cleanCode } from './net/channel.js';
import { app } from './ui/app.js';
import { openInvite, showHome } from './ui/screens/home.js';

async function boot() {
  await Promise.all([app.start(), document.fonts.load('10px Hondo')]);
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
