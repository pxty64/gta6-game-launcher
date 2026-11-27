/* ════════════════════════════════════════════════════════════════
 * Silexia Play — web pública (catálogo + precios por horas)
 *
 *  ► TODO LO QUE NORMALMENTE QUERRÁS CAMBIAR ESTÁ EN `CONFIG`:
 *    - precios y packs de horas
 *    - imágenes (URLs externas de Silexia Studio)
 *    - lista de juegos del catálogo
 *    - URL de pago (Stripe Checkout u otra)
 *
 *  Cada imagen acepta una lista de URLs: se usa la primera que cargue.
 *  Si ninguna carga, se muestra un fondo plateado, así la web nunca
 *  se ve rota mientras subes tus imágenes.
 * ════════════════════════════════════════════════════════════════ */

const CDN = 'https://silexia.studio/assets'; // ← carpeta de imágenes de Silexia Studio

const CONFIG = {
  currency: '€',
  pricePerHour: 5,      // 1 h = 5 €
  promoHourPrice: 3,    // oferta única al acabar la 1.ª hora

  // Packs de horas (precio total del pack)
  plans: [
    { id: 'h1',  hours: 1,  price: 5,  name: 'Prueba',  desc: 'Ideal para probar un juego.' },
    { id: 'h5',  hours: 5,  price: 22, name: 'Jugador', desc: 'Para varias sesiones de la semana.', featured: true },
    { id: 'h10', hours: 10, price: 40, name: 'Maratón', desc: 'El mejor precio por hora.' },
  ],

  // URL de pago. Déjala vacía hasta tener Stripe Checkout listo.
  // Se le añaden ?game=<id>&hours=<n>
  checkoutUrl: '',

  // Imágenes generales (externas de Silexia Studio, con copia local de respaldo)
  images: {
    heroBg:   [`${CDN}/hero_01.jpg`, 'assets/hero_01.jpg'],
    heroCard: [`${CDN}/hero_02.jpg`, 'assets/hero_02.jpg'],
    ctaBg:    [`${CDN}/hero_03.jpg`, 'assets/hero_03.jpg'],
  },

  // Catálogo. Sustituye los nombres de ejemplo por tus juegos con licencia.
  // `cover`: URL(s) de la portada en el servidor de Silexia Studio.
  // Fecha y hora de apertura de la web (cuenta atrás de la portada)
  launchDate: (window.SILEXIA_ACCESS && window.SILEXIA_ACCESS.launchDate) || '2026-11-30T04:00:00+01:00',

  // Juego del catálogo. `images`: fotos que se mueven en el carrusel y en la galería.
  // Primero se intenta la URL externa de Silexia Studio y, si falla, la copia local.
  games: [
    { id: 'gta-6', title: 'GTA 6', short: 'GTA VI', genre: 'Acción · Mundo abierto', tag: 'Muy pronto', rating: 0,
      desc: 'Vuelve a Vice City y explora el estado de Leonida en el mundo abierto más grande hasta la fecha. Juega directamente desde el navegador, sin descargas.',
      images: [1, 2, 3, 4, 5].map((n) => [`${CDN}/hero_0${n}.jpg`, `assets/hero_0${n}.jpg`]),
    },
  ],
};

/* ───────────────────────── utilidades ───────────────────────── */

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;
const money = (n) => (Number.isInteger(n) ? n : n.toFixed(2).replace('.', ',')) + ' ' + CONFIG.currency;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function priceFor(hours) {
  // Usa los packs más grandes que quepan; el resto, a precio por hora.
  const plans = [...CONFIG.plans].filter((p) => p.hours > 1).sort((a, b) => b.hours - a.hours);
  let left = hours, total = 0;
  for (const p of plans) while (left >= p.hours) { total += p.price; left -= p.hours; }
  return total + left * CONFIG.pricePerHour;
}

