@echo off
chcp 65001 >nul
rem Pick a word list from a menu, then start dictation
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0dictation.ps1" -Pick %*
echo.
pause