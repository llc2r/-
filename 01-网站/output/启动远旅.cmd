@echo off
setlocal
cd /d "%~dp0"
node -e "if(Number(process.versions.node.split('.')[0])<24)process.exit(1)"
if errorlevel 1 (
 echo Node.js 24+ required. https://nodejs.org/
 pause
 exit /b 1
)
powershell.exe -NoProfile -Command "try { if((Invoke-RestMethod 'http://127.0.0.1:4178/api/health' -TimeoutSec 2).name -eq 'YUANLV'){exit 0} } catch {};exit 1"
if not errorlevel 1 (
 start "" http://127.0.0.1:4178/
 exit /b 0
)
node "../scripts/yuanlv-server.mjs" --open
if errorlevel 1 pause
