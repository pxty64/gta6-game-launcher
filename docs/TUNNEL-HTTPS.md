# Túnel HTTPS de desarrollo (`cloudflared`) y Aislamiento Cross-Origin

Para que `window.crossOriginIsolated === true` funcione desde otros PCs (por ejemplo en red local o internet), el navegador exige **HTTPS** además de las cabeceras de aislamiento.

## Cabeceras activas en el servidor (`server/isolation-headers.mjs`)
- **HTML y Workers**:
  - `Cross-Origin-Opener-Policy: same-origin`
  - `Cross-Origin-Embedder-Policy: credentialless` *(nunca `require-corp`)*
- **Assets (`/chunks/*`, `/assets/*`, `/engine/*`, `.js`, `.css`, `.wasm`)**:
  - `Cross-Origin-Resource-Policy: cross-origin`
- **HTTPS / Proxy (`X-Forwarded-Proto: https`)**:
  - `Strict-Transport-Security: max-age=31536000; includeSubDomains`

## Paso a paso: levantar el túnel HTTPS
1. Inicia el servidor local en el puerto `6060`:
   ```powershell
   npm start
   ```
2. En otra terminal (o haciendo doble clic en `START-TUNNEL-HTTPS.bat`), instala y arranca `cloudflared`:
   ```powershell
   node scripts/tunnel.mjs --install
   ```
   *(Alternativa oficial: `winget install --id Cloudflare.cloudflared -e` y luego `npm run tunnel`)*
3. El script imprimirá tu URL pública HTTPS temporal:
   ```text
   URL HTTPS activa:  https://<subdominio>.trycloudflare.com
   Diagnóstico /diag: https://<subdominio>.trycloudflare.com/diag
   ```
4. Abre **`https://<subdominio>.trycloudflare.com/diag`** en el navegador del cliente y comprueba que los 6 semáforos estén en **VERDE**.

## Importante: Brave Shields
> **Brave con Shields en modo estricto rompe `COEP: credentialless`** y deja `crossOriginIsolated === false` (bloqueando `SharedArrayBuffer`, los hilos WASM y `createSyncAccessHandle`).

Para usar la app en Brave:
1. Abre la URL del túnel (`https://<subdominio>.trycloudflare.com/diag`).
2. Pulsa el icono del **león de Brave Shields** a la derecha de la barra de direcciones.
3. Cambia **Shields a OFF (abajo)** solo para esa URL.
4. Recarga la página (`Ctrl+F5`) y verifica que `/diag` muestre **VERDE** en todos los controles.