/** Carga la primera URL que funcione; si ninguna, devuelve null. */
const loadCache = new Map();
function firstLoadable(urls = []) {
  const key = [].concat(urls).join('|');
  if (loadCache.has(key)) return loadCache.get(key);
  const p = new Promise((resolve) => {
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
  loadCache.set(key, p);
  return p;
}

/** Fondo plateado de respaldo, distinto para cada juego. */
function fallbackSilver(seed = 0) {
  const a = (seed * 47) % 360;
  return `radial-gradient(90% 80% at ${20 + (seed * 13) % 60}% 0%, rgba(255,255,255,.35), transparent 60%),
          conic-gradient(from ${a}deg at 70% 80%, #2a2c33, #0c0c0f, #3b3e47, #0c0c0f, #2a2c33)`;
}

async function paint(el, urls, seed = 0) {
  if (!el) return false;
  el.style.backgroundImage = fallbackSilver(seed);
  const ok = await firstLoadable(urls);
  if (ok) { el.style.backgroundImage = `url("${ok}")`; el.classList.add('has-img'); }
  return !!ok;
}

/* ───────────────────────── precios en el texto ───────────────────────── */

$$('[data-price="hour"]').forEach((el) => (el.textContent = money(CONFIG.pricePerHour)));
$$('[data-price="promo"]').forEach((el) => (el.textContent = money(CONFIG.promoHourPrice)));
$('#year').textContent = new Date().getFullYear();

/* ───────────────────────── imágenes generales ───────────────────────── */

$$('[data-img]').forEach((el) => paint(el, CONFIG.images[el.dataset.img], 3));

/* ───────────────────────── aviso superior ───────────────────────── */

try { if (localStorage.getItem('sx-announce-off') === '1') $('#announce').classList.add('is-hidden'); } catch {}
$('#announce-x').addEventListener('click', () => {
  $('#announce').classList.add('is-hidden');
  try { localStorage.setItem('sx-announce-off', '1'); } catch {}
});

/* ───────────────────────── cabecera, desplegables y menú móvil ───────────────────────── */

const topbar = $('#topbar');
const progress = $('#scroll-progress');
const isMobileNav = () => matchMedia('(max-width: 960px)').matches;

function onScroll() {
  const y = window.scrollY;
  topbar.classList.toggle('is-scrolled', y > 24);
  const h = document.documentElement.scrollHeight - innerHeight;
  progress.style.transform = `scaleX(${h > 0 ? y / h : 0})`;
}
window.addEventListener('scroll', onScroll, { passive: true });
onScroll();

const dropItems = $$('.nav-item.has-drop');
let closeTimer = null;

function setOpen(item, open) {
  item.classList.toggle('open', open);
  item.querySelector('.nav-link').setAttribute('aria-expanded', open);
}
function closeAll(except) { dropItems.forEach((i) => i !== except && setOpen(i, false)); }

dropItems.forEach((item) => {
  const btn = item.querySelector('.nav-link');
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    const open = !item.classList.contains('open');
    closeAll(item);
    setOpen(item, open);
  });
  // en escritorio, abrir al pasar el ratón
  item.addEventListener('mouseenter', () => {
    if (isMobileNav() || !finePointer) return;
    clearTimeout(closeTimer);
    closeAll(item);
    setOpen(item, true);
  });
  item.addEventListener('mouseleave', () => {
    if (isMobileNav() || !finePointer) return;
    closeTimer = setTimeout(() => setOpen(item, false), 180);
  });
  item.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { setOpen(item, false); btn.focus(); }
  });
});
document.addEventListener('click', (e) => { if (!e.target.closest('.nav-item')) closeAll(); });

const toggle = $('#nav-toggle');
toggle.addEventListener('click', () => {
  const open = topbar.classList.toggle('nav-open');
  toggle.setAttribute('aria-expanded', open);
  toggle.setAttribute('aria-label', open ? 'Cerrar menú' : 'Abrir menú');
});
$('#nav').addEventListener('click', (e) => {
  if (e.target.closest('a')) {
    topbar.classList.remove('nav-open');
    toggle.setAttribute('aria-expanded', false);
    closeAll();
  }
});

/* ───────────────────────── juego: GTA 6 ───────────────────────── */

const games = CONFIG.games;
const game = games[0];
game.cover = game.images[0];
const shots = game.images;
const isOpen = () => Date.now() >= Date.parse(CONFIG.launchDate);

/* card grande: las imágenes del juego se mueven solas */
const sc = { el: $('#showcase'), slides: $('#sc-slides'), thumbs: $('#sc-thumbs'), i: 0, timer: null, dur: 6000 };

