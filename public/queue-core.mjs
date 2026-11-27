/**
 * Silexia Redes — Núcleo Instrumentado de Cola de Descarga de Chunks
 *
 * Invariantes estrictas:
 *  - Estado explícito por chunk: 'queued' | 'active' | 'verified' | 'failed'
 *  - Estado real de la cola: 'detenido' | 'activo' | 'estancado' | 'fallido' | 'completado'
 *  - Nunca muestra progreso ni velocidad sin evidencia real de bytes recibidos
 *  - Si pasan >= STALL_THRESHOLD_MS (2600 ms, garantizando < 3 s) sin recibir bytes
 *    habiendo trabajo pendiente/activo, marca 'estancado' con la causa exacta.
 */

export const CHUNK_STATES = Object.freeze({
  QUEUED: 'queued',
  ACTIVE: 'active',
  VERIFIED: 'verified',
  FAILED: 'failed',
});

export const STALL_THRESHOLD_MS = 2600; // < 3000 ms garantizado
const SPEED_WINDOW_MS = 2000;

export class DownloadQueueTracker {
  constructor({ debug = false, stallThresholdMs = STALL_THRESHOLD_MS, now = () => Date.now() } = {}) {
    this.debug = Boolean(debug);
    this.stallThresholdMs = stallThresholdMs;
    this.now = now;
    this.chunks = new Map(); // id -> chunkRecord
    this.samples = []; // [{ ts, bytes }]
    this.startedAt = 0;
    this.lastByteAt = 0;
    this.lastActivityAt = 0;
    this.lastCause = '';
    this.totalExpectedBytes = 0;
    this.verifiedNetworkBytes = 0;
    this.cachedBytes = 0;
  }

  log(...args) {
    if (this.debug) {
      console.log('[SilexiaQueue]', ...args);
    }
  }

  enqueue(chunkList = []) {
    const ts = this.now();
    if (!this.startedAt && chunkList.length > 0) {
      this.startedAt = ts;
      this.lastByteAt = ts;
      this.lastActivityAt = ts;
    }
    for (const c of chunkList) {
      const id = c.id || `${c.path}#${c.index ?? 0}`;
      const size = Math.max(0, Number(c.size) || 0);
      this.chunks.set(id, {
        id,
        path: c.path || id,
        index: c.index ?? 0,
        hash: c.hash || c.sha256 || '',
        url: c.url || '',
        size,
        bytesReceived: 0,
        fromCache: false,
        state: CHUNK_STATES.QUEUED,
        retries: 0,
        error: '',
        startedAt: 0,
        updatedAt: ts,
      });
      this.totalExpectedBytes += size;
      this.log(`queued -> ${id} (${size} B)`);
    }
  }

  markActive(id) {
    const rec = this.chunks.get(id);
    if (!rec) return;
    const ts = this.now();
    rec.state = CHUNK_STATES.ACTIVE;
    if (!rec.startedAt) rec.startedAt = ts;
    rec.updatedAt = ts;
    if (!this.lastByteAt) this.lastByteAt = ts;
    this.log(`active -> ${id}`);
  }

  recordBytes(id, deltaBytes) {
    const rec = this.chunks.get(id);
    if (!rec || deltaBytes <= 0) return;
    const ts = this.now();
    rec.bytesReceived = Math.min(rec.size || Number.MAX_SAFE_INTEGER, rec.bytesReceived + deltaBytes);
    rec.updatedAt = ts;
    this.lastByteAt = ts;
    this.lastActivityAt = ts;
    this.lastCause = '';
    this.samples.push({ ts, bytes: deltaBytes });
    this._pruneSamples(ts);
  }

  resetChunkBytes(id) {
    const rec = this.chunks.get(id);
    if (!rec) return;
    rec.bytesReceived = 0;
  }

  markRetry(id, attempt, maxRetries, cause) {
    const rec = this.chunks.get(id);
    if (!rec) return;
    rec.retries = attempt;
    rec.error = cause;
    rec.updatedAt = this.now();
    this.lastCause = `${cause} (reintento ${attempt}/${maxRetries})`;
    this.log(`retry ${attempt}/${maxRetries} -> ${id}: ${cause}`);
  }

  markVerified(id, { fromCache = false } = {}) {
    const rec = this.chunks.get(id);
    if (!rec) return;
    const ts = this.now();
    rec.state = CHUNK_STATES.VERIFIED;
    rec.fromCache = Boolean(fromCache);
    if (fromCache) {
      this.cachedBytes += rec.size;
      rec.bytesReceived = rec.size;
    } else {
      this.verifiedNetworkBytes += rec.bytesReceived;
      this.lastByteAt = ts;
    }
    rec.error = '';
    rec.updatedAt = ts;
    this.log(`verified (${fromCache ? 'OPFS' : 'red'}) -> ${id}`);
  }

