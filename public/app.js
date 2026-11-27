// Silexia Web v2.0 — cliente web aislado (COOP/COEP + Worker OPFS + Cola instrumentada + /engine/ reVC WASM)
if (window.__SILEXIA_ISOLATION_BLOCKED__ || window.crossOriginIsolated !== true) {
  throw new Error('[Silexia app.js] Arranque detenido por isolation-guard.js (crossOriginIsolated !== true). Abre /diag.');
}

const $ = (id) => document.getElementById(id);
const KOFI_URL = 'https://ko-fi.com/pxty64';
// Fecha de lanzamiento (+3 días desde hoy, editable aquí cuando quieras cambiar el objetivo)
const LAUNCH_TARGET_MS = Date.parse('2026-11-30T04:00:00+01:00');
// SHA-256 de la contraseña de acceso anticipado (por defecto: pxty64)
const EARLY_ACCESS_SHA256 = '42707e1162209c4e67a3c65050d702d13e4c736255b4b4f86168ebde149a354e';
let activeClientEngine = null;
let stopPalms3D = null;

const canvas = $('game-canvas');
const ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });
const sparkCanvas = $('hud-spark');
const sparkCtx = sparkCanvas.getContext('2d');

const BTN = {
  MENU: 0x0001, VIEW: 0x0002, A: 0x0004, B: 0x0008, X: 0x0010, Y: 0x0020,
  UP: 0x0040, DOWN: 0x0080, LEFT: 0x0100, RIGHT: 0x0200,
  LB: 0x0400, RB: 0x0800, LS: 0x1000, RS: 0x2000,
};
const CODE_TO_BTN = {
  Enter: BTN.A, NumpadEnter: BTN.A, Space: BTN.A, ShiftLeft: BTN.A, ShiftRight: BTN.A,
  Backspace: BTN.B, AltLeft: BTN.B, KeyX: BTN.X, KeyR: BTN.X, KeyF: BTN.Y, KeyY: BTN.Y,
  KeyQ: BTN.LB, KeyE: BTN.RB, ControlLeft: BTN.LS, ControlRight: BTN.LS, KeyG: BTN.RS, KeyH: BTN.RS,
  Tab: BTN.VIEW, KeyV: BTN.VIEW, KeyM: BTN.MENU, KeyP: BTN.MENU, Escape: BTN.MENU,
  ArrowUp: BTN.UP, ArrowDown: BTN.DOWN, ArrowLeft: BTN.LEFT, ArrowRight: BTN.RIGHT,
  Digit1: BTN.UP, Digit2: BTN.DOWN, Digit3: BTN.LEFT, Digit4: BTN.RIGHT,
};

// ── Estado ───────────────────────────────────────────────────────────────────
let HOST_BASE = null;      // '' = mismo origen, 'http://localhost:6060' = host local, null = sin host
let SITE_API = false;      // el servidor que sirve la web tiene API (donaciones)
let hostState = 'unknown'; // unknown | ready | nogame | none
let ws = null;
let lastStatus = null;
let inTheatre = false;
let pointerLocked = false;
let hudMode = 2;
let sharpMode = true;
let pingMs = 0, clientFrames = 0, clientFps = 0, lastFrameAt = 0, decoding = false;
const frameMsHistory = new Array(80).fill(33);

let compatDone = false;
let criticalVerified = false;
let criticalLoading = false;
let hostPrewarmReady = false;
let deferredStarted = false;
let criticalAbort = null;
let manifestInfo = null;

const kbCodes = new Set();
let mouseL = false, mouseR = false;
let draggingCam = false, lastDragX = 0, lastDragY = 0;
let touchLx = 0, touchLy = 0, touchRx = 0, touchRy = 0;
const touchBtns = new Set();
let tapBtnMask = 0;
let gpPad = { b: 0, lt: 0, rt: 0, lx: 0, ly: 0, rx: 0, ry: 0 };

// ── Utilidades ───────────────────────────────────────────────────────────────
function toast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  el.style.animation = 'none';
  void el.offsetWidth;
  el.style.animation = '';
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.add('hidden'), 2800);
}
const escapeHtml = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtMb = (b) => (b / (1024 * 1024)).toFixed(2);
const fmtSpeed = (bps) => (!bps || bps < 1 ? '0 MB/s' : `${(bps / (1024 * 1024)).toFixed(2)} MB/s`);
function fmtEta(sec) {
  if (!Number.isFinite(sec) || sec <= 0.2) return '0 s';
  if (sec < 60) return `${Math.ceil(sec)} s`;
  return `${Math.floor(sec / 60)}m ${Math.ceil(sec % 60)}s`;
}
function fmtMoney(v, cur = 'EUR') {
  try { return new Intl.NumberFormat('es-ES', { style: 'currency', currency: cur, maximumFractionDigits: v % 1 ? 2 : 0 }).format(v); }
  catch { return `${v} ${cur}`; }
}
function timeAgo(ts) {
  const s = Math.max(0, Math.round((Date.now() - ts) / 1000));
  if (s < 45) return 'ahora mismo';
  if (s < 3600) return `hace ${Math.round(s / 60)} min`;
  if (s < 86400) return `hace ${Math.round(s / 3600)} h`;
  return `hace ${Math.round(s / 86400)} d`;
}
async function fetchTimeout(url, ms, opts = {}) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), ms);
  try { return await fetch(url, { ...opts, signal: ac.signal }); } finally { clearTimeout(t); }
}
const api = (p) => `${HOST_BASE ?? ''}${p}`;
async function hostFetch(p, opts) {
  if (HOST_BASE === null) throw new Error('Sin host');
  return fetch(api(p), opts);
}

// ── Animaciones de la página ─────────────────────────────────────────────────
const revealObserver = new IntersectionObserver((entries) => {
  for (const e of entries) {
    if (e.isIntersecting) { e.target.classList.add('in'); revealObserver.unobserve(e.target); }
  }
}, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
document.querySelectorAll('.reveal').forEach((el) => revealObserver.observe(el));

const header = $('site-header');
const onScroll = () => header.classList.toggle('is-scrolled', window.scrollY > 30);
window.addEventListener('scroll', onScroll, { passive: true });
onScroll();

const navLinks = [...document.querySelectorAll('.nav-links a')];
const sectionObserver = new IntersectionObserver((entries) => {
  for (const e of entries) {
    if (e.isIntersecting) {
      navLinks.forEach((a) => a.classList.toggle('active', a.getAttribute('href') === `#${e.target.id}`));
    }
  }
}, { threshold: 0.35 });
['inicio', 'como-funciona', 'galeria', 'novedades', 'apoyar'].forEach((id) => $(id) && sectionObserver.observe($(id)));

$('btn-nav-toggle').onclick = () => {
  const open = header.classList.toggle('menu-open');
  $('btn-nav-toggle').setAttribute('aria-expanded', String(open));
};
document.querySelectorAll('#nav-mobile a').forEach((a) => { a.onclick = () => header.classList.remove('menu-open'); });

function animateNumber(el, to, format) {
  const from = Number(el.dataset.v || 0);
  const start = performance.now();
  const dur = 1200;
  const step = (now) => {
    const t = Math.min(1, (now - start) / dur);
    const eased = 1 - Math.pow(1 - t, 3);
    el.textContent = format(from + (to - from) * eased);
    if (t < 1) requestAnimationFrame(step);
    else el.dataset.v = String(to);
  };
  requestAnimationFrame(step);
}

$('year').textContent = String(new Date().getFullYear());
$('btn-to-top').onclick = () => window.scrollTo({ top: 0, behavior: 'smooth' });

// ── Service Worker ───────────────────────────────────────────────────────────
if ('serviceWorker' in navigator && window.isSecureContext) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').then(() => {
      $('spec-opfs-mini').textContent = 'Caché OPFS + Service Worker activos';
    }).catch(() => {});
  });
}

