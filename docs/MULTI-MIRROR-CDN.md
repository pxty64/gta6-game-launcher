# Distribución Multi-Espejo (CAS + Range) para tus Assets Propios / Open-Source

El empaquetador `scripts/pack-cache.mjs` y el worker `public/opfs-worker.js` soportan **failover automático entre múltiples espejos** por cada chunk direccionado por SHA-256.

> **Aviso legal:** usa esta infraestructura únicamente para **assets propios, código open-source, packs comunitarios con licencia o recursos creados por ti**. No subas ni redistribuyas archivos comerciales con copyright de terceros.

## Cómo añadir espejos al `manifest.json`
Cada chunk se guarda en `public/chunks/<sha256>` (1–8 MB inmutables). Si quieres replicar tus chunks en varios CDNs que soporten `Range` (por ejemplo un Dataset público de Hugging Face con CloudFront, Internet Archive, Cloudflare R2, o Netlify):

```powershell
node scripts/pack-cache.mjs \
  --chunk-mb 4 \
  --mirror https://huggingface.co/datasets/TU_USUARIO/silexia-assets/resolve/main/chunks \
  --mirror https://archive.org/download/silexia-assets/chunks
```

Cada entrada del `manifest.json` incluirá `mirrors: ["/chunks/<sha256>", "https://.../chunks/<sha256>", ...]`.

## Cómo funciona el failover en el navegador
1. `downloadChunkWithMirrors()` intenta descargar el chunk desde el espejo 0 con `fetch` + `Range` y timeout de respuesta `< 3 s`.
2. Si ese espejo devuelve `404`, `429`, `5xx` o `sin respuesta`, salta automáticamente al siguiente espejo del array `mirrors`.
3. Al completarse, el Worker verifica el **SHA-256 exacto** antes de escribir en OPFS (`createSyncAccessHandle`). Como el hash no depende del host, puedes añadir o quitar espejos sin invalidar la caché de los usuarios.

## Ejemplo de publicación de tu pack propio en Hugging Face Datasets (CLI)
```bash
pip install huggingface_hub
hf auth login
hf repo create silexia-assets --repo-type dataset --public
hf upload silexia-assets ./public/chunks chunks --repo-type dataset
```
Añade siempre un `README.md` en el dataset indicando licencia, procedencia de tus recursos y que no se redistribuyen archivos de terceros con copyright.
