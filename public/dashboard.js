/* ════════════════════════════════════════════════════════════════
 * Silexia Studio — Dashboard (dashboard.html)
 *
 *  Cuenta, biblioteca, saldo de horas, historial, ajustes y la sesión
 *  de juego con el tiempo corriendo.
 *
 *  Backend esperado (cuando exista):
 *    GET  /api/me                → { name, email, since, balance (segundos), sessions: [{start, seconds}] }
 *    POST /api/session/start     → { ok, sessionId }
 *    POST /api/session/heartbeat { sessionId }       (cada 30 s, el servidor descuenta el saldo)
 *    POST /api/session/end       { sessionId, seconds }
 *  Mientras no exista, funciona en "modo prueba" guardando todo en este navegador.
 * ════════════════════════════════════════════════════════════════ */

(() => {
  const CDN = 'https://silexia.studio/assets';
  const IMAGES = [1, 2, 3, 4, 5].map((n) => [`${CDN}/hero_0${n}.jpg`, `/assets/hero_0${n}.jpg`]);
  const GAME_URL = '/motor.html#precarga';
  const PRICE = 5, PROMO = 3;
  const PLANS = [
    { id: 'h1', name: '1 hora', hours: 1, price: 5, desc: 'Para una partida rápida.' },
    { id: 'h5', name: 'Pack 5 horas', hours: 5, price: 22, desc: 'El favorito de los jugadores.', featured: true },
    { id: 'h10', name: 'Pack 10 horas', hours: 10, price: 40, desc: 'Para jugar sin mirar el reloj.' },
  ];
  const CHECKOUT_URL = ''; // ← enlace de pago (Stripe, etc.) cuando esté listo
  const KEY = 'sx-dash';
  const A = window.SILEXIA_ACCESS || {};

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const RING = 2 * Math.PI * 52;

  /* ── estado ── */
  const DEFAULT_SETTINGS = { quality: '1080', fps: '30', input: 'auto', volume: 80, fullscreen: false, warn5: true, uiSounds: true, lang: 'es' };
  let demo = true;
  let state = load();
  function load() {
    let s = {};
    try { s = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch {}
    let u = {};
    try { u = JSON.parse(localStorage.getItem('sx-user') || '{}'); } catch {}
    return {
      name: s.name || u.name || 'Jugador',
      email: s.email || u.email || '',
      since: s.since || Date.now(),
      balance: Number.isFinite(s.balance) ? s.balance : 0,
      promoUsed: !!s.promoUsed,
      sessions: Array.isArray(s.sessions) ? s.sessions : [],
      settings: Object.assign({}, DEFAULT_SETTINGS, s.settings || {}),
    };
  }
  function save() { if (!demo) return; try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {} }

  /* ── formato ── */
  const pad = (n) => String(n).padStart(2, '0');
  const hm = (sec) => { sec = Math.max(0, Math.floor(sec)); return `${Math.floor(sec / 3600)} h ${pad(Math.floor((sec % 3600) / 60))} min`; };
  const hms = (sec) => { sec = Math.max(0, Math.floor(sec)); return `${pad(Math.floor(sec / 3600))}:${pad(Math.floor((sec % 3600) / 60))}:${pad(sec % 60)}`; };
  const short = (sec) => { sec = Math.max(0, Math.floor(sec)); return `${Math.floor(sec / 3600)}:${pad(Math.floor((sec % 3600) / 60))}`; };
  const dur = (sec) => { sec = Math.round(sec); if (sec < 60) return `${sec} s`; const m = Math.round(sec / 60); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${pad(m % 60)} min`; };
  const dateFmt = new Intl.DateTimeFormat('es-ES', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const initials = (n) => (n || 'S').trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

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

  /* ── pintar ── */
  const FULL = 5 * 3600; // la barra de saldo se llena con 5 h
  function render() {
    const b = state.balance;
    $$('.js-balance').forEach((el) => (el.textContent = hm(b)));
    $$('.js-balance-short').forEach((el) => (el.textContent = short(b)));
    const pct = Math.min(1, b / FULL);
    $$('.js-ring').forEach((c) => { c.style.strokeDasharray = RING; c.style.strokeDashoffset = RING * (1 - pct); });
    $$('.js-balance-bar').forEach((el) => (el.style.width = pct * 100 + '%'));
    document.body.classList.toggle('no-balance', b <= 0);

    $$('.js-name').forEach((el) => (el.textContent = state.name));
    $$('.js-email').forEach((el) => (el.textContent = state.email || 'Sin email'));
    $$('.js-initials').forEach((el) => (el.textContent = initials(state.name)));
    const q = state.settings;
    $$('.js-quality').forEach((el) => (el.textContent = `${q.quality}p · ${q.fps} FPS`));
    $('#acc-since').textContent = 'Miembro desde ' + new Intl.DateTimeFormat('es-ES', { month: 'long', year: 'numeric' }).format(state.since);

    // KPIs
    const ses = state.sessions;
    const weekAgo = Date.now() - 7 * 864e5;
    const week = ses.filter((s) => s.start >= weekAgo).reduce((a, s) => a + s.seconds, 0);
    const total = ses.reduce((a, s) => a + s.seconds, 0);
    $('#k-week').textContent = dur(week);
    $('#k-week-sub').textContent = ses.length ? `${dur(total)} en total` : 'Empieza tu primera partida';
    $('#k-sessions').textContent = ses.length;
    const last = ses[0];
    $('#k-last').textContent = last ? dur(last.seconds) : '—';
    $('#k-last-sub').textContent = last ? cap(dateFmt.format(last.start)) : 'Aún no has jugado';
    $('#lib-played').textContent = dur(total);
    $('#hist-total').textContent = ses.length ? `${ses.length} sesiones · ${dur(total)}` : '—';

    const item = (s) => `<li><span class="li-ico"><svg viewBox="0 0 24 24" style="fill:currentColor;stroke:none"><path d="M8 5.5v13l11-6.5z"/></svg></span>
      <div><b>GTA 6</b><small>${esc(cap(dateFmt.format(s.start)))}</small></div><em>${dur(s.seconds)}</em></li>`;
    const empty = '<li class="empty">Todavía no hay sesiones. Pulsa <b>Iniciar</b> para jugar.</li>';
    $('.js-history-short').innerHTML = ses.length ? ses.slice(0, 4).map(item).join('') : empty;
    $('.js-history').innerHTML = ses.length ? ses.map(item).join('') : empty;

    $('#promo-line').hidden = state.promoUsed;
    $('#demo-pill').hidden = !demo;
    $('#demo-tools').hidden = !demo;
  }

  /* ── navegación por pestañas (#hash) ── */
  const TITLES = { inicio: 'Inicio', biblioteca: 'Biblioteca', horas: 'Mis horas', historial: 'Historial', ajustes: 'Ajustes', cuenta: 'Mi cuenta' };
  function go(view) {
    if (!TITLES[view]) view = 'inicio';
    $$('.view').forEach((v) => v.classList.toggle('is-on', v.dataset.view === view));
    $$('.side-nav a').forEach((a) => a.classList.toggle('is-on', a.dataset.view === view));
    $('#view-title').textContent = TITLES[view];
    document.title = `${TITLES[view]} · Silexia Studio`;
    document.body.classList.remove('side-open');
    closeMenu();
    window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
  }
  window.addEventListener('hashchange', () => go(location.hash.slice(1)));

  $('#side-toggle').addEventListener('click', () => document.body.classList.toggle('side-open'));
  document.addEventListener('click', (e) => {
    if (document.body.classList.contains('side-open') && !e.target.closest('#side, #side-toggle')) document.body.classList.remove('side-open');
  });

  /* ── menú del avatar ── */
  const menu = $('#avatar-menu'), avBtn = $('#avatar-btn');
  function closeMenu() { menu.hidden = true; avBtn.setAttribute('aria-expanded', 'false'); }
  avBtn.addEventListener('click', (e) => { e.stopPropagation(); menu.hidden = !menu.hidden; avBtn.setAttribute('aria-expanded', String(!menu.hidden)); });
  document.addEventListener('click', (e) => { if (!menu.hidden && !e.target.closest('#avatar-menu')) closeMenu(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeMenu(); document.body.classList.remove('side-open'); } });
  go(location.hash.slice(1));

  /* ── cerrar sesión ── */
  function logout() {
    fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' }).catch(() => {});
    try { localStorage.removeItem('sx-user'); } catch {}
    location.assign('/jugar.html');
  }
  ['#btn-logout', '#btn-logout-2', '#btn-logout-3'].forEach((id) => $(id).addEventListener('click', logout));

  /* ── imágenes ── */
  (() => {
    const box = $('#pc-slides');
    box.innerHTML = IMAGES.map((_, i) => `<div class="pc-slide${i === 0 ? ' is-active' : ''}"></div>`).join('');
    const slides = $$('.pc-slide', box);
    slides.forEach((el, i) => firstLoadable(IMAGES[i]).then((u) => { if (u) el.style.backgroundImage = `url("${u}")`; }));
    let i = 0;
    if (!reduceMotion) setInterval(() => { slides[i].classList.remove('is-active'); i = (i + 1) % slides.length; slides[i].classList.add('is-active'); }, 5500);
    $$('[data-lib-img]').forEach((el) => firstLoadable(IMAGES[+el.dataset.libImg || 0]).then((u) => { if (u) el.style.backgroundImage = `url("${u}")`; }));
  })();

  /* ── planes ── */
  (() => {
    $('#dash-plans').innerHTML = PLANS.map((p) => `
      <article class="plan${p.featured ? ' is-featured' : ''}">
        ${p.featured ? '<span class="plan-flag">Más elegido</span>' : ''}
        <h3>${p.name}</h3>
        <p class="plan-desc">${p.desc}</p>
        <div class="plan-price"><strong>${p.price} €</strong><span>/ ${p.hours} h</span></div>
        <p class="plan-per">${(p.price / p.hours).toFixed(2).replace('.', ',')} € la hora${p.hours > 1 ? ` · <b>ahorras ${PRICE * p.hours - p.price} €</b>` : ''}</p>
        <button class="btn ${p.featured ? 'btn-primary btn-shine' : 'btn-ghost'} btn-block" data-buy="${p.id}">Comprar ${p.hours} h</button>
      </article>`).join('');
    $('#dash-plans').addEventListener('click', (e) => {
      const b = e.target.closest('[data-buy]');
      if (!b) return;
      const note = $('#buy-note');
      if (CHECKOUT_URL) { location.assign(`${CHECKOUT_URL}${CHECKOUT_URL.includes('?') ? '&' : '?'}plan=${b.dataset.buy}`); return; }
      note.className = 'm-note is-warn';
      note.textContent = 'Los pagos se activan el día de la apertura. Te avisaremos por email.';
    });
  })();

  /* ── herramientas del modo prueba ── */
  $$('[data-demo-add]').forEach((b) => b.addEventListener('click', () => { state.balance += +b.dataset.demoAdd; save(); render(); }));
  $('[data-demo-reset]').addEventListener('click', () => { state.balance = 0; save(); render(); });

  /* ── ajustes ── */
  (() => {
    const s = state.settings;
    const savedEl = $('#saved');
    let t;
    const saved = () => { save(); render(); savedEl.textContent = '✓ Guardado'; savedEl.classList.add('on'); clearTimeout(t); t = setTimeout(() => savedEl.classList.remove('on'), 1600); };
    $$('.seg[data-set]').forEach((seg) => {
      const k = seg.dataset.set;
      const paint = () => $$('button', seg).forEach((b) => b.classList.toggle('is-on', b.dataset.v === String(s[k])));
      paint();
      seg.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; s[k] = b.dataset.v; paint(); saved(); });
    });
    $$('input[type=checkbox][data-set]').forEach((i) => { i.checked = !!s[i.dataset.set]; i.addEventListener('change', () => { s[i.dataset.set] = i.checked; saved(); }); });
    const vol = $('input[data-set=volume]');
    const paintVol = () => { $('#vol-label').textContent = vol.value + ' %'; vol.style.setProperty('--v', vol.value + '%'); };
    vol.value = s.volume; paintVol();
    vol.addEventListener('input', paintVol);
    vol.addEventListener('change', () => { s.volume = +vol.value; saved(); });
    $('#settings').addEventListener('submit', (e) => e.preventDefault());
  })();

  /* ── cuenta ── */
  (() => {
    const n = $('#acc-name'), m = $('#acc-email');
    n.value = state.name; m.value = state.email;
    $('#acc-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const out = $('#acc-saved');
      if (n.value.trim().length < 3) { out.textContent = 'El nombre necesita 3 caracteres.'; out.classList.add('on', 'err'); n.focus(); return; }
      if (m.value && !m.checkValidity()) { out.textContent = 'Email no válido.'; out.classList.add('on', 'err'); m.focus(); return; }
      state.name = n.value.trim(); state.email = m.value.trim();
      if (!demo) fetch('/api/me', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify({ name: state.name, email: state.email }) }).catch(() => {});
      save(); render();
      out.textContent = '✓ Cambios guardados'; out.classList.remove('err'); out.classList.add('on');
      setTimeout(() => out.classList.remove('on'), 1800);
    });
  })();

  /* ── comprobaciones del equipo ── */
  function setCheck(key, st, text) { const li = $(`[data-check="${key}"]`); li.dataset.state = st; li.querySelector('b').textContent = text; }
  (async () => {
    const t0 = performance.now();
    try {
      const r = await fetch('/api/status', { cache: 'no-store' });
      const ms = Math.round(performance.now() - t0);
      setCheck('server', r.ok ? 'ok' : 'warn', r.ok ? 'En línea' : 'Sin respuesta');
      setCheck('latency', ms < 80 ? 'ok' : ms < 160 ? 'warn' : 'bad', `${ms} ms`);
    } catch { setCheck('server', 'warn', 'No disponible'); setCheck('latency', 'warn', '—'); }
    try { const gl = document.createElement('canvas').getContext('webgl2'); setCheck('gpu', gl ? 'ok' : 'bad', gl ? 'Compatible' : 'No compatible'); }
    catch { setCheck('gpu', 'bad', 'No compatible'); }
    const c = navigator.connection;
    if (c && c.downlink) setCheck('net', c.downlink >= 15 ? 'ok' : c.downlink >= 8 ? 'warn' : 'bad', `≈${Math.round(c.downlink)} Mbps`);
    else setCheck('net', navigator.onLine ? 'ok' : 'bad', navigator.onLine ? 'Conectado' : 'Sin conexión');
  })();

  /* ── sonidos de interfaz ── */
  let actx;
  function beep(f1, f2) {
    if (!state.settings.uiSounds) return;
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      const o = actx.createOscillator(), g = actx.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(f1, actx.currentTime); o.frequency.exponentialRampToValueAtTime(f2, actx.currentTime + 0.25);
      g.gain.setValueAtTime(0.0001, actx.currentTime); g.gain.exponentialRampToValueAtTime(0.08 * (state.settings.volume / 100) + 0.0001, actx.currentTime + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, actx.currentTime + 0.35);
      o.connect(g).connect(actx.destination); o.start(); o.stop(actx.currentTime + 0.4);
    } catch {}
  }

  /* ══════════ SESIÓN DE JUEGO ══════════ */
  const S = { on: false, paused: false, played: 0, start: 0, startBal: 0, timer: 0, warned: false, id: null, hb: 0 };
  const sess = $('#session'), stage = $('#sess-stage'), loading = $('#sess-loading');
  const toastEl = $('#sess-toast'), modal = $('#sess-modal');
  let toastT;
  function toast(text) { toastEl.textContent = text; toastEl.hidden = false; toastEl.classList.remove('on'); void toastEl.offsetWidth; toastEl.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => { toastEl.hidden = true; }, 5000); }

  function paintSession() {
    $('#sess-left').textContent = hms(state.balance);
    $('#sess-played').textContent = hms(S.played);
    $('#sess-progress').style.width = (S.startBal ? Math.min(100, (S.played / S.startBal) * 100) : 0) + '%';
    const st = $('#sess-state');
    st.className = 'sess-state' + (S.paused ? ' is-paused' : '') + (state.balance <= 300 ? ' is-low' : '');
    st.innerHTML = `<i></i>${S.paused ? 'En pausa' : 'En sesión'}`;
    $('#sess-pause').innerHTML = S.paused
      ? '<svg viewBox="0 0 24 24" style="fill:currentColor;stroke:none"><path d="M8 5.5v13l11-6.5z"/></svg>'
      : '<svg viewBox="0 0 24 24"><path d="M9 5v14M15 5v14"/></svg>';
    $('#sess-pause').title = S.paused ? 'Reanudar' : 'Pausar (el tiempo se detiene)';
  }

  function start() {
    if (S.on) return;
    if (state.balance <= 0) {
      location.hash = '#horas';
      const note = $('#buy-note'); note.className = 'm-note is-warn';
      note.textContent = 'No te queda saldo. Recarga horas para empezar a jugar.';
      return;
    }
    Object.assign(S, { on: true, paused: false, played: 0, start: Date.now(), startBal: state.balance, warned: state.balance <= 300 });
    sess.hidden = false;
    document.body.classList.add('in-session');
    loading.classList.remove('off');
    const fr = document.createElement('iframe');
    fr.src = GAME_URL; fr.title = 'GTA 6'; fr.allow = 'fullscreen; gamepad; autoplay; clipboard-write'; fr.setAttribute('allowfullscreen', '');
    fr.addEventListener('load', () => setTimeout(() => loading.classList.add('off'), 600));
    stage.appendChild(fr);
    if (state.settings.fullscreen) sess.requestFullscreen?.().catch(() => {});
    beep(440, 880);
    if (!demo) fetch('/api/session/start', { method: 'POST', credentials: 'same-origin' }).then((r) => r.json()).then((d) => { S.id = d.sessionId; }).catch(() => {});
    S.timer = setInterval(tick, 1000);
    S.hb = setInterval(() => { if (!demo && S.id && !S.paused) fetch('/api/session/heartbeat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify({ sessionId: S.id }) }).catch(() => {}); }, 30000);
    paintSession();
  }

  let saveCount = 0;
  function tick() {
    if (S.paused) return;
    state.balance = Math.max(0, state.balance - 1);
    S.played++;
    if (++saveCount % 10 === 0) save();
    paintSession();
    if (!S.warned && state.balance <= 300 && state.settings.warn5) { S.warned = true; toast('⏳ Te quedan 5 minutos de saldo. Recarga para no cortar tu partida.'); beep(660, 520); }
    if (state.balance <= 0) end('out');
  }

  function end(reason) {
    if (!S.on) return;
    clearInterval(S.timer); clearInterval(S.hb);
    S.on = false;
    if (S.played > 0) state.sessions.unshift({ start: S.start, seconds: S.played });
    state.sessions = state.sessions.slice(0, 100);
    if (!demo) fetch('/api/session/end', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify({ sessionId: S.id, seconds: S.played }) }).catch(() => {});
    save(); render();
    stage.querySelector('iframe')?.remove();
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    beep(700, 350);
    if (reason === 'out') {
      openModal('Se acabó tu tiempo', `Has jugado ${dur(S.played)}. Tu partida está guardada: recarga horas para seguir donde lo dejaste.`, 'Cerrar', 'Recargar horas', () => { closeSession(); location.hash = '#horas'; }, closeSession);
    } else {
      closeSession();
    }
  }
  function closeSession() { modal.hidden = true; sess.hidden = true; document.body.classList.remove('in-session'); }

  let onOk = null, onCancel = null;
  function openModal(title, text, cancel, ok, okFn, cancelFn) {
    $('#sm-title').textContent = title; $('#sm-text').textContent = text;
    $('#sm-cancel').textContent = cancel; $('#sm-ok').textContent = ok;
    onOk = okFn; onCancel = cancelFn || null;
    modal.hidden = false;
  }
  $('#sm-ok').addEventListener('click', () => { const f = onOk; modal.hidden = true; f && f(); });
  $('#sm-cancel').addEventListener('click', () => { const f = onCancel; modal.hidden = true; f && f(); });

  $$('.js-start').forEach((b) => b.addEventListener('click', start));
  $('#sess-pause').addEventListener('click', () => { S.paused = !S.paused; paintSession(); save(); if (S.paused) toast('⏸ Pausa: el tiempo no se descuenta.'); });
  $('#sess-fs').addEventListener('click', () => { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); else sess.requestFullscreen?.().catch(() => {}); });
  $('#sess-end').addEventListener('click', () => openModal('¿Terminar la sesión?', `Llevas ${dur(S.played)} jugados. Tu partida se guarda y el tiempo deja de contar.`, 'Seguir jugando', 'Terminar', () => end('user')));
  window.addEventListener('beforeunload', (e) => { if (S.on) { if (S.played > 0) state.sessions.unshift({ start: S.start, seconds: S.played }); save(); e.preventDefault(); e.returnValue = ''; } });

  /* ── cuenta desde el servidor (si existe) ── */
  (async () => {
    try {
      const r = await fetch('/api/me', { credentials: 'same-origin', cache: 'no-store' });
      if (r.status === 401) { location.replace('/jugar.html'); return; }
      const isJson = (r.headers.get('content-type') || '').includes('json');
      if (!r.ok || !isJson) throw new Error('no-backend');
      const d = await r.json();
      demo = false;
      Object.assign(state, {
        name: d.name || state.name, email: d.email || state.email, since: d.since ? Date.parse(d.since) || d.since : state.since,
        balance: Number(d.balance) || 0, promoUsed: !!d.promoUsed, sessions: Array.isArray(d.sessions) ? d.sessions.map((s) => ({ start: Date.parse(s.start) || s.start, seconds: s.seconds })) : [],
      });
    } catch { demo = true; }
    render();
  })();
  render();

  /* ── estrellas ── */
  (() => {
    const cv = $('#stars'); if (!cv) return;
    const ctx = cv.getContext('2d');
    let w, h, dpr, stars = [];
    const resize = () => {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      w = cv.width = innerWidth * dpr; h = cv.height = innerHeight * dpr;
      stars = Array.from({ length: Math.round((innerWidth * innerHeight) / 11000) }, () => ({
        x: Math.random() * w, y: Math.random() * h, r: (Math.random() * 1.1 + 0.2) * dpr,
        a: Math.random() * 0.6 + 0.1, s: Math.random() * 0.02 + 0.004, vy: (Math.random() * 0.1 + 0.02) * dpr,
      }));
    };
    resize(); window.addEventListener('resize', resize);
    const draw = (t) => {
      if (!S.on) {
        ctx.clearRect(0, 0, w, h);
        for (const s of stars) { s.y -= s.vy; if (s.y < -4) s.y = h + 4; ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 6.283); ctx.fillStyle = `rgba(230,236,255,${s.a * (0.6 + 0.4 * Math.sin(t * s.s * 0.1 + s.x))})`; ctx.fill(); }
      }
      if (!reduceMotion) requestAnimationFrame(draw);
    };
    requestAnimationFrame(draw);
  })();
})();
