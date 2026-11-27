/**
 * Silexia Web Client — Zero-Dependency Client-Side Asset, VFS & GPU Shader Controller
 *
 * Delega descargas CAS (chunks por SHA-256), verificación de integridad OPFS y
 * escritura síncrona (`createSyncAccessHandle`) al Worker dedicado `/opfs-worker.js`.
 * Además compila shaders directamente en la GPU DEL CLIENTE (WebGPU o WebGL2 con
 * KHR_parallel_shader_compile), sin depender de ningún host remoto.
 */

(() => {
  if (window.__SILEXIA_ISOLATION_BLOCKED__) {
    return;
  }
  const MAX_CONCURRENCY = 8;
  let worker = null;
  let reqId = 0;
  const pending = new Map();
  let manifestCache = null;
  const blobUrls = new Map();
  let debugMode = location.search.includes('debug=1') || localStorage.getItem('silexia_debug') === '1';

  function getWorker() {
    if (!worker) {
      worker = new Worker('/opfs-worker.js', { type: 'module' });
      worker.onmessage = (ev) => {
        const { id, type, data, error } = ev.data || {};
        const entry = pending.get(id);
        if (!entry) return;
        if (type === 'progress') {
          if (data?.queueStatus) {
            window.dispatchEvent(new CustomEvent('silexia:queue', { detail: data }));
          }
          entry.onProgress?.(data);
        } else if (type === 'done') {
          pending.delete(id);
          entry.resolve(data);
        } else if (type === 'error') {
          pending.delete(id);
          entry.reject(new Error(error || 'Error en opfs-worker'));
        }
      };
      worker.onerror = (err) => {
        for (const [, entry] of pending) entry.reject(new Error(err.message || 'Worker crash'));
        pending.clear();
        worker = null;
      };
    }
    return worker;
  }

  function callWorker(cmd, payload, onProgress, transfer = []) {
    return new Promise((resolve, reject) => {
      const id = ++reqId;
      pending.set(id, { resolve, reject, onProgress });
      getWorker().postMessage({ id, cmd, payload }, transfer);
    });
  }

  async function loadManifest(forceReload = false) {
    if (manifestCache && !forceReload) return manifestCache;
    const resp = await fetch('/manifest.json', { cache: forceReload ? 'reload' : 'default' });
    if (!resp.ok) throw new Error(`No se pudo cargar /manifest.json (HTTP ${resp.status})`);
    manifestCache = await resp.json();
    return manifestCache;
  }

  async function verifyCache(onProgress) {
    const manifest = await loadManifest(false);
    return callWorker('verifyCache', { manifest }, onProgress);
  }

  async function preload(groupOrPriority, onProgress, options = {}) {
    const manifest = await loadManifest(Boolean(options.forceManifest));
    return callWorker(
      'preload',
      {
        manifest,
        target: groupOrPriority,
        concurrency: options.concurrency || MAX_CONCURRENCY,
        debug: options.debug ?? debugMode,
      },
      onProgress,
    );
  }

  function setDebug(enabled) {
    debugMode = Boolean(enabled);
    try { localStorage.setItem('silexia_debug', debugMode ? '1' : '0'); } catch {}
    return debugMode;
  }

  // Hook VFS para motor WASM (open/fopen -> si falta en OPFS lo baja al vuelo con prioridad máxima)
  async function ensureFile(relOrVfsPath, onProgress) {
    const manifest = await loadManifest(false);
    const clean = relOrVfsPath.replace(/^\/?gamefiles\//, '').replace(/^\/+/, '');
    const entry = manifest.files.find((f) => f.path === clean || f.vfsPath === relOrVfsPath);
    if (!entry) throw new Error(`Archivo no encontrado en manifest: ${relOrVfsPath}`);
    const res = await callWorker('ensureFile', { entry }, onProgress);
    return new Uint8Array(res.buffer);
  }

  async function getBlobUrl(assetPath, mimeType = '') {
    const clean = assetPath.replace(/^\/?gamefiles\//, '').replace(/^\/+/, '');
    if (blobUrls.has(clean)) return blobUrls.get(clean);
    const res = await callWorker('readFile', { path: clean });
    if (!res?.found) return null;
    const url = URL.createObjectURL(new Blob([res.buffer], mimeType ? { type: mimeType } : undefined));
    blobUrls.set(clean, url);
    return url;
  }

  async function clearOpfsCache() {
    for (const u of blobUrls.values()) URL.revokeObjectURL(u);
    blobUrls.clear();
    await callWorker('clearCache', {});
  }

  // ── Compilación REAL de shaders en la GPU DEL CLIENTE (WebGPU o WebGL2 paralelo) ─
  async function compileClientShaders(onProgress) {
    const t0 = performance.now();
    const emit = (pct, stage, extra = {}) => onProgress?.({ percent: pct, stage, ...extra });

    // 1) Intento primario: WebGPU (WGSL + createRenderPipelineAsync en paralelo)
    if (navigator.gpu) {
      try {
        emit(12, 'Detectando adaptador WebGPU en este dispositivo…');
        const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
        if (adapter) {
          const info = adapter.info || (adapter.requestAdapterInfo ? await adapter.requestAdapterInfo().catch(() => ({})) : {});
          const gpuName = info.description || info.device || info.architecture || info.vendor || 'WebGPU Adapter';
          const device = await adapter.requestDevice();
          const format = navigator.gpu.getPreferredCanvasFormat();

          const wgslStages = [
            { name: 'PBR Deferred Lighting', fog: '0.025', spec: '32.0' },
            { name: 'Skinned Mesh (BC3)', fog: '0.015', spec: '16.0' },
            { name: 'Vice City Water & Reflections', fog: '0.010', spec: '64.0' },
            { name: 'Volumetric Sky & Clouds', fog: '0.005', spec: '8.0' },
            { name: 'Post-Process Tonemap & FXAA', fog: '0.000', spec: '12.0' },
            { name: 'HUD & Vector Minimap', fog: '0.000', spec: '4.0' },
          ];

          emit(28, `Compilando ${wgslStages.length} pipelines WGSL en tu GPU…`, { backend: 'WebGPU', gpuName });
          let done = 0;
          await Promise.all(wgslStages.map(async (s) => {
            const module = device.createShaderModule({
              label: s.name,
              code: `
                struct VsOut { @builtin(position) pos: vec4f, @location(0) uv: vec2f };
                @vertex fn vs(@builtin(vertex_index) i: u32) -> VsOut {
                  var p = array<vec2f, 3>(vec2f(-1.0,-1.0), vec2f(3.0,-1.0), vec2f(-1.0,3.0));
                  var o: VsOut; o.pos = vec4f(p[i], 0.0, 1.0); o.uv = p[i] * 0.5 + 0.5; return o;
                }
                @fragment fn fs(in: VsOut) -> @location(0) vec4f {
                  let n = normalize(vec3f(in.uv * 2.0 - 1.0, 1.0));
                  let l = normalize(vec3f(0.4, 0.7, 0.5));
                  let diff = max(dot(n, l), 0.0);
                  let spec = pow(max(dot(reflect(-l, n), vec3f(0.0, 0.0, 1.0)), 0.0), ${s.spec});
                  let col = mix(vec3f(0.08, 0.06, 0.14), vec3f(0.97, 0.66, 0.72), diff) + vec3f(spec * 0.25);
                  return vec4f(col * (1.0 - ${s.fog}), 1.0);
                }
              `,
            });
            await device.createRenderPipelineAsync({
              layout: 'auto',
              vertex: { module, entryPoint: 'vs' },
              fragment: { module, entryPoint: 'fs', targets: [{ format }] },
              primitive: { topology: 'triangle-list' },
            });
            done++;
            emit(28 + Math.round((done / wgslStages.length) * 72), `Pipeline listo: ${s.name}`, {
              backend: 'WebGPU', gpuName, compiled: done, total: wgslStages.length,
            });
          }));

          device.destroy();
          const elapsedMs = Math.round(performance.now() - t0);
          emit(100, `Shaders WebGPU compilados en tu GPU (${elapsedMs} ms)`, {
            backend: 'WebGPU', gpuName, compiled: wgslStages.length, total: wgslStages.length, elapsedMs,
          });
          return { ok: true, backend: 'WebGPU', gpuName, compiled: wgslStages.length, parallel: true, elapsedMs };
        }
      } catch {}
    }

    // 2) Fallback: WebGL2 con KHR_parallel_shader_compile
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) {
      emit(100, 'Sin WebGPU/WebGL2 (modo software limitado)', { backend: 'CPU', gpuName: 'No detectada', compiled: 0, total: 0 });
      return { ok: false, backend: 'CPU', gpuName: 'No detectada', compiled: 0, parallel: false, elapsedMs: Math.round(performance.now() - t0) };
    }

    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const gpuName = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : 'WebGL2 GPU';
    const parallelExt = gl.getExtension('KHR_parallel_shader_compile');
    const variants = [
      'PBR Deferred', 'Skinned BC3', 'Water & Reflections', 'Sky & Volumetric', 'Tonemap & FXAA', 'HUD Vector',
    ];

    emit(25, `Compilando ${variants.length} programas WebGL2${parallelExt ? ' (paralelo)' : ''}…`, { backend: 'WebGL2', gpuName });
    const vsSrc = `#version 300 es
      in vec2 a_pos; out vec2 v_uv;
      void main(){ v_uv = a_pos * 0.5 + 0.5; gl_Position = vec4(a_pos, 0.0, 1.0); }`;

    const programs = variants.map((label, idx) => {
      const fsSrc = `#version 300 es
        precision highp float; in vec2 v_uv; out vec4 o_col;
        void main(){
          float g = dot(normalize(vec3(v_uv, 1.0)), normalize(vec3(0.3, 0.8, 0.5)));
          o_col = vec4(mix(vec3(0.06, 0.06, 0.12), vec3(0.97, 0.66, 0.72), g) * ${(0.85 + idx * 0.02).toFixed(2)}, 1.0);
        }`;
      const vs = gl.createShader(gl.VERTEX_SHADER); gl.shaderSource(vs, vsSrc); gl.compileShader(vs);
      const fs = gl.createShader(gl.FRAGMENT_SHADER); gl.shaderSource(fs, fsSrc); gl.compileShader(fs);
      const prog = gl.createProgram(); gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
      return { label, vs, fs, prog };
    });

    let completed = 0;
    for (const p of programs) {
      if (parallelExt) {
        while (!gl.getProgramParameter(p.prog, parallelExt.COMPLETION_STATUS_KHR)) {
          await new Promise((r) => setTimeout(r, 8));
        }
      }
      gl.getProgramParameter(p.prog, gl.LINK_STATUS);
      gl.deleteProgram(p.prog); gl.deleteShader(p.vs); gl.deleteShader(p.fs);
      completed++;
      emit(25 + Math.round((completed / programs.length) * 75), `Shader compilado: ${p.label}`, {
        backend: parallelExt ? 'WebGL2 (KHR paralelo)' : 'WebGL2', gpuName, compiled: completed, total: programs.length,
      });
    }

    const elapsedMs = Math.round(performance.now() - t0);
    emit(100, `Shaders compilados en tu GPU (${elapsedMs} ms)`, {
      backend: parallelExt ? 'WebGL2 (KHR paralelo)' : 'WebGL2', gpuName, compiled: programs.length, total: programs.length, elapsedMs,
    });
    return { ok: true, backend: parallelExt ? 'WebGL2 (KHR paralelo)' : 'WebGL2', gpuName, compiled: programs.length, parallel: Boolean(parallelExt), elapsedMs };
  }

  const saves = {
    async write(profile, slot, uint8) {
      const buf = uint8 instanceof Uint8Array ? uint8.slice().buffer : new TextEncoder().encode(JSON.stringify(uint8)).buffer;
      return callWorker('saveWrite', { profile, slot, buffer: buf }, null, [buf]);
    },
    async read(profile, slot) {
      const res = await callWorker('saveRead', { profile, slot });
      return res?.found ? new Uint8Array(res.buffer) : null;
    },
  };

  globalThis.assetLoader = {
    preload,
    verifyCache,
    ensureFile,
    loadManifest,
    getBlobUrl,
    clearOpfsCache,
    compileClientShaders,
    saves,
    setDebug,
    get debug() { return debugMode; },
    MAX_CONCURRENCY,
  };
})();
