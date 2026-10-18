@echo off
chcp 65001 >nul
rem After editing lists\*.txt, run this to refresh the web index (lists\all.js)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0build-lists.ps1"
echo.
pause