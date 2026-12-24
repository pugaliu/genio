# Abre o Gênio como um programa:
#  1) se o servidor não estiver rodando, liga a versão rápida (produção), recompilando só quando o código mudou;
#  2) dá a partida no worker (fila de produção);
#  3) abre o Gênio numa janela própria (Chrome em modo aplicativo).
# Uso: launcher\Genio.vbs (sem janela de console). Com -Background só liga o servidor (usado ao iniciar o Windows).
param([switch]$Background)

$root = Split-Path -Parent $PSScriptRoot
$url = "http://localhost:3000"
$logDir = Join-Path $root "data\logs"
New-Item -ItemType Directory -Force $logDir | Out-Null
$log = Join-Path $logDir "launcher.log"
function Write-Log($m) { Add-Content -Path $log -Value "[$(Get-Date -Format 'dd/MM/yyyy HH:mm:ss')] $m" -Encoding utf8 }

# Node no PATH (instalado em Arquivos de Programas)
foreach ($d in @("$env:ProgramFiles\nodejs", "${env:ProgramFiles(x86)}\nodejs", "$env:LOCALAPPDATA\Programs\nodejs")) {
  if (Test-Path (Join-Path $d "node.exe")) { $env:Path = "$d;$env:Path"; break }
}

# Primeira vez (ou instalação incompleta): abre a janela do instalador, que baixa tudo o que falta.
$installed = (Test-Path (Join-Path $root "data\instalado.txt")) -or ((Test-Path (Join-Path $root "node_modules\next")) -and (Test-Path (Join-Path $root ".next\BUILD_ID")))
if (-not $installed -and -not $Background) {
  Write-Log "Primeira vez: abrindo o instalador."
  & powershell.exe -NoProfile -STA -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot "instalar.ps1")
  if ($LASTEXITCODE -ne 0) { Write-Log "Instalação não concluída."; exit 1 }
  $env:Path = [Environment]::GetEnvironmentVariable("Path", "Machine") + ";" + [Environment]::GetEnvironmentVariable("Path", "User") + ";$env:Path"
  foreach ($d in @("$env:ProgramFiles\nodejs", "$env:APPDATA\npm")) { if (Test-Path $d) { $env:Path = "$d;$env:Path" } }
}

function Test-Up {
  try { return (Invoke-WebRequest -UseBasicParsing "$url/api/claude/status" -TimeoutSec 4).StatusCode -eq 200 } catch { return $false }
}

function Show-Wait {
  # janelinha "Preparando o Gênio…" enquanto compila/liga (só quando abre pelo ícone)
  if ($Background) { return $null }
  $html = Join-Path $env:TEMP "genio-abrindo.hta"
  @"
<html><head><title>Gênio</title><HTA:APPLICATION BORDER="none" CAPTION="no" SHOWINTASKBAR="yes" SCROLL="no" />
<script>window.resizeTo(420,170);window.moveTo((screen.width-420)/2,(screen.height-170)/2);</script></head>
<body style="margin:0;background:#13121c;color:#ecebf3;font-family:Segoe UI;display:flex;align-items:center;justify-content:center;height:100%">
<div style="text-align:center"><div style="font-size:42px">🧞</div><div style="font-size:16px;font-weight:600">Abrindo o Gênio…</div>
<div style="font-size:12px;color:#9b98ad;margin-top:6px">na primeira vez depois de uma atualização leva ~1–2 min</div></div></body></html>
"@ | Set-Content -Path $html -Encoding utf8
  return Start-Process mshta.exe -ArgumentList "`"$html`"" -PassThru
}

# recompila só se o código mudou desde o último build
$head = ""
try { $head = (git -C $root rev-parse HEAD 2>$null) } catch {}
$dirty = ""
try { $dirty = (git -C $root status --porcelain -- app lib remotion worker components 2>$null | Out-String).Trim() } catch {}
$stampFile = Join-Path $root ".next\genio-build.txt"
$want = "$head|$($dirty.GetHashCode())"
$have = if (Test-Path $stampFile) { (Get-Content $stampFile -Raw).Trim() } else { "" }

# fechar a janela não desliga o servidor: se ele ainda roda uma versão antiga, desliga para atualizar.
# O worker (produção dos vídeos) é outro processo e continua trabalhando.
if ($head -and $have -ne $want -and (Test-Up)) {
  $conn = Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
  $srv = if ($conn) { Get-CimInstance Win32_Process -Filter "ProcessId=$($conn.OwningProcess)" } else { $null }
  if ($srv -and $srv.Name -eq "node.exe" -and $srv.CommandLine -like "*$root*next*") {
    Write-Log "Versão nova do código: reiniciando o servidor."
    Stop-Process -Id $srv.ProcessId -Force -ErrorAction SilentlyContinue
    for ($i = 0; $i -lt 10 -and (Test-Up); $i++) { Start-Sleep -Milliseconds 500 }
  }
}

$wait = $null
if (-not (Test-Up)) {
  $wait = Show-Wait
  Set-Location $root
  if (-not (Test-Path (Join-Path $root ".next\BUILD_ID")) -or $have -ne $want) {
    Write-Log "Compilando a versão de produção…"
    & npm.cmd run build *> (Join-Path $logDir "build.log")
    if ($LASTEXITCODE -ne 0) { Write-Log "Falha no build (veja data\logs\build.log)"; if ($wait) { Stop-Process -Id $wait.Id -ErrorAction SilentlyContinue }; exit 1 }
    Set-Content -Path $stampFile -Value $want
  }
  Write-Log "Ligando o servidor…"
  Start-Process -FilePath "npm.cmd" -ArgumentList "run", "start" -WorkingDirectory $root -WindowStyle Hidden `
    -RedirectStandardOutput (Join-Path $logDir "server.log") -RedirectStandardError (Join-Path $logDir "server-err.log")
  for ($i = 0; $i -lt 90 -and -not (Test-Up); $i++) { Start-Sleep -Seconds 1 }
  if (-not (Test-Up)) { Write-Log "O servidor não respondeu (veja data\logs\server-err.log)"; if ($wait) { Stop-Process -Id $wait.Id -ErrorAction SilentlyContinue }; exit 1 }
}

# o app liga o worker sozinho quando é consultado
try { Invoke-WebRequest -UseBasicParsing "$url/api/night" -TimeoutSec 10 | Out-Null } catch {}
if ($wait) { Stop-Process -Id $wait.Id -ErrorAction SilentlyContinue }
if ($Background) { Write-Log "Gênio ligado em segundo plano."; exit 0 }

# janela própria (Chrome em modo aplicativo); se não achar o Chrome, abre no navegador padrão
$chrome = @("$env:ProgramFiles\Google\Chrome\Application\chrome.exe", "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe", "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
# "/" abre as boas-vindas na primeira vez e a aba Ideias depois
if ($chrome) { Start-Process $chrome -ArgumentList "--app=$url/", "--window-size=1440,920" } else { Start-Process "$url/" }
Write-Log "Janela aberta."
