@echo off
chcp 65001 >nul
rem Only drill the wrong-word list (words marked with W during dictation)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0dictation.ps1" -Set wrong %*
echo.
pause