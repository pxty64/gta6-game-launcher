/* ════════════════════════════════════════════════════════════════
 * Silexia Studio — página Acceder (jugar.html)
 *
 *  Envía el formulario a:
 *    POST /api/auth/login     { email, password, remember }
 *    POST /api/auth/register  { name, email, password }
 *  Si el servidor aún no tiene cuentas (respuesta 404), se avisa de que
 *  las cuentas se activan en la apertura. Cuando el backend esté listo,
 *  debe responder { ok: true, redirect?: '/dashboard.html' }.
 * ════════════════════════════════════════════════════════════════ */

const CDN = 'https://silexia.studio/assets';
const IMAGES = [1, 2, 3, 4, 5].map((n) => [`${CDN}/hero_0${n}.jpg`, `assets/hero_0${n}.jpg`]);
const PLAYER_PAGE = 'dashboard.html';
const A = window.SILEXIA_ACCESS || {};

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;

function firstLoadable(urls = []) {
  return new Promise((resolve) => {
    const list = [].concat(urls).filter(Boolean);
    const next = (i) => {
      if (i >= list.length) return resolve(null);
      const img = new Image();
      img.onload = () => resolve(list[i]);
      img.onerror = () => next(i + 1);
      img.src = list[i];
    };
    next(0);
  });
}

/* ── acceso anticipado ── */
let early = false;
try { early = localStorage.getItem(A.storageKey || 'sx-access') === '1'; } catch {}
const isOpen = A.launchDate ? Date.now() >= Date.parse(A.launchDate) : true;
if (early && !isOpen) $('#auth-early').hidden = false;

/* ── imágenes del panel izquierdo ── */
(() => {
  const box = $('#auth-slides');
  box.innerHTML = IMAGES.map((_, i) => `<div class="auth-slide${i === 0 ? ' is-active' : ''}"></div>`).join('');
  const slides = $$('.auth-slide', box);
  slides.forEach((el, i) => firstLoadable(IMAGES[i]).then((u) => { if (u) el.style.backgroundImage = `url("${u}")`; }));
  let i = 0;
  if (!reduceMotion) setInterval(() => {
    i = (i + 1) % slides.length;
    slides.forEach((el, k) => el.classList.toggle('is-active', k === i));
  }, 5000);
})();

/* ── pestañas ── */
let mode = 'login';
const pill = $('.auth-pill');
function movePill() {
  const on = $('.auth-tab.is-on');
  pill.style.left = on.offsetLeft + 'px';
  pill.style.width = on.offsetWidth + 'px';
}
function setMode(m) {
  mode = m;
  $$('.auth-tab').forEach((t) => { const on = t.dataset.tab === m; t.classList.toggle('is-on', on); t.setAttribute('aria-selected', on); });
  $$('.only-register').forEach((el) => (el.hidden = m !== 'register'));
  $$('.only-login').forEach((el) => (el.hidden = m !== 'login'));
  $('#auth-title').textContent = m === 'login' ? 'Bienvenido de nuevo' : 'Crea tu cuenta';
  $('#auth-sub').textContent = m === 'login' ? 'Inicia sesión para jugar a GTA 6.' : 'Regístrate gratis y paga solo las horas que juegues.';
  $('#auth-submit').firstChild.textContent = m === 'login' ? 'Entrar ' : 'Crear cuenta ';
  $('#f-pass').autocomplete = m === 'login' ? 'current-password' : 'new-password';
  $('#auth-msg').textContent = '';
  const form = $('#auth-form');
  form.classList.remove('swap'); void form.offsetWidth; form.classList.add('swap');
  movePill();
}
$$('.auth-tab').forEach((t) => t.addEventListener('click', () => setMode(t.dataset.tab)));
window.addEventListener('resize', movePill);
document.fonts?.ready.then(movePill);
movePill();
if (location.hash === '#registro') setMode('register');

