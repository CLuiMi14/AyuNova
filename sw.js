/* AyuNova - service worker. Sube el número de VERSION cuando cambies archivos de la app. */
const VERSION = 'ayunova-v36';
const SHELL = ['./', 'index.html', 'styles.css', 'medidas.js', 'guardar.js', 'mantenimiento.js','actualizacion.js','luilab-firma.js', 'mant-config.js', 'grafico.js', 'luilab-hora.js', 'engine.js', 'app.js', 'manifest.webmanifest', 'premios.json', 'privacidad.html', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png'];

self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())); });
// Solo borra cachés antiguas de AyuNova: otras apps del mismo sitio (cluimi14.github.io) tienen las suyas.
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('ayunova-') && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
const _alBuscar = e => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url); if (url.origin !== location.origin) return;
  if (url.pathname.endsWith('premios.json')) { // premios: primero la red (para ver lo nuevo), si no hay internet la última copia
    const guardada = caches.match('premios.json');
    const red = fetch(req).then(r => { const cp = r.clone(); caches.open(VERSION).then(c => c.put('premios.json', cp)); return r; });
    // Espera internet solo 3 s: con Wi-Fi sin datos usa la última copia guardada.
    e.respondWith(guardada.then(g => g ? Promise.race([red, new Promise(ok => setTimeout(() => ok(g), 3000))]).catch(() => g) : red));
    return;
  }
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(hit => hit || fetch(req).then(r => { const cp = r.clone(); caches.open(VERSION).then(c => c.put(req, cp)); return r; }).catch(() => caches.match('index.html'))));
};
self.addEventListener('fetch', e => { if (e.request.mode === 'navigate') e.waitUntil(ensure().catch(() => {})); _alBuscar(e); });
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => cs.length ? cs[0].focus() : self.clients.openWindow('./')));
});

// Autorreparación: si el navegador borró archivos guardados, se bajan de nuevo al abrir la app con internet.
async function ensure(){const c=await caches.open(VERSION);const falta=[];for(const u of SHELL)if(!(await c.match(u)))falta.push(u);await Promise.allSettled(falta.map(u=>c.add(new Request(u,{cache:'reload'}))))}
// Aviso de actualización: permite activar de inmediato una versión nueva que esté esperando.
self.addEventListener('message',e=>{if(e.data&&e.data.type==='SKIP_WAITING')self.skipWaiting()});
