@echo off
title Silexia Studio - PlayGTA6 Web Port v1.3.5 Ultra
cd /d "%~dp0"

if not exist "bridge\silexia-bridge.exe" (
  echo [Silexia] Compilando bridge nativo x64...
  C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe /nologo /optimize+ /platform:x64 /out:bridge\silexia-bridge.exe /reference:System.Drawing.dll bridge\SilexiaBridge.cs
)

echo [Silexia] Abriendo navegador en http://localhost:6060 ...
start "" "http://localhost:6060"
node server/server.mjs
pause
