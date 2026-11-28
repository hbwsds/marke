@echo off
chcp 65001 >nul
cd /d "%~dp0"
call npm install
if errorlevel 1 (
 echo Installation failed. Please take a screenshot.
 pause
 exit /b 1
)
echo Dependencies installed.
pause
