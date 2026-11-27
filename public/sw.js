/**
 * Silexia Web Client — Zero-Dependency Service Worker (CAS Chunks + SWR Manifest)
 *
 * - Stale-While-Revalidate para /manifest.json
 * - Cache-First inmutable para chunks CAS (/chunks/<sha256>) y /cache-dist/
 * - Soporta respuestas 206 Partial Content (Range) directamente sobre caché
 */

const MANIFEST_CACHE = 'silexia-manifest-v2';
const CHUNK_CACHE = 'silexia-cas-chunks-v2';

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(MANIFEST_CACHE).then((c) => c.add('/manifest.json').catch(() => {})),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys.filter((k) => k !== MANIFEST_CACHE && k !== CHUNK_CACHE).map((k) => caches.delete(k)),
    );
    await self.clients.claim();
  })());
});

async function handleManifestSWR(request) {
  const cache = await caches.open(MANIFEST_CACHE);
  const cached = await cache.match(request);

  const networkPromise = fetch(request, { cache: 'no-cache' })
    .then(async (resp) => {
      if (resp && resp.ok) {
        await cache.put(request, resp.clone());
        try {
          const json = await resp.clone().json();
          const clients = await self.clients.matchAll({ includeUncontrolled: true });
          for (const c of clients) {
            c.postMessage({ type: 'MANIFEST_REVALIDATED', buildVersion: json.buildVersion });
          }
        } catch {}
      }
      return resp;
    })
    .catch(() => null);

  return cached || (await networkPromise) || new Response(JSON.stringify({ error: 'offline' }), {
    status: 503,
    headers: { 'Content-Type': 'application/json' },
  });
}

async function sliceRange(fullResponse, rangeHeader) {
  const buf = await fullResponse.arrayBuffer();
  const total = buf.byteLength;
  const m = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
  if (!m) return fullResponse;

  let start = m[1] ? Number(m[1]) : 0;
  let end = m[2] ? Number(m[2]) : total - 1;
  if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= total) {
    return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${total}` } });
  }
  end = Math.min(end, total - 1);
  const sliced = buf.slice(start, end + 1);
  const headers = new Headers(fullResponse.headers);
  headers.set('Content-Range', `bytes ${start}-${end}/${total}`);
  headers.set('Content-Length', String(sliced.byteLength));
  headers.set('Accept-Ranges', 'bytes');
  return new Response(sliced, { status: 206, statusText: 'Partial Content', headers });
}

async function handleChunkCacheFirst(request) {
  const cache = await caches.open(CHUNK_CACHE);
  const cleanReq = new Request(request.url, { method: 'GET' });
  const rangeHeader = request.headers.get('Range');

  const cached = await cache.match(cleanReq);
  if (cached) return rangeHeader ? sliceRange(cached, rangeHeader) : cached;

  const resp = await fetch(request);
  if (resp.status === 200) {
    await cache.put(cleanReq, resp.clone());
  }
  return resp;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/ws')) return;

  if (url.pathname === '/manifest.json') {
    event.respondWith(handleManifestSWR(request));
    return;
  }
  if (url.pathname.startsWith('/chunks/') || url.pathname.startsWith('/cache-dist/')) {
    event.respondWith(handleChunkCacheFirst(request));
  }
});
