// Quadra: funzionamento offline. Cambia VERSION a ogni rilascio per aggiornare la cache.
const VERSION = 'quadra-0.5.0';
const FILES = ['./', 'index.html', 'css/app.css', 'js/app.js', 'manifest.webmanifest',
  'fonts/nunito.woff2', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, {cache: 'reload'})))));
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Risponde subito dalla cache e intanto scarica la versione nuova (stale-while-revalidate).
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then(async cache => {
    const hit = await cache.match(e.request, { ignoreSearch: true });
    const net = fetch(e.request).then(res => {
      if (res.ok) cache.put(e.request, res.clone());
      return res;
    }).catch(() => hit || cache.match('index.html'));
    return hit || net;
  }));
});
