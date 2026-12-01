/* Service worker: offline app shell for Race Nights */

const CACHE_NAME = 'race-nights-v2';

const APP_SHELL = [
  './',
  './index.html',
  './reset.html',
  './styles.css',
  './app.js',
  './auth.js',
  './store.js',
  './config.js',
  './vendor/supabase.js',
  './manifest.webmanifest',
  './favicon.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // never cache Supabase/API traffic

  const isDocument = request.mode === 'navigate';
  const isCode = /\.(?:js|css|html|webmanifest)$/.test(url.pathname);

  // Network-first for documents and code so updates land immediately,
  // falling back to the cached shell when offline.
  if (isDocument || isCode) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() =>
          caches.match(request).then((cached) => cached || (isDocument ? caches.match('./index.html') : Response.error()))
        )
    );
    return;
  }

  // Cache-first for images and other static assets.
  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => Response.error());
    })
  );
});