/* ── mostrar contraseña y fuerza ── */
$('#pass-eye').addEventListener('click', () => {
  const i = $('#f-pass');
  const show = i.type === 'password';
  i.type = show ? 'text' : 'password';
  $('#pass-eye').setAttribute('aria-label', show ? 'Ocultar contraseña' : 'Mostrar contraseña');
  $('#pass-eye').classList.toggle('on', show);
});
$('#f-pass').addEventListener('input', (e) => {
  const v = e.target.value;
  let s = 0;
  if (v.length >= 8) s++;
  if (/[A-Z]/.test(v) && /[a-z]/.test(v)) s++;
  if (/\d/.test(v)) s++;
  if (/[^A-Za-z0-9]/.test(v) || v.length >= 14) s++;
  const bar = $('#strength-bar');
  bar.style.width = (s / 4) * 100 + '%';
  bar.dataset.level = s;
});

/* ── envío ── */
const msg = $('#auth-msg');
function say(text, kind = '') { msg.textContent = text; msg.className = 'auth-msg' + (kind ? ' is-' + kind : ''); }

$('#auth-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = $('#f-email'), pass = $('#f-pass'), name = $('#f-name');
  if (!email.checkValidity()) { email.focus(); return say('Escribe un email válido.', 'err'); }
  if (pass.value.length < 8) { pass.focus(); return say('La contraseña debe tener al menos 8 caracteres.', 'err'); }
  if (mode === 'register') {
    if (name.value.trim().length < 3) { name.focus(); return say('El nombre de usuario debe tener al menos 3 caracteres.', 'err'); }
    if (!$('#f-terms').checked) return say('Tienes que aceptar los términos para crear la cuenta.', 'err');
  }

  const btn = $('#auth-submit');
  btn.disabled = true; btn.classList.add('loading');
  say('');
  const body = mode === 'login'
    ? { email: email.value.trim(), password: pass.value, remember: $('#f-remember').checked }
    : { name: name.value.trim(), email: email.value.trim(), password: pass.value };

  try {
    const r = await fetch(`/api/auth/${mode === 'login' ? 'login' : 'register'}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify(body),
    });
    const isJson = (r.headers.get('content-type') || '').includes('json');
    if ([404, 405, 501].includes(r.status) || !isJson) throw Object.assign(new Error('no-backend'), { code: 'no-backend' });
    const d = await r.json().catch(() => ({}));
    if (r.ok && d.ok !== false) {
      say(mode === 'login' ? 'Sesión iniciada. Entrando…' : 'Cuenta creada. Entrando…', 'ok');
      document.body.classList.add('granted');
      setTimeout(() => location.assign(d.redirect || PLAYER_PAGE), 700);
      return;
    }
    say(d.error || (mode === 'login' ? 'Email o contraseña incorrectos.' : 'No se pudo crear la cuenta.'), 'err');
    $('#auth-form').classList.remove('shake'); void $('#auth-form').offsetWidth; $('#auth-form').classList.add('shake');
  } catch (err) {
    if (mode === 'register') {
      // sin backend de cuentas todavía: al menos lo apuntamos a la lista de espera
      fetch('/api/waitlist', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: body.email }) }).catch(() => {});
      if (early) {
        try { localStorage.setItem('sx-user', JSON.stringify({ email: body.email, name: body.name })); } catch {}
        say('Cuenta de prueba creada. Entrando al dashboard…', 'ok');
        document.body.classList.add('granted');
        setTimeout(() => location.assign(PLAYER_PAGE), 700);
      } else {
        say('¡Apuntado! Las cuentas se activan el día de la apertura y te avisaremos por email.', 'ok');
      }
    } else {
      if (early) {
        // acceso anticipado sin servidor de cuentas: entra al dashboard en modo prueba
        try { localStorage.setItem('sx-user', JSON.stringify({ email: body.email, name: body.email.split('@')[0] })); } catch {}
        say('Acceso anticipado: entrando al dashboard en modo prueba…', 'ok');
        document.body.classList.add('granted');
        setTimeout(() => location.assign(PLAYER_PAGE), 700);
      } else {
        say('Las cuentas se activan el día de la apertura. Crea tu cuenta para que te avisemos.', 'warn');
      }
    }
  } finally {
    btn.disabled = false; btn.classList.remove('loading');
  }
});

/* ── comprobaciones del equipo ── */
function setCheck(key, state, text) {
  const li = $(`[data-check="${key}"]`);
  li.dataset.state = state;
  li.querySelector('b').textContent = text;
}
(async () => {
  // servidor + latencia
  const t0 = performance.now();
  try {
    const r = await fetch('/api/status', { cache: 'no-store' });
    const ms = Math.round(performance.now() - t0);
    setCheck('server', r.ok ? 'ok' : 'warn', r.ok ? 'En línea' : 'Sin respuesta');
    setCheck('latency', ms < 80 ? 'ok' : ms < 160 ? 'warn' : 'bad', `${ms} ms`);
  } catch {
    setCheck('server', 'warn', 'No disponible');
    setCheck('latency', 'warn', '—');
  }
  // WebGL2
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    setCheck('gpu', gl ? 'ok' : 'bad', gl ? 'Compatible' : 'No compatible');
  } catch { setCheck('gpu', 'bad', 'No compatible'); }
  // conexión
  const c = navigator.connection;
  if (c && c.downlink) {
    const mbps = c.downlink;
    setCheck('net', mbps >= 15 ? 'ok' : mbps >= 8 ? 'warn' : 'bad', mbps >= 10 ? `≈${Math.round(mbps)} Mbps` : `≈${mbps} Mbps`);
  } else {
    setCheck('net', navigator.onLine ? 'ok' : 'bad', navigator.onLine ? 'Conectado' : 'Sin conexión');
  }
})();

/* ── estrellas y cursor ── */
(() => {
  const cv = $('#stars');
  const ctx = cv.getContext('2d');
  let w, h, dpr, stars = [];
  const resize = () => {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    w = cv.width = innerWidth * dpr; h = cv.height = innerHeight * dpr;
    stars = Array.from({ length: Math.round((innerWidth * innerHeight) / 9000) }, () => ({
      x: Math.random() * w, y: Math.random() * h, r: (Math.random() * 1.1 + 0.2) * dpr,
      a: Math.random() * 0.6 + 0.1, s: Math.random() * 0.02 + 0.004, vy: (Math.random() * 0.12 + 0.02) * dpr,
    }));
  };
  resize();
  window.addEventListener('resize', resize);
  const draw = (t) => {
    ctx.clearRect(0, 0, w, h);
    for (const s of stars) {
      s.y -= s.vy; if (s.y < -4) s.y = h + 4;
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 6.283);
      ctx.fillStyle = `rgba(230,236,255,${s.a * (0.6 + 0.4 * Math.sin(t * s.s * 0.1 + s.x))})`; ctx.fill();
    }
    if (!reduceMotion) requestAnimationFrame(draw);
  };
  requestAnimationFrame(draw);
})();
(() => {
  const ring = $('#cursor-ring');
  if (!ring || !finePointer || reduceMotion) return;
  let x = -100, y = -100, rx = -100, ry = -100;
  window.addEventListener('pointermove', (e) => { x = e.clientX; y = e.clientY; ring.classList.add('on'); }, { passive: true });
  document.addEventListener('pointerleave', () => ring.classList.remove('on'));
  document.addEventListener('pointerover', (e) => ring.classList.toggle('hover', !!e.target.closest('a, button, input, label')));
  const loop = () => { rx += (x - rx) * 0.2; ry += (y - ry) * 0.2; ring.style.transform = `translate(${rx}px, ${ry}px)`; requestAnimationFrame(loop); };
  loop();
})();
