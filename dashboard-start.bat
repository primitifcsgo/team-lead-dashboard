@echo off
title Dashboard Server
cd /d "%~dp0"
echo.
echo ============================================
echo   Dashboard beží na http://localhost:5173/dashboard.html
echo   Backend s perma-login OAuth (refresh token)
echo ============================================
echo.
echo Nechej toto okno otevřené. Zavři = vypneš server.
echo.
node dashboard-server.js
