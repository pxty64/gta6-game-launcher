/**
 * Silexia Web Client — Dedicated OPFS Download & VFS Worker (ES Module)
 *
 * - Usa FileSystemFileHandle.createSyncAccessHandle() dentro del Worker
 * - Instrumentación completa por chunk mediante DownloadQueueTracker (queued / active / verified / failed)
 * - Heartbeat cada 250 ms: si pasan >= 2.6 s (< 3 s) sin bytes, marca 'estancado' con causa exacta
 * - Nunca reporta progreso ni velocidad sin evidencia real de bytes
 * - Modo debug a consola activable con debug: true
 */

import { DownloadQueueTracker, downloadChunkWithMirrors } from './queue-core.mjs';

const DEFAULT_CONCURRENCY = 8;
const SLOW_WARNING_MS = 20_000;

// ── SHA-256 (crypto.subtle primario + fallback JS puro) ──────────────────────
const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function sha256Pure(bytes) {
  const l = bytes.length;
  const bitLen = l * 8;
  const padLen = ((l + 9 + 63) >> 6) << 6;
  const buf = new Uint8Array(padLen);
  buf.set(bytes);
  buf[l] = 0x80;
  const dv = new DataView(buf.buffer);
  dv.setUint32(padLen - 8, Math.floor(bitLen / 0x100000000), false);
  dv.setUint32(padLen - 4, bitLen >>> 0, false);

  let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
  let h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
  const w = new Uint32Array(64);
  for (let off = 0; off < padLen; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = dv.getUint32(off + i * 4, false);
    for (let i = 16; i < 64; i++) {
      const s0 = ((w[i - 15] >>> 7) | (w[i - 15] << 25)) ^ ((w[i - 15] >>> 18) | (w[i - 15] << 14)) ^ (w[i - 15] >>> 3);
      const s1 = ((w[i - 2] >>> 17) | (w[i - 2] << 15)) ^ ((w[i - 2] >>> 19) | (w[i - 2] << 13)) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
    for (let i = 0; i < 64; i++) {
      const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      const ch = (e & f) ^ (~e & g);
      const t1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) >>> 0;
      h = g; g = f; f = e; e = (d + t1) >>> 0;
      d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
  }
  return [h0, h1, h2, h3, h4, h5, h6, h7].map((v) => v.toString(16).padStart(8, '0')).join('');
}

async function sha256Hex(uint8) {
  if (self.crypto?.subtle?.digest) {
    const d = await self.crypto.subtle.digest('SHA-256', uint8);
    return Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, '0')).join('');
  }
  return sha256Pure(uint8);
}

// ── OPFS con createSyncAccessHandle() ────────────────────────────────────────
const memStore = new Map();
let rootPromise = null;
let syncAccessSupported = null;

async function getRoot() {
  if (!rootPromise) {
    rootPromise = (async () => {
      if (!navigator.storage?.getDirectory) return null;
      try { return await navigator.storage.getDirectory(); } catch { return null; }
    })();
  }
  return rootPromise;
}

async function resolveHandle(root, relKey, create) {
  const parts = relKey.split('/').filter(Boolean);
  const name = parts.pop();
  let dir = root;
  for (const seg of parts) dir = await dir.getDirectoryHandle(seg, { create });
  return { dir, name };
}

async function opfsRead(relKey) {
  const root = await getRoot();
  if (!root) return memStore.get(relKey) || null;
  try {
    const { dir, name } = await resolveHandle(root, relKey, false);
    const fh = await dir.getFileHandle(name, { create: false });
    if (typeof fh.createSyncAccessHandle === 'function') {
      const access = await fh.createSyncAccessHandle();
      try {
        syncAccessSupported = true;
        const size = access.getSize();
        const out = new Uint8Array(size);
        if (size > 0) access.read(out, { at: 0 });
        return out;
      } finally {
        access.close();
      }
    }
    const file = await fh.getFile();
    return new Uint8Array(await file.arrayBuffer());
  } catch {
    return null;
  }
}

async function opfsWrite(relKey, uint8) {
  const root = await getRoot();
  if (!root) {
    memStore.set(relKey, uint8);
    return 'memory';
  }
  const { dir, name } = await resolveHandle(root, relKey, true);
  const fh = await dir.getFileHandle(name, { create: true });

  if (typeof fh.createSyncAccessHandle === 'function') {
    const access = await fh.createSyncAccessHandle();
    try {
      syncAccessSupported = true;
      access.truncate(0);
      if (uint8.byteLength > 0) access.write(uint8, { at: 0 });
      access.flush();
      return 'opfs-sync';
    } finally {
      access.close();
    }
  }
  syncAccessSupported = false;
  const w = await fh.createWritable();
  await w.write(uint8);
  await w.close();
  return 'opfs-writable';
}

async function opfsDelete(relKey) {
  memStore.delete(relKey);
  const root = await getRoot();
  if (!root) return;
  try {
    const { dir, name } = await resolveHandle(root, relKey, false);
    await dir.removeEntry(name);
  } catch {}
}

async function opfsClearAll() {
  memStore.clear();
  const root = await getRoot();
  if (!root) return;
  for await (const [name] of root.entries()) {
    await root.removeEntry(name, { recursive: true });
  }
}

