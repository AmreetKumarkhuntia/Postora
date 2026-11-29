@echo off
rem Starts Postora minimised and opens its window.
rem To start it with Windows: Win+R, shell:startup, and put a shortcut to this file there.
cd /d "%~dp0"
if not exist build\index.js call npm run build
start "Postora" /min node start.js
