// One origin can host multiple installations in separate paths. Cache only static files.
const root = self.registration.scope;
const prefix = 'calendar-shop-' + root + '-';
const version = prefix + 'SHOP_VERSION';
const shell = [
  './',
  'index.html',
  'shop.js',
  'shop.css',
  'shop.webmanifest',
  'phone-192.png',
  'phone-512.png',
  'icon.svg',
].map((file) => new URL(file, root).href);
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(version).then((cache) => cache.addAll(shell)));
});
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys())
        if (name.startsWith(prefix) && name !== version) await caches.delete(name);
      await self.clients.claim();
    })(),
  );
});
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || !shell.includes(req.url)) return;
  event.respondWith(caches.open(version).then(async (cache) => (await cache.match(req)) || fetch(req)));
});