// ── Detección del modo de ejecución (Host local del PROPIO PC en localhost:6060 vs Cliente WASM) ──
// - Si abres desde http://localhost:6060 -> usa el mismo origen ('').
// - Si abres desde https://silexia.studio -> comprueba únicamente http://localhost:6060
//   EN TU PROPIO PC (loopback local; jamás conecta al PC de otra persona).
// - Si en este PC no corre server.mjs -> modo cliente aislado (WASM / WebGL2 + OPFS local).
async function detectHost() {
  HOST_BASE = null;
  try {
    const r = await fetchTimeout('/api/status', 2000);
    if (r.ok) {
      const st = await r.json();
      SITE_API = true;
      if (st && st.mode === 'host' && st.readiness) {
        HOST_BASE = '';
        return st;
      }
    }
  } catch {}

  const here = `${location.protocol}//${location.host}`;
  for (const base of ['http://localhost:6060', 'http://127.0.0.1:6060']) {
    if (base === here) continue;
    try {
      const r = await fetchTimeout(`${base}/api/status`, 1600);
      if (r.ok) {
        const st = await r.json();
        if (st && st.mode === 'host' && st.readiness) {
          HOST_BASE = base;
          return st;
        }
      }
    } catch {}
  }
  return null;
}

function populateClientStats() {
  const gpu = detectGpu() || 'GPU cliente';
  const cores = navigator.hardwareConcurrency || '?';
  const ram = navigator.deviceMemory ? `${navigator.deviceMemory}+ GB RAM` : 'RAM del cliente';
  const iso = Boolean(window.crossOriginIsolated);

  if ($('hero-client-gpu')) $('hero-client-gpu').textContent = gpu.slice(0, 26);
  $('hero-host-state').textContent = iso ? 'Activo (SAB + Hilos) ✓' : 'HTTP sin HTTPS';
  $('spec-ram').textContent = `${cores} hilos · ${ram}`;
  $('spec-cpu').textContent = gpu;
  $('lan-url-preview').textContent = location.origin;
  $('host-ready-badge').textContent = iso ? 'Tu PC (Cliente)' : 'Sin HTTPS / COEP';
  $('host-ready-badge').className = `stat-val ${iso ? 'ok' : 'bad'}`;
  $('play-cta-sub').textContent = HOST_BASE === '' ? 'Cliente OPFS + Host local propio' : '100% en tu navegador (sin usar otro PC)';
}

function setHostUi(st) {
  populateClientStats();
  const chip = $('pill-host');
  const label = chip.querySelector('span');
  if (!st) {
    hostState = 'client';
    chip.className = `status-dot-chip ${window.crossOriginIsolated ? 'is-on' : 'is-warn'}`;
    const txt = window.crossOriginIsolated ? 'Tu navegador listo (aislado)' : 'Requiere HTTPS/localhost';
    label.textContent = txt;
    chip.title = txt;
    $('host-diag-intro').textContent = 'Modo cliente aislado: tu navegador usa su propia GPU, CPU y OPFS sin tocar ningún PC remoto.';
    return;
  }
  hostState = st.readiness.runtime && st.readiness.gameExe ? 'ready' : 'nogame';
  chip.className = 'status-dot-chip is-on';
  const txt = hostState === 'ready' ? 'Tu PC + OPFS listo' : 'Tu navegador listo';
  label.textContent = txt;
  chip.title = txt;
  $('host-diag-intro').textContent = 'Estado local de tu propio equipo (nunca expuesto a otros PCs).';
  applyStatus(st);
}

// ── Fase 1: comprobación del PC del cliente + verificación de integridad OPFS al inicio ──
function compatRow(state, title, detail) {
  return `<li><i class="ci ci-${state}"></i><div><b>${escapeHtml(title)}</b><span>${escapeHtml(detail)}</span></div></li>`;
}

function detectGpu() {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    if (!gl) return null;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const name = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    return String(name).replace(/ANGLE \((.*)\)/, '$1').replace(/Direct3D.*$/i, '').replace(/,\s*$/, '').trim();
  } catch { return null; }
}

