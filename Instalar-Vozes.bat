@echo off
rem Instala as VOZES DO ESTUDIO (opcional): precisa de placa de video NVIDIA com 8 GB e uns 14 GB livres no disco.
cd /d "%~dp0"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0launcher\instalar-vozes.ps1"
echo.
pause
