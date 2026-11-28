@echo off
chcp 65001 >nul
cd /d "%~dp0"
if not exist reader_oauth_config.local.js (
 echo [Note] reader_oauth_config.local.js not found: this build has no built-in Google sign-in.
 echo        See reader_oauth_config.local.example.js if you want to add it.
 echo.
)
call npm run dist:win
if errorlevel 1 (
 echo Build failed. Please take a screenshot.
 pause
 exit /b 1
)
echo.
echo Build complete. The installer is in the dist folder: Marke-Setup-VERSION.exe
pause