async function runCompatCheck() {
  setStep('step-compat', 'active');
  const rows = [];
  let warnings = 0;
  let blocking = false;

  const iso = Boolean(window.crossOriginIsolated);
  const sab = typeof SharedArrayBuffer !== 'undefined';
  rows.push(compatRow(iso && sab ? 'ok' : 'warn', 'Aislamiento COOP/COEP + Hilos',
    iso && sab ? 'crossOriginIsolated = true · SharedArrayBuffer activo (-pthread listo)' : 'Abre por HTTPS o localhost para habilitar SharedArrayBuffer e hilos WASM'));
  if (!iso || !sab) warnings++;

  const hasWebGpu = Boolean(navigator.gpu);
  const gpu = detectGpu();
  rows.push(compatRow(hasWebGpu || gpu ? 'ok' : 'warn', 'GPU de este navegador',
    `${hasWebGpu ? 'WebGPU disponible' : 'WebGL2 paralelo'} · ${gpu || 'gráfica integrada'}`));

  const opfs = window.isSecureContext && !!navigator.storage?.getDirectory;
  rows.push(compatRow(opfs ? 'ok' : 'warn', 'Almacenamiento OPFS',
    opfs ? 'Worker con createSyncAccessHandle listo (/gamefiles y /saves)' : 'OPFS requiere HTTPS o localhost; usando caché temporal en memoria'));
  if (!opfs) warnings++;

  // Verificación de integridad de caché OPFS existente al arrancar
  try {
    const integrity = await window.assetLoader.verifyCache();
    const okTxt = integrity.corrupted > 0
      ? `${integrity.verified}/${integrity.total} válidos · ${integrity.corrupted} corruptos purgados automáticamente`
      : `${integrity.verified}/${integrity.total} archivos ya verificados en OPFS (${fmtMb(integrity.cachedBytes)} MB)`;
    rows.push(compatRow(integrity.corrupted > 0 ? 'warn' : 'ok', 'Integridad OPFS (arranque)', okTxt));
    $('spec-shaders').textContent = `${integrity.verified}/${integrity.total} en OPFS`;
    $('spec-cfg').textContent = integrity.syncAccess ? 'createSyncAccessHandle ✓' : 'OPFS / memoria';
  } catch {
    rows.push(compatRow('warn', 'Integridad OPFS', 'Se verificará durante la descarga'));
  }

  const needBytes = (manifestInfo?.totalBytes || 0) * 1.25;
  if (navigator.storage?.estimate) {
    try {
      const est = await navigator.storage.estimate();
      const free = Math.max(0, (est.quota || 0) - (est.usage || 0));
      const enough = free > needBytes;
      rows.push(compatRow(enough ? 'ok' : 'bad', 'Espacio en tu disco',
        `${(free / 1024 ** 3).toFixed(1)} GB libres · manifest completo ${fmtMb(manifestInfo?.totalBytes || 0)} MB`));
      if (!enough) blocking = true;
      if (opfs && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    } catch {}
  }

  const cores = navigator.hardwareConcurrency || 0;
  const mem = navigator.deviceMemory;
  rows.push(compatRow(cores >= 4 ? 'ok' : 'warn', 'CPU y RAM de este PC',
    `${cores || '?'} núcleos${mem ? ` · ${mem}+ GB RAM` : ''}`));

  $('compat-list').innerHTML = rows.join('');
  $('compat-summary').textContent = blocking ? 'Falta espacio' : warnings ? `Listo (${warnings} aviso${warnings > 1 ? 's' : ''})` : 'Tu PC listo ✓';
  setStep('step-compat', blocking ? 'error' : warnings ? 'warn' : 'done');
  compatDone = !blocking;
  return !blocking;
}

// ── Stepper y puerta de inicio (desbloquea SOLO con boot 100% + shaders GPU cliente) ──
function setStep(id, state) { $(id).dataset.state = state; }

function updateGate() {
  const btn = $('btn-gate-start');
  const icon = $('gate-lock-icon');
  const text = $('gate-start-text');
  const canStart = compatDone && criticalVerified && hostPrewarmReady;

  btn.disabled = !canStart;
  btn.setAttribute('aria-disabled', String(!canStart));
  setStep('step-ready', canStart ? 'done' : 'pending');

  if (canStart) {
    icon.textContent = '▶';
    text.textContent = hostState === 'ready' ? 'Iniciar en tu PC' : 'Iniciar en tu navegador (WASM/GPU)';
  } else if (!criticalVerified) {
    icon.textContent = '🔒';
    text.textContent = 'Verificando chunks boot…';
  } else {
    icon.textContent = '⏳';
    text.textContent = 'Compilando shaders en tu GPU…';
  }
}

function renderPrewarmState(pw) {
  if (!pw) return;
  const pct = Math.max(0, Math.min(100, Number(pw.percent) || 0));
  $('gate-shader-pct').textContent = `${Math.round(pct)}%`;
  $('gate-shader-bar').style.width = `${pct}%`;
  $('gate-shader-label').textContent = pw.stage || 'Compilando shaders en tu GPU…';
  if (pw.backend) $('gate-shader-count').textContent = pw.backend;
  if (pw.total !== undefined) $('gate-shader-mb').textContent = `${pw.compiled ?? 0}/${pw.total} pipelines`;
  if (pw.elapsedMs !== undefined) $('gate-target-res').textContent = `${pw.elapsedMs} ms`;
}

// Fase 3: compila shaders directamente en LA GPU DEL CLIENTE (no en el servidor)
async function runHostPhase() {
  setStep('step-host', 'active');
  hostPrewarmReady = false;
  updateGate();
  $('btn-force-prewarm').disabled = true;

  const res = await window.assetLoader.compileClientShaders((p) => renderPrewarmState(p));
  hostPrewarmReady = true;
  $('btn-force-prewarm').disabled = false;
  setStep('step-host', res.ok ? 'done' : 'warn');
  $('gate-visitor-banner').classList.toggle('hidden', hostState === 'ready');
  updateGate();
}

// ── Fase 2: descarga de chunks críticos (`boot`) vía Worker OPFS + CAS SHA-256 ──
async function runCriticalPreload(forceManifest = false) {
  if (criticalLoading) return;
  criticalLoading = true;
  criticalVerified = false;
  setStep('step-assets', 'active');
  updateGate();
  $('gate-slow-banner').classList.add('hidden');
  $('gate-error-banner').classList.add('hidden');

  try {
    const m = await window.assetLoader.loadManifest(forceManifest);
    manifestInfo = m;
    $('gate-build-ver').textContent = `${m.buildVersion} (${m.uniqueChunks || 0} chunks CAS)`;
    if ($('gate-zones-mb')) $('gate-zones-mb').textContent = `0 / ${fmtMb(m.priorities?.zones?.totalBytes || 0)} MB`;
    $('gate-def-mb').textContent = `0 / ${fmtMb(m.priorities?.media?.totalBytes || 0)} MB`;

    const res = await window.assetLoader.preload('boot', (p) => {
      $('gate-crit-pct').textContent = `${Math.round(p.percent)}%`;
      $('gate-crit-bar').style.width = `${p.percent.toFixed(1)}%`;
      $('gate-crit-mb').textContent = `${fmtMb(p.loadedBytes)} / ${fmtMb(p.totalBytes)} MB`;
      $('gate-crit-speed').textContent = p.totalFiles > 0 && p.cachedFiles === p.totalFiles ? 'OPFS local (0 red)' : fmtSpeed(p.speedBps);
      $('gate-crit-eta').textContent = p.status === 'ready' ? 'listo' : fmtEta(p.etaSec);
      $('gate-crit-files').textContent = `${p.completedFiles} / ${p.totalFiles}`;
      $('gate-crit-file').textContent = p.warning || (p.status === 'ready'
        ? `${p.totalFiles} archivos boot verificados (${p.cachedFiles} en OPFS)`
        : `Chunk CAS: ${p.currentFile || '…'}`);
      $('gate-crit-label').textContent = p.status === 'ready' ? 'Chunks boot al 100% (SHA-256 ✓)' : 'Descargando chunks críticos (boot)…';
      if (p.slowWarning && p.status !== 'ready') $('gate-slow-banner').classList.remove('hidden');
    }, { forceManifest });

    criticalVerified = true;
    setStep('step-assets', 'done');
    $('gate-slow-banner').classList.add('hidden');
    $('hero-cache-pill').textContent = 'Boot OPFS 100% verificado ✓';
    if ($('gate-opfs-mode') && res?.storageBackend) {
      $('gate-opfs-mode').textContent = `Worker OPFS (${res.storageBackend}) · 8 en paralelo · chunks CAS SHA-256`;
    }
  } catch (err) {
    setStep('step-assets', 'error');
    $('gate-error-msg').textContent = err?.message || 'Error al verificar los chunks boot.';
    $('gate-error-banner').classList.remove('hidden');
  } finally {
    criticalLoading = false;
    updateGate();
  }
}

// Streaming progresivo tras el arranque: primero `zones`, luego `media`, sin bloquear el hilo de render
function scheduleDeferredPreload() {
  if (deferredStarted) return;
  deferredStarted = true;
  const work = async () => {
    const pill = $('tb-deferred-pill');
    pill.classList.remove('hidden');
    try {
      await window.assetLoader.preload('zones', (p) => {
        if ($('gate-zones-mb')) $('gate-zones-mb').textContent = `${fmtMb(p.loadedBytes)} / ${fmtMb(p.totalBytes)} MB`;
        $('gate-def-pct').textContent = `${Math.round(p.percent * 0.5)}%`;
        $('gate-def-bar').style.width = `${(p.percent * 0.5).toFixed(1)}%`;
        $('gate-def-state').textContent = p.status === 'ready' ? 'Zones listas -> descargando media…' : `Zones: ${fmtSpeed(p.speedBps)}`;
        pill.textContent = `Zones: ${Math.round(p.percent)}%`;
      });
      await window.assetLoader.preload('media', (p) => {
        $('gate-def-mb').textContent = `${fmtMb(p.loadedBytes)} / ${fmtMb(p.totalBytes)} MB`;
        const overall = 50 + Math.round(p.percent * 0.5);
        $('gate-def-pct').textContent = `${overall}%`;
        $('gate-def-bar').style.width = `${overall}%`;
        $('gate-def-state').textContent = p.status === 'ready' ? 'Zones + Media 100% en OPFS ✓' : `Media: ${fmtSpeed(p.speedBps)} · ${fmtEta(p.etaSec)}`;
        pill.textContent = p.status === 'ready' ? 'OPFS 100% ✓' : `Media: ${Math.round(p.percent)}%`;
        $('deferred-status-pill').textContent = p.status === 'ready' ? 'Zones + Media en OPFS ✓' : `Streaming 2º plano: ${overall}%`;
        if (p.status === 'ready') {
          pill.className = 'chip-mint';
          $('deferred-status-pill').className = 'chip-mint';
        }
      });
    } catch {
      deferredStarted = false;
    }
  };
  if (typeof requestIdleCallback === 'function') requestIdleCallback(work, { timeout: 1200 });
  else setTimeout(work, 300);
}

async function openPreloadGate() {
  $('preload-screen').classList.remove('hidden');
  document.body.style.overflow = 'hidden';
  header.classList.remove('menu-open');
  if (!manifestInfo) {
    try { manifestInfo = await window.assetLoader.loadManifest(); } catch {}
  }
  if (!compatDone) await runCompatCheck();
  if (!criticalVerified && !criticalLoading) runCriticalPreload(false);
  if (!hostPrewarmReady) runHostPhase(false);
}
function closePreloadGate() {
  $('preload-screen').classList.add('hidden');
  document.body.style.overflow = '';
}

// ── Apoyos Ko-fi en directo ─────────────────────────────────────────────────
const AVATAR_COLORS = ['#f7a8b8', '#ffb296', '#67e4ff', '#4ee6a1', '#a487ff', '#ffc164', '#f9e7b4'];
const avatarColor = (name) => AVATAR_COLORS[[...String(name)].reduce((a, c) => a + c.charCodeAt(0), 0) % AVATAR_COLORS.length];
const feedItems = [];

function feedItemHtml(d, isNew) {
  const initial = escapeHtml((d.name || '?').trim().charAt(0).toUpperCase() || '?');
  return `<li class="feed-item${isNew ? ' is-new' : ''}">
    <span class="feed-avatar" style="background:${avatarColor(d.name)}">${initial}</span>
    <div class="feed-main">
      <strong>${escapeHtml(d.name)}${d.test ? '<span class="feed-test">PRUEBA</span>' : ''}</strong>
      <p>${d.message ? escapeHtml(d.message) : 'Gracias por el apoyo ☕'}</p>
    </div>
    <div class="feed-amount"><b>${escapeHtml(fmtMoney(d.amount, d.currency))}</b><small data-ts="${Number(d.at) || Date.now()}">${timeAgo(d.at)}</small></div>
  </li>`;
}

function renderFeed(newId) {
  const list = $('donor-feed');
  if (!feedItems.length) {
    list.innerHTML = '<li class="feed-empty">Aún no hay apoyos. ¡Sé el primero!</li>';
    return;
  }
  list.innerHTML = feedItems.slice(0, 20).map((d) => feedItemHtml(d, d.id === newId)).join('');
}

function renderSummary(s) {
  if (!s) return;
  const pct = s.goal > 0 ? Math.min(100, (s.total / s.goal) * 100) : 0;
  animateNumber($('donate-current'), s.total, (v) => fmtMoney(Math.round(v), s.currency));
  animateNumber($('donate-pct'), pct, (v) => `${Math.round(v)}%`);
  animateNumber($('donate-supporters'), s.supporters, (v) => String(Math.round(v)));
  animateNumber($('donate-count'), s.count, (v) => String(Math.round(v)));
  $('donate-target').textContent = fmtMoney(s.goal, s.currency);
  $('donate-bar').style.width = `${Math.max(pct, s.total > 0 ? 2 : 0)}%`;
  // Sincroniza también la tarjeta Ko-fi de la pantalla de cuenta atrás
  if ($('cd-kofi-current')) $('cd-kofi-current').textContent = fmtMoney(s.total, s.currency);
  if ($('cd-kofi-target')) $('cd-kofi-target').textContent = fmtMoney(s.goal, s.currency);
  if ($('cd-kofi-pct')) $('cd-kofi-pct').textContent = `${Math.round(pct)}%`;
  if ($('cd-kofi-bar')) $('cd-kofi-bar').style.width = `${Math.max(pct, s.total > 0 ? 2 : 0)}%`;
}

function showDonationPop(d) {
  $('dp-title').textContent = `${d.name} ha apoyado con ${fmtMoney(d.amount, d.currency)}`;
  $('dp-msg').textContent = d.message || '¡Gracias por el café! ☕';
  const pop = $('donation-pop');
  pop.classList.add('show');
  clearTimeout(showDonationPop._t);
  showDonationPop._t = setTimeout(() => pop.classList.remove('show'), 6000);
}

function setLastDonor() {
  const d = feedItems[0];
  $('hero-last-donor').textContent = d ? `${d.name} · ${fmtMoney(d.amount, d.currency)}` : 'Sé el primero ☕';
}

function startDonationFeed() {
  const status = $('feed-status');
  if (!SITE_API || typeof EventSource === 'undefined') {
    status.className = 'live-dot is-off';
    status.lastChild.textContent = 'Sin conexión';
    $('hero-last-donor').textContent = 'Ko-fi: pxty64';
    return;
  }
  const es = new EventSource('/api/donations/stream');
  es.addEventListener('open', () => {
    status.className = 'live-dot';
    status.lastChild.textContent = 'En directo';
  });
  es.addEventListener('error', () => {
    status.className = 'live-dot is-off';
    status.lastChild.textContent = 'Reconectando';
  });
  es.addEventListener('summary', (ev) => {
    const s = JSON.parse(ev.data);
    feedItems.splice(0, feedItems.length, ...s.recent);
    renderSummary(s);
    renderFeed();
    setLastDonor();
  });
  es.addEventListener('donation', (ev) => {
    const { donation, summary } = JSON.parse(ev.data);
    feedItems.unshift(donation);
    if (feedItems.length > 40) feedItems.length = 40;
    renderFeed(donation.id);
    renderSummary(summary);
    setLastDonor();
    showDonationPop(donation);
  });
}
setInterval(() => {
  document.querySelectorAll('.feed-amount small[data-ts]').forEach((el) => { el.textContent = timeAgo(Number(el.dataset.ts)); });
}, 30000);

// ── WebSocket, telemetría e input ───────────────────────────────────────────
function wsSend(obj) { if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(obj)); }

