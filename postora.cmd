@echo off
rem Starts Postora minimised and opens its window.
rem For running from a checkout without the desktop app (that one is built with: npm run bundle).
cd /d "%~dp0"
if not exist build\index.js call npm run build
start "Postora" /min node start.js
