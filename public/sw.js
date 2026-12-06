// Service Worker for Thermal POS & Billing Manager (Atomic App-Shell & Full Offline Support)
const CACHE_NAME = 'thermal-pos-v10-offline';
const CORE_ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/icon.svg',
];

function extractSameOriginAssetUrls(htmlText) {
  const urls = new Set();
  if (!htmlText) return [];
  const attrRegex = /(?:src|href)=["']([^"']+)["']/gi;
  let match;
  while ((match = attrRegex.exec(htmlText)) !== null) {
    const raw = (match[1] || '').trim();
    if (!raw || raw.startsWith('data:') || raw.startsWith('blob:') || raw.startsWith('#')) {
      continue;
    }
    try {
      const resolved = new URL(raw, self.location.origin);
      if (resolved.origin !== self.location.origin) continue;
      const p = resolved.pathname;
      if (
        p.startsWith('/api/') ||
        p.startsWith('/pay') ||
        p.startsWith('/@') ||
        p.startsWith('/src/') ||
        p.includes('/node_modules/')
      ) {
        continue;
      }
      if (
        p.startsWith('/assets/') ||
        /\.(js|mjs|css|svg|png|jpg|jpeg|webp|woff2?|json)$/i.test(p)
      ) {
        urls.add(p);
      }
    } catch {}
  }
  return Array.from(urls);
}

async function cacheHtmlAndReferencedAssets(cache, htmlResponse) {
  if (!htmlResponse || htmlResponse.status !== 200) return false;
  try {
    const htmlCloneForText = htmlResponse.clone();
    const htmlText = await htmlCloneForText.text();
    const assetUrls = extractSameOriginAssetUrls(htmlText);

    // Ensure every referenced JS/CSS asset is cached BEFORE updating index.html
    await Promise.all(
      assetUrls.map(async (assetPath) => {
        try {
          const existing = await cache.match(assetPath);
          if (existing) return;
          const res = await fetch(assetPath, { cache: 'no-cache' });
          if (res && res.status === 200) {
            await cache.put(assetPath, res);
          }
        } catch {}
      })
    );

    await cache.put('/index.html', htmlResponse.clone());
    return true;
  } catch {
    return false;
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then(async (cache) => {
        await Promise.all(
          CORE_ASSETS.map(async (url) => {
            try {
              const res = await fetch(url, { cache: 'no-cache' });
              if (res && res.status === 200) {
                if (url === '/' || url === '/index.html') {
                  await cacheHtmlAndReferencedAssets(cache, res);
                } else {
                  await cache.put(url, res);
                }
              }
            } catch {}
          })
        );
      })
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.map((key) => {
            if (key !== CACHE_NAME) {
              return caches.delete(key);
            }
          })
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // NEVER intercept cross-origin requests (e.g. Google Fonts, Firebase, CDNs)
  if (url.origin !== self.location.origin) {
    return;
  }

  // CRITICAL: Do NOT intercept or cache API requests, payment links, or Vite dev modules
  if (
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/pay') ||
    url.pathname.startsWith('/@') ||
    url.pathname.startsWith('/src/') ||
    url.pathname.includes('/node_modules/')
  ) {
    return;
  }

  // Navigation requests: Instant 0ms offline-capable shell + atomic background update
  if (request.mode === 'navigate') {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cachedShell = await cache.match('/index.html');

        const bgUpdate = fetch(request)
          .then(async (networkResponse) => {
            if (networkResponse && networkResponse.status === 200) {
              await cacheHtmlAndReferencedAssets(cache, networkResponse.clone());
            }
            return networkResponse;
          })
          .catch(() => null);

        if (cachedShell) {
          event.waitUntil(bgUpdate);
          return cachedShell;
        }

        const netRes = await bgUpdate;
        if (netRes) return netRes;
        return new Response('Offline', { status: 503, statusText: 'Offline' });
      })
    );
    return;
  }

  // Cache-First for static app bundles & assets (/assets/*.js, /assets/*.css, /icon.svg, /manifest.json)
  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cached = await cache.match(request);
      if (cached) return cached;

      try {
        const networkResponse = await fetch(request);
        if (networkResponse && networkResponse.status === 200) {
          await cache.put(request, networkResponse.clone());
        }
        return networkResponse;
      } catch {
        return new Response('', { status: 504, statusText: 'Offline' });
      }
    })
  );
});