function buildPadPacket(dx = 0, dy = 0) {
  let b = tapBtnMask | gpPad.b;
  for (const code of kbCodes) if (CODE_TO_BTN[code]) b |= CODE_TO_BTN[code];
  for (const bit of touchBtns) b |= bit;
  const k = (c) => (kbCodes.has(c) ? 1 : 0);
  const pick = (a, c, d) => {
    let best = a;
    if (Math.abs(c) > Math.abs(best)) best = c;
    if (Math.abs(d) > Math.abs(best)) best = d;
    return Math.max(-1, Math.min(1, best));
  };
  return {
    t: 'pad', b,
    lt: Math.max(k('KeyZ') || (mouseR && pointerLocked) ? 1 : 0, gpPad.lt),
    rt: Math.max(k('KeyC') || (mouseL && pointerLocked) ? 1 : 0, gpPad.rt),
    lx: pick(k('KeyD') - k('KeyA'), touchLx, gpPad.lx),
    ly: pick(k('KeyW') - k('KeyS'), -touchLy, gpPad.ly),
    rx: pick(k('KeyL') - k('KeyJ'), touchRx, gpPad.rx),
    ry: pick(k('KeyI') - k('KeyK'), -touchRy, gpPad.ry),
    dx, dy,
  };
}
function pushPad(dx = 0, dy = 0) { if (inTheatre) wsSend(buildPadPacket(dx, dy)); }
function tapButton(bit, label) {
  tapBtnMask |= bit;
  pushPad();
  if (label) toast(`Enviado: ${label}`);
  setTimeout(() => { tapBtnMask &= ~bit; pushPad(); }, 130);
}
function releaseAllInputs() {
  kbCodes.clear(); touchBtns.clear();
  mouseL = mouseR = draggingCam = false;
  touchLx = touchLy = touchRx = touchRy = 0;
  tapBtnMask = 0;
  gpPad = { b: 0, lt: 0, rt: 0, lx: 0, ly: 0, rx: 0, ry: 0 };
  wsSend({ t: 'pad', b: 0, lt: 0, rt: 0, lx: 0, ly: 0, rx: 0, ry: 0, dx: 0, dy: 0 });
}

function wsUrl() {
  if (HOST_BASE) return `${HOST_BASE.replace(/^http/, 'ws')}/ws`;
  return `${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}/ws`;
}

function connectWs() {
  if (HOST_BASE === null) return;
  ws = new WebSocket(wsUrl());
  ws.binaryType = 'blob';
  ws.onclose = () => { if (HOST_BASE !== null) setTimeout(connectWs, 1500); };
  ws.onmessage = async (ev) => {
    if (typeof ev.data === 'string') {
      let msg;
      try { msg = JSON.parse(ev.data); } catch { return; }
      if (msg.type === 'welcome' || msg.type === 'status') applyStatus(msg.status);
      else if (msg.type === 'prewarm') renderPrewarmState(msg.prewarm);
      else if (msg.type === 'pong') pingMs = Math.max(0, Math.round(performance.now() - msg.ts));
      return;
    }
    if (decoding) return;
    decoding = true;
    try {
      const bmp = await createImageBitmap(ev.data);
      if (canvas.width !== bmp.width || canvas.height !== bmp.height) { canvas.width = bmp.width; canvas.height = bmp.height; }
      ctx.drawImage(bmp, 0, 0);
      bmp.close();
      const now = performance.now();
      if (lastFrameAt) { frameMsHistory.push(Math.min(120, now - lastFrameAt)); if (frameMsHistory.length > 80) frameMsHistory.shift(); }
      lastFrameAt = now;
      clientFrames++;
      if (inTheatre) $('boot-overlay').classList.add('hidden');
    } catch {}
    decoding = false;
  };
}

