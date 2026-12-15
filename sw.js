/* AyuNova - service worker. Sube el número de VERSION cuando cambies archivos de la app. */
const VERSION = 'ayunova-v6';
const SHELL = ['./', 'index.html', 'styles.css', 'medidas.js', 'engine.js', 'app.js', 'manifest.webmanifest', 'premios.json', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png'];

self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
// Solo borra cachés antiguas de AyuNova: otras apps del mismo sitio (cluimi14.github.io) tienen las suyas.
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('ayunova-') && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url); if (url.origin !== location.origin) return;
  if (url.pathname.endsWith('premios.json')) { // premios: primero la red (para ver lo nuevo), si no hay internet la última copia
    e.respondWith(fetch(req).then(r => { const cp = r.clone(); caches.open(VERSION).then(c => c.put('premios.json', cp)); return r; })
      .catch(() => caches.match('premios.json')));
    return;
  }
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(hit => hit || fetch(req).then(r => { const cp = r.clone(); caches.open(VERSION).then(c => c.put(req, cp)); return r; }).catch(() => caches.match('index.html'))));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => cs.length ? cs[0].focus() : self.clients.openWindow('./')));
});
