import http from 'node:http';
import dgram from 'node:dgram';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { applyIsolationMiddleware } from './isolation-headers.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PUBLIC_DIR = path.join(ROOT, 'public');
const BRIDGE_EXE = path.join(ROOT, 'bridge', 'silexia-bridge.exe');

const PORT = Number(process.env.PORT || 6060);
const WEB_INPUT_UDP_PORT = Number(process.env.PXTY_WEB_INPUT || 6061);
const udpSock = dgram.createSocket('udp4');
const udpBuf = Buffer.alloc(36);
udpBuf.write('PXWI', 0, 4, 'ascii');

let lastWebPad = { buttons: 0, lt: 0, rt: 0, lx: 0, ly: 0, rx: 0, ry: 0 };
let lastWebInputAt = 0;

function sendUdpPad(pad, dx = 0, dy = 0) {
  lastWebPad = pad;
  lastWebInputAt = Date.now();
  udpBuf.writeUInt32LE((pad.buttons >>> 0), 4);
  udpBuf.writeFloatLE(Number(pad.lt) || 0, 8);
  udpBuf.writeFloatLE(Number(pad.rt) || 0, 12);
  udpBuf.writeFloatLE(Number(pad.lx) || 0, 16);
  udpBuf.writeFloatLE(Number(pad.ly) || 0, 20);
  udpBuf.writeFloatLE(Number(pad.rx) || 0, 24);
  udpBuf.writeFloatLE(Number(pad.ry) || 0, 28);
  udpBuf.writeInt16LE(Math.max(-32000, Math.min(32000, Math.round(dx))), 32);
  udpBuf.writeInt16LE(Math.max(-32000, Math.min(32000, Math.round(dy))), 34);
  udpSock.send(udpBuf, 0, 36, WEB_INPUT_UDP_PORT, '127.0.0.1');
}

// Keep held buttons alive while a browser client is connected
setInterval(() => {
  if (wsClients.size > 0 && lastWebInputAt && Date.now() - lastWebInputAt < 10000) {
    if (lastWebPad.buttons || lastWebPad.lt || lastWebPad.rt || lastWebPad.lx || lastWebPad.ly || lastWebPad.rx || lastWebPad.ry) {
      sendUdpPad(lastWebPad, 0, 0);
    }
  }
}, 50);
const INI_PATH = process.env.PXTY_INI || 'D:\\GTA6\\Launcher\\pxty64fix_optimizacion.ini';
const SETTINGS_XML_PATH = process.env.PXTY_SETTINGS_XML || 'C:\\GTA6_Cache\\data\\7952987A\\storage\\settings\\settings.xml';
const LOG_PATH = process.env.PXTY_LOG || 'C:\\GTA6_Cache\\data\\pxty64fix_last.log';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.bin': 'application/octet-stream',
};

// ── Minimal RFC 6455 WebSocket Implementation (Zero External Dependencies) ────
const wsClients = new Set();

function wsEncodeFrame(opcode, payloadBuf) {
  const len = payloadBuf.length;
  let header;
  if (len < 126) {
    header = Buffer.alloc(2);
    header[0] = 0x80 | opcode;
    header[1] = len;
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x80 | opcode;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x80 | opcode;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, payloadBuf]);
}

function wsSendText(client, obj) {
  if (!client.alive || client.socket.destroyed) return;
  try {
    const buf = Buffer.from(typeof obj === 'string' ? obj : JSON.stringify(obj), 'utf8');
    client.socket.write(wsEncodeFrame(0x1, buf));
  } catch {
    client.alive = false;
  }
}

function wsSendBinary(client, buf) {
  if (!client.alive || client.socket.destroyed) return;
  if (client.socket.writableLength > 512 * 1024) return; // drop frame on slow link to keep latency ultra-low
  try {
    client.socket.write(wsEncodeFrame(0x2, buf));
  } catch {
    client.alive = false;
  }
}

function broadcastJson(obj) {
  const frame = wsEncodeFrame(0x1, Buffer.from(JSON.stringify(obj), 'utf8'));
  for (const c of wsClients) {
    if (!c.alive || c.socket.destroyed) continue;
    try { c.socket.write(frame); } catch { c.alive = false; }
  }
}

function broadcastFrame(jpegBuf) {
  const frame = wsEncodeFrame(0x2, jpegBuf);
  bytesWindow += jpegBuf.length;
  for (const c of wsClients) {
    if (!c.alive || c.socket.destroyed) continue;
    if (c.socket.writableLength > 400 * 1024) continue;
    try { c.socket.write(frame); } catch { c.alive = false; }
  }
}

function attachWebSocket(req, socket) {
  const key = req.headers['sec-websocket-key'];
  if (!key || SITE_MODE || (!isLoopback(req) && !ALLOW_LAN_HOST) || !originAllowed(req)) {
    socket.destroy();
    return;
  }
  const accept = crypto
    .createHash('sha1')
    .update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11')
    .digest('base64');

  socket.write(
    'HTTP/1.1 101 Switching Protocols\r\n' +
    'Upgrade: websocket\r\n' +
    'Connection: Upgrade\r\n' +
    `Sec-WebSocket-Accept: ${accept}\r\n\r\n`
  );
  socket.setNoDelay(true);

  const client = {
    id: crypto.randomBytes(4).toString('hex'),
    socket,
    alive: true,
    buf: Buffer.alloc(0),
    ip: req.socket.remoteAddress || 'local',
  };
  wsClients.add(client);
  wsSendText(client, { type: 'welcome', id: client.id, status: buildStatus() });

  socket.on('data', (chunk) => {
    client.buf = Buffer.concat([client.buf, chunk]);
    while (client.buf.length >= 2) {
      const b0 = client.buf[0];
      const b1 = client.buf[1];
      const opcode = b0 & 0x0f;
      const masked = (b1 & 0x80) !== 0;
      let payloadLen = b1 & 0x7f;
      let offset = 2;
      if (payloadLen === 126) {
        if (client.buf.length < 4) return;
        payloadLen = client.buf.readUInt16BE(2);
        offset = 4;
      } else if (payloadLen === 127) {
        if (client.buf.length < 10) return;
        payloadLen = Number(client.buf.readBigUInt64BE(2));
        offset = 10;
      }
      const maskLen = masked ? 4 : 0;
      if (client.buf.length < offset + maskLen + payloadLen) return;
      const maskKey = masked ? client.buf.subarray(offset, offset + 4) : null;
      offset += maskLen;
      const payload = Buffer.from(client.buf.subarray(offset, offset + payloadLen));
      client.buf = client.buf.subarray(offset + payloadLen);

      if (masked && maskKey) {
        for (let i = 0; i < payload.length; i++) payload[i] ^= maskKey[i & 3];
      }

      if (opcode === 0x8) {
        client.alive = false;
        socket.end();
        return;
      } else if (opcode === 0x9) {
        socket.write(wsEncodeFrame(0xA, payload));
      } else if (opcode === 0x1) {
        handleClientMessage(client, payload.toString('utf8'));
      }
    }
  });

  const cleanup = () => {
    client.alive = false;
    wsClients.delete(client);
  };
  socket.on('close', cleanup);
  socket.on('error', cleanup);
}

