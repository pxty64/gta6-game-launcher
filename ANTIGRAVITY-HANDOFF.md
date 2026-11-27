# Silexia Studio — PlayGTA6 Web (`silexia-playgta6-web` v2.0.0) · Handoff para Antigravity

> Documento de transferencia técnica para continuar el proyecto directamente en **Antigravity** sin perder contexto.

---

## 1. Resumen del proyecto

- **Web en producción:** `https://silexia.studio` (alojada en Netlify con DNS en Cloudflare en modo *Solo DNS / nube gris*, `A @ -> 75.2.60.5`).
- **Stack actual:** Node.js ESM (`type: "module"`), **0 dependencias externas en `package.json`**, HTML/CSS/JS vanilla optimizado.
- **Arquitectura actual:**
  1. **Cross-Origin Isolation estricta:** `COOP: same-origin` + `COEP: credentialless` (NUNCA `require-corp`) + `CORP: cross-origin` en `/chunks/*`, `/assets/*`, `/engine/*` y `/manifest.json`.
  2. **CAS Chunk Packager + OPFS Worker + Multi-Mirror Failover:** divide `./cache` en chunks inmutables SHA-256 de 4 MB (`public/chunks/<sha256>`), genera `public/manifest.json` (`silexia-cas-manifest/v2`), descarga en paralelo con `Range 206` y resume por byte-offset usando `createSyncAccessHandle()` en Dedicated Worker (`public/opfs-worker.js`), failover automático entre mirrors (`public/queue-core.mjs`), detector de estancamiento `< 3 s`, y Service Worker (`public/sw.js`).
  3. **UI + Cuenta atrás + i18n ES/EN + Ko-fi en vivo:**
     - Vista de entrada (`/`): cuenta atrás de lanzamiento (sin barra de header, solo selector `ES | EN` arriba a la derecha), fondo morado oscuro con palmeras 3D animadas (`public/palms3d.js`), logo redondeado amarillo oficial de Rockstar (`public/assets/rockstar_logo.svg`, sin `invert(1)`), logo GTA VI, lista de espera (`/api/waitlist` + Netlify Forms), donaciones Ko-fi en vivo (SSE `/api/donations/stream` + `/api/kofi/webhook`, objetivo `1.200 €`), y desbloqueo de acceso anticipado al final de la página.
     - Vista completa desbloqueada: header flotante `flex` con logo redondeado de Rockstar, Hero, Cómo funciona, Galería, Novedades, Apoya (Ko-fi), Pre-load Gate de 4 fases y Theatre view con dos canvas separados: `#game-canvas` (stream 2D MJPEG desde el host) y `#engine-canvas` (WebGL2 / WASM cliente, separados para evitar conflicto de contextos `2d` vs `webgl2`).
  4. **Toolchain WASM `reVC`:** `engine-build/` + `.github/workflows/build-revc-wasm.yml` con gate de presupuesto `<= 24 MB` para `.wasm` y loader diferido (`public/engine/loader.js`).
  5. **Bridge Windows / Host local (`server/server.mjs` + `bridge/`):** sirve la web en local (`http://localhost:6060`), soporta `SILEXIA_SITE_MODE=1` para despliegue cloud sin ejecutable local, CORS + `Access-Control-Allow-Private-Network: true` para `https://silexia.studio`, escaneo asíncrono de caché de shaders (no bloqueante) y aislamiento de LAN (IPs remotas reciben `mode: "client"` y `403` en `/api/launch`).

---

## 2. Mapa de archivos

