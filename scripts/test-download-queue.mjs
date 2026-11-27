#!/usr/bin/env node
/**
 * Silexia Redes — Tests automatizados de la cola de descarga instrumentada
 *
 * Cubre:
 *  1. Cola vacía -> estado 'detenido', 0 Mbps, 0% (nunca progreso falso)
 *  2. Cola estancada (servidor apagado / respuesta colgada) -> 'estancado: sin respuesta' en < 3 segundos
 *  3. Error HTTP 404 -> chunk en estado 'failed' con causa 'HTTP 404', 0% progreso falso
 *  4. Descarga real con Range 206 + verificación de bytes -> queued -> active -> verified
 */

import assert from 'node:assert/strict';
import http from 'node:http';
import { DownloadQueueTracker, downloadChunkWithTimeout, downloadChunkWithMirrors } from '../public/queue-core.mjs';

async function testEmptyQueue() {
  const tracker = new DownloadQueueTracker();
  tracker.enqueue([]);
  const snap = tracker.snapshot();
  assert.equal(snap.queueStatus, 'detenido', 'Cola vacía debe reportar detenido');
  assert.equal(snap.mbps, 0, 'Cola vacía debe marcar 0 Mbps');
  assert.equal(snap.percent, 0, 'Cola vacía no puede mostrar progreso falso');
  assert.equal(snap.counts.total, 0);
  console.log('  [PASS] 1. Cola vacía -> detenido, 0 Mbps, 0%');
}

async function testStalledServerSilentUnder3s() {
  // Servidor que acepta la conexión TCP pero nunca responde (simula servidor colgado/sin respuesta)
  const sockets = new Set();
  const silentServer = http.createServer((req, res) => {
    sockets.add(res.socket);
    // Intencionalmente nunca enviamos headers ni bytes
  });
  await new Promise((r) => silentServer.listen(0, '127.0.0.1', r));
  const { port } = silentServer.address();

  try {
    const tracker = new DownloadQueueTracker({ stallThresholdMs: 2500 });
    tracker.enqueue([{ id: 'zones/map.bin#0', path: 'zones/map.bin', index: 0, url: `http://127.0.0.1:${port}/chunks/dead`, size: 1024 * 1024 }]);
    tracker.markActive('zones/map.bin#0');

    const t0 = Date.now();
    let stalledAtMs = null;
    let stalledSnap = null;

    const checker = setInterval(() => {
      const s = tracker.snapshot();
      if (s.queueStatus === 'estancado' && stalledAtMs === null) {
        stalledAtMs = Date.now() - t0;
        stalledSnap = s;
      }
    }, 100);

    let caughtErr = null;
    try {
      await downloadChunkWithTimeout(`http://127.0.0.1:${port}/chunks/dead`, 1024 * 1024, {
        responseTimeoutMs: 1200,
        maxRetries: 2,
        backoffBaseMs: 200,
        onDelta: (n) => tracker.recordBytes('zones/map.bin#0', n),
        onRetry: (att, max, cause) => tracker.markRetry('zones/map.bin#0', att, max, cause),
      });
    } catch (err) {
      caughtErr = err;
    } finally {
      clearInterval(checker);
    }

    assert.ok(caughtErr, 'Debe lanzar error cuando el servidor no responde');
    assert.ok(stalledAtMs !== null && stalledAtMs < 3000, `Debe detectar estancado en < 3000 ms (tardó ${stalledAtMs} ms)`);
    assert.equal(stalledSnap.queueStatus, 'estancado');
    assert.match(stalledSnap.stallCause, /sin respuesta/i);
    assert.equal(stalledSnap.percent, 0, 'Sin bytes reales el progreso debe permanecer en 0%');
    assert.equal(stalledSnap.mbps, 0);
    console.log(`  [PASS] 2. Servidor sin respuesta -> "estancado: ${stalledSnap.stallCause}" en ${stalledAtMs} ms (< 3000 ms)`);
  } finally {
    for (const s of sockets) s.destroy();
    silentServer.close();
  }
}