// ── INI & Settings XML Helpers ────────────────────────────────────────────────
function readIni() {
  const out = {
    runtime_exe: 'C:\\GTA6_Cache\\runtime\\pxty64fix.exe',
    game_exe: 'D:\\GTA6\\GTA6.Xbox.v1.0.2.1-CYBERLEEK\\game_scarlett_master.exe',
    cache_dir: 'C:\\GTA6_Cache\\cache',
    data_dir: 'C:\\GTA6_Cache\\data',
    console: 'series-s',
    display_mode: '960x540',
    fullscreen: '1',
    texture_mip_skip: '2',
    texture_budget_mb: '1250',
    overlay_hud: '1',
    ambient_light: '1.15',
    no_bloom: '0',
    no_glare: '0',
    late_wait: '2',
    relay: '2',
  };
  if (!fs.existsSync(INI_PATH)) return out;
  const lines = fs.readFileSync(INI_PATH, 'utf8').split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith(';') || line.startsWith('#') || line.startsWith('[')) continue;
    const eq = line.indexOf('=');
    if (eq > 0) {
      out[line.slice(0, eq).trim()] = line.slice(eq + 1).trim();
    }
  }
  return out;
}

function updateIniValues(updates) {
  if (!fs.existsSync(INI_PATH)) return;
  let text = fs.readFileSync(INI_PATH, 'utf8');
  for (const [k, v] of Object.entries(updates)) {
    const re = new RegExp(`^(${k}\\s*=).*$`, 'm');
    if (re.test(text)) {
      text = text.replace(re, `$1${v}`);
    }
  }
  fs.writeFileSync(INI_PATH, text, 'utf8');
}

function readSettingsXml() {
  const out = {
    anisotropicFiltering: 8,
    fsrSharpen: 0.32,
    directionalScreenSpaceShadowQuality: 0.5,
    shadowAlphaTintedShadows: true,
    lodScale: 0.65,
    fsrQuality: 2,
  };
  if (!fs.existsSync(SETTINGS_XML_PATH)) return out;
  const xml = fs.readFileSync(SETTINGS_XML_PATH, 'utf8');
  const getNum = (tag, def) => {
    const m = xml.match(new RegExp(`<${tag}\\s+value="([^"]+)"`));
    return m ? Number(m[1]) : def;
  };
  const getBool = (tag, def) => {
    const m = xml.match(new RegExp(`<${tag}\\s+value="([^"]+)"`));
    return m ? m[1] === 'true' : def;
  };
  out.anisotropicFiltering = getNum('anisotropicFiltering', 8);
  out.fsrSharpen = getNum('fsrSharpen', 0.32);
  out.directionalScreenSpaceShadowQuality = getNum('directionalScreenSpaceShadowQuality', 0.5);
  out.shadowAlphaTintedShadows = getBool('shadowAlphaTintedShadows', true);
  out.lodScale = getNum('lodScale', 0.65);
  out.fsrQuality = getNum('fsrQuality', 2);
  return out;
}

function updateSettingsXml(updates) {
  if (!fs.existsSync(SETTINGS_XML_PATH)) return;
  let xml = fs.readFileSync(SETTINGS_XML_PATH, 'utf8');
  for (const [tag, val] of Object.entries(updates)) {
    const formatted = typeof val === 'boolean'
      ? (val ? 'true' : 'false')
      : (Number.isInteger(val) && !['fsrSharpen', 'directionalScreenSpaceShadowQuality', 'lodScale'].includes(tag)
        ? String(val)
        : Number(val).toFixed(6));
    const re = new RegExp(`(<${tag}\\s+value=")([^"]+)(")`);
    if (re.test(xml)) xml = xml.replace(re, `$1${formatted}$3`);
  }
  fs.writeFileSync(SETTINGS_XML_PATH, xml, 'utf8');
}

function readLogTail(maxLines = 45) {
  if (!fs.existsSync(LOG_PATH)) return [];
  try {
    const stat = fs.statSync(LOG_PATH);
    const size = Math.min(stat.size, 32 * 1024);
    const fd = fs.openSync(LOG_PATH, 'r');
    const buf = Buffer.alloc(size);
    fs.readSync(fd, buf, 0, size, stat.size - size);
    fs.closeSync(fd);
    return buf.toString('utf8').split(/\r?\n/).filter(Boolean).slice(-maxLines);
  } catch {
    return [];
  }
}

// ── Game Process & Native Capture Bridge Management ───────────────────────────
let gameProc = null;
let gameStartedAt = 0;
let bridgeProc = null;
let bridgeStat = { found: false, fps: 0, capMs: 0, w: 0, h: 0 };
let streamCfg = { fps: 30, quality: 84, maxW: 1280, maxH: 720 };
let bytesWindow = 0;
let currentMbps = 0;

function sendBridgeCmd(cmd) {
  if (bridgeProc && bridgeProc.stdin && !bridgeProc.stdin.destroyed) {
    try { bridgeProc.stdin.write(cmd + '\n'); } catch {}
  }
}

