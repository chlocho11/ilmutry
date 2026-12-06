// Offline shell: the app opens without a connection; data and AI still need the network.
const CACHE = 'rooted-v3.2';
const SHELL = ['/', '/index.html', '/sample-family.json','/lim-family-cover.jpg','/css/app.css','/css/film.css','/css/story-call.css', '/vendor/supabase.js', '/manifest.webmanifest', '/icons/icon.svg','/icons/icon-192.png','/icons/icon-512.png',
  ...['app', 'util', 'state', 'store', 'sample', 'kin', 'scenes', 'path', 'film', 'story', 'people', 'elder', 'auth', 'ai', 'recorder', 'scribe', 'scribe-pcm',
    'family-draft','family-tree','family-setup','library','conversation','story-call','orb','realtime','film-media','film-player'].map(n => `/js/${n}.js`)];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('rooted-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/') || u.pathname.startsWith('/sample-voices/')) return;
  // network first, so updates show up straight away; cache when offline
  e.respondWith(fetch(e.request).then(r => { if(r.ok){ const copy=r.clone(); e.waitUntil(caches.open(CACHE).then(c=>c.put(e.request,copy))); } return r; })
    .catch(async () => await caches.match(e.request) || (e.request.mode==='navigate' && await caches.match('/index.html')) || Response.error()));
});
