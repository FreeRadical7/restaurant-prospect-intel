@echo off
rem Double-click to start Restaurant Prospect Intel on Windows. Opens it in Chrome; close the Chrome window to quit.
rem Uses this computer's Node.js if it's version 20 or newer; otherwise downloads the app's own copy (no admin rights needed).
title Restaurant Prospect Intel
cd /d "%~dp0"
set "NODEDIR=%LOCALAPPDATA%\Restaurant Prospect Intel\node"

where node >nul 2>nul
if not errorlevel 1 (
  node -e "process.exit(parseInt(process.versions.node) < 20 ? 1 : 0)"
  if not errorlevel 1 goto run
)
if exist "%NODEDIR%\node.exe" goto own
echo Node.js isn't installed, so downloading the app's own copy (one time, about 30 MB)...
rem A PowerShell 7 module path breaks Windows PowerShell; clear it for this download.
set "PSModulePath="
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0app\install-node.ps1" -Dest "%NODEDIR%"
if errorlevel 1 (
  echo.
  echo Couldn't download Node.js. Check your internet connection and try again.
  pause
  exit /b 1
)
:own
set "PATH=%NODEDIR%;%PATH%"

:run
node app\start.mjs
if errorlevel 1 pause
