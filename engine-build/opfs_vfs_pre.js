/**
 * Silexia Emscripten --pre-js Hook: VFS /gamefiles y /saves sobre OPFS
 *
 * Sin --preload-file: monta /gamefiles y /saves en el FS de Emscripten leyendo
 * bajo demanda desde window.assetLoader (OPFS createSyncAccessHandle en Worker).
 */

/* global Module */
Module.preRun = Module.preRun || [];
Module.preRun.push(function mountSilexiaOpfsVfs() {
  if (typeof self !== 'undefined' && self.crossOriginIsolated !== true) {
    throw new Error('[Silexia reVC] Abortado: crossOriginIsolated !== true. Abre /diag para ver la causa.');
  }

  const FS = Module.FS;
  if (!FS) return;

  const ensureDir = (dir) => {
    const parts = dir.split('/').filter(Boolean);
    let cur = '';
    for (const p of parts) {
      cur += '/' + p;
      try { FS.mkdir(cur); } catch {}
    }
  };

  ensureDir('/gamefiles');
  ensureDir('/saves');

  // Hidrata en el MEMFS de trabajo los archivos boot ya verificados en OPFS que pase loader.js
  const preloaded = Module.__silexiaBootFiles || [];
  for (const item of preloaded) {
    const full = item.vfsPath.startsWith('/') ? item.vfsPath : `/gamefiles/${item.path}`;
    const dir = full.slice(0, full.lastIndexOf('/'));
    if (dir) ensureDir(dir);
    FS.writeFile(full, new Uint8Array(item.bytes));
  }

  // Intercepta lecturas bajo demanda si el motor pide un archivo que aún no estaba hidratado
  Module.__silexiaHydrateFile = async function hydrateFromOpfs(vfsPath) {
    if (!globalThis.assetLoader?.ensureFile) return false;
    const bytes = await globalThis.assetLoader.ensureFile(vfsPath);
    const full = vfsPath.startsWith('/') ? vfsPath : `/gamefiles/${vfsPath}`;
    const dir = full.slice(0, full.lastIndexOf('/'));
    if (dir) ensureDir(dir);
    FS.writeFile(full, bytes);
    return true;
  };

  try { FS.chdir('/gamefiles'); } catch {}
});
