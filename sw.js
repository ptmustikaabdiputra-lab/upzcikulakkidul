const CACHE = 'upz-cikkid-v14';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
// utamakan jaringan, pakai simpanan saat offline
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || e.request.url.includes('googleapis.com')) return;
  e.respondWith(fetch(e.request).then(r => {
    const salin = r.clone();
    caches.open(CACHE).then(c => c.put(e.request, salin));
    return r;
  }).catch(() => caches.match(e.request)));
});
