@echo off
chcp 65001 >nul
rem Start the LAN server. Phone opens the printed http://192.168.x.x:8787 address.
cd /d "%~dp0"

set "NODE_EXE="
if exist "F:\Apply\node\node.exe" set "NODE_EXE=F:\Apply\node\node.exe"
if not defined NODE_EXE if exist "%ProgramFiles%\nodejs\node.exe" set "NODE_EXE=%ProgramFiles%\nodejs\node.exe"
if not defined NODE_EXE if exist "%ProgramFiles(x86)%\nodejs\node.exe" set "NODE_EXE=%ProgramFiles(x86)%\nodejs\node.exe"
if not defined NODE_EXE if exist "%LOCALAPPDATA%\Programs\nodejs\node.exe" set "NODE_EXE=%LOCALAPPDATA%\Programs\nodejs\node.exe"
if not defined NODE_EXE set "NODE_EXE=node"

echo Using: %NODE_EXE%
"%NODE_EXE%" server.mjs

echo.
echo Server stopped.
pause