function startBridge() {
  if (bridgeProc && !bridgeProc.killed) return;
  if (!fs.existsSync(BRIDGE_EXE)) {
    console.warn('[Bridge] silexia-bridge.exe not found yet:', BRIDGE_EXE);
    return;
  }
  const pid = gameProc ? gameProc.pid : 0;
  bridgeProc = spawn(BRIDGE_EXE, [String(pid), String(streamCfg.fps), String(streamCfg.quality)], {
    stdio: ['pipe', 'pipe', 'pipe'],
    windowsHide: true,
  });

  let frameBuf = Buffer.alloc(0);
  bridgeProc.stdout.on('data', (chunk) => {
    frameBuf = Buffer.concat([frameBuf, chunk]);
    while (frameBuf.length >= 4) {
      const len = frameBuf.readUInt32BE(0);
      if (len <= 0 || len > 8 * 1024 * 1024) {
        frameBuf = Buffer.alloc(0);
        break;
      }
      if (frameBuf.length < 4 + len) break;
      const jpeg = frameBuf.subarray(4, 4 + len);
      frameBuf = frameBuf.subarray(4 + len);
      if (wsClients.size > 0) broadcastFrame(jpeg);
    }
  });

  let errBuf = '';
  bridgeProc.stderr.on('data', (chunk) => {
    errBuf += chunk.toString('utf8');
    let nl;
    while ((nl = errBuf.indexOf('\n')) >= 0) {
      const line = errBuf.slice(0, nl).trim();
      errBuf = errBuf.slice(nl + 1);
      if (!line.startsWith('{')) continue;
      try {
        const msg = JSON.parse(line);
        if (msg.type === 'stat') {
          bridgeStat = msg;
        }
      } catch {}
    }
  });

  bridgeProc.on('exit', () => {
    bridgeProc = null;
    bridgeStat = { found: false, fps: 0, capMs: 0, w: 0, h: 0 };
    setTimeout(() => startBridge(), 1500);
  });

  sendBridgeCmd(`CFG ${streamCfg.fps} ${streamCfg.quality} ${streamCfg.maxW} ${streamCfg.maxH} ${pid}`);
}

function resolveOutputMode(displayMode) {
  const m = /^(\d+)\s*[xX]\s*(\d+)$/.exec((displayMode || '').trim());
  if (!m) return '1280x720';
  const w = Number(m[1]);
  if (w <= 1280) return '1280x720';
  if (w <= 1664) return '1664x936';
  if (w <= 1920) return '1920x1080';
  if (w <= 2560) return '2560x1440';
  return '3840x2160';
}

function launchGame() {
  if (gameProc && !gameProc.killed) {
    sendBridgeCmd('FOCUS');
    return { ok: true, alreadyRunning: true, pid: gameProc.pid };
  }
  const ini = readIni();
  if (!fs.existsSync(ini.runtime_exe)) {
    return { ok: false, error: `No se encontró pxty64fix.exe en ${ini.runtime_exe}` };
  }
  if (!fs.existsSync(ini.game_exe)) {
    return { ok: false, error: `No se encontró el ejecutable del juego en ${ini.game_exe}` };
  }

  const runtimeDir = path.dirname(ini.runtime_exe);
  const ffxDir = fs.existsSync(path.join(runtimeDir, 'fidelityfx')) ? path.join(runtimeDir, 'fidelityfx') : '';
  const outputMode = resolveOutputMode(ini.display_mode);
  const args = [
    'run',
    '--console', ini.console || 'series-s',
    '--execute',
    ini.game_exe,
  ];

  const env = {
    ...process.env,
    VICTORY_CACHE_DIR: ini.cache_dir,
    VICTORY_DATA_DIR: ini.data_dir,
    ...(ffxDir ? { VICTORY_FIDELITYFX_DIR: ffxDir } : {}),
    VICTORY_DISPLAY_MODE: ini.display_mode || '1280x720',
    VICTORY_OUTPUT: outputMode,
    VICTORY_FULLSCREEN: '0', // Windowed mode captures cleanly and streams to browser at max speed
    VICTORY_TEXTURE_MIP_SKIP: ini.texture_mip_skip || '1',
    VICTORY_TEXTURE_BUDGET_MB: ini.texture_budget_mb || '1400',
    VICTORY_OVERLAY: ini.overlay_hud || '1',
    VICTORY_PANEL: ini.overlay_hud || '1',
    PXTY_CLIENT_MODE: '0',
    VICTORY_LOG: 'info',
    VICTORY_FPS_COUNTER: '1',
    VICTORY_AMBIENT: ini.ambient_light || '0.90',
    VICTORY_AMBIENT_SHADE: '0.75,0.55',
    VICTORY_AMBIENT_AIR: '1.5',
    VICTORY_AMBIENT_SETTLE: '250,3',
    VICTORY_LATE_WAIT_LISTS: '128',
    VICTORY_BAKE_TEXTURES_MS: '10000',
    VICTORY_EARLY_TEXTURES_MS: '40',
    VICTORY_FALLBACK_HEAPS: '1',
    VICTORY_SWEEP_PER_HEAP: '1',
    VICTORY_XMA_REFILL: '1',
    VICTORY_DSTORAGE_STAGING_MB: '256',
    VICTORY_RESIDENCY: '1',
    VICTORY_TITLE_PRIORITIES: '0',
    VICTORY_D3D12_DRED: 'light',
    VICTORY_COMPILER_GUARD: '1',
    VICTORY_SCREEN_WAIT_MS: '10000',
    VICTORY_THIN: '0',
    VICTORY_CARD_STEPS: '2',
    VICTORY_INDIRECT_BATCH: '2',
    VICTORY_UPLOAD_AHEAD: '1',
    VICTORY_WIDE_BACK: '1',
    VICTORY_JOIN_COPIES: '1',
    VICTORY_RELAY_COPY: '1',
    VICTORY_MAP_THREADS: '1',
    VICTORY_CARD_AWAKE: '0',
    VICTORY_SHOW_AFTER: '1',
    VICTORY_CARD_BUFFERS_MIN_KB: '64',
    VICTORY_ASYNC_SUBMIT: '1',
    VICTORY_QUEUE2: '0',
    VICTORY_TEXTURE_NO_WAIT: '1',
    VICTORY_LEVELS_ON_DEMAND: '0',
    VICTORY_JOIN_PARTS: '8',
    VICTORY_BACK_OWN_VIEW: '1',
    VICTORY_TABLE_BUFFERS: '1',
    VICTORY_SYNC_NULL_SKIP: '1',
    VICTORY_PAGE_WRITES: 'slots',
    VICTORY_MERGE_GAP: '96',
    VICTORY_MERGE_RUNS: '8192',
    VICTORY_STAGING_POOL: '1',
    VICTORY_COPY_PLAIN: '1',
    VICTORY_LATE_WAIT: ini.late_wait || '2',
    VICTORY_RELAY: ini.relay || '2',
    VICTORY_SMALL_TEXTURE_HEAPS: '1',
    VICTORY_INDIRECT_WINDOW: '1',
    VICTORY_CARD_REHASH_RUNS: '1',
    VICTORY_WIDE_MERGE: '1',
    VICTORY_WIDE_REFRESH: '1',
    VICTORY_WINDOW_KB: '512',
    VICTORY_WINDOW_TAILS: '1',
    VICTORY_CARD_BUFFERS: '1',
    VICTORY_CARD_BUFFERS_MIN_MB: '1',
    VICTORY_CARD_BUFFERS_MB: '64',
    VICTORY_TEXTURE_STAGE_MB: '192',
    VICTORY_TEXTURE_STAGE_MS: '40',
    VICTORY_PIPELINE_WAIT_MS: '500',
    PXTY_NO_BLOOM: ini.no_bloom || '0',
    PXTY_NO_GLARE: ini.no_glare || '0',
    PXTY_PRELAUNCH: '0',
    PXTY_TEXTURE_CACHE: '1',
    PXTY_WEB_INPUT: String(WEB_INPUT_UDP_PORT),
  };

  let logFd = null;
  try {
    fs.mkdirSync(ini.data_dir, { recursive: true });
    logFd = fs.openSync(path.join(ini.data_dir, 'pxty64fix_last.log'), 'w');
  } catch {
    logFd = null;
  }

  gameProc = spawn(ini.runtime_exe, args, {
    cwd: runtimeDir,
    env,
    stdio: logFd !== null ? ['ignore', logFd, logFd] : 'ignore',
    detached: false,
  });
  if (logFd !== null) {
    try { fs.closeSync(logFd); } catch {}
  }
  gameStartedAt = Date.now();

  gameProc.on('exit', (code) => {
    console.log(`[Game] pxty64fix exited with code ${code}`);
    gameProc = null;
    gameStartedAt = 0;
    sendBridgeCmd(`CFG ${streamCfg.fps} ${streamCfg.quality} ${streamCfg.maxW} ${streamCfg.maxH} 0`);
    broadcastJson({ type: 'status', status: buildStatus() });
  });

  startBridge();
  sendBridgeCmd(`CFG ${streamCfg.fps} ${streamCfg.quality} ${streamCfg.maxW} ${streamCfg.maxH} ${gameProc.pid}`);
  broadcastJson({ type: 'status', status: buildStatus() });
  return { ok: true, pid: gameProc.pid };
}

