@echo off
setlocal
cd /d "%~dp0"

if "%PORT%"=="" set PORT=8080
if "%HOST%"=="" set HOST=0.0.0.0

where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js tidak ditemukan. Install Node.js 22.5+ / 24 LTS terlebih dahulu.
  pause
  exit /b 1
)

echo Menjalankan Modul Transformasi (Mode Offline SQLite) di port %PORT%...
node offline-server\server.js
pause
