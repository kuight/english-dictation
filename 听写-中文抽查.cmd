@echo off
chcp 65001 >nul
rem Mixed check: read English, then read the Chinese meaning
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0dictation.ps1" -Chinese -Count 15 %*
echo.
pause