setInterval(() => {
  clientFps = clientFrames;
  clientFrames = 0;
  wsSend({ t: 'ping', ts: performance.now() });
  if (inTheatre) updateHudDynamic();
}, 1000);

function drawSparkline() {
  const w = sparkCanvas.width, h = sparkCanvas.height;
  sparkCtx.clearRect(0, 0, w, h);
  const barW = w / frameMsHistory.length;
  for (let i = 0; i < frameMsHistory.length; i++) {
    const ms = frameMsHistory[i];
    const bh = Math.max(2, Math.min(h - 2, (ms / 100) * h));
    sparkCtx.fillStyle = ms <= 36 ? '#4ee6a1' : ms <= 68 ? '#67e4ff' : '#ff6fae';
    sparkCtx.fillRect(i * barW, h - bh, Math.max(1, barW - 1), bh);
  }
}

function updateHudDynamic() {
  const fps = clientFps || (lastStatus?.stream?.fps ?? 0);
  $('hud-fps').textContent = fps;
  $('hud-fps').style.color = fps >= 25 ? '#4ee6a1' : fps >= 14 ? '#ffc164' : '#ff6fae';
  $('hud-ping').textContent = `${pingMs} ms`;
  $('hud-c-fps').textContent = `${fps} FPS`;
  $('hud-c-ping').textContent = `${pingMs} ms`;
  const cam = pointerLocked ? 'CAM LOCK' : (draggingCam ? 'CAM DRAG' : 'F2 CAM');
  $('hud-cam').textContent = cam;
  $('hud-cam').className = (pointerLocked || draggingCam) ? 'hud-pill hud-mint' : 'hud-pill hud-muted';
  $('hud-c-cam').textContent = cam;
  drawSparkline();
}

function applyStatus(st) {
  if (!st || !st.readiness) return;
  lastStatus = st;
  const isXsx = st.config.console === 'series-x';
  $('pill-console').textContent = isXsx ? 'XSX' : 'XSS';
  $('pill-console').classList.remove('hidden');
  $('hud-console').textContent = isXsx ? 'XSX' : 'XSS';

  let allOk = true;
  for (const [key, ok] of Object.entries(st.readiness)) {
    const row = document.querySelector(`.check-item[data-key="${key}"] b`);
    if (row) { row.textContent = ok ? 'Listo' : 'Falta'; row.className = ok ? 'ok' : 'bad'; }
    if (!ok) allOk = false;
  }
  const lanUrl = st.urls.find((u) => !u.includes('localhost')) || st.urls[0];
  $('lan-url-preview').textContent = lanUrl;
  $('lan-list').innerHTML = st.urls.map((u) => `<div class="lan-item"><code>${escapeHtml(u)}</code><button class="btn-mini" data-copy="${escapeHtml(u)}">Copiar</button></div>`).join('');

  $('hud-cap').textContent = `${st.stream.capMs} ms`;
  $('hud-mbps').textContent = `${st.stream.mbps} Mbps`;
  $('hud-c-mbps').textContent = `${st.stream.mbps} Mbps`;
  const resTxt = st.stream.w ? `${st.stream.w}×${st.stream.h}` : st.config.displayMode;
  $('hud-res').textContent = resTxt;
  $('hud-c-res').textContent = resTxt;
  $('hud-ram-fill').style.width = `${st.host.ramPct}%`;
  $('hud-ram-txt').textContent = `${st.host.ramUsedGb}/${st.host.ramTotalGb} GB`;

  if (inTheatre) {
    $('bs-1').className = st.game.running ? 'bs done' : 'bs active';
    $('bs-2').className = hostPrewarmReady ? 'bs done' : 'bs active';
    $('bs-3').className = st.game.windowFound ? 'bs done' : (st.game.running ? 'bs active' : 'bs');
    $('bs-4').className = st.stream.fps > 0 ? 'bs done' : (st.game.windowFound ? 'bs active' : 'bs');
    $('tb-state').textContent = st.game.windowFound ? 'EN VIVO' : 'CARGANDO…';
    $('tb-state').className = st.game.windowFound ? 'chip-mint' : 'chip-amber';
  }

  if ($('modal-settings').classList.contains('hidden')) {
    $('cfg-console').value = st.config.console;
    $('cfg-res').value = st.config.displayMode;
    $('cfg-mip').value = String(st.config.textureMipSkip);
    $('cfg-vram').value = st.config.textureBudgetMb;
    const amb = String(st.config.ambientLight || '0.90');
    if ([...$('cfg-ambient').options].some((o) => o.value === amb)) $('cfg-ambient').value = amb;
    $('cfg-sharpen').value = st.config.fsrSharpen;
    $('val-sharpen').textContent = Number(st.config.fsrSharpen).toFixed(2);
    $('cfg-af').value = String(st.config.anisotropicFiltering);
    $('cfg-sfps').value = String(st.stream.cfg.fps);
    $('cfg-squal').value = String(st.stream.cfg.quality);
    $('val-squal').textContent = st.stream.cfg.quality;
    $('cfg-cshadows').checked = Number(st.config.directionalScreenSpaceShadowQuality) > 0;
  }
}

function copyText(txt) {
  navigator.clipboard?.writeText(txt).then(() => toast(`Copiado: ${txt}`)).catch(() => toast(txt));
}
$('lan-list').addEventListener('click', (e) => {
  const b = e.target.closest('[data-copy]');
  if (b) copyText(b.dataset.copy);
});

// ── Visualización real de la cola de descarga (nunca falsifica progreso; <3s estancado) ──
function renderQueueTelemetry(q) {
  if (!q) return;
  const st = q.queueStatus || 'detenido';
  const cause = q.stallCause ? `${st}: ${q.stallCause}` : st;
  const badge = $('gate-queue-state');
  if (badge) {
    badge.textContent = cause;
    badge.className = st === 'completado' || st === 'activo'
      ? 'chip-mint'
      : (st === 'estancado' || st === 'fallido' ? 'chip-amber' : 'chip-ghost');
  }
  if ($('gate-queue-mbps')) $('gate-queue-mbps').textContent = `${Number(q.mbps || 0).toFixed(2)} Mbps`;
  if (q.counts) {
    if ($('q-queued')) $('q-queued').textContent = String(q.counts.queued);
    if ($('q-active')) $('q-active').textContent = String(q.counts.active);
    if ($('q-verified')) $('q-verified').textContent = String(q.counts.verified);
    if ($('q-failed')) $('q-failed').textContent = String(q.counts.failed);
  }
  if (st === 'estancado' || st === 'fallido') {
    $('gate-def-state').textContent = cause;
    $('tb-deferred-pill').textContent = cause;
    $('tb-deferred-pill').className = 'chip-amber';
    $('deferred-status-pill').textContent = cause;
    $('deferred-status-pill').className = 'chip-amber';
  }
}
window.addEventListener('silexia:queue', (ev) => renderQueueTelemetry(ev.detail));

// ── Arranque del motor cliente (/engine/loader.js diferido) o Host local propio ─
async function startClientWasmStage() {
  const engCanvas = $('engine-canvas') || canvas;
  canvas.classList.add('hidden');
  engCanvas.classList.remove('hidden');
  $('tb-state').textContent = 'CARGANDO MOTOR…';
  $('tb-state').className = 'chip-amber';
  $('boot-overlay').classList.add('hidden');

  try {
    await window.assetLoader.saves.write('default', 'last_boot.json', { at: Date.now(), build: manifestInfo?.buildVersion }).catch(() => {});
    activeClientEngine = await window.SilexiaEngine.boot({
      canvas: engCanvas,
      onProgress: ({ stage }) => {
        $('tb-state').textContent = stage.slice(0, 32);
      },
      onFirstFrame: ({ mode, threads, firstFrameMs }) => {
        $('tb-state').textContent = mode === 'revc-wasm'
          ? `reVC WASM · ${threads} hilos · ${firstFrameMs} ms`
          : `WEBGL2 + ${threads} HILOS SAB · ${firstFrameMs} ms`;
        $('tb-state').className = 'chip-mint';
        toast(mode === 'revc-wasm'
          ? `reVC WASM activo (${threads} hilos, ${firstFrameMs} ms)`
          : `Sin host local (localhost:6060) — Vista WebGL2 cliente activa (${threads} hilos). Abre START-PLAYGTA6-WEB.bat para lanzar tu GTA VI.`);
      },
    });
  } catch (err) {
    $('tb-state').textContent = 'ERROR MOTOR';
    $('tb-state').className = 'chip-amber';
    toast(err?.message || 'Error iniciando /engine/loader.js');
  }
}