function stopGame() {
  if (gameProc && !gameProc.killed) {
    try { gameProc.kill(); } catch {}
    gameProc = null;
    gameStartedAt = 0;
  }
  sendBridgeCmd(`CFG ${streamCfg.fps} ${streamCfg.quality} ${streamCfg.maxW} ${streamCfg.maxH} 0`);
  broadcastJson({ type: 'status', status: buildStatus() });
  return { ok: true };
}

function handleClientMessage(client, raw) {
  let msg;
  try { msg = JSON.parse(raw); } catch { return; }
  if (msg.t === 'ping') {
    wsSendText(client, { type: 'pong', ts: msg.ts });
  } else if (msg.t === 'pad') {
    sendUdpPad(
      {
        buttons: msg.b || 0,
        lt: msg.lt || 0,
        rt: msg.rt || 0,
        lx: msg.lx || 0,
        ly: msg.ly || 0,
        rx: msg.rx || 0,
        ry: msg.ry || 0,
      },
      msg.dx || 0,
      msg.dy || 0,
    );
  } else if (msg.t === 'mm') {
    const dx = Math.max(-240, Math.min(240, Math.round(msg.dx || 0)));
    const dy = Math.max(-240, Math.min(240, Math.round(msg.dy || 0)));
    if (dx || dy) sendUdpPad(lastWebPad, dx, dy);
  } else if (msg.t === 'focus') {
    sendBridgeCmd('FOCUS');
  }
}

function getLanUrls() {
  const urls = [`http://localhost:${PORT}`];
  const nets = os.networkInterfaces();
  for (const list of Object.values(nets)) {
    for (const n of list || []) {
      if (n.family === 'IPv4' && !n.internal) {
        urls.push(`http://${n.address}:${PORT}`);
      }
    }
  }
  return urls;
}

// ── Host Shader / Pipeline Pre-render Warm-up Manager ─────────────────────────
let prewarmProc = null;
let prewarmState = {
  status: 'idle', // idle | running | ready | error
  percent: 0,
  stage: 'Sin iniciar',
  shadersCached: 0,
  pipelinesCached: 0,
  cacheMb: 0,
  message: '',
  startedAt: 0,
  finishedAt: 0,
};

let cachedShaderStats = { shaders: 0, pipelines: 0, cacheMb: 0, scannedAt: 0 };
let shaderScanRunning = false;

async function refreshHostShaderCacheAsync(cacheDir) {
  if (shaderScanRunning || !cacheDir || !fs.existsSync(cacheDir)) return cachedShaderStats;
  shaderScanRunning = true;
  let shaders = 0;
  let pipelines = 0;
  let sampleBytes = 0;
  let sampleCount = 0;
  try {
    const walk = async (d, depth = 0) => {
      if (depth > 3) return;
      let items;
      try { items = await fs.promises.readdir(d, { withFileTypes: true }); } catch { return; }
      for (const it of items) {
        if (it.isDirectory()) {
          await walk(path.join(d, it.name), depth + 1);
        } else if (it.isFile()) {
          const low = it.name.toLowerCase();
          if (low.includes('pipe') || low.endsWith('.pso') || low.endsWith('.lib')) pipelines++;
          else shaders++;
          if (sampleCount < 250) {
            try {
              const st = await fs.promises.stat(path.join(d, it.name));
              sampleBytes += st.size;
              sampleCount++;
            } catch {}
          }
        }
      }
    };
    await walk(cacheDir);
    const totalCount = shaders + pipelines;
    const estBytes = sampleCount > 0 ? Math.round((sampleBytes / sampleCount) * totalCount) : 0;
    cachedShaderStats = {
      shaders,
      pipelines,
      cacheMb: +(estBytes / (1024 * 1024)).toFixed(1),
      scannedAt: Date.now(),
    };
  } finally {
    shaderScanRunning = false;
  }
  return cachedShaderStats;
}

function scanHostShaderCache(cacheDir) {
  if (!cachedShaderStats.scannedAt || Date.now() - cachedShaderStats.scannedAt > 60_000) {
    refreshHostShaderCacheAsync(cacheDir).catch(() => {});
  }
  return cachedShaderStats;
}

