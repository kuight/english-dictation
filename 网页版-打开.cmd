@echo off
chcp 65001 >nul
rem Open the web version: refresh lists\all.js, then open dictation.html
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0build-lists.ps1"
start "" "%~dp0dictation.html"
exit /b