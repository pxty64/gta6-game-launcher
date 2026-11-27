/**
 * Silexia Infraestructura Web — Middleware de Aislamiento Cross-Origin y Seguridad
 *
 * Política fija:
 *  - HTML (y documentos/workers):
 *      Cross-Origin-Opener-Policy: same-origin
 *      Cross-Origin-Embedder-Policy: credentialless   (NUNCA require-corp)
 *  - Assets (/chunks/*, /assets/*, /engine/*, .js, .css, .wasm, imágenes, vídeos):
 *      Cross-Origin-Resource-Policy: cross-origin
 *  - HSTS en HTTPS (o detrás de túnel/proxy como cloudflared con X-Forwarded-Proto: https):
 *      Strict-Transport-Security: max-age=31536000; includeSubDomains
 */

const ASSET_EXTENSIONS = new Set([
  '.js', '.mjs', '.css', '.wasm', '.json',
  '.png', '.jpg', '.jpeg', '.webp', '.svg', '.ico',
  '.mp4', '.webm', '.ogg', '.mp3', '.wav', '.woff2', '.bin',
]);

export function isAssetPath(pathname) {
  if (
    pathname.startsWith('/chunks/')
    || pathname.startsWith('/cache-dist/')
    || pathname.startsWith('/assets/')
    || pathname.startsWith('/engine/')
  ) {
    return true;
  }
  const dot = pathname.lastIndexOf('.');
  if (dot < 0) return false;
  return ASSET_EXTENSIONS.has(pathname.slice(dot).toLowerCase());
}

export function isHtmlPath(pathname) {
  if (pathname === '/' || pathname === '/diag' || pathname === '/index.html' || pathname === '/diag.html') {
    return true;
  }
  return pathname.endsWith('.html');
}

export function isHttpsRequest(req) {
  if (req.socket?.encrypted) return true;
  const proto = String(req.headers['x-forwarded-proto'] || '').toLowerCase();
  if (proto.split(',')[0].trim() === 'https') return true;
  const cfVisitor = String(req.headers['cf-visitor'] || '');
  if (cfVisitor.includes('"https"')) return true;
  return false;
}

/**
 * Aplica los headers de aislamiento cross-origin y HSTS a cada respuesta HTTP.
 * Garantiza COEP: credentialless (jamás require-corp) para compatibilidad con recursos
 * y máxima fiabilidad al aislar SharedArrayBuffer + hilos WASM + OPFS createSyncAccessHandle.
 */
export function applyIsolationMiddleware(req, res, pathname) {
  const html = isHtmlPath(pathname);
  const asset = isAssetPath(pathname);
  const isWorkerScript = pathname === '/opfs-worker.js' || pathname === '/sw.js' || pathname.endsWith('.worker.js');

  // Siempre COOP + COEP: credentialless en HTML y scripts de Worker (nunca require-corp)
  if (html || isWorkerScript || !pathname.startsWith('/api/')) {
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    res.setHeader('Cross-Origin-Embedder-Policy', 'credentialless');
  }

  // CORP: cross-origin en todos los assets para permitir carga desde túneles, subdominios o workers
  if (asset) {
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  } else {
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  }

  // HSTS (Strict-Transport-Security) siempre que la conexión externa sea HTTPS (p. ej. cloudflared)
  if (isHttpsRequest(req)) {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
}
