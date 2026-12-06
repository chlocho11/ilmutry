// Offline shell: the app opens without a connection; data and AI still need the network.
const CACHE = 'rooted-v2';
const SHELL = ['/', '/index.html', '/css/app.css', '/vendor/supabase.js', '/manifest.webmanifest', '/icons/icon.svg',
  ...['app', 'util', 'state', 'store', 'sample', 'kin', 'scenes', 'path', 'film', 'story', 'people', 'elder', 'auth', 'ai', 'recorder', 'scribe', 'scribe-pcm'].map(n => `/js/${n}.js`)];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  // network first, so updates show up straight away; cache when offline
  e.respondWith(fetch(e.request).then(r => { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return r; })
    .catch(() => caches.match(e.request).then(r => r || caches.match('/index.html'))));
});
