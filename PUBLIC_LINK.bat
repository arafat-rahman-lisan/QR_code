@echo off
where cloudflared >nul 2>&1
if errorlevel 1 (
 echo Install cloudflared first: winget install --id Cloudflare.cloudflared
 pause
 exit /b 1
)
cloudflared tunnel --url http://127.0.0.1:8000
pause
