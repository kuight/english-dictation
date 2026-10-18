@echo off
chcp 65001 >nul
rem Allow port 8787 through Windows Firewall so the phone can connect.
rem Right-click this file and choose "Run as administrator".
netsh advfirewall firewall show rule name="Dictation LAN 8787" >nul 2>nul
if %errorlevel%==0 (
  echo Firewall rule already exists.
) else (
  netsh advfirewall firewall add rule name="Dictation LAN 8787" dir=in action=allow protocol=TCP localport=8787
)
echo.
echo Done. If the phone still cannot open the page, check that it is on the same Wi-Fi.
pause