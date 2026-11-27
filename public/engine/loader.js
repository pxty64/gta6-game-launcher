/**
 * Silexia /engine/loader.js — Integración diferida del motor reVC WASM + WebGL2 + Pool de hilos
 *
 * Invariantes:
 *  1. Verifica ESTRICTAMENTE window.crossOriginIsolated === true antes de cargar o instanciar WASM.
 *  2. Carga diferida del .wasm: nunca se descarga al abrir la landing; solo cuando se llama boot().
 *  3. Pool de hilos: Math.min(navigator.hardwareConcurrency || 4, 8) (acotado a 8).
 *  4. Sin --preload-file: hidrata los archivos boot desde OPFS (/gamefiles) vía assetLoader.
 *  5. Si /engine/game.wasm aún no ha sido compilado, ofrece un smoke-test real aislado
 *     (SharedArrayBuffer + pool de hilos Worker + primer frame WebGL2) para verificar el runtime.
 */

(() => {
  const MAX_THREADS = 8;

  function assertIsolated() {
    if (window.crossOriginIsolated !== true) {
      throw new Error(
        '[Silexia Engine] Bloqueado: crossOriginIsolated !== true. '
        + 'No se puede instanciar WASM con -pthread ni SharedArrayBuffer. Abre /diag para ver la causa.',
      );
    }
    if (typeof SharedArrayBuffer !== 'function') {
      throw new Error('[Silexia Engine] SharedArrayBuffer no disponible. Revisa /diag.');
    }
  }

  function getThreadPoolSize() {
    return Math.min(Math.max(1, navigator.hardwareConcurrency || 4), MAX_THREADS);
  }

  function loadScriptDeferred(src) {
    return new Promise((resolve, reject) => {
      const existing = document.querySelector(`script[src="${src}"]`);
      if (existing) { resolve(); return; }
      const s = document.createElement('script');
      s.src = src;
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => reject(new Error(`No se pudo cargar ${src}`));
      document.head.appendChild(s);
    });
  }

  async function hydrateBootFilesFromOpfs(onProgress) {
    if (!window.assetLoader) return [];
    const manifest = await window.assetLoader.loadManifest();
    const bootEntries = (manifest.files || []).filter((f) => f.priority === 'boot' || f.group === 'critical');
    const out = [];
    for (let i = 0; i < bootEntries.length; i++) {
      const f = bootEntries[i];
      onProgress?.({ stage: `Hidratando OPFS -> /gamefiles/${f.path}`, percent: Math.round(((i + 1) / Math.max(1, bootEntries.length)) * 40) });
      const bytes = await window.assetLoader.ensureFile(f.path);
      out.push({ path: f.path, vfsPath: f.vfsPath || `/gamefiles/${f.path}`, bytes });
    }
    return out;
  }

  /**
   * Instancia el pool real de hilos Worker sobre SharedArrayBuffer + primer frame WebGL2
   * cuando aún no se ha depositado el binario compilado public/engine/game.wasm de reVC.
   */
  async function bootIsolatedRuntimeProbe({ canvas, poolSize, bootFiles, onProgress, onFirstFrame }) {
    const t0 = performance.now();
    onProgress?.({ stage: `Creando pool de ${poolSize} hilos con SharedArrayBuffer…`, percent: 55 });

    const sab = new SharedArrayBuffer(Int32Array.BYTES_PER_ELEMENT * (poolSize + 1));
    const view = new Int32Array(sab);
    const workerCode = `
      self.onmessage = (ev) => {
        const { sab, idx } = ev.data;
        const arr = new Int32Array(sab);
        Atomics.store(arr, idx + 1, 1);
        Atomics.add(arr, 0, 1);
        self.postMessage({ ready: true, idx });
      };
    `;
    const workerUrl = URL.createObjectURL(new Blob([workerCode], { type: 'application/javascript' }));
    const workers = [];
    try {
      await Promise.all(Array.from({ length: poolSize }, (_, idx) => new Promise((resolve, reject) => {
        const w = new Worker(workerUrl);
        workers.push(w);
        w.onmessage = () => resolve();
        w.onerror = (e) => reject(e);
        w.postMessage({ sab, idx });
      })));
    } finally {
      URL.revokeObjectURL(workerUrl);
    }

    const activeThreads = Atomics.load(view, 0);
    onProgress?.({ stage: `Pool activo (${activeThreads}/${poolSize} hilos) · inicializando WebGL2…`, percent: 85 });

    // Primer frame WebGL2 real (misma superficie que usa librw)
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false });
    let frameCount = 0;
    let rafId = 0;
    let running = true;

    if (gl) {
      const vs = gl.createShader(gl.VERTEX_SHADER);
      gl.shaderSource(vs, `#version 300 es
        in vec2 p; out vec2 uv;
        void main(){ uv = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }`);
      gl.compileShader(vs);
      const fs = gl.createShader(gl.FRAGMENT_SHADER);
      gl.shaderSource(fs, `#version 300 es
        precision highp float; in vec2 uv; uniform float u_t; out vec4 o;
        void main(){
          float wave = 0.5 + 0.5 * sin(uv.x * 6.0 + u_t) * cos(uv.y * 4.0 - u_t * 0.7);
          vec3 c1 = vec3(0.06, 0.06, 0.13);
          vec3 c2 = vec3(0.97, 0.66, 0.72);
          vec3 c3 = vec3(0.40, 0.89, 1.00);
          vec3 col = mix(c1, mix(c2, c3, uv.x), 0.25 + 0.18 * wave);
          o = vec4(col, 1.0);
        }`);
      gl.compileShader(fs);
      const prog = gl.createProgram();
      gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(prog, 'p');
      const uT = gl.getUniformLocation(prog, 'u_t');

      const draw = (now) => {
        if (!running) return;
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.useProgram(prog);
        gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
        gl.uniform1f(uT, now * 0.001);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        frameCount++;
        if (frameCount === 1) {
          const firstFrameMs = Math.round(performance.now() - t0);
          onProgress?.({ stage: `Primer frame WebGL2 renderizado (${firstFrameMs} ms)`, percent: 100 });
          onFirstFrame?.({ mode: 'runtime-probe', threads: activeThreads, bootFiles: bootFiles.length, firstFrameMs });
        }
        rafId = requestAnimationFrame(draw);
      };
      rafId = requestAnimationFrame(draw);
    }

    return {
      mode: 'runtime-probe',
      threads: activeThreads,
      bootFilesCount: bootFiles.length,
      stop() {
        running = false;
        cancelAnimationFrame(rafId);
        for (const w of workers) w.terminate();
      },
    };
  }

  /**
   * Arranque diferido del motor en /engine/game.js + /engine/game.wasm
   */
  async function boot({ canvas, onProgress, onFirstFrame } = {}) {
    // Regla estricta: nunca instanciar el módulo si crossOriginIsolated !== true
    assertIsolated();

    const poolSize = getThreadPoolSize();
    const bootFiles = await hydrateBootFilesFromOpfs(onProgress);

    // Verifica de forma diferida si existe el build real de reVC (/engine/game.js + /engine/game.wasm)
    let hasCompiledRevc = false;
    try {
      const [jsHead, wasmHead] = await Promise.all([
        fetch('/engine/game.js', { method: 'HEAD' }),
        fetch('/engine/game.wasm', { method: 'HEAD' }),
      ]);
      hasCompiledRevc = jsHead.ok && wasmHead.ok;
    } catch {}

    if (!hasCompiledRevc) {
      return bootIsolatedRuntimeProbe({ canvas, poolSize, bootFiles, onProgress, onFirstFrame });
    }

    // Carga diferida real del módulo Emscripten reVC
    onProgress?.({ stage: 'Descargando /engine/game.js + game.wasm (diferido)…', percent: 55 });
    await loadScriptDeferred('/engine/game.js');
    if (typeof window.createSilexiaEngine !== 'function') {
      throw new Error('/engine/game.js cargado pero no exporta createSilexiaEngine (revisa -sMODULARIZE=1 -sEXPORT_NAME=createSilexiaEngine).');
    }

    const t0 = performance.now();
    onProgress?.({ stage: `Instanciando reVC WASM (${poolSize} hilos -pthread)…`, percent: 75 });

    let firstFrameFired = false;
    const mod = await window.createSilexiaEngine({
      canvas,
      locateFile: (file) => `/engine/${file}`,
      pthreadPoolSize: poolSize,
      __silexiaBootFiles: bootFiles,
      print: (txt) => console.log('[reVC]', txt),
      printErr: (txt) => console.warn('[reVC]', txt),
      onRuntimeInitialized: () => {
        onProgress?.({ stage: 'Runtime reVC inicializado · esperando primer frame…', percent: 95 });
        requestAnimationFrame(() => {
          if (!firstFrameFired) {
            firstFrameFired = true;
            const firstFrameMs = Math.round(performance.now() - t0);
            onProgress?.({ stage: `Primer frame de reVC (${firstFrameMs} ms)`, percent: 100 });
            onFirstFrame?.({ mode: 'revc-wasm', threads: poolSize, bootFiles: bootFiles.length, firstFrameMs });
          }
        });
      },
    });

    return {
      mode: 'revc-wasm',
      threads: poolSize,
      module: mod,
      stop() {
        try { mod?._emscripten_force_exit?.(0); } catch {}
      },
    };
  }

  window.SilexiaEngine = {
    boot,
    assertIsolated,
    getThreadPoolSize,
    MAX_THREADS,
  };
})();
