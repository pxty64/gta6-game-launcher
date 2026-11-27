/**
 * Silexia Web — Sistema de Internacionalización ES / EN (cero dependencias)
 */

(() => {
  const DICT = {
    es: {
      // Header
      'nav.home': 'Inicio',
      'nav.how': 'Cómo funciona',
      'nav.gallery': 'Galería',
      'nav.updates': 'Novedades',
      'nav.support': 'Apoyar',
      'nav.countdown': 'Lanzamiento',
      'nav.play': 'Jugar',
      'nav.kofi': 'Ko-fi',
      // Countdown Gate (estilo púrpura GTA VI)
      'cd.badge': 'PRÓXIMAMENTE · VICE CITY WEB',
      'cd.title1': 'Algo legendario',
      'cd.title2': 'está llegando',
      'cd.sub': 'Grand Theft Auto VI en tu navegador: pre-carga OPFS verificada por SHA-256, compilación en tu propia GPU y acceso sin instalador. Apúntate a la lista y entra primero.',
      'cd.emailPlaceholder': 'tu@email.com',
      'cd.emailBtn': 'Unirme',
      'cd.waitlistLabel': 'ya en la lista',
      'cd.days': 'DÍAS',
      'cd.hours': 'HORAS',
      'cd.mins': 'MIN',
      'cd.secs': 'SEG',
      'cd.emailSaved': '¡Apuntado! Te avisaremos en cuanto el contador llegue a cero.',
      'cd.perk1t': 'Pre-carga OPFS instantánea',
      'cd.perk1p': 'Chunks CAS verificados por SHA-256 directo en tu almacenamiento local.',
      'cd.perk2t': 'Insignia de Fundador',
      'cd.perk2p': 'Para los primeros registros y apoyos de la comunidad en Ko-fi.',
      'cd.perk3t': 'Acceso anticipado',
      'cd.perk3p': 'Te avisamos primero por email para entrar el minuto exacto del estreno.',
      'cd.stripTitle': 'TECNOLOGÍA QUE TE ESPERA',
      'cd.waysTitle': '4 claves de Silexia VI',
      'cd.w1t': 'Chunks CAS',
      'cd.w1p': 'Bloques de 1–8 MB con Range 206, verificación SHA-256 y failover entre espejos.',
      'cd.w2t': 'Tu propia GPU',
      'cd.w2p': 'Shaders WebGPU / WebGL2 compilados en paralelo en tu PC, sin usar otro ordenador.',
      'cd.w3t': 'Controles totales',
      'cd.w3p': 'Teclado PC, ratón 360°, mando Xbox/DualSense automático y controles táctiles.',
      'cd.w4t': 'Meta PC Gaming',
      'cd.w4p': 'Desarrollo transparente apoyado por la comunidad en vivo desde ko-fi.com/pxty64.',
      'cd.kofiTag': 'META PC GAMING · KO-FI EN DIRECTO',
      'cd.kofiTitle': 'Apoya el proyecto para el PC Gaming',
      'cd.kofiDesc': 'Todo se programa en una GTX 1650 de 4 GB. Cada café en Ko-fi acerca la nueva GPU y aparece aquí en directo.',
      'cd.kofiBtn': 'Apoyar en ko-fi.com/pxty64',
      'cd.diagLink': 'Comprobar mi PC (/diag)',
      'cd.earlyToggle': '¿Tienes acceso anticipado?',
      'cd.passPlaceholder': 'Introduce tu contraseña…',
      'cd.passBtn': 'Entrar →',
      'cd.passWrong': 'Contraseña incorrecta. Revisa e inténtalo de nuevo.',
      'cd.passOk': 'Acceso concedido — entrando a Silexia VI…',
      // Hero & Landing
      'hero.liveTag': 'Aislamiento COOP/COEP + OPFS en tu navegador',
      'hero.kicker': 'LEÓNIDA TE ESPERA',
      'hero.lead': 'Pre-carga verificada por SHA-256 en tu propio disco (OPFS), compilación de shaders en tu propia GPU y arquitectura lista para WASM multihilo.',
      'hero.ctaPlay': 'Iniciar pre-carga y jugar',
      'hero.ctaControls': 'Ver controles',
      'hero.profile': 'Perfil',
      'hero.cardHead': 'Este navegador (tu PC)',
      'hero.iso': 'Aislamiento COOP/COEP',
      'hero.gpu': 'GPU cliente',
      'hero.build': 'Build CAS',
      'hero.boot': 'Chunks boot',
      'hero.lastDonor': 'Último apoyo',
      'hero.viewDonors': 'Ver apoyos en directo →',
      // Stats
      'stat.compute': 'Cómputo cliente',
      'stat.computeSub': 'Cada PC renderiza lo suyo',
      'stat.opfs': 'Integridad OPFS',
      'stat.cpu': 'Tu CPU / Memoria',
      'stat.chunks': 'Servidor de chunks',
      // How it works
      'how.kicker': 'Arquitectura transparente',
      'how.title': 'Cómo funciona',
      'how.sub': 'La web entrega los chunks inmutables por SHA-256 con failover entre espejos. Tu propio navegador verifica, guarda en OPFS y renderiza con tu GPU.',
      'how.s1t': '1. Chunks CAS verificados',
      'how.s1p': 'Los recursos se dividen en bloques de 1–8 MB direccionados por SHA-256, con reanudación por bytes y salto automático entre espejos.',
      'how.s2t': '2. Tu GPU, tu caché OPFS',
      'how.s2p': 'Cada cliente compila sus propios shaders (WebGPU / WebGL2) y guarda su VFS /gamefiles y sus partidas /saves en OPFS local.',
      'how.s3t': '3. Juega sin instalador',
      'how.s3p': 'Teclado, ratón, mando Xbox/DualSense o táctil. Sin EXE obligatorios ni compartir el PC del servidor.',
      'how.reqTitle': 'Qué necesitas',
      'how.reqSub': 'Comprueba en /diag que todos los semáforos estén en verde (en Brave baja Shields para este dominio).',
      // Gallery
      'gal.kicker': 'Arte de Leónida',
      'gal.title': 'Explora Vice City',
      'gal.wideKicker': 'Personajes y lugares',
      'gal.wideTitle': 'Cosas de Leónida',
      'gal.wideDesc': 'Vice City, EE. UU. El lado más oscuro del lugar más soleado de América — precargado en OPFS directamente en tu navegador.',
      'gal.trailer': 'Ver tráiler',
      'gal.diag': 'Diagnóstico /diag',
      // Updates
      'upd.kicker': 'Historial',
      'upd.title': 'Novedades',
      'upd.latest': 'Última: v2.0 Client-WASM',
      // Support
      'sup.kicker': 'Apoya el proyecto',
      'sup.title': 'Ayúdame a conseguir un',
      'sup.titleGrad': 'PC gaming',
      'sup.desc': 'Todo esto se desarrolla y prueba en una GTX 1650 de 4 GB. Con un PC nuevo podré compilar WASM más rápido, testear 1080p 60 FPS y lanzar actualizaciones gratis para todos.',
      'sup.btn': 'Apóyame en Ko-fi',
      'sup.note': 'ko-fi.com/pxty64 · Los apoyos aparecen aquí en directo.',
      'sup.goal': 'Meta PC gaming',
      'sup.feed': 'Apoyos en directo',
      'sup.empty': 'Aún no hay apoyos. ¡Sé el primero!',
      // Footer
      'foot.desc': 'Cliente web aislado con OPFS, chunks CAS multi-espejo y motor WASM. Hecho por pxty64.',
      'foot.explore': 'Explorar',
      'foot.play': 'Jugar',
      'foot.shortcuts': 'Atajos',
      'foot.legal': 'Proyecto de fans sin afiliación con Rockstar Games ni Take-Two. Esta web no aloja ni distribuye archivos comerciales del juego.',
      'foot.top': '↑ Arriba',
    },
    en: {
      // Header
      'nav.home': 'Home',
      'nav.how': 'How it works',
      'nav.gallery': 'Gallery',
      'nav.updates': 'Changelog',
      'nav.support': 'Support',
      'nav.countdown': 'Launch',
      'nav.play': 'Play',
      'nav.kofi': 'Ko-fi',
      // Countdown Gate (purple GTA VI style)
      'cd.badge': 'COMING SOON · VICE CITY WEB',
      'cd.title1': 'Something legendary',
      'cd.title2': 'is coming',
      'cd.sub': 'Grand Theft Auto VI in your browser: SHA-256 verified OPFS preloading, client-side GPU shaders, and zero installer. Join the waitlist and get in first.',
      'cd.emailPlaceholder': 'you@email.com',
      'cd.emailBtn': 'Join',
      'cd.waitlistLabel': 'already on the list',
      'cd.days': 'DAYS',
      'cd.hours': 'HOURS',
      'cd.mins': 'MIN',
      'cd.secs': 'SEC',
      'cd.emailSaved': 'You are on the list! We will notify you the second launch opens.',
      'cd.perk1t': 'Instant OPFS Pre-load',
      'cd.perk1p': 'SHA-256 verified CAS chunks streamed straight into your local browser disk.',
      'cd.perk2t': 'Founder Badge',
      'cd.perk2p': 'For early signups and community supporters powering the project on Ko-fi.',
      'cd.perk3t': 'Early access',
      'cd.perk3p': 'We will notify you first by email so you catch launch minute one.',
      'cd.stripTitle': 'TECH WAITING FOR YOU',
      'cd.waysTitle': '4 pillars of Silexia VI',
      'cd.w1t': 'CAS Chunks',
      'cd.w1p': '1–8 MB content-addressed blocks with Range 206, SHA-256 and mirror failover.',
      'cd.w2t': 'Your Own GPU',
      'cd.w2p': 'Parallel WebGPU / WebGL2 shader compilation locally on your machine.',
      'cd.w3t': 'Full Controls',
      'cd.w3p': 'PC keyboard, 360° mouse, auto Xbox/DualSense gamepads and mobile touch.',
      'cd.w4t': 'Gaming PC Goal',
      'cd.w4p': 'Transparent community goal updated live in real time via ko-fi.com/pxty64.',
      'cd.kofiTag': 'GAMING PC GOAL · LIVE KO-FI',
      'cd.kofiTitle': 'Support the Gaming PC build',
      'cd.kofiDesc': 'Everything is built on a 4 GB GTX 1650. Every Ko-fi coffee brings the new dev PC closer and pops up live here.',
      'cd.kofiBtn': 'Support on ko-fi.com/pxty64',
      'cd.diagLink': 'Check my PC (/diag)',
      'cd.earlyToggle': 'Have early access?',
      'cd.passPlaceholder': 'Enter password…',
      'cd.passBtn': 'Enter →',
      'cd.passWrong': 'Wrong password. Please check and try again.',
      'cd.passOk': 'Access granted — entering Silexia VI…',
      // Hero & Landing
      'hero.liveTag': 'COOP/COEP Isolated + Local OPFS in your browser',
      'hero.kicker': 'LEONIDA AWAITS',
      'hero.lead': 'SHA-256 verified CAS preloading into your own OPFS storage, client-side GPU shader compilation, and multithreaded WASM architecture.',
      'hero.ctaPlay': 'Start pre-load & play',
      'hero.ctaControls': 'Controls',
      'hero.profile': 'Profile',
      'hero.cardHead': 'This browser (your PC)',
      'hero.iso': 'COOP/COEP Isolation',
      'hero.gpu': 'Client GPU',
      'hero.build': 'CAS Build',
      'hero.boot': 'Boot chunks',
      'hero.lastDonor': 'Latest supporter',
      'hero.viewDonors': 'View live supporters →',
      // Stats
      'stat.compute': 'Client compute',
      'stat.computeSub': 'Each PC renders locally',
      'stat.opfs': 'OPFS integrity',
      'stat.cpu': 'Your CPU / Memory',
      'stat.chunks': 'Chunk server',
      // How it works
      'how.kicker': 'Transparent architecture',
      'how.title': 'How it works',
      'how.sub': 'The web serves SHA-256 immutable chunks with multi-mirror failover. Your own browser verifies, caches to OPFS, and renders on your GPU.',
      'how.s1t': '1. Verified CAS chunks',
      'how.s1p': 'Assets are split into 1–8 MB content-addressed blocks with byte-range resume and automatic mirror failover.',
      'how.s2t': '2. Your GPU, your OPFS',
      'how.s2p': 'Every client compiles its own shaders (WebGPU / WebGL2) and stores /gamefiles and /saves privately in OPFS.',
      'how.s3t': '3. Play without installers',
      'how.s3p': 'Keyboard, mouse, Xbox/DualSense gamepad or touch. No shared host PC bottleneck.',
      'how.reqTitle': 'What you need',
      'how.reqSub': 'Open /diag to verify all 6 traffic lights are green (in Brave, lower Shields for this domain).',
      // Gallery
      'gal.kicker': 'Leonida artwork',
      'gal.title': 'Explore Vice City',
      'gal.wideKicker': 'Characters & places',
      'gal.wideTitle': 'Only in Leonida',
      'gal.wideDesc': 'Vice City, USA. The darkest side of the sunniest place in America — streamed into your browser OPFS.',
      'gal.trailer': 'Watch trailer',
      'gal.diag': 'Diagnostics /diag',
      // Updates
      'upd.kicker': 'Changelog',
      'upd.title': 'Updates',
      'upd.latest': 'Latest: v2.0 Client-WASM',
      // Support
      'sup.kicker': 'Support the project',
      'sup.title': 'Help me build a',
      'sup.titleGrad': 'Gaming PC',
      'sup.desc': 'Everything here is built and tested on a 4 GB GTX 1650. A new dev PC unlocks faster WASM builds, 1080p 60 FPS testing, and free updates for everyone.',
      'sup.btn': 'Support on Ko-fi',
      'sup.note': 'ko-fi.com/pxty64 · Donations appear here live.',
      'sup.goal': 'Gaming PC goal',
      'sup.feed': 'Live supporters',
      'sup.empty': 'No donations yet. Be the first!',
      // Footer
      'foot.desc': 'Cross-origin isolated web client with OPFS, multi-mirror CAS chunks, and WASM engine. Built by pxty64.',
      'foot.explore': 'Explore',
      'foot.play': 'Play',
      'foot.shortcuts': 'Shortcuts',
      'foot.legal': 'Fan project unaffiliated with Rockstar Games or Take-Two. This website does not host or distribute commercial game files.',
      'foot.top': '↑ Top',
    },
  };

  let currentLang = (() => {
    try {
      const saved = localStorage.getItem('silexia_lang');
      if (saved === 'es' || saved === 'en') return saved;
    } catch {}
    return navigator.language?.toLowerCase().startsWith('en') ? 'en' : 'es';
  })();

  function t(key) {
    return DICT[currentLang]?.[key] ?? DICT.es[key] ?? key;
  }

  function applyLang(lang = currentLang) {
    if (lang !== 'es' && lang !== 'en') return;
    currentLang = lang;
    document.documentElement.lang = lang;
    try { localStorage.setItem('silexia_lang', lang); } catch {}

    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const k = el.getAttribute('data-i18n');
      const v = t(k);
      if (v) el.textContent = v;
    });
    document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
      const k = el.getAttribute('data-i18n-placeholder');
      const v = t(k);
      if (v) el.setAttribute('placeholder', v);
    });
    document.querySelectorAll('[data-lang-btn]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.langBtn === lang);
      btn.setAttribute('aria-pressed', String(btn.dataset.langBtn === lang));
    });
    window.dispatchEvent(new CustomEvent('silexia:lang', { detail: { lang } }));
  }

  window.SilexiaI18n = {
    t,
    applyLang,
    get lang() { return currentLang; },
  };
})();
