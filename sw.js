/** Permite instalar el juego y jugar contra la IA sin conexión. Red primero; si falla, lo guardado. */
const CACHE = 'hondo-8';
const FILES = [
  './', 'index.html', 'styles.css', 'manifest.webmanifest',
  'assets/avatars.png', 'assets/back.png', 'assets/boat.png', 'assets/cards.png', 'assets/crown.png', 'assets/deck.png', 'assets/divers.png',
  'assets/heroes.png', 'assets/hondo.woff', 'assets/icon-192.png', 'assets/icon-512.png', 'assets/jaw-low.png', 'assets/jaw-top.png', 'assets/logo.png', 'assets/loot.png',
  'assets/lurker-0.png', 'assets/lurker-1.png', 'assets/lurker-2.png', 'assets/minis.png',
  'assets/sea-back.png', 'assets/sea-front.png',
  'src/audio/synth.js', 'src/config.js', 'src/core/backlog.js', 'src/core/bot.js', 'src/core/cards.js', 'src/core/engine.js', 'src/core/replay.js',
  'src/core/rng.js', 'src/core/timing.js', 'src/gfx/brushes.js', 'src/gfx/fx.js', 'src/gfx/images.js', 'src/gfx/scene.js', 'src/main.js', 'src/net/channel.js', 'src/net/mqtt.js',
  'src/session/local.js', 'src/session/online.js', 'src/session/referee.js', 'src/store.js', 'src/ui/app.js',
  'src/ui/dialogs.js', 'src/ui/dom.js', 'src/ui/icons.js', 'src/ui/reveal.js', 'src/ui/screens/home.js', 'src/ui/screens/lobby.js',
  'src/ui/screens/results.js', 'src/ui/screens/table.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((key) => key.startsWith('hondo-') && key !== CACHE).map((key) => caches.delete(key))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  // «no-cache» pregunta siempre si hay algo más nuevo; si no lo hay, la respuesta es mínima.
  event.respondWith(fetch(request, { cache: 'no-cache' }).then((response) => {
    if (response.ok) {
      const copy = response.clone();
      event.waitUntil(caches.open(CACHE).then((cache) => cache.put(request, copy)));
    }
    return response;
  }).catch(async () => (await caches.match(request, { ignoreSearch: true })) ?? Response.error()));
});
