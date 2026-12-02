# Cria os atalhos do Gênio:
#  - Área de trabalho: "Gênio" (abre o app numa janela própria, ligando tudo se precisar)
#  - Menu Iniciar: "Gênio"
#  - (opcional, -Iniciar) Inicializar do Windows: liga o Gênio escondido ao entrar no Windows
# Uso: powershell -ExecutionPolicy Bypass -File launcher\instalar-atalhos.ps1 [-Iniciar]
# Para remover: apague os atalhos "Gênio" da área de trabalho, do Menu Iniciar e da pasta shell:startup.
param([switch]$Iniciar)

$dir = $PSScriptRoot
$vbs = Join-Path $dir "Genio.vbs"
$ico = Join-Path $dir "genio.ico"
$sh = New-Object -ComObject WScript.Shell

function New-Shortcut($path, $arguments, $desc) {
  $s = $sh.CreateShortcut($path)
  $s.TargetPath = "$env:WINDIR\System32\wscript.exe"
  $s.Arguments = "`"$vbs`" $arguments".Trim()
  $s.WorkingDirectory = (Split-Path -Parent $dir)
  $s.IconLocation = "$ico,0"
  $s.Description = $desc
  $s.Save()
  Write-Output "Atalho criado: $path"
}

New-Shortcut (Join-Path ([Environment]::GetFolderPath("Desktop")) "Gênio.lnk") "" "Abrir o Gênio"
New-Shortcut (Join-Path ([Environment]::GetFolderPath("Programs")) "Gênio.lnk") "" "Abrir o Gênio"
if ($Iniciar) {
  New-Shortcut (Join-Path ([Environment]::GetFolderPath("Startup")) "Gênio (segundo plano).lnk") "/background" "Liga o Gênio ao entrar no Windows"
}
