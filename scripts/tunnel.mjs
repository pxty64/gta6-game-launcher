#!/usr/bin/env node
/**
 * Silexia — Túnel HTTPS de desarrollo con cloudflared
 *
 * Expone http://localhost:6060 a través de un túnel HTTPS automático (*.trycloudflare.com)
 * conservando COOP: same-origin, COEP: credentialless, CORP: cross-origin y HSTS.
 *
 * Uso:
 *   node scripts/tunnel.mjs            -> arranca el túnel
 *   node scripts/tunnel.mjs --install  -> descarga cloudflared-windows-amd64.exe oficial en ./tools/
 */

import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const TOOLS_DIR = path.join(ROOT, 'tools');
const LOCAL_BIN = path.join(TOOLS_DIR, process.platform === 'win32' ? 'cloudflared.exe' : 'cloudflared');
const TARGET_URL = process.env.TUNNEL_TARGET || `http://localhost:${process.env.PORT || 6060}`;

function findCloudflared() {
  if (fs.existsSync(LOCAL_BIN)) return LOCAL_BIN;
  const probe = spawnSync(process.platform === 'win32' ? 'where' : 'which', ['cloudflared'], { encoding: 'utf8' });
  if (probe.status === 0 && probe.stdout.trim()) return probe.stdout.trim().split(/\r?\n/)[0];
  return null;
}

async function installCloudflared() {
  if (process.platform !== 'win32') {
    console.error('Instalación automática implementada para Windows. En Linux/macOS instala cloudflared desde https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/');
    process.exit(1);
  }
  const url = 'https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe';
  console.log(`[tunnel] Descargando binario oficial de Cloudflare: ${url}`);
  fs.mkdirSync(TOOLS_DIR, { recursive: true });
  const resp = await fetch(url, { redirect: 'follow' });
  if (!resp.ok) throw new Error(`HTTP ${resp.status} descargando cloudflared`);
  const buf = Buffer.from(await resp.arrayBuffer());
  fs.writeFileSync(LOCAL_BIN, buf);
  console.log(`[tunnel] Guardado en ${LOCAL_BIN} (${(buf.length / (1024 * 1024)).toFixed(1)} MB)`);
  return LOCAL_BIN;
}

let bin = findCloudflared();
if (process.argv.includes('--install')) {
  bin = await installCloudflared();
  if (process.argv.includes('--only-install')) process.exit(0);
}

if (!bin) {
  console.error('\n[tunnel] No se encontró cloudflared en PATH ni en ./tools/cloudflared.exe.');
  console.error('  Instálalo con uno de estos comandos:');
  console.error('    node scripts/tunnel.mjs --install');
  console.error('    winget install --id Cloudflare.cloudflared -e\n');
  process.exit(1);
}

console.log(`\n  ✦ Silexia HTTPS Tunnel (cloudflared) -> ${TARGET_URL}`);
console.log('  ✦ En Brave: recuerda BAJAR Shields (OFF) para la URL del túnel (Shields estricto rompe COEP credentialless).\n');

const proc = spawn(bin, ['tunnel', '--no-autoupdate', '--url', TARGET_URL], {
  stdio: ['ignore', 'pipe', 'pipe'],
});

let printedUrl = false;
const onOutput = (chunk) => {
  const txt = chunk.toString('utf8');
  process.stdout.write(txt);
  if (!printedUrl) {
    const m = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/i.exec(txt);
    if (m) {
      printedUrl = true;
      const base = m[0];
      console.log('\n  ═══════════════════════════════════════════════════════════════════');
      console.log(`  ✦ URL HTTPS activa:  ${base}`);
      console.log(`  ✦ Diagnóstico /diag: ${base}/diag`);
      console.log('  ✦ Brave: baja Shields (escudo del león -> OFF) en esa URL y recarga.');
      console.log('  ═══════════════════════════════════════════════════════════════════\n');
    }
  }
};

proc.stdout.on('data', onOutput);
proc.stderr.on('data', onOutput);
proc.on('exit', (code) => process.exit(code ?? 0));
process.on('SIGINT', () => { proc.kill('SIGINT'); process.exit(0); });