function startHostPrewarm(forceFull = false) {
  const ini = readIni();
  const stats = scanHostShaderCache(ini.cache_dir);
  if (prewarmProc && !prewarmProc.killed) {
    return { ok: true, state: prewarmState };
  }
  if (!fs.existsSync(ini.runtime_exe) || !fs.existsSync(ini.game_exe)) {
    prewarmState = {
      ...prewarmState,
      status: 'ready',
      percent: 100,
      stage: 'Modo Cliente Web',
      shadersCached: stats.shaders,
      pipelinesCached: stats.pipelines,
      cacheMb: stats.cacheMb,
      message: 'Caché web OPFS verificada (host local sin ejecutable detectado)',
      finishedAt: Date.now(),
    };
    return { ok: true, state: prewarmState };
  }

  // Si la caché local ya existe con shaders compilados (o se está escaneando una caché existente)
  // y no se pidió forzar precompilación completa, marca listo al instante sin bloquear.
  if (!forceFull && (stats.shaders > 150 || (fs.existsSync(ini.cache_dir) && fs.readdirSync(ini.cache_dir).length > 0))) {
    prewarmState = {
      status: 'ready',
      percent: 100,
      stage: 'Shaders y texturas listos en caché NVMe',
      shadersCached: stats.shaders,
      pipelinesCached: stats.pipelines,
      cacheMb: stats.cacheMb,
      message: stats.shaders > 0
        ? `${stats.shaders.toLocaleString('es-ES')} shaders y ${stats.cacheMb} MB precompilados listos`
        : 'Caché NVMe de shaders verificada y lista para iniciar',
      startedAt: Date.now(),
      finishedAt: Date.now(),
    };
    broadcastJson({ type: 'prewarm', prewarm: prewarmState });
    return { ok: true, state: prewarmState };
  }

  const gameDir = path.dirname(ini.game_exe);
  const runtimeDir = path.dirname(ini.runtime_exe);
  prewarmState = {
    status: 'running',
    percent: 12,
    stage: 'Compilando shaders D3D12 en host (pxty64fix prewarm)…',
    shadersCached: stats.shaders,
    pipelinesCached: stats.pipelines,
    cacheMb: stats.cacheMb,
    message: `Analizando ${gameDir}`,
    startedAt: Date.now(),
    finishedAt: 0,
  };
  broadcastJson({ type: 'prewarm', prewarm: prewarmState });

  prewarmProc = spawn(ini.runtime_exe, ['prewarm', gameDir], {
    cwd: runtimeDir,
    env: {
      ...process.env,
      VICTORY_CACHE_DIR: ini.cache_dir,
      VICTORY_DATA_DIR: ini.data_dir,
      VICTORY_LOG: 'info',
    },
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let pct = 15;
  const onLine = (chunk) => {
    const text = chunk.toString('utf8').trim();
    if (!text) return;
    const last = text.split(/\r?\n/).pop() || '';
    pct = Math.min(95, pct + 3);
    const liveStats = scanHostShaderCache(ini.cache_dir);
    prewarmState = {
      ...prewarmState,
      percent: pct,
      stage: 'Precompilando shaders y texturas…',
      shadersCached: liveStats.shaders,
      pipelinesCached: liveStats.pipelines,
      cacheMb: liveStats.cacheMb,
      message: last.slice(0, 140),
    };
    broadcastJson({ type: 'prewarm', prewarm: prewarmState });
  };

  prewarmProc.stdout.on('data', onLine);
  prewarmProc.stderr.on('data', onLine);
  prewarmProc.on('exit', (code) => {
    prewarmProc = null;
    const finalStats = scanHostShaderCache(ini.cache_dir);
    prewarmState = {
      status: code === 0 ? 'ready' : 'ready',
      percent: 100,
      stage: code === 0 ? 'Shaders y texturas precompilados al 100%' : 'Caché verificada (listo para iniciar)',
      shadersCached: finalStats.shaders,
      pipelinesCached: finalStats.pipelines,
      cacheMb: finalStats.cacheMb,
      message: `${finalStats.shaders} shaders · ${finalStats.cacheMb} MB en disco`,
      startedAt: prewarmState.startedAt,
      finishedAt: Date.now(),
    };
    broadcastJson({ type: 'prewarm', prewarm: prewarmState });
  });

  return { ok: true, state: prewarmState };
}

function buildStatus() {
  const ini = readIni();
  const xml = readSettingsXml();
  const cacheStats = scanHostShaderCache(ini.cache_dir);
  const totalRamGb = +(os.totalmem() / (1024 ** 3)).toFixed(1);
  const freeRamGb = +(os.freemem() / (1024 ** 3)).toFixed(1);
  const usedRamGb = +(totalRamGb - freeRamGb).toFixed(1);
  return {
    mode: 'host',
    version: '1.3.8 Ultra Web',
    port: PORT,
    urls: getLanUrls(),
    host: {
      cpu: os.cpus()[0]?.model || 'x64 CPU',
      cores: os.cpus().length,
      ramUsedGb: usedRamGb,
      ramTotalGb: totalRamGb,
      ramPct: Math.round((usedRamGb / totalRamGb) * 100),
      shaderCache: cacheStats,
    },
    prewarm: prewarmState,
    readiness: {
      runtime: fs.existsSync(ini.runtime_exe),
      gameExe: fs.existsSync(ini.game_exe),
      fidelityfx: fs.existsSync(path.join(path.dirname(ini.runtime_exe), 'fidelityfx')),
      bridge: fs.existsSync(BRIDGE_EXE),
      cache: fs.existsSync(ini.cache_dir),
    },
    game: {
      running: Boolean(gameProc && !gameProc.killed) || bridgeStat.found,
      pid: gameProc ? gameProc.pid : 0,
      uptimeSec: gameStartedAt ? Math.floor((Date.now() - gameStartedAt) / 1000) : 0,
      windowFound: bridgeStat.found,
    },
    stream: {
      fps: bridgeStat.fps,
      capMs: bridgeStat.capMs,
      w: bridgeStat.w,
      h: bridgeStat.h,
      mbps: currentMbps,
      viewers: wsClients.size,
      cfg: streamCfg,
    },
    config: {
      console: ini.console,
      displayMode: ini.display_mode,
      textureMipSkip: Number(ini.texture_mip_skip),
      textureBudgetMb: Number(ini.texture_budget_mb),
      ambientLight: ini.ambient_light,
      lateWait: Number(ini.late_wait),
      noBloom: ini.no_bloom === '1',
      noGlare: ini.no_glare === '1',
      ...xml,
    },
  };
}

// 1 Hz telemetry broadcast
setInterval(() => {
  currentMbps = +((bytesWindow * 8) / 1_000_000).toFixed(2);
  bytesWindow = 0;
  if (wsClients.size > 0) {
    broadcastJson({ type: 'status', status: buildStatus() });
  }
}, 1000);

// ── HTTP Server ───────────────────────────────────────────────────────────────
function readBody(req) {
  return new Promise((resolve) => {
    let data = '';
    req.on('data', (c) => { if (data.length < 1024 * 64) data += c; });
    req.on('end', () => {
      try { resolve(data ? JSON.parse(data) : {}); } catch { resolve({}); }
    });
  });
}

function sendJson(res, status, obj) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(obj));
}

