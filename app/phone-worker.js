// Only the application shell is precached. Never cache a household response.
const prefix = 'family-calendar-shell-';
const cacheName = prefix + 'BUILD_ID';
const shell = [
  '/',
  '/phone.js',
  '/phone.css',
  '/icon.svg',
  '/companion.webmanifest',
  '/phone-192.png',
  '/phone-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(cacheName).then((cache) => cache.addAll(shell)));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) {
        if (name.startsWith(prefix) && name !== cacheName) await caches.delete(name);
      }
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (
    request.method !== 'GET' ||
    url.origin !== self.location.origin ||
    url.search ||
    !shell.includes(url.pathname)
  )
    return;
  event.respondWith(
    caches.open(cacheName).then(async (cache) => (await cache.match(request)) || fetch(request)),
  );
});
