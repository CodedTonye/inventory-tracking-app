/* Inventory App Service Worker — Offline App Shell + Asset Cache
 * Security rule: NEVER cache /api/* responses in CacheStorage; tenant-scoped API data
 * and offline sales queues live strictly in per-business IndexedDB (offlineDb.ts).
 */
const BUILD_VERSION = '__BUILD_VERSION__';
const SHELL_CACHE = `inventory-app-shell-${BUILD_VERSION}`;
const RUNTIME_CACHE = `inventory-app-runtime-${BUILD_VERSION}`;

const CORE_SHELL_URLS = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/apple-touch-icon.png',
  '/images/login-hero.jpg',
  '/images/dashboard-banner.jpg',
  '/images/scanner-ai.jpg',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL_CACHE);
      let precacheUrls = [...CORE_SHELL_URLS];
      try {
        const res = await fetch('/sw-precache.json', { cache: 'no-store' });
        if (res.ok) {
          const list = await res.json();
          if (Array.isArray(list)) {
            precacheUrls = Array.from(new Set([...precacheUrls, ...list]));
          }
        }
      } catch {
        // Dev mode or offline install: fall back to CORE_SHELL_URLS
      }
      await Promise.allSettled(
        precacheUrls.map((url) =>
          cache.add(new Request(url, { cache: 'reload' })).catch(() => undefined)
        )
      );
      await self.skipWaiting();
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((k) => k !== SHELL_CACHE && k !== RUNTIME_CACHE)
          .map((k) => caches.delete(k))
      );
      await self.clients.claim();
    })()
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Never intercept API or actuator traffic — offline API caching is handled per-tenant in IndexedDB
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/actuator/')) return;
  if (url.pathname === '/sw.js' || url.pathname === '/sw-precache.json') return;

  // SPA navigation requests: Network-first with cached index.html fallback when offline
  if (req.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const fresh = await fetch(req);
          const cache = await caches.open(SHELL_CACHE);
          cache.put('/index.html', fresh.clone()).catch(() => undefined);
          return fresh;
        } catch {
          const cached = (await caches.match('/index.html')) || (await caches.match('/'));
          if (cached) return cached;
          return new Response('Offline — open the app once while online to cache it.', {
            status: 503,
            headers: { 'Content-Type': 'text/plain' },
          });
        }
      })()
    );
    return;
  }

  // Static assets (JS, CSS, images, icons, fonts): Cache-first, refresh in background on miss
  event.respondWith(
    (async () => {
      const cached = await caches.match(req);
      if (cached) return cached;
      try {
        const res = await fetch(req);
        if (res.ok && res.type === 'basic') {
          const cache = await caches.open(RUNTIME_CACHE);
          cache.put(req, res.clone()).catch(() => undefined);
        }
        return res;
      } catch {
        return new Response('', { status: 504 });
      }
    })()
  );
});
