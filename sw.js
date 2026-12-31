// Свежая версия из сети, без интернета сохранённая.
const C = 'novaya-ya-2', F = ['./', 'content.js', 'practices.js', 'more.js', 'audio.js', 'lessons.js', 'music.js', 'sync.js', 'app.js', 'manifest.webmanifest', 'icon-192.png', 'icon-180.png', 'icon-512.png'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(C).then(c => c.addAll(F))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('novaya-ya-') && x !== C).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url), font = /^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname);
  if (e.request.method !== 'GET' || (u.origin !== location.origin && !font)) return;
  const net = () => fetch(e.request).then(r => { if (r.ok || r.type === 'opaque') { const k = r.clone(); caches.open(C).then(c => c.put(e.request, k)); } return r; });
  const old = () => caches.match(e.request, {ignoreSearch: !font});
  e.respondWith(font ? old().then(r => r || net()) : net().catch(() => old().then(r => r || (e.request.mode === 'navigate' ? caches.match('./') : Response.error()))));
});
