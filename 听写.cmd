@echo off
chcp 65001 >nul
rem Default list (unit2): 10 random words, each read 3 times
rem Extra args work too: tingxie.cmd -Set sentences-unit2 -Count 5
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0dictation.ps1" %*
echo.
pause