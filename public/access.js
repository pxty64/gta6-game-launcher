/* ════════════════════════════════════════════════════════════════
 * Silexia Studio — control de acceso antes de la apertura
 *
 *  - Antes de `launchDate`, quien entre en la web principal (index.html)
 *    se manda a la página de cuenta atrás (proximamente.html).
 *  - Con la contraseña de acceso anticipado se puede entrar antes.
 *  - Para cambiar la contraseña, pon aquí el SHA-256 de la nueva
 *    (genera el SHA-256 con: echo -n "tuclave" | sha256sum).
 *
 *  Ojo: esto protege la web de visitantes normales, pero no es una
 *  seguridad fuerte (se hace en el navegador). Para algo serio, la
 *  comprobación tiene que hacerse en el servidor.
 * ════════════════════════════════════════════════════════════════ */

window.SILEXIA_ACCESS = {
  launchDate: '2026-11-30T04:00:00+01:00',
  passSha256: '209154b9eb69b38c6262fe76d894f494b7ebc1ef41dabaa7e02712ba5b5e41e0',
  countdownPage: 'proximamente.html',
  mainPage: 'index.html',
  storageKey: 'sx-access',
};

(function () {
  var A = window.SILEXIA_ACCESS;
  var open = Date.now() >= Date.parse(A.launchDate);
  var ok = false;
  try { ok = localStorage.getItem(A.storageKey) === '1'; } catch (e) {}
  var onCountdown = /proximamente/.test(location.pathname);
  if (!onCountdown && !open && !ok) location.replace(A.countdownPage);
})();