async function startGameFromGate() {
  if ($('btn-gate-start').disabled) return;
  closePreloadGate();
  inTheatre = true;
  $('theatre').classList.remove('hidden');
  scheduleDeferredPreload();

  // Re-comprueba en el último instante si el usuario acaba de abrir su host local (localhost:6060)
  if (hostState !== 'ready' || HOST_BASE === null) {
    const fresh = await detectHost();
    if (fresh) {
      setHostUi(fresh);
      if (!ws || ws.readyState > 1) connectWs();
    }
  }

  // Si no hay host local en este PC, arranca el motor cliente WebGL2/WASM en su propio #engine-canvas
  if (hostState !== 'ready' || HOST_BASE === null) {
    await startClientWasmStage();
    return;
  }

  $('engine-canvas')?.classList.add('hidden');
  canvas.classList.remove('hidden');
  if (!ws || ws.readyState > 1) connectWs();
  if (!lastStatus?.game?.windowFound) $('boot-overlay').classList.remove('hidden');
  const r = await hostFetch('/api/launch', { method: 'POST' }).then((x) => x.json()).catch(() => ({ ok: false }));
  if (!r.ok) { toast(r.error || 'No se pudo iniciar en tu PC'); return; }
  toast(r.alreadyRunning ? 'Conectado a tu partida local' : 'Iniciando pxty64fix v1.3.8 Ultra en tu PC…');
}

async function stopAndExit() {
  releaseAllInputs();
  if (document.pointerLockElement) document.exitPointerLock();
  if (activeClientEngine) {
    try { activeClientEngine.stop(); } catch {}
    activeClientEngine = null;
  }
  $('engine-canvas')?.classList.add('hidden');
  canvas.classList.remove('hidden');
  await hostFetch('/api/stop', { method: 'POST' }).catch(() => {});
  inTheatre = false;
  $('theatre').classList.add('hidden');
  toast('Sesión detenida');
}

function cycleHud() {
  hudMode = hudMode === 2 ? 1 : hudMode === 1 ? 0 : 2;
  const el = $('web-hud');
  el.classList.remove('mode-full', 'mode-compact', 'mode-hidden');
  el.classList.add(hudMode === 1 ? 'mode-full' : hudMode === 2 ? 'mode-compact' : 'mode-hidden');
  toast(hudMode === 1 ? 'HUD completo' : hudMode === 2 ? 'HUD compacto' : 'HUD oculto');
}

function togglePointerLock() {
  if (document.pointerLockElement === canvas) { document.exitPointerLock(); return; }
  try {
    const res = canvas.requestPointerLock?.();
    if (res && typeof res.catch === 'function') res.catch(() => toast('Mantén clic y arrastra para mover la cámara'));
  } catch { toast('Mantén clic y arrastra para mover la cámara'); }
}
document.addEventListener('pointerlockchange', () => {
  pointerLocked = document.pointerLockElement === canvas;
  $('theatre-bar').classList.toggle('dimmed', pointerLocked);
  $('btn-lock-mouse').textContent = pointerLocked ? '🔓 Soltar' : '🎯 Cámara';
  updateHudDynamic();
});

const HANDLED_CODES = new Set([...Object.keys(CODE_TO_BTN), 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyI', 'KeyJ', 'KeyK', 'KeyL', 'KeyZ', 'KeyC']);
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !inTheatre) {
    document.querySelectorAll('.modal:not(.hidden)').forEach((m) => m.classList.add('hidden'));
    return;
  }
  if (!inTheatre || !$('modal-settings').classList.contains('hidden')) return;
  if (e.code === 'F3') { e.preventDefault(); cycleHud(); return; }
  if (e.code === 'F2') { e.preventDefault(); togglePointerLock(); return; }
  if (e.code === 'Escape' && pointerLocked) return;
  if (HANDLED_CODES.has(e.code)) {
    e.preventDefault();
    if (!kbCodes.has(e.code)) { kbCodes.add(e.code); pushPad(); }
  }
}, { capture: true });
window.addEventListener('keyup', (e) => {
  if (kbCodes.has(e.code)) { e.preventDefault(); kbCodes.delete(e.code); pushPad(); }
}, { capture: true });
window.addEventListener('blur', releaseAllInputs);

canvas.addEventListener('mousedown', (e) => {
  if (!inTheatre) return;
  e.preventDefault();
  if (pointerLocked) {
    if (e.button === 0) mouseL = true;
    if (e.button === 2) mouseR = true;
    pushPad();
  } else {
    draggingCam = true; lastDragX = e.clientX; lastDragY = e.clientY;
    updateHudDynamic();
  }
});
canvas.addEventListener('dblclick', () => { if (inTheatre && !pointerLocked) togglePointerLock(); });
window.addEventListener('mousemove', (e) => {
  if (!inTheatre) return;
  if (pointerLocked) {
    const dx = Math.round(e.movementX * 1.35), dy = Math.round(e.movementY * 1.35);
    if (dx || dy) pushPad(dx, dy);
  } else if (draggingCam) {
    const dx = Math.round((e.clientX - lastDragX) * 1.8), dy = Math.round((e.clientY - lastDragY) * 1.8);
    lastDragX = e.clientX; lastDragY = e.clientY;
    if (dx || dy) pushPad(dx, dy);
  }
});
window.addEventListener('mouseup', (e) => {
  if (!inTheatre) return;
  if (e.button === 0) mouseL = false;
  if (e.button === 2) mouseR = false;
  if (draggingCam) { draggingCam = false; updateHudDynamic(); }
  pushPad();
});
canvas.addEventListener('contextmenu', (e) => { if (inTheatre) e.preventDefault(); });

const GP_BITS = [[0, BTN.A], [1, BTN.B], [2, BTN.X], [3, BTN.Y], [4, BTN.LB], [5, BTN.RB], [8, BTN.VIEW], [9, BTN.MENU], [10, BTN.LS], [11, BTN.RS], [12, BTN.UP], [13, BTN.DOWN], [14, BTN.LEFT], [15, BTN.RIGHT]];
let lastGpSig = '';
function pollGamepads() {
  if (inTheatre && navigator.getGamepads) {
    const gp = Array.from(navigator.getGamepads()).find((p) => p && p.connected);
    if (gp) {
      $('hud-pad').textContent = `MANDO: ${gp.id.slice(0, 20)}`;
      let b = 0;
      for (const [idx, bit] of GP_BITS) if (gp.buttons[idx]?.pressed) b |= bit;
      const dz = (v) => (Math.abs(v) < 0.08 ? 0 : +v.toFixed(3));
      gpPad = {
        b, lt: +(gp.buttons[6]?.value || 0).toFixed(3), rt: +(gp.buttons[7]?.value || 0).toFixed(3),
        lx: dz(gp.axes[0] || 0), ly: dz(-(gp.axes[1] || 0)), rx: dz(gp.axes[2] || 0), ry: dz(-(gp.axes[3] || 0)),
      };
      const sig = JSON.stringify(gpPad);
      if (sig !== lastGpSig) { lastGpSig = sig; pushPad(); }
    } else if (lastGpSig) {
      lastGpSig = '';
      gpPad = { b: 0, lt: 0, rt: 0, lx: 0, ly: 0, rx: 0, ry: 0 };
      $('hud-pad').textContent = 'TECLADO + RATÓN';
      pushPad();
    }
  }
  requestAnimationFrame(pollGamepads);
}
requestAnimationFrame(pollGamepads);

