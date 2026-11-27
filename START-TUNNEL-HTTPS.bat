@echo off
title Silexia — Tunel HTTPS (cloudflared)
cd /d "%~dp0"
if not exist "tools\cloudflared.exe" (
  where cloudflared >nul 2>&1 || (
    echo Descargando cloudflared oficial...
    node scripts/tunnel.mjs --install --only-install
  )
)
node scripts/tunnel.mjs
pause
