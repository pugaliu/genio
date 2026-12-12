@echo off
rem Abre o Genio. Na primeira vez abre antes a janela que instala tudo o que falta.
cd /d "%~dp0"
if not exist "data\instalado.txt" if not exist "node_modules\next" powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "Get-ChildItem -Recurse -File -LiteralPath $PWD -ErrorAction SilentlyContinue | Unblock-File -ErrorAction SilentlyContinue"
start "" wscript.exe "%~dp0launcher\Genio.vbs"
