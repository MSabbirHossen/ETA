/**
 * Service worker of the ETA website.
 *
 * It keeps only the offline page and static pictures. API answers are never stored, because
 * they can hold one person's records on a shared device. A new version waits until the visitor
 * agrees to reload, so nobody loses a half-written answer.
 */

const SW_VERSION = '2.1.0';
const STATIC_CACHE = `eta-static-v${SW_VERSION}`;
const OFFLINE_CACHE = `eta-offline-v${SW_VERSION}`;

const EXPECTED_CACHES = [STATIC_CACHE, OFFLINE_CACHE];

// Core app shell assets pre-cached on installation
const PRECACHE_ASSETS = [
  '/offline',
  '/site.webmanifest',
  '/favicons/favicon.ico',
  '/favicons/favicon-32x32.png',
  '/favicons/favicon-16x16.png',
  '/favicons/apple-touch-icon.png',
  '/icons/favicon-192x192.png',
  '/icons/favicon-256x256.png',
  '/icons/favicon-512x512.png',
  '/logos/eta-logo-dark.png',
  '/logos/eta-logo-light.png',
];

const MAX_STATIC_CACHE_ITEMS = 150;

/**
 * Trim cache to max items to avoid unbounded memory growth
 */
async function trimCache(cacheName, maxItems) {
  try {
    const cache = await caches.open(cacheName);
    const keys = await cache.keys();
    if (keys.length > maxItems) {
      await cache.delete(keys[0]);
      await trimCache(cacheName, maxItems);
    }
  } catch (_err) {
    // Non-fatal cache trim error
  }
}

// ── Install Event ────────────────────────────────────────────────────────
// Pre-caches the offline shell. Does NOT call skipWaiting() immediately so
// active users editing forms or taking assessments are never disrupted.
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(OFFLINE_CACHE).then(async (cache) => {
      try {
        await cache.addAll(PRECACHE_ASSETS);
      } catch (err) {
        console.warn('[SW] Pre-caching partial failure, will cache lazily:', err);
      }
    })
  );
});

// ── Activate Event ───────────────────────────────────────────────────────
// Cleans up obsolete cache generations from previous deployments.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((name) => {
          if (!EXPECTED_CACHES.includes(name) && name.startsWith('eta-')) {
            return caches.delete(name);
          }
          return Promise.resolve();
        })
      );
    }).then(() => self.clients.claim())
  );
});

// ── Fetch Event ──────────────────────────────────────────────────────────
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // 1. Only handle GET requests; mutations (POST, PUT, DELETE) are ALWAYS network-only
  if (request.method !== 'GET') {
    return;
  }

  // 2. Ignore non-HTTP/HTTPS schemes (e.g. chrome-extension://)
  if (!url.protocol.startsWith('http')) {
    return;
  }

  // 3. Bypass Next.js chunks, development assets, HMR, and all /_next/ requests
  if (url.pathname.startsWith('/_next/')) {
    return;
  }

  // 4. Bypass third-party origins (Firebase auth, Google APIs, CDN)
  if (url.origin !== self.location.origin) {
    return;
  }

  // 5. API answers always come from the network
  if (url.pathname.startsWith('/api/') || request.headers.has('Authorization')) {
    return;
  }

  // 6. Navigation / Page Requests (HTML App Shell)
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          return response;
        })
        .catch(async () => {
          // Network failed: attempt to match cached offline fallback
          const cache = await caches.open(OFFLINE_CACHE);
          const cachedOffline = await cache.match('/offline');
          if (cachedOffline) {
            return cachedOffline;
          }
          // Minimal text fallback if offline cache is missing
          return new Response(
            '<html><head><meta charset="utf-8"><title>You are offline</title></head><body style="background:#071B3B;color:#fff;font-family:sans-serif;text-align:center;padding:50px;"><h2>You are offline</h2><p>Please check your internet connection.</p><button onclick="location.reload()" style="padding:10px 20px;background:#0B7CEB;color:#fff;border:none;border-radius:6px;cursor:pointer;">Retry</button></body></html>',
            { headers: { 'Content-Type': 'text/html' } }
          );
        })
    );
    return;
  }

  // 7. Static Immutable Assets (fonts, favicons, logos, images)
  const isStaticAsset =
    url.pathname.startsWith('/favicons/') ||
    url.pathname.startsWith('/icons/') ||
    url.pathname.startsWith('/logos/') ||
    url.pathname.startsWith('/brand/') ||
    url.pathname.endsWith('.png') ||
    url.pathname.endsWith('.ico') ||
    url.pathname.endsWith('.svg') ||
    url.pathname.endsWith('.woff2');

  if (isStaticAsset) {
    event.respondWith(
      caches.open(STATIC_CACHE).then(async (cache) => {
        const cachedResponse = await cache.match(request);
        if (cachedResponse) {
          return cachedResponse;
        }

        try {
          const networkResponse = await fetch(request);
          // Only cache successful 200 responses
          if (networkResponse.ok && networkResponse.status === 200) {
            cache.put(request, networkResponse.clone());
            trimCache(STATIC_CACHE, MAX_STATIC_CACHE_ITEMS);
          }
          return networkResponse;
        } catch (err) {
          return cachedResponse || Promise.reject(err);
        }
      })
    );
    return;
  }
});

// ── Message Event (Lifecycle) ─────────────────────────
self.addEventListener('message', (event) => {
  if (!event.data) return;

  // Manual update trigger: invoked only when user clicks "Reload" in update toast
  if (event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});
