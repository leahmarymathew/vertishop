// VertiShop Service Worker
// Handles caching strategy, offline support, and background sync

const CACHE_VERSION = "v2";
const STATIC_CACHE_NAME = `vertishop-static-${CACHE_VERSION}`;
const API_CACHE_NAME = `vertishop-api-${CACHE_VERSION}`;

const STATIC_ASSETS = [
  "/",
  "/manifest.json",
  "/favicon.ico",
];

const STATIC_URL_PREFIXES = [
  "/_next/static/",
  "/icons/",
];

// ─── Install ────────────────────────────────────────────────────────────────

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(STATIC_CACHE_NAME);
      await cache.addAll(STATIC_ASSETS);
      // Skip waiting so the new SW activates immediately
      await self.skipWaiting();
      console.log(`[SW ${CACHE_VERSION}] Installed and cached static assets`);
    })()
  );
});

// ─── Activate ────────────────────────────────────────────────────────────────

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      // Delete any caches that don't match the current version
      const cacheNames = await caches.keys();
      await Promise.all(
        cacheNames
          .filter(
            (name) =>
              name !== STATIC_CACHE_NAME && name !== API_CACHE_NAME
          )
          .map((name) => {
            console.log(`[SW] Deleting old cache: ${name}`);
            return caches.delete(name);
          })
      );
      // Take control of all pages immediately
      await clients.claim();
      console.log(`[SW ${CACHE_VERSION}] Activated`);
    })()
  );
});

// ─── Fetch ───────────────────────────────────────────────────────────────────

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Skip non-GET and cross-origin requests
  if (request.method !== "GET" || url.origin !== self.location.origin) {
    return;
  }

  // API routes: network-first with short cache TTL
  if (url.pathname.startsWith("/api/")) {
    event.respondWith(networkFirstStrategy(request, API_CACHE_NAME, 30));
    return;
  }

  // Static assets (_next/static, icons): cache-first
  if (
    STATIC_URL_PREFIXES.some((prefix) => url.pathname.startsWith(prefix))
  ) {
    event.respondWith(cacheFirstStrategy(request, STATIC_CACHE_NAME));
    return;
  }

  // Images from Supabase storage: cache-first with long TTL
  if (url.hostname.includes("supabase.co") || url.hostname.includes("supabase.in")) {
    event.respondWith(cacheFirstStrategy(request, STATIC_CACHE_NAME));
    return;
  }

  // HTML navigation: network-first, fall back to cached "/"
  if (request.headers.get("Accept")?.includes("text/html")) {
    event.respondWith(navigationStrategy(request));
    return;
  }

  // Everything else: network with cache fallback
  event.respondWith(networkFirstStrategy(request, STATIC_CACHE_NAME, 300));
});

// ─── Background Sync ─────────────────────────────────────────────────────────

self.addEventListener("sync", (event) => {
  if (event.tag === "sync-cart") {
    event.waitUntil(syncCartItems());
  }
});

async function syncCartItems() {
  // Collect all pending cart items from localStorage equivalent (via client messages)
  const allClients = await clients.matchAll({ type: "window" });

  for (const client of allClients) {
    client.postMessage({ type: "SYNC_CART_REQUESTED" });
  }
}

// ─── Strategies ──────────────────────────────────────────────────────────────

/**
 * Cache-first: return cached response immediately if available,
 * otherwise fetch from network and cache the result.
 */
async function cacheFirstStrategy(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);

  if (cached) {
    return cached;
  }

  try {
    const networkResponse = await fetch(request);
    if (networkResponse.ok) {
      cache.put(request, networkResponse.clone());
    }
    return networkResponse;
  } catch {
    return new Response("Offline — resource not cached", {
      status: 503,
      statusText: "Service Unavailable",
    });
  }
}

/**
 * Network-first: try network first. On failure or if maxAgeSeconds
 * is met, serve from cache.
 */
async function networkFirstStrategy(request, cacheName, maxAgeSeconds = 60) {
  const cache = await caches.open(cacheName);

  try {
    const networkResponse = await fetch(request);

    if (networkResponse.ok) {
      const responseToCache = networkResponse.clone();
      const headers = new Headers(responseToCache.headers);
      headers.set("sw-cached-at", Date.now().toString());

      const body = await responseToCache.arrayBuffer();
      cache.put(
        request,
        new Response(body, {
          status: networkResponse.status,
          statusText: networkResponse.statusText,
          headers,
        })
      );
    }

    return networkResponse;
  } catch {
    const cached = await cache.match(request);

    if (cached) {
      const cachedAt = cached.headers.get("sw-cached-at");
      const age = cachedAt
        ? (Date.now() - parseInt(cachedAt, 10)) / 1000
        : Infinity;

      if (age < maxAgeSeconds * 5) {
        // Allow stale-while-offline (5x the normal TTL)
        return cached;
      }
    }

    return new Response(
      JSON.stringify({ error: "You are offline and no cached data is available" }),
      {
        status: 503,
        headers: { "Content-Type": "application/json" },
      }
    );
  }
}

/**
 * Navigation strategy: network-first for page navigations,
 * fall back to the cached shell ("/").
 */
async function navigationStrategy(request) {
  const cache = await caches.open(STATIC_CACHE_NAME);

  try {
    const networkResponse = await fetch(request);
    if (networkResponse.ok) {
      cache.put(request, networkResponse.clone());
    }
    return networkResponse;
  } catch {
    const cached = await cache.match(request);
    if (cached) return cached;

    // Fallback to root shell
    const shell = await cache.match("/");
    if (shell) return shell;

    return new Response("VertiShop is offline. Please check your connection.", {
      status: 503,
      headers: { "Content-Type": "text/plain" },
    });
  }
}