```text
gta6-web/
├── ANTIGRAVITY-HANDOFF.md         # Este documento de contexto
├── package.json                   # Scripts npm (0 dependencias externas)
├── netlify.toml                   # Build, redirect /diag y cabeceras COOP/COEP/CORP
├── START-PLAYGTA6-WEB.bat         # Arranca servidor local Windows (puerto 6060)
├── START-TUNNEL-HTTPS.bat         # Arranca túnel HTTPS cloudflared
├── server/
│   ├── server.mjs                 # Servidor HTTP/API (Ko-fi SSE/webhook, waitlist, host stream, CAS)
│   └── isolation-headers.mjs      # Cabeceras COOP/COEP/CORP/HSTS centralizadas
├── public/
│   ├── index.html                 # Countdown + App completa + Theatre (#game-canvas & #engine-canvas)
│   ├── styles.css                 # Estilos Vice purple, header flex, responsive
│   ├── app.js                     # Lógica UI, i18n, Ko-fi SSE, waitlist, detección host localhost:6060
│   ├── i18n.js                    # Traducciones ES / EN
│   ├── palms3d.js                 # Palmeras 3D animadas de fondo
│   ├── isolation-guard.js         # Bloqueo si window.crossOriginIsolated !== true (enlaza a /diag)
│   ├── diag.html & diag.js        # Diagnóstico semáforo (COI, SAB, OPFS SyncHandle, WebGPU, WebGL2)
│   ├── queue-core.mjs             # Cola instrumentada + multi-mirror failover + stall detector < 3s
│   ├── opfs-worker.js             # Dedicated Worker con createSyncAccessHandle() y verificación SHA-256
│   ├── asset-loader.js            # Gestor de descarga CAS, saves OPFS y compilación de shaders GPU
│   ├── sw.js                      # Service Worker (SWR /manifest.json, Cache-First /chunks/* con 206)
│   ├── manifest.json              # Manifiesto CAS v2 generado por pack-cache.mjs
│   ├── chunks/                    # Chunks CAS inmutables por SHA-256
│   ├── assets/                    # Imágenes, logos (rockstar_logo.svg, logo.png, etc.)
│   └── engine/                    # Loader WASM (loader.js)
├── scripts/
│   ├── pack-cache.mjs             # Empaquetador CAS (soporta --mirror <url> y --self-test)
│   ├── test-download-queue.mjs    # 5 pruebas automáticas de cola, stall <3s, 404, 206 y failover
│   └── tunnel.mjs                 # Túnel HTTPS con cloudflared (--install)
├── bridge/
│   ├── SilexiaBridge.cs           # Bridge de captura/input Windows
│   └── silexia-bridge.exe         # Binario compilado del bridge
├── engine-build/
│   ├── CMakeLists.txt             # Build Emscripten para reVC WASM
│   ├── emsdk-pin.json             # Versión pineada Emscripten 3.1.64
│   ├── opfs_vfs_pre.js            # VFS sobre OPFS para Emscripten
│   └── build-revc.mjs             # Script build + verificación de presupuesto <= 24 MB
├── docs/
│   ├── MULTI-MIRROR-CDN.md        # Guía multi-mirror CDN / R2 / Hugging Face
│   └── TUNNEL-HTTPS.md            # Guía túnel HTTPS de desarrollo
└── .github/workflows/
    └── build-revc-wasm.yml        # CI GitHub Actions para compilar WASM
```

---

## 3. Cómo arrancar y verificar en local

Requisitos: **Node.js 18+ (recomendado 20/22)**. No hace falta `npm install` (0 dependencias externas en el estado actual).

```powershell
# 1. Empaquetar caché CAS (opcional, ya está empaquetado en public/chunks)
npm run pack

# 2. Ejecutar tests automáticos (deben pasar todos)
npm run test:pack
npm run test:queue

# 3. Arrancar servidor local en http://localhost:6060
npm start
```

Comprobaciones rápidas:
- Abrir `http://localhost:6060/diag` → todas las luces en verde (`crossOriginIsolated`, `SharedArrayBuffer`, `OPFS SyncAccessHandle`, `WebGL2/WebGPU`).
- Abrir `http://localhost:6060/` → vista countdown (acceso anticipado desbloquea la app completa).

---

## 4. Arquitectura acordada para la siguiente fase (SaaS de alquiler por horas)

El objetivo inmediato del proyecto es pasar de demo local a **plataforma online multi-usuario** preparada para **100+ usuarios registrados con guardado persistente** y **hasta 10 jugadores simultáneos a 30 FPS**:

### Modelo de negocio definido
- **Precio estándar:** **\$5 / hora** (`3600` segundos acreditados).
- **Oferta única al terminar la 1ª hora:** cuando el usuario está por agotar su primera hora, recibe una oferta **única de 1 sola vez** de **\$3 / hora** extra (`first_extension_promo_used = FALSE -> TRUE`).
- **Siguientes recargas:** siempre **\$5 / hora**.
- **Persistencia por usuario:** cada jugador tiene su propia instancia aislada y sus propios `saves` + `cache_delta` guardados entre sesiones.