const fileKey = (entry) => `gamefiles/${entry.path}`;
const chunkIdOf = (entry, chunk) => `${entry.path}#${chunk.index ?? 0}`;

async function processFileInstrumented(entry, tracker, emit) {
  const key = fileKey(entry);
  const chunks = (entry.chunks || entry.parts || []).slice().sort((a, b) => a.index - b.index);

  // 1) OPFS-first con verificación SHA-256
  const existing = await opfsRead(key);
  if (existing && existing.byteLength === entry.size) {
    const hash = await sha256Hex(existing);
    if (hash === entry.sha256) {
      for (const c of chunks) tracker.markVerified(chunkIdOf(entry, c), { fromCache: true });
      emit();
      return { fromCache: true, bytes: existing, storage: syncAccessSupported ? 'opfs-sync' : 'opfs' };
    }
    await opfsDelete(key);
  }

  // 2) Descarga chunk a chunk con instrumentación y reintento SHA-256
  for (let pass = 1; pass <= 2; pass++) {
    const assembled = new Uint8Array(entry.size);
    let integrityFailed = false;

    for (const chunk of chunks) {
      const cid = chunkIdOf(entry, chunk);
      tracker.markActive(cid);
      emit();

      try {
        const chunkBytes = await downloadChunkWithMirrors(chunk, chunk.size, {
          responseTimeoutMs: 2400,
          maxRetries: 3,
          backoffBaseMs: 300,
          onDelta: (n) => {
            tracker.recordBytes(cid, n);
            emit();
          },
          onRetry: (attempt, maxR, cause) => {
            tracker.markRetry(cid, attempt, maxR, cause);
            emit();
          },
        });

        const expectedHash = chunk.hash || chunk.sha256;
        if (expectedHash) {
          const got = await sha256Hex(chunkBytes);
          if (got !== expectedHash) {
            tracker.resetChunkBytes(cid);
            tracker.markFailed(cid, 'SHA-256 inválido');
            integrityFailed = true;
            emit();
            break;
          }
        }
        assembled.set(chunkBytes, chunk.offset);
        tracker.markVerified(cid, { fromCache: false });
        emit();
        if (chunk.final) break;
      } catch (err) {
        tracker.markFailed(cid, err?.message || 'sin respuesta');
        emit();
        throw err;
      }
    }

    if (!integrityFailed) {
      const fullDigest = await sha256Hex(assembled);
      if (fullDigest === entry.sha256) {
        const storage = await opfsWrite(key, assembled);
        return { fromCache: false, bytes: assembled, storage };
      }
    }

    await opfsDelete(key);
    for (const c of chunks) tracker.resetChunkBytes(chunkIdOf(entry, c));
    emit({ warning: `SHA-256 inválido en ${entry.path} — reintentando (${pass}/2)` });
  }

  throw new Error(`SHA-256 inválido en ${entry.path}`);
}

