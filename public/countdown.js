/* ════════════════════════════════════════════════════════════════
 * Silexia Studio — página de cuenta atrás (proximamente.html)
 *  Fecha y contraseña: en access.js
 *  Imágenes de fondo: en BG_IMAGES (primero la URL externa, luego la local)
 * ════════════════════════════════════════════════════════════════ */

const CDN = 'https://silexia.studio/assets';
const BG_IMAGES = [1, 2, 3, 4, 5].map((n) => [`${CDN}/hero_0${n}.jpg`, `assets/hero_0${n}.jpg`]);
const A = window.SILEXIA_ACCESS || { launchDate: '2026-11-30T04:00:00+01:00', mainPage: 'index.html', storageKey: 'sx-access' };

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;

$('#year').textContent = new Date().getFullYear();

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

/* ── pantalla de carga ── */
(() => {
  const loader = $('#loader');
  let hidden = false;
  const hide = () => {
    if (hidden) return; hidden = true;
    loader.classList.add('done'); document.body.classList.add('loaded');
    setTimeout(() => { loader.hidden = true; }, 900);
  };
  if (reduceMotion) return hide();
  const t0 = performance.now();
  const go = () => setTimeout(hide, Math.max(0, 1000 - (performance.now() - t0)));
  if (document.readyState === 'complete') go(); else window.addEventListener('load', go, { once: true });
  setTimeout(hide, 3500);
})();

/* ── cuenta atrás ── */
(() => {
  const target = Date.parse(A.launchDate);
  const els = { d: $('#cd-days'), h: $('#cd-hours'), m: $('#cd-mins'), s: $('#cd-secs') };
  const prev = {};
  try {
    const txt = new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }).format(target);
    $('#cd-date').textContent = txt.charAt(0).toUpperCase() + txt.slice(1) + ' h';
  } catch { $('#cd-date').textContent = new Date(target).toLocaleString(); }

  const set = (key, val) => {
    if (prev[key] === val) return;
    prev[key] = val;
    const box = els[key];
    const old = box.querySelector('span:not(.out)');
    const nu = document.createElement('span');
    nu.textContent = val;
    if (old && !reduceMotion) {
      old.classList.add('out');
      setTimeout(() => { old.parentNode && old.parentNode.removeChild(old); }, 600);
      nu.classList.add('in');
    } else if (old) { old.parentNode.removeChild(old); }
    box.appendChild(nu);
  };

  let timer = null;
  const tick = () => {
    const diff = Math.max(0, target - Date.now());
    set('d', String(Math.floor(diff / 864e5)).padStart(2, '0'));
    set('h', String(Math.floor(diff / 36e5) % 24).padStart(2, '0'));
    set('m', String(Math.floor(diff / 6e4) % 60).padStart(2, '0'));
    set('s', String(Math.floor(diff / 1e3) % 60).padStart(2, '0'));
    if (diff <= 0) {
      clearInterval(timer);
      $('#cd-label').textContent = '¡Ya estamos abiertos! Entrando…';
      setTimeout(() => location.replace(A.mainPage), 1500);
    }
  };
  timer = setInterval(tick, 1000);
  tick();
})();

/* ── fondo: imágenes que se van cambiando ── */
(() => {
  const bg = $('#cd-bg');
  bg.innerHTML = BG_IMAGES.map((_, i) => `<div class="cd-slide${i === 0 ? ' is-active' : ''}"></div>`).join('');
  const slides = $$('.cd-slide', bg);
  slides.forEach((el, i) => firstLoadable(BG_IMAGES[i]).then((u) => { if (u) el.style.backgroundImage = `url("${u}")`; }));
  let i = 0;
  if (!reduceMotion) setInterval(() => {
    i = (i + 1) % slides.length;
    slides.forEach((el, k) => el.classList.toggle('is-active', k === i));
  }, 5500);
})();