sc.slides.innerHTML = shots.map((_, i) => `
  <div class="sc-slide${i === 0 ? ' is-active' : ''}" data-i="${i}">
    <div class="sc-img" data-sc-img="${i}"></div>
    <span class="sc-word" aria-hidden="true">${esc(game.short)}</span>
  </div>`).join('');
sc.thumbs.innerHTML = shots.map((_, i) => `
  <button class="sc-thumb${i === 0 ? ' is-active' : ''}" role="tab" aria-selected="${i === 0}" aria-label="Imagen ${i + 1}" data-go="${i}">
    <span class="sc-thumb-img" data-sc-thumb="${i}"></span>
    <span class="sc-thumb-label">${String(i + 1).padStart(2, '0')}</span>
    <span class="sc-thumb-bar"><i></i></span>
  </button>`).join('');
$('#sc-total').textContent = String(shots.length).padStart(2, '0');

shots.forEach((urls, i) => {
  const img = $(`[data-sc-img="${i}"]`);
  paint(img, urls, i + 1).then((ok) => { if (ok) img.parentElement.classList.add('has-img'); });
  paint($(`[data-sc-thumb="${i}"]`), urls, i + 1);
});

function fillShowcase() {
  $('#sc-tag').textContent = isOpen() ? 'Disponible ya' : game.tag;
  $('#sc-title').textContent = game.title;
  $('#sc-desc').textContent = game.desc;
  $('#sc-meta').innerHTML = `<span>${esc(game.genre)}</span><span>1080p · 30 FPS</span><span>Partidas guardadas</span>`;
  $('#sc-price').textContent = money(CONFIG.pricePerHour);
  const rent = $('#sc-rent');
  rent.innerHTML = isOpen()
    ? `Jugar a ${esc(game.title)} <svg viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6" /></svg>`
    : `Reservar horas <svg viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6" /></svg>`;
}
fillShowcase();

function scShow(i, user = false) {
  sc.i = (i + shots.length) % shots.length;
  $$('.sc-slide', sc.slides).forEach((s, k) => s.classList.toggle('is-active', k === sc.i));
  $$('.sc-thumb', sc.thumbs).forEach((t, k) => {
    t.classList.toggle('is-active', k === sc.i);
    t.setAttribute('aria-selected', k === sc.i);
    const bar = t.querySelector('i'); bar.style.animation = 'none'; void bar.offsetWidth; bar.style.animation = '';
  });
  $('#sc-index').textContent = String(sc.i + 1).padStart(2, '0');
  if (user) scPlay();
}
function scPlay() {
  clearInterval(sc.timer);
  sc.el.style.setProperty('--sc-dur', sc.dur + 'ms');
  if (!reduceMotion && !sc.el.classList.contains('paused')) sc.timer = setInterval(() => scShow(sc.i + 1), sc.dur);
}
$('#sc-prev').addEventListener('click', () => scShow(sc.i - 1, true));
$('#sc-next').addEventListener('click', () => scShow(sc.i + 1, true));
sc.thumbs.addEventListener('click', (e) => { const t = e.target.closest('[data-go]'); if (t) scShow(Number(t.dataset.go), true); });
$('#sc-rent').addEventListener('click', () => openModal(game.id));
sc.el.addEventListener('mouseenter', () => { if (!finePointer) return; clearInterval(sc.timer); sc.el.classList.add('paused'); });
sc.el.addEventListener('mouseleave', () => { sc.el.classList.remove('paused'); scPlay(); });
let touchX = null;
sc.el.addEventListener('touchstart', (e) => { touchX = e.touches[0].clientX; }, { passive: true });
sc.el.addEventListener('touchend', (e) => {
  if (touchX === null) return;
  const dx = e.changedTouches[0].clientX - touchX;
  if (Math.abs(dx) > 40) scShow(sc.i + (dx < 0 ? 1 : -1), true);
  touchX = null;
});
sc.el.addEventListener('pointermove', (e) => {
  if (!finePointer || reduceMotion) return;
  const r = sc.el.getBoundingClientRect();
  sc.el.style.setProperty('--px', ((e.clientX - r.left) / r.width - 0.5).toFixed(3));
  sc.el.style.setProperty('--py', ((e.clientY - r.top) / r.height - 0.5).toFixed(3));
});
scShow(0);
scPlay();

