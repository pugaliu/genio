# Instala as vozes do Estúdio (Qwen3-TTS, licença Apache-2.0) em %LOCALAPPDATA%\Genio\voz (fora do projeto, para não pesar no build): Python separado + modelos do Hugging Face.
# Pode rodar de novo: pula o que já está pronto e continua download interrompido. -Check só mostra o que falta.
param([switch]$Check)
$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$root = Split-Path -Parent $PSScriptRoot
$dir = Join-Path $env:LOCALAPPDATA "Genio\voz"
$models = Join-Path $dir "models"
$py = Join-Path $dir "venv\Scripts\python.exe"
$hf = "https://huggingface.co"

# o tamanho de cada arquivo vem do próprio Hugging Face (download pela metade não conta)
$repos = @(
  @{ dir = "Qwen3-TTS-12Hz-1.7B-Base"; repo = "Qwen/Qwen3-TTS-12Hz-1.7B-Base"; label = "narrador (4,3 GB)" },
  @{ dir = "faster-whisper-large-v3-turbo"; repo = "dropbox-dash/faster-whisper-large-v3-turbo"; label = "ouvinte que confere a fala (1,6 GB)" }
)

function Stop-With([string]$m) { Write-Host "`n$m" -ForegroundColor Yellow; exit 1 }

Write-Host "Vozes do Estúdio do Gênio`n" -ForegroundColor Magenta

# 1) placa de vídeo
$gpu = $null
if (Get-Command nvidia-smi -ErrorAction SilentlyContinue) { $gpu = (nvidia-smi --query-gpu=name,memory.total --format=csv,noheader,nounits | Select-Object -First 1) }
if (-not $gpu) { Stop-With "Não achei uma placa NVIDIA. As vozes do Estúdio precisam dela; o Gênio segue com as outras vozes." }
$name, $mem = $gpu -split ",\s*"
if ([int]$mem -lt 7600) { Stop-With "A placa $name tem $mem MB de memória; são precisos 8 GB. O Gênio segue com as outras vozes." }
Write-Host "Placa: $name ($mem MB)"

# 2) espaço
$free = [Math]::Round((Get-Item $env:LOCALAPPDATA).PSDrive.Free / 1GB)
$hasEnv = Test-Path $py
if (-not $hasEnv -and $free -lt 16) { Stop-With "Faltam uns 16 GB livres no disco (há $free GB)." }

# 3) Python separado
function Test-Env {
  if (-not (Test-Path $py)) { return $false }
  $ErrorActionPreference = "Continue"
  $o = & $py -c "import torch, faster_whisper, importlib.metadata as m; m.version('qwen-tts'); print('cuda' if torch.cuda.is_available() else 'cpu')" 2>$null
  return ("$o".Trim() -eq "cuda")
}
$envOk = Test-Env
Write-Host ("Python das vozes: " + $(if ($envOk) { "pronto" } else { "falta instalar" }))

function Get-RepoFiles($r) {
  $list = Invoke-RestMethod -UseBasicParsing "$hf/api/models/$($r.repo)/tree/main?recursive=true"
  return $list | Where-Object { $_.type -eq "file" -and $_.path -notmatch "^\.|README|\.md$|\.png$" }
}
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$missing = @()
foreach ($r in $repos) {
  $n = 0
  foreach ($f in (Get-RepoFiles $r)) {
    $dest = Join-Path (Join-Path $models $r.dir) ($f.path -replace "/", "\")
    if (-not (Test-Path $dest) -or (Get-Item $dest).Length -ne $f.size) { $missing += @{ url = "$hf/$($r.repo)/resolve/main/$($f.path)"; dest = $dest; size = $f.size }; $n++ }
  }
  Write-Host ("Modelo " + $r.label + ": " + $(if ($n) { "$n arquivo(s) para baixar" } else { "pronto" }))
}
if ($Check) { if ($envOk -and -not $missing.Count) { exit 0 } else { exit 2 } }

New-Item -ItemType Directory -Force $models | Out-Null
if (-not $envOk) {
  Write-Host "`nInstalando o Python das vozes (uns 6 GB; pode levar de 10 a 30 minutos)…"
  if (-not (Test-Path $py)) { & python -m venv (Join-Path $dir "venv"); if ($LASTEXITCODE) { Stop-With "Não consegui criar o Python das vozes. Rode o Instalar-Genio.bat antes." } }
  & $py -m pip install --disable-pip-version-check torch==2.14.1 torchaudio==2.11.0 --index-url https://download.pytorch.org/whl/cu126
  if ($LASTEXITCODE) { Stop-With "Falhou ao instalar o PyTorch. Confira a internet e rode de novo." }
  & $py -m pip install --disable-pip-version-check qwen-tts==0.1.1 transformers==4.57.3 faster-whisper==1.2.1
  if ($LASTEXITCODE) { Stop-With "Falhou ao instalar as bibliotecas de voz. Rode de novo." }
  if (-not (Test-Env)) { Stop-With "Instalou, mas a placa de vídeo não respondeu. Atualize o driver da NVIDIA e rode de novo." }
}
foreach ($m in $missing) {
  New-Item -ItemType Directory -Force (Split-Path -Parent $m.dest) | Out-Null
  Write-Host "`nBaixando $(Split-Path -Leaf $m.dest) ($([Math]::Round($m.size / 1MB)) MB)…"
  & curl.exe -L --fail --retry 10 --retry-delay 3 -C - -o "$($m.dest).part" $m.url
  if ($LASTEXITCODE -or (Get-Item "$($m.dest).part").Length -ne $m.size) { Stop-With "O download parou no meio. Rode de novo: ele continua de onde parou." }
  Move-Item -Force "$($m.dest).part" $m.dest
}
Write-Host "`nPronto! As vozes do Estúdio já aparecem no molde, na parte Voz." -ForegroundColor Green
