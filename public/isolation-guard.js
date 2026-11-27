/**
 * Silexia — Guard de Arranque Ruidoso (Cross-Origin Isolation Gate)
 *
 * Debe cargarse ANTES que asset-loader.js, /engine/loader.js y app.js.
 * Si window.crossOriginIsolated !== true, bloquea la app ruidosamente, impide
 * inicializar el motor/loader y muestra la causa exacta + link directo a /diag.
 */

(() => {
  if (window.crossOriginIsolated === true) {
    window.__SILEXIA_ISOLATION_OK__ = true;
    return;
  }

  window.__SILEXIA_ISOLATION_OK__ = false;
  window.__SILEXIA_ISOLATION_BLOCKED__ = true;

  const isLocalhost = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  const isHttps = location.protocol === 'https:';
  const isBrave = Boolean(navigator.brave);

  let cause = 'El servidor no devolvió los headers COOP: same-origin y COEP: credentialless.';
  let fix = 'Asegúrate de usar server.mjs actualizado y recargar con Ctrl+F5.';

  if (!isHttps && !isLocalhost) {
    cause = `Estás abriendo la web por HTTP inseguro (${location.origin}). Los navegadores desactivan crossOriginIsolated, SharedArrayBuffer y OPFS fuera de HTTPS o localhost.`;
    fix = 'Abre la URL HTTPS del túnel (npm run tunnel / START-TUNNEL-HTTPS.bat) o usa http://localhost:6060 en el mismo PC.';
  } else if (isBrave) {
    cause = 'Brave detectado: Brave Shields en modo estricto puede romper COEP: credentialless y dejar crossOriginIsolated en false.';
    fix = 'Haz clic en el icono del león de Brave Shields en la barra de direcciones, baja Shields (OFF) para este sitio y recarga.';
  }

  const errMsg = `[Silexia Isolation Guard] ARRANQUE BLOQUEADO: crossOriginIsolated === false en ${location.origin}. Causa: ${cause}`;
  console.error(errMsg);

  function mountBlocker() {
    if (document.getElementById('isolation-blocker')) return;
    const el = document.createElement('div');
    el.id = 'isolation-blocker';
    el.setAttribute('role', 'alertdialog');
    el.setAttribute('aria-modal', 'true');
    el.style.cssText = [
      'position:fixed', 'inset:0', 'z-index:99999', 'display:grid', 'place-items:center',
      'padding:24px', 'background:rgba(10,10,18,0.96)', 'backdrop-filter:blur(16px)',
      'color:#f6f5fb', 'font-family:Segoe UI Variable,Segoe UI,system-ui,sans-serif',
    ].join(';');

    el.innerHTML = `
      <div style="width:min(640px,100%);background:#171726;border:1px solid rgba(255,107,139,0.55);border-radius:24px;padding:30px 32px;box-shadow:0 32px 90px rgba(0,0,0,0.75);display:flex;flex-direction:column;gap:16px">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:12px">
          <span style="font-size:11px;font-weight:800;letter-spacing:0.12em;text-transform:uppercase;padding:5px 12px;border-radius:999px;background:rgba(255,107,139,0.16);color:#ff6b8b;border:1px solid rgba(255,107,139,0.4)">Arranque bloqueado · Sin aislamiento</span>
          <code style="font-size:12px;background:rgba(255,255,255,0.07);padding:4px 9px;border-radius:8px;color:#ffb3c1">crossOriginIsolated = false</code>
        </div>
        <h1 style="font-size:26px;line-height:1.15;margin:0;color:#f9e7b4">Este origen no está aislado para WASM, hilos ni OPFS</h1>
        <p style="margin:0;color:#d6d5e8;font-size:14.5px;line-height:1.55">
          Silexia requiere <code>crossOriginIsolated === true</code> para <code>SharedArrayBuffer</code>, pool de hilos
          <code>-pthread</code> y <code>OPFS createSyncAccessHandle</code>. La app se detiene aquí a propósito para no degradarse en silencio.
        </p>
        <div style="background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.1);border-radius:14px;padding:14px 16px;font-size:13.5px;display:flex;flex-direction:column;gap:8px">
          <div><strong style="color:#ff6b8b">Causa probable:</strong> ${cause}</div>
          <div><strong style="color:#4ee6a1">Cómo solucionarlo:</strong> ${fix}</div>
          <div style="color:#9d9cb6;font-size:12px">Nota Brave: Shields en modo estricto rompe <code>COEP: credentialless</code>; desactiva Shields en este dominio.</div>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:10px;margin-top:4px">
          <a href="/diag" style="display:inline-flex;align-items:center;gap:8px;padding:12px 22px;border-radius:999px;background:#f7a8b8;color:#1a1020;font-weight:800;text-decoration:none;font-size:14px">Abrir diagnóstico completo (/diag) →</a>
          <button onclick="location.reload()" style="padding:12px 18px;border-radius:999px;background:rgba(255,255,255,0.08);color:#fff;border:1px solid rgba(255,255,255,0.2);font-weight:700;cursor:pointer;font-size:14px">Reintentar</button>
        </div>
      </div>
    `;
    document.body.appendChild(el);
    document.body.style.overflow = 'hidden';
  }

  if (document.body) mountBlocker();
  else window.addEventListener('DOMContentLoaded', mountBlocker, { once: true });

  // Falla ruidosamente en consola para tests y monitoreo
  throw new Error(errMsg);
})();
