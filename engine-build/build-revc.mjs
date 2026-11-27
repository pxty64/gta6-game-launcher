#!/usr/bin/env node
/**
 * Silexia — Script Reproducible de Build WASM para reVC (Emscripten pinneado + Presupuesto .wasm)
 *
 * Pasos:
 *  1. Verifica la versión exacta de emcc contra engine-build/emsdk-pin.json
 *  2. Configura con emcmake cmake (librw -> WebGL2, OpenAL Soft -> Web Audio, -pthread, 512MB..3GB, sin --preload-file)
 *  3. Compila con Ninja / cmake --build hacia public/engine/game.js + game.wasm
 *  4. Comprueba el presupuesto máximo del .wasm (WASM_BUDGET_BYTES = 24 MB): FALLA con exit(1) si lo supera
 *  5. Genera public/engine/engine-manifest.json con tamaño, sha256 y versión de emsdk
 *
 * Uso:
 *   node engine-build/build-revc.mjs
 *   node engine-build/build-revc.mjs --check-budget   (valida un game.wasm existente contra el presupuesto)
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PIN = JSON.parse(fs.readFileSync(path.join(__dirname, 'emsdk-pin.json'), 'utf8'));
const BUILD_DIR = path.join(__dirname, 'build-emscripten');
const OUT_DIR = path.join(ROOT, 'public', 'engine');
const WASM_PATH = path.join(OUT_DIR, 'game.wasm');

export function checkWasmBudget(wasmFile = WASM_PATH, budgetBytes = PIN.wasmBudgetBytes) {
  if (!fs.existsSync(wasmFile)) {
    throw new Error(`No se encontró ${wasmFile}`);
  }
  const size = fs.statSync(wasmFile).size;
  const sizeMb = (size / (1024 * 1024)).toFixed(2);
  const budgetMb = (budgetBytes / (1024 * 1024)).toFixed(2);
  if (size > budgetBytes) {
    throw new Error(`PRESUPUESTO EXCEDIDO: ${path.basename(wasmFile)} mide ${sizeMb} MB > límite ${budgetMb} MB (${size} > ${budgetBytes} bytes).`);
  }
  const sha256 = crypto.createHash('sha256').update(fs.readFileSync(wasmFile)).digest('hex');
  return { size, sizeMb, budgetMb, sha256 };
}

function run(cmd, args, cwd = __dirname) {
  console.log(`[build-revc] $ ${cmd} ${args.join(' ')}`);
  const res = spawnSync(cmd, args, { cwd, stdio: 'inherit', shell: process.platform === 'win32' });
  if (res.status !== 0) {
    process.exit(res.status || 1);
  }
}

function main() {
  if (process.argv.includes('--check-budget')) {
    const customPath = process.argv[process.argv.indexOf('--check-budget') + 1];
    const target = customPath && !customPath.startsWith('--') ? path.resolve(customPath) : WASM_PATH;
    const report = checkWasmBudget(target, PIN.wasmBudgetBytes);
    console.log(`[build-revc] PRESUPUESTO OK: ${report.sizeMb} MB / ${report.budgetMb} MB (sha256: ${report.sha256.slice(0, 16)}...)`);
    process.exit(0);
  }

  // 1. Verificar emcc y versión pinneada
  const emccVer = spawnSync('emcc', ['--version'], { encoding: 'utf8', shell: process.platform === 'win32' });
  if (emccVer.status !== 0) {
    console.error(`[build-revc] emcc no está en PATH. Instala y activa emsdk ${PIN.emsdkVersion}:`);
    console.error('  git clone https://github.com/emscripten-core/emsdk.git');
    console.error(`  cd emsdk && ./emsdk install ${PIN.emsdkVersion} && ./emsdk activate ${PIN.emsdkVersion}`);
    process.exit(1);
  }
  const verText = emccVer.stdout || '';
  if (!verText.includes(PIN.emsdkVersion) && process.env.ALLOW_UNPINNED_EMSDK !== '1') {
    console.error(`[build-revc] Versión de emcc no coincide con el pin reproducible (${PIN.emsdkVersion}):\n${verText.split('\n')[0]}`);
    console.error('  Usa ALLOW_UNPINNED_EMSDK=1 solo para pruebas locales.');
    process.exit(1);
  }

  // 2. Configurar con emcmake cmake
  fs.mkdirSync(BUILD_DIR, { recursive: true });
  fs.mkdirSync(OUT_DIR, { recursive: true });

  run('emcmake', [
    'cmake',
    '-S', __dirname,
    '-B', BUILD_DIR,
    '-G', 'Ninja',
    '-DCMAKE_BUILD_TYPE=Release',
    `-DSILEXIA_ENGINE_OUT=${OUT_DIR}`,
  ]);

  // 3. Compilar
  run('cmake', ['--build', BUILD_DIR, '--target', 'reVC', '--parallel']);

  // 4. Gate estricto de presupuesto del .wasm (falla si supera 24 MB)
  const budget = checkWasmBudget(WASM_PATH, PIN.wasmBudgetBytes);
  console.log(`[build-revc] PRESUPUESTO OK: game.wasm = ${budget.sizeMb} MB (límite ${budget.budgetMb} MB)`);

  // 5. Escribir metadata del motor compilado
  const meta = {
    target: PIN.target,
    emsdkVersion: PIN.emsdkVersion,
    builtAt: new Date().toISOString(),
    wasmBytes: budget.size,
    wasmBudgetBytes: PIN.wasmBudgetBytes,
    wasmSha256: budget.sha256,
    graphics: PIN.graphics,
    audio: PIN.audio,
    flags: {
      pthread: true,
      pthreadPoolCap: PIN.maxPthreadPoolSize,
      allowMemoryGrowth: true,
      wasmBigInt: true,
      initialMemoryBytes: PIN.initialMemoryBytes,
      maximumMemoryBytes: PIN.maximumMemoryBytes,
      preloadFile: false,
    },
  };
  fs.writeFileSync(path.join(OUT_DIR, 'engine-manifest.json'), JSON.stringify(meta, null, 2) + '\n', 'utf8');
  console.log('[build-revc] Artefactos listos en public/engine/ (game.js, game.wasm, engine-manifest.json)');
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) main();
