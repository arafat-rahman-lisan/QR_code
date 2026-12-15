@echo off
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
 echo Install Node.js LTS first: https://nodejs.org/
 pause
 exit /b 1
)
if not exist data\participants.json (
 echo Copy data\participants.json from the previous ZIP first.
 pause
 exit /b 1
)
node server.js
pause
