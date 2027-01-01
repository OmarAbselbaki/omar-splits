const CACHE_NAME = 'anatomy-split-omar-v8-1';
const APP_SHELL = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './apple-touch-icon.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await Promise.all(
        APP_SHELL.map((asset) =>
          fetch(asset, { cache: 'reload' })
            .then((res) => (res && res.ok ? cache.put(asset, res) : null))
            .catch(() => null)
        )
      );
    })
  );
  self.skipWaiting();
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.hostname.includes('generativelanguage.googleapis.com')) return;

  // Navigation requests: Network-first (2.5s timeout) so fresh updates appear immediately online,
  // with instant cached index.html fallback when offline (100% offline-first).
  if (req.mode === 'navigate' || (req.headers.get('accept') || '').includes('text/html')) {
    event.respondWith(
      new Promise((resolve) => {
        let settled = false;
        const finish = (res) => { if (!settled && res) { settled = true; resolve(res); } };

        const timer = setTimeout(() => {
          caches.match('./index.html', { ignoreSearch: true })
            .then((c) => c || caches.match('./', { ignoreSearch: true }))
            .then((c) => { if (c) finish(c); });
        }, 2500);

        fetch(req, { cache: 'no-cache' })
          .then((res) => {
            clearTimeout(timer);
            if (res && res.ok) {
              const copy = res.clone();
              caches.open(CACHE_NAME).then((c) => c.put('./index.html', copy));
              finish(res);
            } else {
              caches.match('./index.html', { ignoreSearch: true }).then((c) => finish(c || res));
            }
          })
          .catch(() => {
            clearTimeout(timer);
            caches.match('./index.html', { ignoreSearch: true })
              .then((c) => c || caches.match('./', { ignoreSearch: true }))
              .then((c) => finish(c || new Response('Offline', { status: 503 })));
          });
      })
    );
    return;
  }

  // Same-origin static assets (manifest, icons, sw): ignoreSearch cache-first
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.match(req, { ignoreSearch: true }).then((cached) => {
        if (cached) return cached;
        return fetch(req)
          .then((res) => {
            if (res && res.ok) {
              const copy = res.clone();
              caches.open(CACHE_NAME).then((c) => c.put(req, copy));
            }
            return res;
          })
          .catch(() => new Response('', { status: 504 }));
      })
    );
  }
});
