// Service worker de Zǒu ba (docs/design/03 §6).
// - Shell precacheado; /content y /media cache-first (nombres con hash, inmutables).
// - /api NUNCA se cachea: el estado offline vive en IndexedDB.
// - Nunca se cachean respuestas redirigidas (login de Authelia).
// - /?reauth=… y /login van siempre a red para que Authelia pueda mostrar su login.
const VERSION = 'zouba-v17';
const SHELL = [
  './', 'index.html', 'styles.css', 'fonts/fonts.css', 'theme.js', 'manifest.webmanifest', 'icon.svg',
  'js/app.js', 'js/api.js', 'js/ui.js', 'js/content.js', 'js/session.js', 'js/audio.js', 'js/exercises.js', 'js/games.js', 'js/ear.js',
  'js/store/idb.js', 'js/store/sync.js',
  'img/aloy-saluda.webp', 'img/aloy-salta.webp', 'img/aloy-piensa.webp', 'img/aloy-animo.webp', 'img/aloy-farolillo.webp', 'img/aloy-cara.webp', 'img/escena-aeropuerto.webp', 'img/escena-estacion.webp', 'img/escena-hotel.webp', 'img/escena-avion.webp', 'img/escena-mixian.webp',
  'shared/planner.js', 'shared/srs.js', 'shared/sequence.js', 'shared/games.js', 'shared/ear.js', 'shared/pinyin.js', 'shared/match.js', 'shared/numbers.js', 'shared/vendor/ts-fsrs.js',
];
const MEDIA_CACHE = 'zouba-media';

const cacheable = (res) => res && res.ok && res.type === 'basic' && !res.redirected;

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    for (const path of SHELL) {
      try {
        const res = await fetch(path, { redirect: 'manual', cache: 'no-cache' });
        if (cacheable(res)) await cache.put(path, res);
      } catch { /* sin red: se completará en la siguiente visita */ }
    }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key !== VERSION && key !== MEDIA_CACHE) await caches.delete(key);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  const path = url.pathname;

  if (path.startsWith('/api/')) return;                                   // nunca cache
  if (url.searchParams.has('reauth') || path === '/login') return;        // login de Authelia: red directa

  if (path.startsWith('/media/') || /\/content\/.+\.[0-9a-f]{8}\.(json|webp)$/.test(path)) {
    event.respondWith(cacheFirst(req, MEDIA_CACHE));
    return;
  }
  if (req.mode === 'navigate') {
    event.respondWith(networkFirst(req, 'index.html'));
    return;
  }
  event.respondWith(staleWhileRevalidate(req));
});

async function cacheFirst(req, name) {
  const cache = await caches.open(name);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req, { redirect: 'manual' });
  if (cacheable(res)) cache.put(req, res.clone());
  return res;
}

async function networkFirst(req, fallbackPath) {
  try {
    const res = await fetch(req, { redirect: 'manual' });
    // Una redirección (Authelia) se devuelve tal cual para que el navegador vaya al login.
    if (res.type === 'opaqueredirect' || res.redirected) return res;
    if (cacheable(res)) (await caches.open(VERSION)).put(fallbackPath, res.clone());
    return res;
  } catch {
    return (await caches.match(fallbackPath)) || new Response('Sin conexión', { status: 503 });
  }
}

async function staleWhileRevalidate(req) {
  const cache = await caches.open(VERSION);
  const hit = await cache.match(req, { ignoreSearch: true });
  const update = fetch(req, { redirect: 'manual' }).then((res) => {
    if (cacheable(res)) cache.put(req, res.clone());
    return res;
  }).catch(() => null);
  return hit || (await update) || new Response('Sin conexión', { status: 503 });
}