/* galería de imágenes que se desplaza sola en bucle */
const gamesEl = $('#games');
gamesEl.classList.add('gallery');
const galleryHTML = shots.map((_, i) => `<figure class="shot" data-shot="${i}"><div class="shot-img" data-shot-img="${i}"></div><figcaption>${esc(game.title)} · ${String(i + 1).padStart(2, '0')}</figcaption></figure>`).join('');
gamesEl.innerHTML = galleryHTML + galleryHTML;
gamesEl.style.setProperty('--rail-dur', shots.length * 9 + 's');
$$('[data-shot-img]', gamesEl).forEach((el) => paint(el, shots[Number(el.dataset.shotImg)], Number(el.dataset.shotImg) + 1));
$$('.shot', gamesEl).forEach((el, k) => { if (k >= shots.length) el.setAttribute('aria-hidden', 'true'); });
gamesEl.addEventListener('click', (e) => {
  const f = e.target.closest('[data-shot]');
  if (!f) return;
  scShow(Number(f.dataset.shot), true);
  sc.el.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' });
});

/* menú desplegable "Juegos" */
$('#drop-genres').innerHTML = `<a href="#catalogo">${esc(game.title)} <small>${money(CONFIG.pricePerHour)}/h</small></a>`;
$('#drop-featured').innerHTML = shots.slice(0, 3).map((_, i) => `
  <a href="#catalogo" data-feat-shot="${i}">
    <span class="thumb" data-thumb="${i}"></span>
    <span><b>${esc(game.title)}</b><small>Imagen ${String(i + 1).padStart(2, '0')}</small></span>
  </a>`).join('');
shots.slice(0, 3).forEach((urls, i) => paint($(`[data-thumb="${i}"]`), urls, i + 1));
$('#drop-featured').addEventListener('click', (e) => {
  const a = e.target.closest('[data-feat-shot]');
  if (a) { topbar.classList.remove('nav-open'); closeAll(); scShow(Number(a.dataset.featShot), true); }
});
const promoMedia = $('.drop-promo-media');
if (promoMedia) paint(promoMedia, shots[1], 2);

/* ───────────────────────── tarjeta de sesión de ejemplo ───────────────────────── */

(() => {
  const t = $('#demo-timer'), m = $('#demo-meter');
  if (!t) return;
  let s = 3600;
  const tick = () => {
    s = s <= 0 ? 3600 : s - 1;
    const hh = String(Math.floor(s / 3600)).padStart(2, '0');
    const mm = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
    const ss = String(s % 60).padStart(2, '0');
    t.textContent = `${hh}:${mm}:${ss}`;
    m.style.width = (s / 3600) * 100 + '%';
  };
  tick();
  if (!reduceMotion) setInterval(tick, 1000);
})();

/* inscritos en la lista de espera (si el servidor lo da) */
fetch('/api/waitlist').then((r) => (r.ok ? r.json() : null)).then((d) => {
  if (d && d.count > 0) {
    $('#stat-waitlist').textContent = d.count;
    $('#stat-waitlist-label').textContent = 'jugadores inscritos';
  }
}).catch(() => {});

/* ───────────────────────── planes ───────────────────────── */

$('#plans').innerHTML = CONFIG.plans.map((p, i) => {
  const perHour = p.price / p.hours;
  const save = Math.round((1 - perHour / CONFIG.pricePerHour) * 100);
  return `
    <article class="plan reveal spot${p.featured ? ' is-featured' : ''}" style="--d:${i}">
      ${p.featured ? '<span class="plan-flag">Más popular</span>' : ''}
      <h3>${esc(p.name)}</h3>
      <p class="plan-desc">${esc(p.desc)}</p>
      <div class="plan-price"><strong>${money(p.price)}</strong><span>${p.hours} ${p.hours === 1 ? 'hora' : 'horas'}</span></div>
      <p class="plan-per">${money(Math.round(perHour * 100) / 100)} por hora${save > 0 ? ` · <b>ahorras ${save}%</b>` : ''}</p>
      <ul>
        <li>Acceso a todo el catálogo</li>
        <li>Partidas guardadas en la nube</li>
        <li>El saldo no caduca</li>
      </ul>
      <button class="btn ${p.featured ? 'btn-primary' : 'btn-ghost'} btn-block btn-shine" data-plan="${p.hours}">Comprar ${p.hours} ${p.hours === 1 ? 'hora' : 'horas'}</button>
    </article>`;
}).join('');