async function test404Error() {
  const srv = http.createServer((req, res) => {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not Found');
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const { port } = srv.address();

  try {
    const tracker = new DownloadQueueTracker();
    tracker.enqueue([{ id: 'boot/missing.dat#0', path: 'boot/missing.dat', index: 0, url: `http://127.0.0.1:${port}/chunks/404`, size: 4096 }]);
    tracker.markActive('boot/missing.dat#0');

    let err = null;
    try {
      await downloadChunkWithTimeout(`http://127.0.0.1:${port}/chunks/404`, 4096, {
        onDelta: (n) => tracker.recordBytes('boot/missing.dat#0', n),
      });
    } catch (e) {
      err = e;
      tracker.markFailed('boot/missing.dat#0', e.message);
    }

    const snap = tracker.snapshot();
    assert.ok(err && err.message.includes('HTTP 404'), 'Debe capturar HTTP 404');
    assert.equal(snap.queueStatus, 'fallido');
    assert.equal(snap.stallCause, 'HTTP 404');
    assert.equal(snap.counts.failed, 1);
    assert.equal(snap.percent, 0, 'Un 404 nunca debe marcar progreso > 0%');
    assert.equal(snap.chunks[0].state, 'failed');
    assert.equal(snap.chunks[0].error, 'HTTP 404');
    console.log('  [PASS] 3. Error HTTP 404 -> estado failed, causa "HTTP 404", 0% progreso');
  } finally {
    srv.close();
  }
}

async function testValidTransfer() {
  const payload = Buffer.alloc(64 * 1024, 0x5a);
  const srv = http.createServer((req, res) => {
    res.writeHead(206, {
      'Content-Range': `bytes 0-${payload.length - 1}/${payload.length}`,
      'Content-Length': String(payload.length),
      'Accept-Ranges': 'bytes',
    });
    res.end(payload);
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const { port } = srv.address();

  try {
    const tracker = new DownloadQueueTracker();
    tracker.enqueue([{ id: 'boot/ok.bin#0', path: 'boot/ok.bin', index: 0, url: `http://127.0.0.1:${port}/chunks/ok`, size: payload.length }]);
    assert.equal(tracker.snapshot().counts.queued, 1);
    tracker.markActive('boot/ok.bin#0');
    assert.equal(tracker.snapshot().counts.active, 1);

    const out = await downloadChunkWithTimeout(`http://127.0.0.1:${port}/chunks/ok`, payload.length, {
      onDelta: (n) => tracker.recordBytes('boot/ok.bin#0', n),
    });
    assert.equal(out.byteLength, payload.length);
    tracker.markVerified('boot/ok.bin#0', { fromCache: false });

    const snap = tracker.snapshot();
    assert.equal(snap.queueStatus, 'completado');
    assert.equal(snap.counts.verified, 1);
    assert.equal(snap.percent, 100);
    assert.ok(snap.mbps > 0, 'Debe medir velocidad real > 0 Mbps');
    console.log(`  [PASS] 4. Descarga real 206 -> queued -> active -> verified (${snap.mbps} Mbps)`);
  } finally {
    srv.close();
  }
}

async function testMirrorFailover() {
  const payload = Buffer.alloc(16 * 1024, 0x3c);
  const badSrv = http.createServer((req, res) => { res.writeHead(404); res.end('missing'); });
  const goodSrv = http.createServer((req, res) => {
    res.writeHead(206, {
      'Content-Range': `bytes 0-${payload.length - 1}/${payload.length}`,
      'Content-Length': String(payload.length),
      'Accept-Ranges': 'bytes',
    });
    res.end(payload);
  });
  await new Promise((r) => badSrv.listen(0, '127.0.0.1', r));
  await new Promise((r) => goodSrv.listen(0, '127.0.0.1', r));
  try {
    const pBad = badSrv.address().port;
    const pGood = goodSrv.address().port;
    let jumped = false;
    const out = await downloadChunkWithMirrors(
      { mirrors: [`http://127.0.0.1:${pBad}/chunks/abc`, `http://127.0.0.1:${pGood}/chunks/abc`] },
      payload.length,
      { onRetry: () => { jumped = true; } },
    );
    assert.equal(out.byteLength, payload.length);
    assert.ok(jumped, 'Debe saltar del espejo 1 (404) al espejo 2');
    console.log('  [PASS] 5. Failover multi-espejo -> espejo 1 (404) salta a espejo 2 (206 OK)');
  } finally {
    badSrv.close();
    goodSrv.close();
  }
}

console.log('\n[SilexiaQueue] Ejecutando suite de tests de cola de descarga...');
await testEmptyQueue();
await testStalledServerSilentUnder3s();
await test404Error();
await testValidTransfer();
await testMirrorFailover();
console.log('[SilexiaQueue] TODOS LOS TESTS PASARON OK\n');