/* ── lista de espera + número de inscritos ── */
(() => {
  const form = $('#cd-form'), msg = $('#cd-msg'), countEl = $('#cd-count');
  let current = 0;
  const animateTo = (n) => {
    const from = current; current = n;
    $('#cd-count-label').textContent = n === 1 ? 'persona inscrita' : 'personas inscritas';
    if (reduceMotion) { countEl.textContent = n; return; }
    const t0 = performance.now();
    const step = (t) => {
      const p = Math.min(1, (t - t0) / 1200);
      countEl.textContent = Math.round(from + (n - from) * (1 - Math.pow(1 - p, 3)));
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };
  const load = () => fetch('/api/waitlist').then((r) => (r.ok ? r.json() : null)).then((d) => { if (d && typeof d.count === 'number') animateTo(d.count); }).catch(() => {});
  load();
  setInterval(load, 30000);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = $('#cd-email');
    if (!input.checkValidity()) { input.reportValidity(); return; }
    const email = input.value.trim();
    let ok = false;
    try {
      const r = await fetch('/api/waitlist', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email }) });
      if (r.ok) { const d = await r.json().catch(() => ({})); ok = true; if (typeof d.count === 'number') animateTo(d.count); else animateTo(current + 1); }
    } catch {}
    if (!ok) {
      try {
        const body = new URLSearchParams({ 'form-name': 'silexia-waitlist', email });
        const r = await fetch('/', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body });
        ok = r.ok; if (ok) animateTo(current + 1);
      } catch {}
    }
    msg.textContent = ok ? '¡Listo! Te avisaremos en cuanto abramos.' : 'No se pudo guardar ahora mismo. Inténtalo de nuevo en un momento.';
    msg.classList.toggle('is-ok', ok);
    if (ok) { input.value = ''; form.classList.add('sent'); }
  });
})();

/* ── acceso con contraseña ── */
(() => {
  const toggle = $('#access-toggle'), form = $('#access-form'), msg = $('#access-msg'), input = $('#access-pass');
  toggle.addEventListener('click', () => {
    const open = form.hidden;
    form.hidden = !open;
    toggle.setAttribute('aria-expanded', open);
    if (open) input.focus();
  });
  const sha256 = async (txt) => {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(txt));
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
  };
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const val = input.value.trim();
    if (!val) return;
    let ok = false;
    try { ok = (await sha256(val)) === A.passSha256; } catch { msg.textContent = 'Tu navegador no permite comprobar la contraseña aquí (usa https o localhost).'; return; }
    if (ok) {
      try { localStorage.setItem(A.storageKey, '1'); } catch {}
      msg.textContent = 'Acceso concedido. Entrando…';
      msg.classList.add('is-ok');
      document.body.classList.add('granted');
      setTimeout(() => location.replace(A.mainPage), 700);
    } else {
      msg.textContent = 'Contraseña incorrecta.';
      msg.classList.remove('is-ok');
      form.classList.remove('shake'); void form.offsetWidth; form.classList.add('shake');
    }
  });
})();

/* ── estrellas, cursor, aparición y foco de luz ── */
(() => {
  const c = $('#stars');
  const ctx = c.getContext('2d');
  let w, h, dpr, stars = [];
  const resize = () => {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    w = c.width = innerWidth * dpr; h = c.height = innerHeight * dpr;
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
  document.addEventListener('pointerover', (e) => ring.classList.toggle('hover', !!e.target.closest('a, button, input, .cdp-card')));
  const loop = () => { rx += (x - rx) * 0.2; ry += (y - ry) * 0.2; ring.style.transform = `translate(${rx}px, ${ry}px)`; requestAnimationFrame(loop); };
  loop();
})();

$$('.spot').forEach((el) => el.addEventListener('pointermove', (e) => {
  const r = el.getBoundingClientRect();
  el.style.setProperty('--mx', e.clientX - r.left + 'px');
  el.style.setProperty('--my', e.clientY - r.top + 'px');
}));

if ('IntersectionObserver' in window) {
  const io = new IntersectionObserver((entries) => entries.forEach((en) => {
    if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
  }), { threshold: 0.15 });
  $$('.reveal').forEach((el) => io.observe(el));
} else {
  $$('.reveal').forEach((el) => el.classList.add('in'));
}