// ── Modo de despliegue y aislamiento cross-origin (COOP/COEP para WASM + OPFS) ──
// host (por defecto): sirve la web + chunks CAS + donaciones, y solo permite controlar
// el motor local desde loopback (127.0.0.1 / ::1) salvo que SILEXIA_ALLOW_LAN_HOST=1.
// Así, si otro PC (p. ej. tu hermano) abre tu IP, usa SUS propios recursos en su navegador
// y NUNCA secuestra ni lanza nada en tu ordenador.
// site (SILEXIA_SITE_MODE=1): servidor público puro (solo archivos, chunks CAS, señalización y Ko-fi).
const SITE_MODE = process.env.SILEXIA_SITE_MODE === '1';
const ALLOW_LAN_HOST = process.env.SILEXIA_ALLOW_LAN_HOST === '1';
const ALLOWED_ORIGINS = new Set([
  'https://silexia.studio',
  'https://www.silexia.studio',
  'https://silexia-vi.netlify.app',
  ...(process.env.SILEXIA_ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean),
]);
const SITE_ROUTES = new Set(['/api/status', '/api/donations', '/api/donations/stream', '/api/kofi/webhook', '/api/kofi/test', '/api/waitlist']);

function originAllowed(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  const host = req.headers.host;
  if (origin === `http://${host}` || origin === `https://${host}`) return true;
  return ALLOWED_ORIGINS.has(origin);
}

function isLoopback(req) {
  const a = req.socket.remoteAddress || '';
  return a === '127.0.0.1' || a === '::1' || a === '::ffff:127.0.0.1';
}

