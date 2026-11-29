@echo off
rem Starts Postora minimised and opens its window.
rem For running from a checkout. The installer (npm run installer) sets up shortcuts instead.
cd /d "%~dp0"
if not exist build\index.js call npm run build
start "Postora" /min node start.js