### Stack de hosting elegido
1. **Frontend:** Netlify (`https://silexia.studio`) — **\$0/mes** *(ya desplegado)*.
2. **Backend de control + PostgreSQL:** **Railway** (`https://railway.com/pricing`, plan Hobby \$5/mes).
   - Gestiona usuarios, saldo en segundos, bandera atómica `first_extension_promo_used`, cola de sesiones, webhooks de Stripe, donaciones Ko-fi SSE y encendido/apagado de nodos GPU.
3. **Almacenamiento persistente de 100+ usuarios:** **Cloudflare R2** (`https://developers.cloudflare.com/r2/pricing/`, 10 GB gratis, \$0.015/GB·mes, **\$0 egress**).
   - En los nodos GPU existe **1 sola carpeta base de solo lectura** (runtime + shaders precompilados, ~26 GB compartidos).
   - En R2 se guarda solo `users/<user_id>/profile.tar.zst` (`saves` + `cache_delta`, ~50–300 MB por usuario). Al iniciar sesión se descarga en ~2 s; al cerrar o llegar a `0 s` se guarda y sube de vuelta a R2 y se borra el directorio temporal del slot.
4. **Pagos:** **Stripe Checkout + Webhook** (`POST /api/stripe/webhook`, idempotente por `stripe_event_id`).
5. **Servidor Windows con GPU (0 horas mínimas, tráfico gratis en Europa):** **OVHcloud Public Cloud GPU** (`https://www.ovhcloud.com/es-es/public-cloud/gpu/`, región Gravelines `GRA`, facturación **por horas**, imagen **Windows**):
   - **Pruebas iniciales (1–2 sesiones):** `rtx5000-28` (`0,4988 €/h + IVA`, 1× Quadro RTX 5000 16 GB, 28 GB RAM, 4 vCore, 400 GB SSD).
   - **Producción (8–10 sesiones a la vez):** `rtx5000-84` (`1,6352 €/h + IVA`, 3× RTX 5000 = 48 GB VRAM, 84 GB RAM, 16 vCore, 400 GB SSD, 10 Gbit/s) o `l4-90` (`1,51 €/h`, 22 vCore, 90 GB RAM, 1× L4 24 GB para 5–6 jugadores) / `l4-180` (`3,06 €/h` para 10–12 jugadores).
   - **NO usar** `t1-*` / `t2-*` (Tesla V100/V100S no tienen NVENC para streaming de juegos).

---

## 5. Próximos pasos concretos para continuar

1. **Desplegar backend en Railway + PostgreSQL:**
   - Crear tablas: `users` (`id`, `email`, `password_hash`, `balance_seconds`, `first_extension_promo_used`, `r2_save_prefix`), `payments` (`stripe_event_id UNIQUE`, `user_id`, `amount_cents`, `seconds_added`, `is_promo_3usd`), `gpu_nodes`, `sessions`.
   - Exponer endpoints de auth, consulta de saldo, creación de Stripe Checkout (`price_5usd` y `price_3usd` validado solo si `first_extension_promo_used = FALSE`), webhook `/api/stripe/webhook`, SSE de tiempo restante y Ko-fi `/api/kofi/webhook` + `/api/donations/stream`.
   - Conectar `public/app.js` a la URL HTTPS de Railway cuando corre en `https://silexia.studio`.
2. **Integrar Cloudflare R2** para subida/descarga automática de `profile.tar.zst` por usuario al abrir y cerrar sesión.
3. **Añadir modo multi-slot al agente Windows (`server/server.mjs`):**
   - Soportar múltiples instancias aisladas por usuario (`--save-dir`, `--cache-dir`, `--port`), temporizador controlado por servidor (aviso a los 5 min restantes con banner de promo única `\$3/h`, cierre + guardado automático a `0 s`).
4. **Probar primero en `rtx5000-28` (OVHcloud)** con 2 sesiones simultáneas y Stripe en modo Test antes de escalar a `rtx5000-84` / `l4-180`.

---

## 6. Reglas y restricciones importantes

- **Nunca** empaquetar, subir ni distribuir archivos comerciales con copyright (`.rpf`, binarios comerciales de consola, etc.); usar únicamente activos propios/legales/open-source o modelo BYOG con licencia del propio usuario.
- Mantener siempre `Cross-Origin-Embedder-Policy: credentialless` (nunca `require-corp`) y `CORP: cross-origin` en assets/chunks/engine.
- No subir `.env`, tokens de Ko-fi/Stripe ni `data/waitlist.json` al repositorio.
- En Windows PowerShell 5.1, no encadenar comandos con `&&`; usar `; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }`.
