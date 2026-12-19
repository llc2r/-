@echo off
setlocal
cd /d "%~dp0"
echo Deploy YUANLV to 118.178.237.207 with HTTPS.
echo Enter the server password only in the OpenSSH prompt if requested.
node "..\scripts\publish-yuanlv.mjs"
if errorlevel 1 echo Deployment incomplete. Please check the output.
pause

