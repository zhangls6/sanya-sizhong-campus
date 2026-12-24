@echo off
chcp 65001 >nul 2>&1
cd /d "%~dp0"
echo ============================================================
echo   Sanya No.4 Middle School - 3D Campus Multiplayer Server
echo ============================================================
echo Starting server on port 8123 (0.0.0.0)...
echo Open in browser: http://127.0.0.1:8123/
echo Share the Network IP printed below with friends on same LAN.
echo Press Ctrl+C to stop the server.
echo ============================================================
node apps\demo-campus\server.mjs 8123
pause