  markFailed(id, cause) {
    const rec = this.chunks.get(id);
    if (!rec) return;
    rec.state = CHUNK_STATES.FAILED;
    rec.error = cause || 'error desconocido';
    rec.updatedAt = this.now();
    this.lastCause = rec.error;
    this.log(`failed -> ${id}: ${rec.error}`);
  }

  _pruneSamples(ts) {
    const cutoff = ts - SPEED_WINDOW_MS;
    while (this.samples.length > 0 && this.samples[0].ts < cutoff) {
      this.samples.shift();
    }
  }

  computeBps(ts = this.now()) {
    this._pruneSamples(ts);
    if (this.samples.length === 0) return 0;
    const sum = this.samples.reduce((acc, s) => acc + s.bytes, 0);
    if (sum <= 0) return 0;
    const spanMs = Math.max(250, ts - this.samples[0].ts);
    return (sum * 1000) / spanMs;
  }

  snapshot() {
    const ts = this.now();
    let queued = 0, active = 0, verified = 0, failed = 0;
    let evidenceBytes = 0;
    let networkBytes = 0;
    let latestError = '';

    for (const c of this.chunks.values()) {
      if (c.state === CHUNK_STATES.QUEUED) queued++;
      else if (c.state === CHUNK_STATES.ACTIVE) active++;
      else if (c.state === CHUNK_STATES.VERIFIED) verified++;
      else if (c.state === CHUNK_STATES.FAILED) failed++;

      if (c.error) latestError = c.error;
      // Solo contamos bytes con evidencia real (descargados o verificados por SHA-256 en OPFS)
      if (c.state === CHUNK_STATES.VERIFIED) {
        evidenceBytes += c.size;
        if (!c.fromCache) networkBytes += c.bytesReceived;
      } else if (c.bytesReceived > 0) {
        evidenceBytes += c.bytesReceived;
        networkBytes += c.bytesReceived;
      }
    }

    const totalChunks = this.chunks.size;
    const speedBps = this.computeBps(ts);
    const mbps = +((speedBps * 8) / 1_000_000).toFixed(2);
    const msSinceByte = this.lastByteAt ? ts - this.lastByteAt : 0;

    let queueStatus = 'detenido';
    let stallCause = '';

    if (totalChunks === 0) {
      queueStatus = 'detenido';
      stallCause = 'cola vacía';
    } else if (verified === totalChunks) {
      queueStatus = 'completado';
    } else if (active === 0 && queued === 0 && failed > 0) {
      queueStatus = 'fallido';
      stallCause = latestError || this.lastCause || 'error de descarga';
    } else if (active > 0 || queued > 0) {
      if (msSinceByte >= this.stallThresholdMs && speedBps === 0) {
        queueStatus = 'estancado';
        stallCause = this.lastCause || latestError || 'sin respuesta';
      } else if (speedBps > 0 || networkBytes > 0) {
        queueStatus = 'activo';
      } else {
        // Aún dentro de la ventana inicial antes de recibir primer byte: no falsificar progreso
        queueStatus = active > 0 ? 'conectando' : 'detenido';
      }
    } else {
      queueStatus = 'detenido';
    }

    // Nunca reportar >0% si no hay evidencia real de bytes
    const percent = this.totalExpectedBytes > 0 && evidenceBytes > 0
      ? Math.min(100, (evidenceBytes / this.totalExpectedBytes) * 100)
      : (totalChunks > 0 && verified === totalChunks && this.totalExpectedBytes === 0 ? 100 : 0);

    const remainingBytes = Math.max(0, this.totalExpectedBytes - evidenceBytes);
    const etaSec = speedBps > 1 ? remainingBytes / speedBps : 0;

    return {
      queueStatus,
      stallCause,
      stalled: queueStatus === 'estancado',
      msSinceByte,
      speedBps,
      mbps,
      etaSec,
      loadedBytes: evidenceBytes,
      totalBytes: this.totalExpectedBytes,
      percent,
      counts: { total: totalChunks, queued, active, verified, failed },
      chunks: Array.from(this.chunks.values()).map((c) => ({
        id: c.id,
        path: c.path,
        index: c.index,
        size: c.size,
        bytesReceived: c.bytesReceived,
        state: c.state,
        fromCache: c.fromCache,
        retries: c.retries,
        error: c.error,
      })),
    };
  }
}