function setupTouchStick(el, onMove) {
  const knob = el.querySelector('.stick-knob');
  let activeId = null, cx = 0, cy = 0;
  el.addEventListener('pointerdown', (e) => {
    activeId = e.pointerId; el.setPointerCapture(activeId);
    const r = el.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2;
  });
  el.addEventListener('pointermove', (e) => {
    if (e.pointerId !== activeId) return;
    const dx = Math.max(-42, Math.min(42, e.clientX - cx));
    const dy = Math.max(-42, Math.min(42, e.clientY - cy));
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    onMove(dx / 42, dy / 42);
  });
  const end = (e) => { if (e.pointerId !== activeId) return; activeId = null; knob.style.transform = ''; onMove(0, 0); };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
}
setupTouchStick($('stick-left'), (nx, ny) => { touchLx = nx; touchLy = ny; pushPad(); });
setupTouchStick($('stick-right'), (nx, ny) => { touchRx = nx; touchRy = ny; pushPad(); });
const TOUCH_VK_TO_BTN = { 70: BTN.Y, 160: BTN.A, 69: BTN.RB, 88: BTN.X, 81: BTN.LB, 86: BTN.VIEW };
document.querySelectorAll('.tbtn').forEach((btn) => {
  const bit = TOUCH_VK_TO_BTN[Number(btn.dataset.vk)];
  if (!bit) return;
  btn.addEventListener('pointerdown', (e) => { e.preventDefault(); touchBtns.add(bit); pushPad(); });
  btn.addEventListener('pointerup', (e) => { e.preventDefault(); touchBtns.delete(bit); pushPad(); });
  btn.addEventListener('pointercancel', () => { touchBtns.delete(bit); pushPad(); });
});

// ── Botones ─────────────────────────────────────────────────────────────────
const openModal = (id) => $(id).classList.remove('hidden');
function requireHost(action) {
  if (HOST_BASE === null) { toast('Necesitas el host Silexia activo en este PC'); return false; }
  action();
  return true;
}

$('btn-header-play').onclick = openPreloadGate;
$('btn-open-preload').onclick = openPreloadGate;
$('btn-close-preload').onclick = closePreloadGate;
$('btn-gate-start').onclick = startGameFromGate;
$('btn-gate-retry').onclick = () => runCriticalPreload(true);
$('btn-gate-retry-err').onclick = () => runCriticalPreload(true);
$('btn-force-prewarm').onclick = () => runHostPhase(true);
$('btn-host-retry').onclick = () => runHostPhase(false);
$('btn-howto').onclick = () => { closePreloadGate(); $('como-funciona').scrollIntoView({ behavior: 'smooth' }); };
$('btn-clear-opfs').onclick = async () => {
  await window.assetLoader.clearOpfsCache();
  toast('Caché borrada — volviendo a descargar…');
  runCriticalPreload(true);
};
if ($('btn-toggle-debug')) {
  const syncDbgBtn = () => { $('btn-toggle-debug').textContent = `Debug consola: ${window.assetLoader.debug ? 'ON' : 'OFF'}`; };
  syncDbgBtn();
  $('btn-toggle-debug').onclick = () => {
    window.assetLoader.setDebug(!window.assetLoader.debug);
    syncDbgBtn();
    toast(`Modo debug de cola: ${window.assetLoader.debug ? 'activado' : 'desactivado'}`);
  };
}

$('btn-stop-game').onclick = stopAndExit;
$('btn-back-landing').onclick = () => { inTheatre = false; $('theatre').classList.add('hidden'); };
$('btn-focus-game').onclick = () => wsSend({ t: 'focus' });
$('btn-tap-a').onclick = () => tapButton(BTN.A, 'A');
$('btn-tap-b').onclick = () => tapButton(BTN.B, 'B');
$('btn-tap-y').onclick = () => tapButton(BTN.Y, 'Y · coche');
$('btn-tap-menu').onclick = () => tapButton(BTN.MENU, 'Menú');
$('btn-lock-mouse').onclick = togglePointerLock;
$('btn-sharp-toggle').onclick = () => {
  sharpMode = !sharpMode;
  canvas.classList.toggle('canvas-sharp', sharpMode);
  $('btn-sharp-toggle').classList.toggle('tb-on', sharpMode);
  toast(sharpMode ? 'Nítido+ activado' : 'Nítido+ desactivado');
};
$('btn-hud-cycle').onclick = cycleHud;
$('btn-touch-toggle').onclick = () => $('touch-controls').classList.toggle('hidden');
$('btn-fullscreen').onclick = () => (document.fullscreenElement ? document.exitFullscreen?.() : document.documentElement.requestFullscreen?.());
$('btn-screenshot').onclick = () => {
  const a = document.createElement('a');
  a.download = `gta6-silexia-${Date.now()}.png`;
  a.href = canvas.toDataURL('image/png');
  a.click();
  toast('Captura guardada');
};

$('btn-copy-lan').onclick = () => { if (HOST_BASE !== null) copyText($('lan-url-preview').textContent); };
$('btn-lan-top').onclick = () => openModal('modal-lan');
$('btn-settings-top').onclick = () => requireHost(() => openModal('modal-settings'));
$('btn-settings-live').onclick = () => openModal('modal-settings');
$('btn-controls-landing').onclick = () => openModal('modal-controls');
$('btn-controls-live').onclick = () => openModal('modal-controls');
if ($('btn-check-host')) $('btn-check-host').onclick = () => openModal('modal-host');

document.querySelectorAll('[data-action]').forEach((b) => {
  b.onclick = () => {
    const a = b.dataset.action;
    if (a === 'preload') openPreloadGate();
    else if (a === 'controls') openModal('modal-controls');
    else if (a === 'lan') openModal('modal-lan');
    else if (a === 'host') openModal('modal-host');
  };
});

document.querySelectorAll('.modal-close').forEach((b) => {
  b.onclick = () => {
    $(b.dataset.close).classList.add('hidden');
    if (b.dataset.close === 'modal-trailer') $('trailer-video').pause();
  };
});
document.querySelectorAll('.modal').forEach((m) => {
  m.addEventListener('click', (e) => {
    if (e.target === m) {
      m.classList.add('hidden');
      if (m.id === 'modal-trailer') $('trailer-video').pause();
    }
  });
});

document.querySelectorAll('.poster').forEach((card) => {
  card.onclick = () => {
    $('lightbox-img').src = card.dataset.lightbox;
    $('lightbox-title').textContent = card.dataset.title || 'Vista previa';
    openModal('modal-lightbox');
  };
});

$('btn-open-trailer').onclick = async () => {
  const video = $('trailer-video');
  const opfsUrl = await window.assetLoader.getBlobUrl('deferred/video/trailer_01.mp4', 'video/mp4').catch(() => null);
  if (opfsUrl) video.src = opfsUrl;
  else {
    const m = await window.assetLoader.loadManifest().catch(() => null);
    const entry = m?.files?.find((f) => f.path.endsWith('trailer_01.mp4'));
    video.src = entry?.parts?.[0]?.url || '';
  }
  openModal('modal-trailer');
  video.play().catch(() => {});
};

$('cfg-sharpen').oninput = (e) => { $('val-sharpen').textContent = Number(e.target.value).toFixed(2); };
$('cfg-squal').oninput = (e) => { $('val-squal').textContent = e.target.value; };
$('btn-save-cfg').onclick = async () => {
  const [maxW, maxH] = $('cfg-res').value.split('x').map(Number);
  const payload = {
    console: $('cfg-console').value,
    displayMode: $('cfg-res').value,
    textureMipSkip: Number($('cfg-mip').value),
    textureBudgetMb: Number($('cfg-vram').value),
    ambientLight: $('cfg-ambient').value,
    fsrSharpen: Number($('cfg-sharpen').value),
    anisotropicFiltering: Number($('cfg-af').value),
    directionalScreenSpaceShadowQuality: $('cfg-cshadows').checked ? 0.5 : 0.0,
    shadowAlphaTintedShadows: $('cfg-cshadows').checked,
    stream: { fps: Number($('cfg-sfps').value), quality: Number($('cfg-squal').value), maxW, maxH },
  };
  const r = await hostFetch('/api/config', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
  }).then((x) => x.json()).catch(() => ({ ok: false }));
  if (r.ok) { applyStatus(r.status); $('modal-settings').classList.add('hidden'); toast('Ajustes guardados'); }
  else toast('No se pudieron guardar los ajustes');
};