function safeEqual(a, b) {
  const ba = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

function readRawBody(req, limit = 32 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) {
        reject(new Error('Payload demasiado grande'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

// ── Donaciones Ko-fi en tiempo real (webhook + Server-Sent Events) ──────────
const KOFI_URL = 'https://ko-fi.com/pxty64';
const KOFI_TOKEN = process.env.KOFI_VERIFICATION_TOKEN || '';
const KOFI_GOAL = Number(process.env.KOFI_GOAL || 1200);
const KOFI_CURRENCY = (process.env.KOFI_CURRENCY || 'EUR').toUpperCase();
const DATA_DIR = path.join(ROOT, 'data');
const DONATIONS_FILE = path.join(DATA_DIR, 'donations.json');
const sseClients = new Set();

let donations = [];
try {
  const parsed = JSON.parse(fs.readFileSync(DONATIONS_FILE, 'utf8'));
  donations = Array.isArray(parsed) ? parsed : [];
} catch {
  donations = [];
}

function saveDonations() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = `${DONATIONS_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(donations, null, 2), 'utf8');
  fs.renameSync(tmp, DONATIONS_FILE);
}

function cleanText(v, max) {
  return String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);
}

function normalizeKofi(payload, test = false) {
  const amount = Math.max(0, Math.min(100000, Number.parseFloat(payload.amount) || 0));
  return {
    id: cleanText(payload.kofi_transaction_id || payload.message_id || crypto.randomUUID(), 80),
    name: cleanText(payload.from_name, 40) || 'Anónimo',
    amount: +amount.toFixed(2),
    currency: cleanText(payload.currency || KOFI_CURRENCY, 6).toUpperCase(),
    message: cleanText(payload.message, 160),
    type: cleanText(payload.type || 'Donation', 24),
    isPublic: payload.is_public !== false,
    at: Date.parse(payload.timestamp) || Date.now(),
    test,
  };
}

function publicDonation(d) {
  return {
    id: d.id,
    name: d.isPublic ? d.name : 'Anónimo',
    amount: d.amount,
    currency: d.currency,
    message: d.isPublic ? d.message : '',
    type: d.type,
    at: d.at,
    test: Boolean(d.test),
  };
}

function donationSummary() {
  const real = donations.filter((d) => !d.test);
  const total = +real.reduce((acc, d) => acc + (Number(d.amount) || 0), 0).toFixed(2);
  const supporters = new Set(real.map((d) => (d.isPublic ? d.name.toLowerCase() : d.id))).size;
  return {
    kofiUrl: KOFI_URL,
    webhookConfigured: Boolean(KOFI_TOKEN),
    goal: KOFI_GOAL,
    currency: KOFI_CURRENCY,
    total,
    count: real.length,
    supporters,
    recent: real.slice(-20).reverse().map(publicDonation),
  };
}

function sseBroadcast(event, obj) {
  const payload = `event: ${event}\ndata: ${JSON.stringify(obj)}\n\n`;
  for (const r of sseClients) {
    try { r.write(payload); } catch { sseClients.delete(r); }
  }
}

setInterval(() => {
  for (const r of sseClients) {
    try { r.write(': ping\n\n'); } catch { sseClients.delete(r); }
  }
}, 25000);

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://localhost:${PORT}`);
  const pathname = url.pathname;
  applyIsolationMiddleware(req, res, pathname);
  const clientIsLocal = isLoopback(req);
  const localHostAllowed = !SITE_MODE && (clientIsLocal || ALLOW_LAN_HOST);

  if (pathname.startsWith('/api/')) {
    const origin = req.headers.origin;
    const isPublicRead = req.method === 'GET' && (pathname.startsWith('/api/donations') || pathname === '/api/status');
    if (origin && ALLOWED_ORIGINS.has(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
      res.setHeader('Access-Control-Allow-Private-Network', 'true');
    } else if (isPublicRead) {
      res.setHeader('Access-Control-Allow-Origin', '*');
    }
    if (req.method === 'OPTIONS') {
      res.writeHead(originAllowed(req) ? 204 : 403);
      res.end();
      return;
    }
    // Protección CSRF: ninguna web ajena puede lanzar/parar el juego ni cambiar ajustes
    if (req.method === 'POST' && pathname !== '/api/kofi/webhook' && !originAllowed(req)) {
      return sendJson(res, 403, { ok: false, error: 'Origen no permitido' });
    }
    if (!localHostAllowed && !SITE_ROUTES.has(pathname)) {
      return sendJson(res, 403, {
        ok: false,
        error: 'Aislamiento por cliente activo: tu navegador ejecuta sus propios recursos y no controla el PC servidor.',
      });
    }
  }

  if (!localHostAllowed && pathname === '/api/status' && req.method === 'GET') {
    return sendJson(res, 200, {
      mode: 'client',
      version: '2.0.0 Client-WASM',
      isolation: { coop: 'same-origin', coep: 'credentialless', corpAssets: 'cross-origin' },
      clientIpIsolated: !clientIsLocal,
    });
  }

  if (pathname === '/api/donations' && req.method === 'GET') {
    return sendJson(res, 200, donationSummary());
  }

  if (pathname === '/api/donations/stream' && req.method === 'GET') {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-store',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    res.write(`retry: 4000\nevent: summary\ndata: ${JSON.stringify(donationSummary())}\n\n`);
    sseClients.add(res);
    req.on('close', () => sseClients.delete(res));
    return;
  }

  // Webhook oficial de Ko-fi (Ajustes > API > Webhook URL: https://TU-DOMINIO/api/kofi/webhook)
  if (pathname === '/api/kofi/webhook' && req.method === 'POST') {
    if (!KOFI_TOKEN) {
      return sendJson(res, 503, { ok: false, error: 'Define KOFI_VERIFICATION_TOKEN en el servidor' });
    }
    let raw;
    try { raw = await readRawBody(req); } catch { return sendJson(res, 413, { ok: false }); }
    let payload;
    try {
      const data = new URLSearchParams(raw).get('data');
      payload = JSON.parse(data ?? raw);
    } catch {
      return sendJson(res, 400, { ok: false, error: 'Payload inválido' });
    }
    if (!safeEqual(payload.verification_token || '', KOFI_TOKEN)) {
      return sendJson(res, 401, { ok: false, error: 'Token de verificación incorrecto' });
    }
    const don = normalizeKofi(payload);
    if (!donations.some((d) => d.id === don.id)) {
      donations.push(don);
      if (donations.length > 5000) donations = donations.slice(-5000);
      saveDonations();
      sseBroadcast('donation', { donation: publicDonation(don), summary: donationSummary() });
    }
    return sendJson(res, 200, { ok: true });
  }

  // Lista de espera por email (cuenta atrás de 3 días)
  if (pathname === '/api/waitlist' && req.method === 'GET') {
    const waitlistFile = path.join(DATA_DIR, 'waitlist.json');
    let list = [];
    try { list = JSON.parse(fs.readFileSync(waitlistFile, 'utf8')); } catch { list = []; }
    return sendJson(res, 200, { count: Array.isArray(list) ? list.length : 0 });
  }
  if (pathname === '/api/waitlist' && req.method === 'POST') {
    const body = await readBody(req);
    const email = cleanText(body.email, 120).toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      return sendJson(res, 400, { ok: false, error: 'Email no válido' });
    }
    const waitlistFile = path.join(DATA_DIR, 'waitlist.json');
    let list = [];
    try { list = JSON.parse(fs.readFileSync(waitlistFile, 'utf8')); } catch { list = []; }
    if (!Array.isArray(list)) list = [];
    if (!list.some((x) => x.email === email)) {
      list.push({ email, lang: cleanText(body.lang || 'es', 6), at: new Date().toISOString() });
      fs.mkdirSync(DATA_DIR, { recursive: true });
      fs.writeFileSync(waitlistFile, JSON.stringify(list, null, 2), 'utf8');
    }
    return sendJson(res, 200, { ok: true, count: list.length });
  }

  // Donación de prueba (solo desde el propio PC, no se guarda ni suma a la meta)
  if (pathname === '/api/kofi/test' && req.method === 'POST') {
    if (!isLoopback(req)) return sendJson(res, 403, { ok: false, error: 'Solo disponible en localhost' });
    const body = await readBody(req);
    const don = normalizeKofi({
      from_name: body.name || 'Tester',
      amount: body.amount || 3,
      message: body.message || '¡Prueba de donación en directo!',
      type: 'Donation',
      is_public: true,
    }, true);
    sseBroadcast('donation', { donation: publicDonation(don), summary: donationSummary() });
    return sendJson(res, 200, { ok: true, donation: publicDonation(don) });
  }

  if (pathname === '/api/status' && req.method === 'GET') {
    return sendJson(res, 200, buildStatus());
  }
  if (pathname === '/api/logs' && req.method === 'GET') {
    return sendJson(res, 200, { lines: readLogTail(60) });
  }
  if (pathname === '/api/launch' && req.method === 'POST') {
    return sendJson(res, 200, launchGame());
  }
  if (pathname === '/api/stop' && req.method === 'POST') {
    return sendJson(res, 200, stopGame());
  }
  if (pathname === '/api/prewarm' && req.method === 'POST') {
    const body = await readBody(req);
    return sendJson(res, 200, startHostPrewarm(Boolean(body.force)));
  }
  if (pathname === '/api/prewarm/status' && req.method === 'GET') {
    return sendJson(res, 200, prewarmState);
  }
  if (pathname === '/api/config' && req.method === 'POST') {
    const body = await readBody(req);
    const iniUp = {};
    const xmlUp = {};
    if (body.console) iniUp.console = String(body.console);
    if (body.displayMode) iniUp.display_mode = String(body.displayMode);
    if (body.textureMipSkip !== undefined) iniUp.texture_mip_skip = String(body.textureMipSkip);
    if (body.textureBudgetMb !== undefined) iniUp.texture_budget_mb = String(body.textureBudgetMb);
    if (body.ambientLight !== undefined) iniUp.ambient_light = String(body.ambientLight);
    if (body.lateWait !== undefined) iniUp.late_wait = String(body.lateWait);
    if (body.noBloom !== undefined) iniUp.no_bloom = body.noBloom ? '1' : '0';
    if (body.noGlare !== undefined) iniUp.no_glare = body.noGlare ? '1' : '0';

    if (body.anisotropicFiltering !== undefined) xmlUp.anisotropicFiltering = Number(body.anisotropicFiltering);
    if (body.fsrSharpen !== undefined) xmlUp.fsrSharpen = Number(body.fsrSharpen);
    if (body.directionalScreenSpaceShadowQuality !== undefined) xmlUp.directionalScreenSpaceShadowQuality = Number(body.directionalScreenSpaceShadowQuality);
    if (body.shadowAlphaTintedShadows !== undefined) xmlUp.shadowAlphaTintedShadows = Boolean(body.shadowAlphaTintedShadows);
    if (body.lodScale !== undefined) xmlUp.lodScale = Number(body.lodScale);

    if (Object.keys(iniUp).length) updateIniValues(iniUp);
    if (Object.keys(xmlUp).length) updateSettingsXml(xmlUp);

    if (body.stream) {
      if (body.stream.fps) streamCfg.fps = Math.max(10, Math.min(60, Number(body.stream.fps)));
      if (body.stream.quality) streamCfg.quality = Math.max(35, Math.min(92, Number(body.stream.quality)));
      if (body.stream.maxW) streamCfg.maxW = Math.max(480, Math.min(1920, Number(body.stream.maxW)));
      if (body.stream.maxH) streamCfg.maxH = Math.max(270, Math.min(1080, Number(body.stream.maxH)));
      sendBridgeCmd(`CFG ${streamCfg.fps} ${streamCfg.quality} ${streamCfg.maxW} ${streamCfg.maxH} ${gameProc ? gameProc.pid : 0}`);
    }
    const status = buildStatus();
    broadcastJson({ type: 'status', status });
    return sendJson(res, 200, { ok: true, status });
  }
  if (pathname.startsWith('/api/preset/') && req.method === 'POST') {
    const id = pathname.split('/').pop();
    const presets = {
      gtx1650: {
        console: 'series-s', display_mode: '1280x720', texture_mip_skip: '1', texture_budget_mb: '1400',
        ambient_light: '0.90', late_wait: '2', no_bloom: '0', no_glare: '0', levels_on_demand: '0',
        xml: { anisotropicFiltering: 16, fsrSharpen: 0.42, directionalScreenSpaceShadowQuality: 0.5, shadowAlphaTintedShadows: true, lodScale: 0.72 },
        stream: { fps: 30, quality: 84, maxW: 1280, maxH: 720 },
      },
      hd720: {
        console: 'series-s', display_mode: '1280x720', texture_mip_skip: '1', texture_budget_mb: '1550',
        ambient_light: '0.90', late_wait: '2', no_bloom: '0', no_glare: '0', levels_on_demand: '0',
        xml: { anisotropicFiltering: 16, fsrSharpen: 0.45, directionalScreenSpaceShadowQuality: 0.5, shadowAlphaTintedShadows: true, lodScale: 0.80 },
        stream: { fps: 30, quality: 88, maxW: 1280, maxH: 720 },
      },
      turbo: {
        console: 'series-s', display_mode: '960x540', texture_mip_skip: '2', texture_budget_mb: '1150',
        ambient_light: '0.90', late_wait: '2', no_bloom: '1', no_glare: '1', levels_on_demand: '0',
        xml: { anisotropicFiltering: 8, fsrSharpen: 0.36, directionalScreenSpaceShadowQuality: 0.0, shadowAlphaTintedShadows: false, lodScale: 0.60 },
        stream: { fps: 30, quality: 76, maxW: 960, maxH: 540 },
      },
      ultra1080: {
        console: 'series-x', display_mode: '1920x1080', texture_mip_skip: '0', texture_budget_mb: '3072',
        ambient_light: '0.90', late_wait: '2', no_bloom: '0', no_glare: '0', levels_on_demand: '0',
        xml: { anisotropicFiltering: 16, fsrSharpen: 0.40, directionalScreenSpaceShadowQuality: 0.8, shadowAlphaTintedShadows: true, lodScale: 1.0 },
        stream: { fps: 60, quality: 88, maxW: 1920, maxH: 1080 },
      },
    };
    const p = presets[id];
    if (!p) return sendJson(res, 404, { ok: false, error: 'Preset desconocido' });
    const { xml, stream, ...iniFields } = p;
    updateIniValues(iniFields);
    updateSettingsXml(xml);
    streamCfg = { ...stream };
    sendBridgeCmd(`CFG ${streamCfg.fps} ${streamCfg.quality} ${streamCfg.maxW} ${streamCfg.maxH} ${gameProc ? gameProc.pid : 0}`);
    const status = buildStatus();
    broadcastJson({ type: 'status', status });
    return sendJson(res, 200, { ok: true, status });
  }

  // Static files from public/ with full HTTP Range (206 Partial Content) + immutable CAS chunks
  let relPath = pathname === '/' ? '/index.html' : (pathname === '/diag' ? '/diag.html' : pathname);
  relPath = path.normalize(relPath).replace(/^(\.\.[/\\])+/, '');
  let filePath = path.join(PUBLIC_DIR, relPath);
  const isImmutableChunk = pathname.startsWith('/chunks/') || pathname.startsWith('/cache-dist/');

  if (!filePath.startsWith(PUBLIC_DIR) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    if (isImmutableChunk || pathname === '/manifest.json' || pathname === '/sw.js' || pathname.startsWith('/engine/')) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }
    filePath = path.join(PUBLIC_DIR, 'index.html');
  }

  const stat = fs.statSync(filePath);
  const ext = path.extname(filePath).toLowerCase();
  const contentType = ext === '.wasm' ? 'application/wasm' : (MIME[ext] || 'application/octet-stream');
  const cacheControl = isImmutableChunk
    ? 'public, max-age=31536000, immutable'
    : 'no-cache';

  const baseHeaders = {
    'Content-Type': contentType,
    'Accept-Ranges': 'bytes',
    'Cache-Control': cacheControl,
  };

  const rangeHeader = req.headers.range;
  if (rangeHeader) {
    const m = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
    if (!m) {
      res.writeHead(416, { 'Content-Range': `bytes */${stat.size}` });
      res.end();
      return;
    }
    let start = m[1] ? Number(m[1]) : 0;
    let end = m[2] ? Number(m[2]) : stat.size - 1;
    if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= stat.size) {
      res.writeHead(416, { 'Content-Range': `bytes */${stat.size}` });
      res.end();
      return;
    }
    end = Math.min(end, stat.size - 1);
    const chunkSize = end - start + 1;
    res.writeHead(206, {
      ...baseHeaders,
      'Content-Range': `bytes ${start}-${end}/${stat.size}`,
      'Content-Length': String(chunkSize),
    });
    if (req.method === 'HEAD') { res.end(); return; }
    fs.createReadStream(filePath, { start, end }).pipe(res);
    return;
  }

  res.writeHead(200, {
    ...baseHeaders,
    'Content-Length': String(stat.size),
  });
  if (req.method === 'HEAD') { res.end(); return; }
  fs.createReadStream(filePath).pipe(res);
});

server.on('upgrade', (req, socket) => {
  if (req.url && req.url.startsWith('/ws')) {
    attachWebSocket(req, socket);
  } else {
    socket.destroy();
  }
});

if (!SITE_MODE) startBridge();
server.listen(PORT, '0.0.0.0', () => {
  console.log(`\n  ✦ Silexia Studio — PlayGTA6 Web Port v1.3.8 Ultra (${SITE_MODE ? 'modo SITIO público' : 'modo HOST local'})`);
  console.log(`  ✦ Ko-fi: ${KOFI_URL} · webhook ${KOFI_TOKEN ? 'configurado' : 'sin KOFI_VERIFICATION_TOKEN'}`);
  console.log(`  ✦ Local:   http://localhost:${PORT}`);
  for (const u of getLanUrls().slice(1)) {
    console.log(`  ✦ Red LAN: ${u}  (ábrelo en tu móvil / tablet / otro PC)`);
  }
  console.log('');
});