/**
 * Ejecuta la descarga de una lista de chunks con concurrencia, timeout de respuesta
 * (< 3 s para detectar servidor apagado) e instrumentación completa.
 * Reutilizable tanto por opfs-worker.js como por los tests automatizados en Node.
 */
export async function downloadChunkWithTimeout(
  url,
  expectedSize,
  {
    fetchImpl = globalThis.fetch,
    onDelta,
    responseTimeoutMs = 2400,
    maxRetries = 3,
    backoffBaseMs = 250,
    rangeSliceBytes = 2 * 1024 * 1024,
    onRetry,
  } = {},
) {
  const out = new Uint8Array(expectedSize);
  let received = 0;
  if (expectedSize === 0) return out;

  while (received < expectedSize) {
    const sliceEnd = Math.min(expectedSize - 1, received + rangeSliceBytes - 1);
    let attempt = 0;
    let sliceOk = false;
    let lastErr = null;

    while (attempt < maxRetries && !sliceOk) {
      const startByte = received;
      const ac = new AbortController();
      const timer = setTimeout(() => ac.abort(new Error('sin respuesta')), responseTimeoutMs);

      try {
        const resp = await fetchImpl(url, {
          method: 'GET',
          headers: { Range: `bytes=${startByte}-${sliceEnd}` },
          signal: ac.signal,
        });
        clearTimeout(timer);

        if (!resp.ok && resp.status !== 206) {
          const httpErr = new Error(`HTTP ${resp.status}`);
          httpErr.httpStatus = resp.status;
          httpErr.noRetry = resp.status === 404 || resp.status === 403 || resp.status === 401;
          throw httpErr;
        }

        const reader = resp.body?.getReader?.();
        if (reader) {
          while (true) {
            const readTimer = setTimeout(() => ac.abort(new Error('sin respuesta')), responseTimeoutMs);
            let step;
            try {
              step = await reader.read();
            } finally {
              clearTimeout(readTimer);
            }
            if (step.done) break;
            const value = step.value;
            const n = Math.min(value.byteLength, expectedSize - received);
            if (n > 0) {
              out.set(value.subarray(0, n), received);
              received += n;
              onDelta?.(n);
            }
          }
        } else {
          const arr = new Uint8Array(await resp.arrayBuffer());
          const n = Math.min(arr.byteLength, expectedSize - received);
          if (n > 0) {
            out.set(arr.subarray(0, n), received);
            received += n;
            onDelta?.(n);
          }
        }

        sliceOk = (resp.status === 200 && startByte === 0)
          ? received >= expectedSize
          : (received >= sliceEnd + 1 || received >= expectedSize);
        if (!sliceOk) throw new Error('sin respuesta (corte de stream)');
      } catch (err) {
        clearTimeout(timer);
        const msg = err?.name === 'AbortError' || /abort|ECONNREFUSED|fetch failed|Failed to fetch|sin respuesta/i.test(String(err?.message || err))
          ? 'sin respuesta'
          : (err?.message || 'error de red');
        lastErr = new Error(msg);
        lastErr.noRetry = Boolean(err?.noRetry);
        lastErr.httpStatus = err?.httpStatus;

        if (lastErr.noRetry) throw lastErr;
        attempt++;
        if (attempt < maxRetries) {
          onRetry?.(attempt, maxRetries, msg);
          await new Promise((r) => setTimeout(r, backoffBaseMs * Math.pow(2, attempt - 1)));
        }
      }
    }

    if (!sliceOk) {
      throw lastErr || new Error('sin respuesta');
    }
  }

  return out;
}

/**
 * Descarga un chunk con soporte de failover automático entre espejos (mirrors[]).
 * Si el espejo 0 devuelve 404/429/sin respuesta, salta automáticamente al siguiente espejo
 * conservando la verificación SHA-256 intacta.
 */
export async function downloadChunkWithMirrors(chunkOrUrl, expectedSize, opts = {}) {
  const urls = Array.isArray(chunkOrUrl)
    ? chunkOrUrl
    : (typeof chunkOrUrl === 'string'
      ? [chunkOrUrl]
      : (Array.isArray(chunkOrUrl?.mirrors) && chunkOrUrl.mirrors.length ? chunkOrUrl.mirrors : [chunkOrUrl?.url]));

  let lastErr = new Error('sin espejos disponibles');
  for (let i = 0; i < urls.length; i++) {
    const u = urls[i];
    try {
      return await downloadChunkWithTimeout(u, expectedSize, opts);
    } catch (err) {
      lastErr = err;
      if (i < urls.length - 1) {
        opts.onRetry?.(i + 1, urls.length, `espejo ${i + 1} falló (${err.message}), saltando al espejo ${i + 2}`);
      }
    }
  }
  throw lastErr;
}