document.querySelectorAll('.preset-chip').forEach((chip) => {
  chip.onclick = async () => {
    if (HOST_BASE === null) { toast('Los perfiles se aplican en el host de tu PC'); return; }
    document.querySelectorAll('.preset-chip').forEach((c) => c.classList.remove('active'));
    chip.classList.add('active');
    const r = await hostFetch(`/api/preset/${chip.dataset.preset}`, { method: 'POST' }).then((x) => x.json()).catch(() => ({ ok: false }));
    if (r.ok) { applyStatus(r.status); toast(`Perfil aplicado: ${chip.textContent.trim()}`); }
  };
});

let logTimer = null;
async function refreshLogs() {
  const r = await hostFetch('/api/logs').then((x) => x.json()).catch(() => ({ lines: [] }));
  const el = $('log-content');
  el.textContent = r.lines.length ? r.lines.join('\n') : 'Sin líneas recientes';
  el.scrollTop = el.scrollHeight;
}
$('btn-logs-toggle').onclick = () => {
  const d = $('log-drawer');
  d.classList.toggle('hidden');
  if (!d.classList.contains('hidden')) { refreshLogs(); logTimer = setInterval(refreshLogs, 2000); }
  else clearInterval(logTimer);
};
$('btn-close-logs').onclick = () => { $('log-drawer').classList.add('hidden'); clearInterval(logTimer); };

if (window.matchMedia('(pointer: coarse)').matches) $('touch-controls').classList.remove('hidden');

// ── Cuenta Atrás de 3 Días + Palmeras 3D + Waitlist + Acceso Directo por Contraseña + ES/EN ──
async function sha256Text(str) {
  const bytes = new TextEncoder().encode(str);
  const buf = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
}

function showCountdownView() {
  document.body.classList.add('in-countdown');
  $('countdown-gate').classList.remove('hidden');
  $('landing').classList.add('hidden');
  if (!stopPalms3D && window.SilexiaPalms3D) {
    stopPalms3D = window.SilexiaPalms3D.start($('palms-3d-canvas'));
  }
  window.scrollTo({ top: 0 });
}

function unlockMainApp(persist = true) {
  if (persist) {
    try { sessionStorage.setItem('silexia_unlocked', '1'); } catch {}
  }
  document.body.classList.remove('in-countdown');
  $('countdown-gate').classList.add('hidden');
  $('landing').classList.remove('hidden');
  if (stopPalms3D) { stopPalms3D(); stopPalms3D = null; }
  document.querySelectorAll('.reveal').forEach((el) => el.classList.add('in'));
  window.scrollTo({ top: 0 });
}

function startCountdownClock() {
  const pad = (n) => String(Math.max(0, Math.floor(n))).padStart(2, '0');
  const tick = () => {
    const diff = LAUNCH_TARGET_MS - Date.now();
    if (diff <= 0) {
      $('cd-days').textContent = '00';
      $('cd-hours').textContent = '00';
      $('cd-mins').textContent = '00';
      $('cd-secs').textContent = '00';
      if (document.body.classList.contains('in-countdown')) unlockMainApp(false);
      return;
    }
    const sec = Math.floor(diff / 1000);
    $('cd-days').textContent = pad(sec / 86400);
    $('cd-hours').textContent = pad((sec % 86400) / 3600);
    $('cd-mins').textContent = pad((sec % 3600) / 60);
    $('cd-secs').textContent = pad(sec % 60);
  };
  tick();
  setInterval(tick, 1000);
}

// Idioma ES / EN
document.querySelectorAll('[data-lang-btn]').forEach((btn) => {
  btn.onclick = () => window.SilexiaI18n?.applyLang(btn.dataset.langBtn);
});
window.SilexiaI18n?.applyLang();

// Botón en el header para volver al countdown cuando estás dentro
if ($('btn-show-countdown')) {
  $('btn-show-countdown').onclick = () => {
    try { sessionStorage.removeItem('silexia_unlocked'); } catch {}
    showCountdownView();
  };
}

// Formulario Email Waitlist (soporta servidor local /api/waitlist + Netlify Forms)
if ($('cd-email-form')) {
  $('cd-email-form').onsubmit = async (e) => {
    e.preventDefault();
    const input = $('cd-email-input');
    const msg = $('cd-email-msg');
    const email = input.value.trim();
    if (!email) return;
    msg.classList.remove('is-err');
    msg.textContent = '…';

    let saved = false;
    let newCount = null;
    try {
      const r = await fetch('/api/waitlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, lang: window.SilexiaI18n?.lang || 'es' }),
      });
      if (r.ok) {
        saved = true;
        const j = await r.json().catch(() => null);
        if (j?.count !== undefined) newCount = j.count;
      }
    } catch {}

    if (!saved) {
      // Fallback Netlify Forms (cuando está desplegado en Netlify)
      try {
        const body = new URLSearchParams({ 'form-name': 'silexia-waitlist', email }).toString();
        const r = await fetch('/', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body,
        });
        if (r.ok) saved = true;
      } catch {}
    }

    if (saved) {
      msg.textContent = window.SilexiaI18n?.t('cd.emailSaved') || '¡Apuntado!';
      if ($('cd-waitlist-count')) {
        const cur = Number($('cd-waitlist-count').textContent) || 0;
        $('cd-waitlist-count').textContent = String(newCount !== null ? newCount : cur + 1);
      }
      input.value = '';
    } else {
      msg.classList.add('is-err');
      msg.textContent = 'No se pudo guardar el email ahora mismo.';
    }
  };
}

// Toggle de acceso anticipado al final del Countdown (siempre visible al pulsar)
if ($('btn-toggle-pass') && $('cd-pass-form')) {
  $('btn-toggle-pass').onclick = () => {
    $('cd-pass-form').classList.toggle('is-collapsed');
    if (!$('cd-pass-form').classList.contains('is-collapsed')) {
      $('cd-pass-input')?.focus();
    }
  };
}

// Carga contador real de lista de espera
fetch('/api/waitlist').then((r) => r.json()).then((d) => {
  if ($('cd-waitlist-count') && typeof d?.count === 'number') {
    $('cd-waitlist-count').textContent = String(d.count);
  }
}).catch(() => {});

// Formulario Contraseña de Acceso Directo
if ($('cd-pass-form')) {
  $('cd-pass-form').onsubmit = async (e) => {
    e.preventDefault();
    const input = $('cd-pass-input');
    const msg = $('cd-pass-msg');
    const val = input.value.trim();
    if (!val) return;
    const digest = await sha256Text(val);
    if (digest === EARLY_ACCESS_SHA256) {
      msg.classList.remove('is-err');
      msg.textContent = window.SilexiaI18n?.t('cd.passOk') || 'Acceso concedido';
      input.value = '';
      setTimeout(() => unlockMainApp(true), 220);
    } else {
      msg.classList.add('is-err');
      msg.textContent = window.SilexiaI18n?.t('cd.passWrong') || 'Contraseña incorrecta';
    }
  };
}

// ── Inicio ──────────────────────────────────────────────────────────────────
(async () => {
  startCountdownClock();
  const alreadyUnlocked = sessionStorage.getItem('silexia_unlocked') === '1' || location.hash === '#precarga';
  if (alreadyUnlocked) {
    unlockMainApp(false);
  } else {
    showCountdownView();
  }

  window.assetLoader.loadManifest().then((m) => {
    manifestInfo = m;
    $('hero-build').textContent = m.buildVersion.replace('silexia-', '');
    $('hero-crit-size').textContent = `${fmtMb(m.groups.critical.totalBytes)} MB`;
    $('hero-cache-pill').textContent = `${fmtMb(m.totalBytes)} MB de recursos`;
  }).catch(() => { $('hero-cache-pill').textContent = 'Recursos no disponibles'; });

  const st = await detectHost();
  setHostUi(st);
  if (HOST_BASE !== null) connectWs();
  startDonationFeed();
  if (location.hash === '#precarga') openPreloadGate();
})();
