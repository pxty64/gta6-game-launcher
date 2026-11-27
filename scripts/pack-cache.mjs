#!/usr/bin/env node
/**
 * Silexia Web Client — Content-Addressed Chunk Packager (Zero Dependencies)
 *
 * Arquitectura objetivo:
 *  - Trocea archivos en chunks inmutables de 1–8 MB (por defecto 4 MB)
 *  - Direccionamiento por contenido: cada chunk se guarda en public/chunks/<sha256>
 *    (deduplicación automática; en actualizaciones solo se descargan chunks nuevos)
 *  - Genera public/manifest.json con prioridades:
 *      · boot   (crítico: desbloquea el botón Iniciar en cuanto se verifica al 100%)
 *      · zones  (streaming progresivo al caminar / en segundo plano)
 *      · media  (radio, vídeos, galería HD — baja prioridad)
 *
 * Uso:
 *   node scripts/pack-cache.mjs
 *   node scripts/pack-cache.mjs --chunk-mb 4 --version v2.0.0
 *   node scripts/pack-cache.mjs --self-test
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');

export const DEFAULT_CHUNK_BYTES = 4 * 1024 * 1024; // 4 MiB (rango recomendado 1–8 MB)
export const MIN_CHUNK_BYTES = 1 * 1024 * 1024;
export const MAX_CHUNK_BYTES = 8 * 1024 * 1024;

function parseArgs(argv) {
  const opts = {
    cacheDir: path.join(PROJECT_ROOT, 'cache'),
    chunksDir: path.join(PROJECT_ROOT, 'public', 'chunks'),
    manifestPath: path.join(PROJECT_ROOT, 'public', 'manifest.json'),
    chunkBytes: DEFAULT_CHUNK_BYTES,
    buildVersion: '',
    mirrors: [],
    selfTest: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--cache' && argv[i + 1]) opts.cacheDir = path.resolve(argv[++i]);
    else if (a === '--chunks' && argv[i + 1]) opts.chunksDir = path.resolve(argv[++i]);
    else if (a === '--manifest' && argv[i + 1]) opts.manifestPath = path.resolve(argv[++i]);
    else if (a === '--chunk-mb' && argv[i + 1]) {
      const mb = Math.max(1, Math.min(8, Number(argv[++i]) || 4));
      opts.chunkBytes = Math.round(mb * 1024 * 1024);
    } else if (a === '--version' && argv[i + 1]) opts.buildVersion = argv[++i];
    else if (a === '--mirror' && argv[i + 1]) opts.mirrors.push(argv[++i].replace(/\/+$/, ''));
    else if (a === '--self-test') opts.selfTest = true;
  }
  return opts;
}

function walkFiles(dir, baseDir = dir, list = []) {
  if (!fs.existsSync(dir)) return list;
  const entries = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(full, baseDir, list);
    else if (entry.isFile()) {
      const rel = path.relative(baseDir, full).split(path.sep).join('/');
      list.push({ full, rel });
    }
  }
  return list;
}

function classifyPriority(relPath, size) {
  const lower = relPath.toLowerCase();
  if (lower.startsWith('boot/') || lower.startsWith('critical/') || lower.includes('/boot/') || lower.includes('/critical/')) {
    return 'boot';
  }
  if (lower.startsWith('zones/') || lower.includes('/zones/') || lower.startsWith('deferred/gallery/')) {
    return 'zones';
  }
  if (lower.startsWith('media/') || lower.startsWith('radio/') || lower.startsWith('deferred/video/')) {
    return 'media';
  }
  const ext = path.extname(lower);
  if (ext === '.mp4' || ext === '.webm' || ext === '.ogg' || ext === '.mp3' || ext === '.wav') return 'media';
  if (ext === '.wasm' || ext === '.json' || ext === '.scm' || ext === '.dat' || ext === '.cfg' || size <= 512 * 1024) return 'boot';
  return 'zones';
}

const PRIORITY_RANK = { boot: 0, zones: 1, media: 2 };

function sha256Buffer(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function writeCasChunks(srcFile, size, chunkBytes, chunksDir, activeHashes, mirrors = []) {
  const fullHash = crypto.createHash('sha256');
  const chunks = [];
  const totalChunks = Math.max(1, Math.ceil(size / chunkBytes));
  const fd = fs.openSync(srcFile, 'r');

  try {
    for (let idx = 0; idx < totalChunks; idx++) {
      const offset = idx * chunkBytes;
      const len = Math.max(0, Math.min(chunkBytes, size - offset));
      const buf = Buffer.allocUnsafe(len);
      let readTotal = 0;
      while (readTotal < len) {
        const n = fs.readSync(fd, buf, readTotal, len - readTotal, offset + readTotal);
        if (n <= 0) break;
        readTotal += n;
      }
      const slice = readTotal === len ? buf : buf.subarray(0, readTotal);
      fullHash.update(slice);
      const hash = sha256Buffer(slice);
      activeHashes.add(hash);

      const dest = path.join(chunksDir, hash);
      if (!fs.existsSync(dest)) {
        fs.writeFileSync(dest, slice);
      }

      const localUrl = `/chunks/${hash}`;
      const chunkMirrors = [localUrl, ...mirrors.map((base) => `${base}/${hash}`)];

      chunks.push({
        index: idx,
        hash,
        url: localUrl,
        mirrors: chunkMirrors,
        offset,
        size: slice.length,
        final: idx === totalChunks - 1,
      });
    }
  } finally {
    fs.closeSync(fd);
  }

  return { sha256: fullHash.digest('hex'), chunks };
}

export async function packCache({ cacheDir, chunksDir, manifestPath, chunkBytes = DEFAULT_CHUNK_BYTES, buildVersion = '', mirrors = [] }) {
  const discovered = walkFiles(cacheDir);
  if (discovered.length === 0) {
    throw new Error(`No se encontraron archivos en ${cacheDir}`);
  }

  fs.mkdirSync(chunksDir, { recursive: true });
  const activeHashes = new Set();

  const enriched = discovered.map((item) => {
    const size = fs.statSync(item.full).size;
    const priority = classifyPriority(item.rel, size);
    return { ...item, size, priority };
  });

  enriched.sort((a, b) => {
    const pr = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
    if (pr !== 0) return pr;
    if (a.size !== b.size) return a.size - b.size;
    return a.rel.localeCompare(b.rel);
  });

  const files = [];
  const priorities = {
    boot: { fileCount: 0, chunkCount: 0, totalBytes: 0 },
    zones: { fileCount: 0, chunkCount: 0, totalBytes: 0 },
    media: { fileCount: 0, chunkCount: 0, totalBytes: 0 },
  };
  const versionHasher = crypto.createHash('sha256');

  for (let i = 0; i < enriched.length; i++) {
    const item = enriched[i];
    const { sha256, chunks } = writeCasChunks(item.full, item.size, chunkBytes, chunksDir, activeHashes, mirrors);
    versionHasher.update(`${item.rel}:${item.size}:${sha256}\n`);

    // Mantiene compatibilidad con group ('critical' | 'deferred') + nueva priority ('boot' | 'zones' | 'media')
    const group = item.priority === 'boot' ? 'critical' : 'deferred';
    files.push({
      order: i,
      path: item.rel,
      vfsPath: `/gamefiles/${item.rel}`,
      size: item.size,
      sha256,
      priority: item.priority,
      group,
      chunked: chunks.length > 1,
      chunks,
      // Alias `parts` para compatibilidad retroactiva
      parts: chunks,
    });

    priorities[item.priority].fileCount += 1;
    priorities[item.priority].chunkCount += chunks.length;
    priorities[item.priority].totalBytes += item.size;
  }

  const version = buildVersion.trim() || `cas-${versionHasher.digest('hex').slice(0, 12)}`;
  for (const f of files) f.buildVersion = version;

  // Limpia chunks huérfanos que ya no referencia ningún archivo del manifest actual
  for (const entry of fs.readdirSync(chunksDir, { withFileTypes: true })) {
    if (entry.isFile() && !activeHashes.has(entry.name)) {
      fs.unlinkSync(path.join(chunksDir, entry.name));
    }
  }

  const groups = {
    critical: { fileCount: priorities.boot.fileCount, totalBytes: priorities.boot.totalBytes },
    deferred: {
      fileCount: priorities.zones.fileCount + priorities.media.fileCount,
      totalBytes: priorities.zones.totalBytes + priorities.media.totalBytes,
    },
  };

  const manifest = {
    schema: 'silexia-cas-manifest/v2',
    buildVersion: version,
    generatedAt: new Date().toISOString(),
    chunkSizeBytes: chunkBytes,
    uniqueChunks: activeHashes.size,
    totalBytes: priorities.boot.totalBytes + priorities.zones.totalBytes + priorities.media.totalBytes,
    priorities,
    groups,
    files,
  };

  fs.mkdirSync(path.dirname(manifestPath), { recursive: true });
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  return manifest;
}

async function runSelfTest() {
  const tmpBase = fs.mkdtempSync(path.join(os.tmpdir(), 'silexia-cas-test-'));
  try {
    const tmpCache = path.join(tmpBase, 'cache');
    const tmpChunks = path.join(tmpBase, 'chunks');
    const tmpManifest = path.join(tmpBase, 'manifest.json');
    fs.mkdirSync(path.join(tmpCache, 'boot'), { recursive: true });
    fs.mkdirSync(path.join(tmpCache, 'zones'), { recursive: true });
    fs.mkdirSync(path.join(tmpCache, 'media'), { recursive: true });

    fs.writeFileSync(path.join(tmpCache, 'boot', 'main.json'), JSON.stringify({ engine: 're3-wasm', boot: true }));
    // Archivo de 9.5 MB troceado en 3 chunks de 4 MB + 4 MB + 1.5 MB con contenido repetible para probar deduplicación
    const block = Buffer.alloc(4 * 1024 * 1024, 0x42);
    const tail = Buffer.alloc(1536 * 1024, 0x24);
    const big = Buffer.concat([block, block, tail]);
    fs.writeFileSync(path.join(tmpCache, 'zones', 'island_01.bin'), big);

    const manifest = await packCache({
      cacheDir: tmpCache,
      chunksDir: tmpChunks,
      manifestPath: tmpManifest,
      chunkBytes: 4 * 1024 * 1024,
      buildVersion: 'selftest-cas',
    });

    const z = manifest.files.find((f) => f.path === 'zones/island_01.bin');
    if (!z || z.chunks.length !== 3 || !z.chunks[2].final) {
      throw new Error('Fallo en troceado CAS de 4 MB');
    }
    // Chunk 0 y Chunk 1 son idénticos -> deben compartir exactamente el mismo SHA-256 (deduplicación CAS)
    if (z.chunks[0].hash !== z.chunks[1].hash) {
      throw new Error('Fallo en deduplicación CAS por SHA-256');
    }
    const reassembled = Buffer.concat(z.chunks.map((c) => fs.readFileSync(path.join(tmpChunks, c.hash))));
    if (sha256Buffer(reassembled) !== z.sha256) {
      throw new Error('SHA-256 reensamblado no coincide');
    }
    console.log(`[pack-cache] SELF-TEST OK: 3 chunks CAS (dedup ${manifest.uniqueChunks} únicos), final:true + SHA-256 verificado.`);
  } finally {
    fs.rmSync(tmpBase, { recursive: true, force: true });
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.selfTest) {
    await runSelfTest();
  } else {
    const m = await packCache(opts);
    const mb = (b) => (b / (1024 * 1024)).toFixed(2);
    console.log(`[pack-cache] schema: ${m.schema} · buildVersion: ${m.buildVersion}`);
    console.log(`[pack-cache] boot:  ${m.priorities.boot.fileCount} archivos (${mb(m.priorities.boot.totalBytes)} MB)`);
    console.log(`[pack-cache] zones: ${m.priorities.zones.fileCount} archivos (${mb(m.priorities.zones.totalBytes)} MB)`);
    console.log(`[pack-cache] media: ${m.priorities.media.fileCount} archivos (${mb(m.priorities.media.totalBytes)} MB)`);
    console.log(`[pack-cache] chunks únicos CAS (4 MB máx): ${m.uniqueChunks} -> ${opts.chunksDir}`);
  }
}
