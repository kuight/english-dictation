@echo off
chcp 65001 >nul
rem Sentence practice (lists\sentences-unit2.txt)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0dictation.ps1" -Set sentences-unit2 %*
echo.
pause