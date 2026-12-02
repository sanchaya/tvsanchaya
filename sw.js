// Makes the site installable and lets the page shell open offline.
// Network first and past the HTTP cache (no-cache), so a new deploy shows up on the next load; the cache is only an offline fallback.
const CACHE = 'tvsanchaya-v2';
const SHELL = ['./', 'index.html', 'style.css?v=2', 'app.js?v=2', 'channels.js?v=2', 'youtube.json', 'community.json', 'offline.json', 'img/sanchaya-logo.png'];

self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
  .then(() => clients.claim())));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return; // streams and APIs go straight to the network
  // A navigation request cannot be re-sent with options, so fetch its URL instead.
  e.respondWith(fetch(e.request.mode === 'navigate' ? e.request.url : e.request, { cache: 'no-cache' })
    .then(r => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); } return r; })
    .catch(() => caches.match(e.request)));
});