$('#plans').addEventListener('click', (e) => {
  const b = e.target.closest('[data-plan]');
  if (b) openModal(null, Number(b.dataset.plan));
});

/* ───────────────────────── calculadora ───────────────────────── */

const range = $('#calc-range');
const totalEl = $('#calc-total');
function updateCalc() {
  const h = Number(range.value);
  const total = priceFor(h);
  $('#calc-hours').textContent = h;
  totalEl.textContent = money(total);
  totalEl.classList.remove('bump'); void totalEl.offsetWidth; totalEl.classList.add('bump');
  const per = total / h;
  $('#calc-note').textContent = per < CONFIG.pricePerHour
    ? `${money(Math.round(per * 100) / 100)} por hora · ahorras ${money(h * CONFIG.pricePerHour - total)}`
    : `${money(CONFIG.pricePerHour)} por hora`;
  range.style.setProperty('--p', ((h - range.min) / (range.max - range.min)) * 100 + '%');
}
range.addEventListener('input', updateCalc);
updateCalc();
$('#calc-buy').addEventListener('click', () => openModal(null, Number(range.value)));

/* ───────────────────────── modal de alquiler ───────────────────────── */

const modal = $('#modal');
let mState = { game: null, hours: 1 };
let lastFocus = null;

function openModal(gameId, hours = 1) {
  const g = CONFIG.games.find((x) => x.id === gameId) || null;
  mState = { game: g, hours };
  lastFocus = document.activeElement;

  $('#m-genre').textContent = g ? g.genre : 'Saldo de horas';
  $('#m-title').textContent = g ? g.title : 'Comprar horas de juego';
  $('#m-desc').textContent = g ? g.desc : 'Las horas sirven para cualquier juego del catálogo y no caducan.';
  const media = $('#m-media');
  media.className = 'modal-media';
  paint(media, g ? g.images[(sc?.i || 0)] : CONFIG.images.heroCard, 3);

  const opts = [...new Set([1, 2, 3, 5, 10, hours])].sort((a, b) => a - b);
  $('#m-hours').innerHTML = opts.map((h) =>
    `<button role="radio" class="hour-opt" data-h="${h}" aria-checked="${h === hours}">${h} h<small>${money(priceFor(h))}</small></button>`).join('');
  updateModalTotal();

  const note = $('#m-note');
  note.textContent = 'Pago seguro. Las horas se añaden a tu cuenta al instante.';
  note.classList.remove('is-warn');
  modal.hidden = false;
  requestAnimationFrame(() => modal.classList.add('is-open'));
  document.body.classList.add('no-scroll');
  $('#m-pay').focus();
}

function updateModalTotal() {
  $$('.hour-opt', modal).forEach((b) => b.setAttribute('aria-checked', Number(b.dataset.h) === mState.hours));
  $('#m-total').textContent = money(priceFor(mState.hours));
  $('#m-pay').textContent = `Pagar ${money(priceFor(mState.hours))}`;
}

function closeModal() {
  modal.classList.remove('is-open');
  document.body.classList.remove('no-scroll');
  setTimeout(() => (modal.hidden = true), 300);
  lastFocus?.focus?.();
}

$('#m-hours').addEventListener('click', (e) => {
  const b = e.target.closest('[data-h]');
  if (!b) return;
  mState.hours = Number(b.dataset.h);
  updateModalTotal();
});
modal.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) closeModal(); });
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (!modal.hidden) closeModal();
  else closeAll();
});

$('#m-pay').addEventListener('click', () => {
  if (CONFIG.checkoutUrl) {
    const u = new URL(CONFIG.checkoutUrl, location.href);
    if (mState.game) u.searchParams.set('game', mState.game.id);
    u.searchParams.set('hours', mState.hours);
    location.href = u.toString();
  } else {
    const n = $('#m-note');
    n.textContent = 'Los pagos se activarán muy pronto. Escríbenos a hola@silexia.studio para reservar tus horas.';
    n.classList.add('is-warn');
  }
});

/* ───────────────────────── newsletter y pie ───────────────────────── */

