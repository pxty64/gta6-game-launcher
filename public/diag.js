/**
 * Silexia /diag — Verificador con semáforo y causa exacta para:
 *  1. crossOriginIsolated
 *  2. SharedArrayBuffer
 *  3. OPFS (navigator.storage.getDirectory)
 *  4. createSyncAccessHandle (probado en un Dedicated Worker real)
 *  5. WebGPU
 *  6. WebGL2 (+ KHR_parallel_shader_compile)
 */

const $ = (id) => document.getElementById(id);

function testSyncAccessInWorker() {
  return new Promise((resolve) => {
    if (!window.isSecureContext || !navigator.storage?.getDirectory) {
      resolve({ ok: false, reason: 'Requiere contexto seguro (HTTPS o localhost) y OPFS disponible.' });
      return;
    }
    const code = `
      self.onmessage = async () => {
        try {
          const root = await navigator.storage.getDirectory();
          const fh = await root.getFileHandle('__silexia_diag_probe__.tmp', { create: true });
          if (typeof fh.createSyncAccessHandle !== 'function') {
            self.postMessage({ ok: false, reason: 'El navegador no expone FileSystemFileHandle.createSyncAccessHandle() dentro del Worker.' });
            return;
          }
          const h = await fh.createSyncAccessHandle();
          try {
            const payload = new Uint8Array([83, 73, 76, 88]);
            h.truncate(0);
            h.write(payload, { at: 0 });
            h.flush();
            const out = new Uint8Array(4);
            h.read(out, { at: 0 });
            const match = out[0] === 83 && out[3] === 88;
            self.postMessage({ ok: match, reason: match ? '' : 'Lectura de prueba no coincide.' });
          } finally {
            h.close();
            await root.removeEntry('__silexia_diag_probe__.tmp').catch(() => {});
          }
        } catch (err) {
          self.postMessage({ ok: false, reason: err?.message || String(err) });
        }
      };
    `;
    const blobUrl = URL.createObjectURL(new Blob([code], { type: 'application/javascript' }));
    const w = new Worker(blobUrl);
    const timer = setTimeout(() => {
      w.terminate();
      URL.revokeObjectURL(blobUrl);
      resolve({ ok: false, reason: 'Timeout esperando respuesta del Worker OPFS (3 s).' });
    }, 3000);
    w.onmessage = (ev) => {
      clearTimeout(timer);
      w.terminate();
      URL.revokeObjectURL(blobUrl);
      resolve(ev.data);
    };
    w.onerror = (err) => {
      clearTimeout(timer);
      w.terminate();
      URL.revokeObjectURL(blobUrl);
      resolve({ ok: false, reason: err?.message || 'Error al lanzar Dedicated Worker.' });
    };
    w.postMessage('run');
  });
}

async function inspectResponseHeaders() {
  try {
    const r = await fetch('/diag', { cache: 'no-store' });
    return {
      coop: r.headers.get('cross-origin-opener-policy') || '(ausente)',
      coep: r.headers.get('cross-origin-embedder-policy') || '(ausente)',
      corp: r.headers.get('cross-origin-resource-policy') || '(ausente)',
      hsts: r.headers.get('strict-transport-security') || '(solo en HTTPS)',
    };
  } catch {
    return { coop: '(error)', coep: '(error)', corp: '(error)', hsts: '(error)' };
  }
}