self.onmessage = async (ev) => {
  const { id, cmd, payload } = ev.data || {};
  const postProgress = (data) => self.postMessage({ id, type: 'progress', data });
  const postDone = (data) => self.postMessage({ id, type: 'done', data });
  const postError = (err) => self.postMessage({ id, type: 'error', error: err?.message || String(err) });

  try {
    if (cmd === 'verifyCache') {
      const { manifest } = payload;
      const files = manifest.files || [];
      let verified = 0, corrupted = 0, missing = 0, cachedBytes = 0;
      for (let i = 0; i < files.length; i++) {
        const f = files[i];
        const data = await opfsRead(fileKey(f));
        if (!data) missing++;
        else if (data.byteLength === f.size && (await sha256Hex(data)) === f.sha256) {
          verified++;
          cachedBytes += f.size;
        } else {
          corrupted++;
          await opfsDelete(fileKey(f));
        }
        postProgress({ checked: i + 1, total: files.length, verified, corrupted, missing, cachedBytes, syncAccess: syncAccessSupported });
      }
      postDone({ verified, corrupted, missing, total: files.length, cachedBytes, syncAccess: syncAccessSupported });
      return;
    }

    if (cmd === 'preload') {
      const { manifest, target, concurrency = DEFAULT_CONCURRENCY, debug = false } = payload;
      const files = (manifest.files || []).filter((f) => {
        if (target === 'all') return true;
        if (target === 'critical' || target === 'boot') return f.priority === 'boot' || f.group === 'critical';
        if (target === 'deferred') return f.priority !== 'boot' && f.group === 'deferred';
        return f.priority === target;
      }).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

      const tracker = new DownloadQueueTracker({ debug });
      const flatChunks = [];
      for (const f of files) {
        const list = (f.chunks || f.parts || []).slice().sort((a, b) => a.index - b.index);
        for (const c of list) {
          flatChunks.push({ id: chunkIdOf(f, c), path: f.path, index: c.index, hash: c.hash || c.sha256, url: c.url, size: c.size });
        }
      }
      tracker.enqueue(flatChunks);

      const startedAt = Date.now();
      let completedFiles = 0, cachedFiles = 0, currentFile = '', finished = false;
      let storageBackend = 'opfs';

      const emit = (extra = {}) => {
        const snap = tracker.snapshot();
        const elapsedMs = Date.now() - startedAt;
        const slowWarning = (target === 'boot' || target === 'critical') && !finished && elapsedMs >= SLOW_WARNING_MS;
        postProgress({
          group: target,
          buildVersion: manifest.buildVersion,
          status: finished ? (snap.counts.failed > 0 ? 'error' : 'ready') : 'loading',
          queueStatus: snap.queueStatus,
          stallCause: snap.stallCause,
          stalled: snap.stalled,
          mbps: snap.mbps,
          speedBps: snap.speedBps,
          etaSec: snap.etaSec,
          loadedBytes: snap.loadedBytes,
          totalBytes: snap.totalBytes,
          percent: snap.percent,
          counts: snap.counts,
          chunks: snap.chunks,
          completedFiles,
          totalFiles: files.length,
          cachedFiles,
          currentFile,
          elapsedMs,
          slowWarning,
          storageBackend,
          ...extra,
        });
      };

      // Cola vacía: reportar 'detenido' inmediatamente sin mentir progreso
      if (files.length === 0) {
        finished = true;
        emit();
        postDone({ ok: true, group: target, totalFiles: 0, totalBytes: 0, cachedFiles: 0, queueStatus: 'detenido', storageBackend });
        return;
      }

      // Heartbeat cada 250 ms para detectar estancamiento en < 3 s aunque fetch quede colgado
      const heartbeat = setInterval(() => {
        if (!finished) emit();
      }, 250);

      emit();

      let nextIdx = 0;
      let fatal = null;
      const pool = Math.min(Math.max(1, Math.min(10, concurrency)), files.length);

      async function workerLoop() {
        while (!fatal) {
          const idx = nextIdx++;
          if (idx >= files.length) return;
          const entry = files[idx];
          currentFile = entry.path;
          try {
            const res = await processFileInstrumented(entry, tracker, emit);
            storageBackend = res.storage;
            if (res.fromCache) cachedFiles++;
            completedFiles++;
            emit();
          } catch (err) {
            fatal = err;
            emit({ error: err?.message || 'sin respuesta' });
            return;
          }
        }
      }

      try {
        await Promise.all(Array.from({ length: pool }, () => workerLoop()));
        finished = true;
        clearInterval(heartbeat);
        emit();
        if (fatal) throw fatal;
        postDone({ ok: true, group: target, buildVersion: manifest.buildVersion, totalFiles: files.length, totalBytes: tracker.totalExpectedBytes, cachedFiles, storageBackend });
      } catch (err) {
        finished = true;
        clearInterval(heartbeat);
        postError(err);
      }
      return;
    }

    if (cmd === 'ensureFile') {
      const { entry, debug = false } = payload;
      const tracker = new DownloadQueueTracker({ debug });
      const list = (entry.chunks || entry.parts || []).slice().sort((a, b) => a.index - b.index);
      tracker.enqueue(list.map((c) => ({ id: chunkIdOf(entry, c), path: entry.path, index: c.index, hash: c.hash || c.sha256, url: c.url, size: c.size })));
      const res = await processFileInstrumented(entry, tracker, () => postProgress(tracker.snapshot()));
      const copy = res.bytes.slice();
      self.postMessage({ id, type: 'done', data: { path: entry.path, fromCache: res.fromCache, buffer: copy.buffer } }, [copy.buffer]);
      return;
    }

    if (cmd === 'readFile') {
      const bytes = await opfsRead(`gamefiles/${payload.path}`);
      if (!bytes) { postDone({ found: false }); return; }
      const copy = bytes.slice();
      self.postMessage({ id, type: 'done', data: { found: true, buffer: copy.buffer } }, [copy.buffer]);
      return;
    }

    if (cmd === 'clearCache') {
      await opfsClearAll();
      postDone({ ok: true });
      return;
    }

    if (cmd === 'saveWrite') {
      const { profile = 'default', slot = 'slot0.sav', buffer } = payload;
      const safeP = String(profile).replace(/[^a-z0-9_-]/gi, '_');
      const safeS = String(slot).replace(/[^a-z0-9._-]/gi, '_');
      const storage = await opfsWrite(`saves/${safeP}/${safeS}`, new Uint8Array(buffer));
      postDone({ ok: true, key: `saves/${safeP}/${safeS}`, storage });
      return;
    }

    if (cmd === 'saveRead') {
      const { profile = 'default', slot = 'slot0.sav' } = payload;
      const safeP = String(profile).replace(/[^a-z0-9_-]/gi, '_');
      const safeS = String(slot).replace(/[^a-z0-9._-]/gi, '_');
      const bytes = await opfsRead(`saves/${safeP}/${safeS}`);
      if (!bytes) { postDone({ found: false }); return; }
      const copy = bytes.slice();
      self.postMessage({ id, type: 'done', data: { found: true, buffer: copy.buffer } }, [copy.buffer]);
      return;
    }

    throw new Error(`Comando desconocido: ${cmd}`);
  } catch (err) {
    postError(err);
  }
};