$('#newsletter').addEventListener('submit', (e) => {
  e.preventDefault();
  const input = $('#nl-email');
  if (!input.checkValidity()) { input.reportValidity(); return; }
  // Conéctalo a tu servicio (p. ej. /api/waitlist del servidor actual).
  fetch('/api/waitlist', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: input.value }) }).catch(() => {});
  $('#nl-msg').textContent = '¡Gracias! Te avisaremos de las novedades.';
  input.value = '';
});
$('#to-top').addEventListener('click', () => window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' }));

/* ───────────────────────── efectos interactivos ───────────────────────── */

function bindInteractive(root = document) {
  if (!finePointer || reduceMotion) return;

  // inclinación 3D + brillo que sigue al ratón
  $$('.game, .tilt', root).forEach((el) => {
    if (el.dataset.fx) return;
    el.dataset.fx = '1';
    const max = el.classList.contains('tilt') ? 8 : 5;
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      el.style.setProperty('--mx', x * 100 + '%');
      el.style.setProperty('--my', y * 100 + '%');
      el.style.transform = `perspective(900px) rotateX(${(0.5 - y) * max}deg) rotateY(${(x - 0.5) * max}deg) translateY(-4px)`;
    });
    el.addEventListener('pointerleave', () => { el.style.transform = ''; });
  });

  // foco de luz en tarjetas
  $$('.spot', root).forEach((el) => {
    if (el.dataset.spot) return;
    el.dataset.spot = '1';
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      el.style.setProperty('--mx', e.clientX - r.left + 'px');
      el.style.setProperty('--my', e.clientY - r.top + 'px');
    });
  });

  // botones magnéticos
  $$('.magnetic', root).forEach((el) => {
    if (el.dataset.mag) return;
    el.dataset.mag = '1';
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      el.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * 0.18}px, ${(e.clientY - r.top - r.height / 2) * 0.28}px)`;
    });
    el.addEventListener('pointerleave', () => { el.style.transform = ''; });
  });
}
bindInteractive();

// brillo que sigue al cursor por toda la página + parallax del logo
if (finePointer && !reduceMotion) {
  const glow = $('#cursor-glow');
  const logo = $('.hero-logo');
  let tx = 0, ty = 0, cx = 0, cy = 0, raf = 0;
  const loop = () => {
    cx += (tx - cx) * 0.12; cy += (ty - cy) * 0.12;
    glow.style.transform = `translate(${cx - 260}px, ${cy - 260}px)`;
    if (logo) logo.style.translate = `${(cx / innerWidth - 0.5) * -30}px ${(cy / innerHeight - 0.5) * -20}px`;
    raf = Math.abs(tx - cx) + Math.abs(ty - cy) > 0.5 ? requestAnimationFrame(loop) : 0;
  };
  window.addEventListener('pointermove', (e) => {
    document.body.classList.add('has-pointer');
    tx = e.clientX; ty = e.clientY;
    if (!raf) raf = requestAnimationFrame(loop);
  }, { passive: true });
}

/* ───────────────────────── aparición al hacer scroll + contadores ───────────────────────── */

function countUp(el) {
  const to = Number(el.dataset.count);
  if (reduceMotion || !to) { el.textContent = to; return; }
  const t0 = performance.now(), dur = 1400;
  const step = (t) => {
    const p = Math.min(1, (t - t0) / dur);
    el.textContent = Math.round(to * (1 - Math.pow(1 - p, 3)));
    if (p < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

if ('IntersectionObserver' in window) {
  const io = new IntersectionObserver((entries) => {
    entries.forEach((en) => {
      if (!en.isIntersecting) return;
      en.target.classList.add('in');
      $$('[data-count]', en.target).forEach(countUp);
      io.unobserve(en.target);
    });
  }, { threshold: 0.15, rootMargin: '0px 0px -40px 0px' });
  $$('.reveal, .steps').forEach((el) => io.observe(el));
} else {
  $$('.reveal').forEach((el) => el.classList.add('in'));
  $$('[data-count]').forEach(countUp);
}

/* ───────────────────────── animaciones extra Silexia ───────────────────────── */

// 1) Pantalla de carga con el logo
(() => {
  const loader = $('#loader');
  if (!loader) return;
  let hidden = false;
  const hide = () => {
    if (hidden) return; hidden = true;
    loader.classList.add('done'); document.body.classList.add('loaded');
    setTimeout(() => { loader.hidden = true; }, 900);
  };
  if (reduceMotion) return hide();
  let seen = false;
  try { seen = sessionStorage.getItem('sx-loaded') === '1'; sessionStorage.setItem('sx-loaded', '1'); } catch {}
  const min = seen ? 250 : 1100;
  const t0 = performance.now();
  const go = () => setTimeout(hide, Math.max(0, min - (performance.now() - t0)));
  if (document.readyState === 'complete') go(); else window.addEventListener('load', go, { once: true });
  setTimeout(hide, 3500); // por si alguna imagen externa tarda
})();

// 2) Títulos que aparecen palabra por palabra
$$('h2.split').forEach((h) => {
  let n = 0;
  [...h.childNodes].forEach((node) => {
    if (node.nodeType === 3) {
      const frag = document.createDocumentFragment();
      node.textContent.split(/(\s+)/).forEach((part) => {
        if (!part) return;
        if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(part)); return; }
        const w = document.createElement('span');
        w.className = 'w'; w.style.setProperty('--wi', n++); w.textContent = part;
        frag.appendChild(w);
      });
      node.replaceWith(frag);
    } else if (node.nodeType === 1) {
      node.classList.add('w'); node.style.setProperty('--wi', n++);
    }
  });
});

// 3) Campo de estrellas / polvo plateado en el fondo
(() => {
  const c = $('#stars');
  if (!c) return;
  const ctx = c.getContext('2d');
  let w, h, dpr, stars = [];
  const resize = () => {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    w = c.width = innerWidth * dpr; h = c.height = innerHeight * dpr;
    const count = Math.round((innerWidth * innerHeight) / 9000);
    stars = Array.from({ length: count }, () => ({
      x: Math.random() * w, y: Math.random() * h,
      r: (Math.random() * 1.1 + 0.2) * dpr,
      a: Math.random() * 0.6 + 0.1, s: Math.random() * 0.02 + 0.004,
      vy: (Math.random() * 0.12 + 0.02) * dpr, z: Math.random(),
    }));
  };
  resize();
  window.addEventListener('resize', resize);
  let lastY = scrollY;
  const draw = (t) => {
    ctx.clearRect(0, 0, w, h);
    const dy = (scrollY - lastY) * dpr; lastY = scrollY;
    for (const s of stars) {
      s.y -= s.vy + dy * 0.15 * s.z;
      if (s.y < -4) s.y = h + 4;
      if (s.y > h + 4) s.y = -4;
      const tw = s.a * (0.6 + 0.4 * Math.sin(t * s.s * 0.1 + s.x));
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 6.283);
      ctx.fillStyle = `rgba(230,236,255,${tw})`; ctx.fill();
    }
    if (!reduceMotion) requestAnimationFrame(draw);
  };
  requestAnimationFrame(draw);
})();

// 4) Cursor con anillo plateado (solo ratón)
(() => {
  const ring = $('#cursor-ring');
  if (!ring || !finePointer || reduceMotion) return;
  let x = -100, y = -100, rx = -100, ry = -100;
  window.addEventListener('pointermove', (e) => { x = e.clientX; y = e.clientY; ring.classList.add('on'); }, { passive: true });
  document.addEventListener('pointerleave', () => ring.classList.remove('on'));
  const hoverSel = 'a, button, input, label, .game, .sc-thumb';
  document.addEventListener('pointerover', (e) => ring.classList.toggle('hover', !!e.target.closest(hoverSel)));
  document.addEventListener('pointerdown', () => ring.classList.add('down'));
  document.addEventListener('pointerup', () => ring.classList.remove('down'));
  const loop = () => {
    rx += (x - rx) * 0.2; ry += (y - ry) * 0.2;
    ring.style.transform = `translate(${rx}px, ${ry}px)`;
    requestAnimationFrame(loop);
  };
  loop();
})();

// 5) Parallax suave de las nubes del fondo al hacer scroll
(() => {
  if (reduceMotion) return;
  const layers = $$('.bg-fx .cloud, .bg-fx .ring');
  let ticking = false;
  window.addEventListener('scroll', () => {
    if (ticking) return; ticking = true;
    requestAnimationFrame(() => {
      const y = scrollY;
      layers.forEach((c, i) => { c.style.translate = `0 ${-(y * (0.03 + (i % 4) * 0.025))}px`; });
      ticking = false;
    });
  }, { passive: true });
})();
