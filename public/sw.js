// Intesa service worker: keep the app shell so the installed web app opens offline.
// Only this site's own files are handled. The database, and anything else off-site, always goes straight to the network.
const VERSION = 'intesa-v2';
const SHELL = ['./', './manifest.webmanifest',
  './fonts/et-book-roman-line-figures.woff', './fonts/et-book-display-italic-old-style-figures.woff', './fonts/et-book-bold-line-figures.woff',
  './icons/icon-192.png', './icons/icon-512.png'];
const keep = (req, res) => { if (res && res.ok) caches.open(VERSION).then(c => c.put(req, res.clone())); return res; };
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => Promise.allSettled(SHELL.map(u => c.add(u)))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url); if (url.origin !== self.location.origin) return;
  // The page itself and its configuration: the network's copy when there is one, the kept copy when offline.
  if (req.mode === 'navigate' || /(\/|\/index\.html|\/config\.js)$/.test(url.pathname)) {
    e.respondWith(fetch(req).then(res => keep(req, res)).catch(() => caches.match(req).then(hit => hit || caches.match('./')))); return; }
  // Everything else is named by its contents or never changes: the kept copy first.
  e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => keep(req, res))));
});
