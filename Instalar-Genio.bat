@echo off
rem Instala (ou repara) tudo o que o Genio precisa e depois abre o app.
cd /d "%~dp0"
powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "Get-ChildItem -Recurse -File -LiteralPath $PWD -ErrorAction SilentlyContinue | Unblock-File -ErrorAction SilentlyContinue"
powershell.exe -NoProfile -STA -ExecutionPolicy Bypass -File "%~dp0launcher\instalar.ps1"
if %errorlevel%==0 start "" wscript.exe "%~dp0launcher\Genio.vbs"