async function runDiag() {
  const isHttps = location.protocol === 'https:';
  const isLocalhost = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  const isBrave = Boolean(navigator.brave && (await navigator.brave.isBrave?.().catch(() => false)));
  const headers = await inspectResponseHeaders();

  $('env-line').textContent = `Origen: ${location.origin} · Navegador: ${isBrave ? 'Brave' : 'Chromium/Web'} · COOP=${headers.coop} · COEP=${headers.coep}`;

  const checks = [];

  // 1. crossOriginIsolated
  const coi = window.crossOriginIsolated === true;
  let coiCause = '';
  if (!coi) {
    if (!isHttps && !isLocalhost) {
      coiCause = `HTTP no-localhost (${location.origin}). Abre por HTTPS (túnel cloudflared) o http://localhost:6060.`;
    } else if (headers.coep !== 'credentialless' || headers.coop !== 'same-origin') {
      coiCause = `Headers incompletos recibidos: COOP=${headers.coop}, COEP=${headers.coep} (se espera same-origin + credentialless).`;
    } else if (isBrave) {
      coiCause = 'Brave Shields estricto está bloqueando COEP: credentialless. Baja Shields (OFF) para este dominio y recarga.';
    } else {
      coiCause = 'El contexto no quedó aislado; comprueba extensiones que alteren cabeceras o recarga sin caché.';
    }
  }
  checks.push({
    key: 'crossOriginIsolated',
    title: 'crossOriginIsolated',
    status: coi ? 'pass' : 'fail',
    detail: coi ? `true (COOP: ${headers.coop}, COEP: ${headers.coep})` : 'false',
    cause: coiCause,
  });

  // 2. SharedArrayBuffer
  let sabOk = false;
  let sabCause = '';
  try {
    if (typeof SharedArrayBuffer === 'function') {
      const s = new SharedArrayBuffer(16);
      sabOk = s.byteLength === 16;
    } else {
      sabCause = !coi
        ? 'Bloqueado porque crossOriginIsolated es false (misma causa que arriba).'
        : 'Este navegador no expone SharedArrayBuffer.';
    }
  } catch (e) {
    sabCause = e?.message || 'No se pudo instanciar SharedArrayBuffer.';
  }
  checks.push({
    key: 'SharedArrayBuffer',
    title: 'SharedArrayBuffer',
    status: sabOk ? 'pass' : 'fail',
    detail: sabOk ? 'Instanciación de 16 B correcta (hilos -pthread listos)' : 'No disponible',
    cause: sabCause,
  });

  // 3. OPFS
  let opfsOk = false;
  let opfsDetail = 'No disponible';
  let opfsCause = '';
  if (!window.isSecureContext) {
    opfsCause = `Contexto no seguro (${location.protocol}). OPFS exige HTTPS (túnel cloudflared) o localhost.`;
  } else if (!navigator.storage?.getDirectory) {
    opfsCause = 'Este navegador no soporta navigator.storage.getDirectory() (Origin Private File System).';
  } else {
    try {
      await navigator.storage.getDirectory();
      const est = await navigator.storage.estimate?.().catch(() => null);
      const freeGb = est ? ((est.quota - est.usage) / (1024 ** 3)).toFixed(1) : '?';
      opfsOk = true;
      opfsDetail = `Disponible (${freeGb} GB de cuota libre)`;
    } catch (e) {
      opfsCause = `Error al abrir OPFS (¿modo incógnito o almacenamiento bloqueado?): ${e?.message || e}`;
    }
  }
  checks.push({
    key: 'OPFS',
    title: 'OPFS (Origin Private FS)',
    status: opfsOk ? 'pass' : 'fail',
    detail: opfsDetail,
    cause: opfsCause,
  });

  // 4. createSyncAccessHandle
  const syncRes = await testSyncAccessInWorker();
  checks.push({
    key: 'createSyncAccessHandle',
    title: 'createSyncAccessHandle (Worker)',
    status: syncRes.ok ? 'pass' : 'fail',
    detail: syncRes.ok ? 'Lectura/escritura síncrona verificada dentro de Dedicated Worker' : 'Falló en Worker',
    cause: syncRes.ok ? '' : syncRes.reason,
  });

  // 5. WebGPU
  let webgpuStatus = 'fail';
  let webgpuDetail = 'No disponible';
  let webgpuCause = '';
  if (!navigator.gpu) {
    webgpuStatus = 'warn';
    webgpuCause = !window.isSecureContext
      ? 'WebGPU exige HTTPS o localhost.'
      : 'Navegador sin WebGPU habilitado (reVC usa WebGL2 como backend principal).';
  } else {
    try {
      const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
      if (adapter) {
        const info = adapter.info || (adapter.requestAdapterInfo ? await adapter.requestAdapterInfo().catch(() => ({})) : {});
        const name = info.description || info.device || info.architecture || info.vendor || 'Adaptador activo';
        webgpuStatus = 'pass';
        webgpuDetail = `Activo: ${name}`;
      } else {
        webgpuStatus = 'warn';
        webgpuCause = 'navigator.gpu existe pero no devolvió adaptador (¿aceleración por hardware desactivada en el navegador?).';
      }
    } catch (e) {
      webgpuStatus = 'warn';
      webgpuCause = e?.message || 'Error solicitando adaptador WebGPU.';
    }
  }
  checks.push({
    key: 'WebGPU',
    title: 'WebGPU',
    status: webgpuStatus,
    detail: webgpuDetail,
    cause: webgpuCause,
  });

  // 6. WebGL2
  let gl2Ok = false;
  let gl2Detail = 'No disponible';
  let gl2Cause = '';
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2');
    if (gl) {
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      const renderer = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
      const parallel = Boolean(gl.getExtension('KHR_parallel_shader_compile'));
      gl2Ok = true;
      gl2Detail = `${renderer} · KHR_parallel_shader_compile: ${parallel ? 'SÍ' : 'NO'}`;
    } else {
      gl2Cause = 'El contexto WebGL2 devolvió null (activa la aceleración por hardware en Brave/Chrome o actualiza el driver de GPU).';
    }
  } catch (e) {
    gl2Cause = e?.message || 'Error creando contexto WebGL2.';
  }
  checks.push({
    key: 'WebGL2',
    title: 'WebGL2 (librw)',
    status: gl2Ok ? 'pass' : 'fail',
    detail: gl2Detail,
    cause: gl2Cause,
  });

  // Render
  const allPass = checks.every((c) => c.status === 'pass');
  const anyFail = checks.some((c) => c.status === 'fail');
  const sum = $('summary');
  sum.className = `summary ${anyFail ? 'bad' : 'ok'}`;
  $('summary-title').textContent = allPass
    ? 'Todos los semáforos en VERDE — listo para ejecutar WASM multihilo + OPFS'
    : anyFail
      ? 'Hay requisitos críticos en ROJO — revisa la causa exacta abajo'
      : 'Requisitos críticos en VERDE (WebGPU opcional en amarillo)';
  $('summary-meta').textContent = `HSTS: ${headers.hsts} · Hilos recomendados: ${Math.min(navigator.hardwareConcurrency || 4, 8)}`;

  $('grid').innerHTML = checks.map((c) => `
    <article class="card ${c.status}">
      <div class="card-head">
        <h2>${c.title}</h2>
        <span class="light ${c.status}"><i></i>${c.status === 'pass' ? 'Verde' : c.status === 'warn' ? 'Aviso' : 'Rojo'}</span>
      </div>
      <p class="detail">${c.detail}</p>
      ${c.cause ? `<div class="cause"><strong>Causa:</strong> ${c.cause}</div>` : ''}
    </article>
  `).join('');

  const report = {
    timestamp: new Date().toISOString(),
    origin: location.origin,
    isSecureContext: window.isSecureContext,
    isBrave,
    hardwareConcurrency: navigator.hardwareConcurrency || null,
    recommendedPthreadPool: Math.min(navigator.hardwareConcurrency || 4, 8),
    headers,
    checks,
  };
  $('raw-json').textContent = JSON.stringify(report, null, 2);
  window.__SILEXIA_DIAG__ = report;
}

$('btn-rerun').onclick = runDiag;
$('btn-copy').onclick = () => {
  navigator.clipboard?.writeText(JSON.stringify(window.__SILEXIA_DIAG__ || {}, null, 2));
  $('btn-copy').textContent = 'Copiado ✓';
  setTimeout(() => { $('btn-copy').textContent = 'Copiar JSON'; }, 1800);
};

runDiag();
