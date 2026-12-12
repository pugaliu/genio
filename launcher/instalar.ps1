# Instalador do Gênio (primeira vez): uma janela que baixa e instala tudo o que o app precisa.
#  - Programas (pelo winget do Windows, só se faltarem): Node.js LTS, Python 3.12, FFmpeg, Google Chrome
#  - Bibliotecas do app (npm install) + navegador interno do Remotion (para montar os vídeos)
#  - Voz: edge-tts (obrigatória) e, opcional, as vozes locais Kokoro/Piper com os modelos (~460 MB)
#  - Compila o app e cria os atalhos "Gênio" na Área de Trabalho e no Menu Iniciar
# A IA (Claude ou ChatGPT) é conectada depois, na tela de boas-vindas do app.
# Uso: o Genio.ps1 chama sozinho quando falta algo; ou dê dois cliques em Instalar-Genio.bat.
# Teste: -Auto clica em Instalar e fecha no fim; -NoVoices não baixa as vozes locais; -NoShortcuts não cria atalhos.
param([switch]$Auto, [switch]$NoVoices, [switch]$NoShortcuts)

$ErrorActionPreference = "Continue"
$root = Split-Path -Parent $PSScriptRoot
$dataDir = Join-Path $root "data"
$logDir = Join-Path $dataDir "logs\instalacao"
New-Item -ItemType Directory -Force $logDir | Out-Null
$mainLog = Join-Path $logDir "instalacao.log"
$doneFile = Join-Path $dataDir "instalado.txt"

Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
[System.Windows.Forms.Application]::EnableVisualStyles()

function Update-Path {
  $m = [Environment]::GetEnvironmentVariable("Path", "Machine")
  $u = [Environment]::GetEnvironmentVariable("Path", "User")
  $env:Path = "$m;$u;$env:Path"
  foreach ($d in @("$env:ProgramFiles\nodejs", "$env:APPDATA\npm", "$env:LOCALAPPDATA\Microsoft\WinGet\Links")) {
    if ((Test-Path $d) -and ($env:Path -notlike "*$d*")) { $env:Path = "$d;$env:Path" }
  }
}

# ───────────────────────── janela ─────────────────────────
$bg = [System.Drawing.Color]::FromArgb(19, 18, 28)
$fg = [System.Drawing.Color]::FromArgb(236, 235, 243)
$muted = [System.Drawing.Color]::FromArgb(155, 152, 173)
$accent = [System.Drawing.Color]::FromArgb(139, 92, 246)
$okColor = [System.Drawing.Color]::FromArgb(52, 211, 153)
$badColor = [System.Drawing.Color]::FromArgb(248, 113, 113)

$form = New-Object System.Windows.Forms.Form
$form.Text = "Instalando o Gênio"
$form.Size = New-Object System.Drawing.Size(720, 640)
$form.StartPosition = "CenterScreen"
$form.FormBorderStyle = "FixedDialog"
$form.MaximizeBox = $false
$form.BackColor = $bg
$form.ForeColor = $fg
$form.Font = New-Object System.Drawing.Font("Segoe UI", 10)
$ico = Join-Path $PSScriptRoot "genio.ico"
if ((Test-Path $ico) -and (Get-Item $ico).Length -gt 0) { try { $form.Icon = New-Object System.Drawing.Icon($ico) } catch {} }

$title = New-Object System.Windows.Forms.Label
$title.Text = "🧞  Instalando o Gênio"
$title.Font = New-Object System.Drawing.Font("Segoe UI Semibold", 16)
$title.Location = New-Object System.Drawing.Point(24, 18)
$title.AutoSize = $true
$form.Controls.Add($title)

$subtitle = New-Object System.Windows.Forms.Label
$subtitle.Text = "Vou baixar e instalar tudo o que o app precisa. Leva de 10 a 30 minutos, conforme a internet.`nSe o Windows perguntar se pode instalar (janela azul de permissão), clique em Sim."
$subtitle.ForeColor = $muted
$subtitle.Location = New-Object System.Drawing.Point(26, 56)
$subtitle.Size = New-Object System.Drawing.Size(660, 44)
$form.Controls.Add($subtitle)

$steps = @(
  @{ id = "winget"; label = "Instalador de programas do Windows (winget)" },
  @{ id = "node"; label = "Node.js (roda o app)" },
  @{ id = "python"; label = "Python (vozes)" },
  @{ id = "ffmpeg"; label = "FFmpeg (áudio e vídeo)" },
  @{ id = "chrome"; label = "Google Chrome (upload e painel)" },
  @{ id = "npm"; label = "Bibliotecas do app (npm install)" },
  @{ id = "remotion"; label = "Navegador interno de renderização (Remotion)" },
  @{ id = "edgetts"; label = "Voz edge-tts" },
  @{ id = "localvoices"; label = "Vozes locais Kokoro e Piper (opcional, ~460 MB)" },
  @{ id = "build"; label = "Preparar o app (compilar)" },
  @{ id = "shortcuts"; label = "Atalhos 'Gênio' na Área de Trabalho e no Menu Iniciar" }
)
$labels = @{}
$y = 108
foreach ($s in $steps) {
  $l = New-Object System.Windows.Forms.Label
  $l.Text = "○   " + $s.label
  $l.ForeColor = $muted
  $l.Location = New-Object System.Drawing.Point(30, $y)
  $l.Size = New-Object System.Drawing.Size(650, 22)
  $form.Controls.Add($l)
  $labels[$s.id] = $l
  $y += 24
}

$voicesBox = New-Object System.Windows.Forms.CheckBox
$voicesBox.Text = "Baixar as vozes locais (funcionam sem internet; sem elas o Gênio usa as vozes edge-tts)"
$voicesBox.Checked = -not $NoVoices
$voicesBox.ForeColor = $muted
$voicesBox.Location = New-Object System.Drawing.Point(30, ($y + 4))
$voicesBox.Size = New-Object System.Drawing.Size(660, 24)
$form.Controls.Add($voicesBox)
$y += 34

$bar = New-Object System.Windows.Forms.ProgressBar
$bar.Location = New-Object System.Drawing.Point(30, $y)
$bar.Size = New-Object System.Drawing.Size(645, 14)
$bar.Maximum = $steps.Count
$form.Controls.Add($bar)
$y += 22

$logBox = New-Object System.Windows.Forms.TextBox
$logBox.Multiline = $true
$logBox.ReadOnly = $true
$logBox.ScrollBars = "Vertical"
$logBox.BackColor = [System.Drawing.Color]::FromArgb(11, 10, 18)
$logBox.ForeColor = $muted
$logBox.BorderStyle = "FixedSingle"
$logBox.Font = New-Object System.Drawing.Font("Consolas", 8.5)
$logBox.Location = New-Object System.Drawing.Point(30, $y)
$logBox.Size = New-Object System.Drawing.Size(645, (540 - $y))
$form.Controls.Add($logBox)

$button = New-Object System.Windows.Forms.Button
$button.Text = "Instalar"
$button.BackColor = $accent
$button.ForeColor = [System.Drawing.Color]::White
$button.FlatStyle = "Flat"
$button.FlatAppearance.BorderSize = 0
$button.Font = New-Object System.Drawing.Font("Segoe UI Semibold", 10)
$button.Location = New-Object System.Drawing.Point(535, 553)
$button.Size = New-Object System.Drawing.Size(140, 36)
$form.Controls.Add($button)

$status = New-Object System.Windows.Forms.Label
$status.ForeColor = $muted
$status.Location = New-Object System.Drawing.Point(30, 560)
$status.Size = New-Object System.Drawing.Size(495, 40)
$status.Text = "Clique em Instalar para começar."
$form.Controls.Add($status)

$script:result = "cancel"
$script:running = $false

function Write-Log([string]$m) {
  Add-Content -Path $mainLog -Value "[$(Get-Date -Format 'HH:mm:ss')] $m" -Encoding utf8
  $logBox.AppendText($m + "`r`n")
  [System.Windows.Forms.Application]::DoEvents()
}

function Set-Step([string]$id, [string]$state, [string]$extra = "") {
  $s = $steps | Where-Object { $_.id -eq $id }
  $l = $labels[$id]
  switch ($state) {
    "run" { $l.Text = "►   " + $s.label + "  …"; $l.ForeColor = $fg }
    "ok" { $l.Text = "✔   " + $s.label + $(if ($extra) { "  — $extra" } else { "" }); $l.ForeColor = $okColor; $bar.Value = [Math]::Min($bar.Maximum, $bar.Value + 1) }
    "skip" { $l.Text = "–   " + $s.label + $(if ($extra) { "  — $extra" } else { "" }); $l.ForeColor = $muted; $bar.Value = [Math]::Min($bar.Maximum, $bar.Value + 1) }
    "bad" { $l.Text = "✖   " + $s.label + $(if ($extra) { "  — $extra" } else { "" }); $l.ForeColor = $badColor }
  }
  [System.Windows.Forms.Application]::DoEvents()
}

# Roda um comando escondido, mostrando a saída na janela sem travar. Devolve o código de saída.
function Invoke-Logged([string]$name, [string]$commandLine) {
  $out = Join-Path $logDir "$name.log"
  Remove-Item $out -ErrorAction SilentlyContinue
  Write-Log "> $commandLine"
  $p = Start-Process -FilePath "cmd.exe" -ArgumentList "/d /s /c `"$commandLine > `"$out`" 2>&1`"" -WorkingDirectory $root -WindowStyle Hidden -PassThru
  $null = $p.Handle
  $pos = 0
  while (-not $p.HasExited) {
    Start-Sleep -Milliseconds 250
    $pos = Show-NewOutput $out $pos
  }
  $p.WaitForExit()
  $null = Show-NewOutput $out $pos
  return $p.ExitCode
}

function Show-NewOutput([string]$file, [int]$pos) {
  if (Test-Path $file) {
    try {
      $fs = [System.IO.File]::Open($file, "Open", "Read", "ReadWrite")
      if ($fs.Length -gt $pos) {
        $fs.Seek($pos, "Begin") | Out-Null
        $buf = New-Object byte[] ($fs.Length - $pos)
        $n = $fs.Read($buf, 0, $buf.Length)
        $pos += $n
        $text = [System.Text.Encoding]::UTF8.GetString($buf, 0, $n)
        foreach ($line in ($text -split "`r?`n")) {
          $t = (($line -replace "\x1b\[[0-9;?]*[A-Za-z]", "") -replace "[\x00-\x08]", "").Trim()
          if ($t -and $t -notmatch "^[\\\|/\-\s]+$") { $logBox.AppendText($t + "`r`n") }
        }
      }
      $fs.Close()
    } catch {}
  }
  [System.Windows.Forms.Application]::DoEvents()
  return $pos
}

function Get-Version([string]$cmd, [string]$regex) {
  try {
    $o = (& cmd.exe /d /c "$cmd 2>&1") | Out-String
    $m = [regex]::Match($o, $regex)
    if ($m.Success) { return $m.Groups[1].Value }
  } catch {}
  return $null
}

function Install-WithWinget([string]$id, [string]$wingetId) {
  $code = Invoke-Logged "winget-$id" "winget install --id $wingetId -e --silent --accept-source-agreements --accept-package-agreements"
  Update-Path
  return $code
}

function Get-File([string]$url, [string]$dest) {
  if ((Test-Path $dest) -and (Get-Item $dest).Length -gt 1000) { return $true }
  New-Item -ItemType Directory -Force (Split-Path -Parent $dest) | Out-Null
  Write-Log "baixando $(Split-Path -Leaf $dest)…"
  $tmp = "$dest.part"
  try {
    $job = Start-BitsTransfer -Source $url -Destination $tmp -Asynchronous -DisplayName "Genio"
    while ($job.JobState -in @("Connecting", "Transferring", "Queued", "TransientError")) {
      if ($job.BytesTotal -gt 0) { $status.Text = "Baixando $(Split-Path -Leaf $dest): $([Math]::Round($job.BytesTransferred / 1MB)) de $([Math]::Round($job.BytesTotal / 1MB)) MB" }
      Start-Sleep -Milliseconds 400
      [System.Windows.Forms.Application]::DoEvents()
    }
    if ($job.JobState -eq "Transferred") { Complete-BitsTransfer $job; Move-Item -Force $tmp $dest; return $true }
    Write-Log "falhou ($($job.JobState)); tentando de outro jeito…"
    Remove-BitsTransfer $job -ErrorAction SilentlyContinue
  } catch { Write-Log "BITS indisponível; tentando de outro jeito…" }
  try {
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
    $ProgressPreference = "SilentlyContinue"
    Invoke-WebRequest -UseBasicParsing -Uri $url -OutFile $tmp
    Move-Item -Force $tmp $dest
    return $true
  } catch {
    Write-Log "não consegui baixar: $($_.Exception.Message)"
    Remove-Item $tmp -ErrorAction SilentlyContinue
    return $false
  }
}

# ───────────────────────── passos ─────────────────────────
function Start-Install {
  $script:running = $true
  $button.Enabled = $false
  $voicesBox.Enabled = $false
  $bar.Value = 0
  Update-Path
  $failed = @()

  # 1) winget
  Set-Step "winget" "run"
  if (Get-Command winget -ErrorAction SilentlyContinue) { Set-Step "winget" "ok" }
  else {
    Set-Step "winget" "bad" "não encontrado"
    Write-Log "O winget vem com o 'Instalador de Aplicativo' da Microsoft Store. Vou abrir a página dele: instale/atualize e rode este instalador de novo."
    Start-Process "ms-windows-store://pdp/?productid=9NBLGGH4NNS1"
    $status.Text = "Instale o 'Instalador de Aplicativo' na Microsoft Store e abra este instalador de novo."
    $script:running = $false
    $button.Text = "Fechar"; $button.Enabled = $true
    return
  }

  # 2) Node.js (20 ou mais novo)
  Set-Step "node" "run"
  $v = Get-Version "node --version" "v(\d+\.\d+\.\d+)"
  if (-not $v -or [int]($v.Split(".")[0]) -lt 20) {
    Install-WithWinget "node" "OpenJS.NodeJS.LTS" | Out-Null
    $v = Get-Version "node --version" "v(\d+\.\d+\.\d+)"
  }
  if ($v) { Set-Step "node" "ok" "v$v" } else { Set-Step "node" "bad" "não instalou"; $failed += "Node.js" }

  # 3) Python 3.10+ (o "python" da Microsoft Store não serve: é só um atalho)
  Set-Step "python" "run"
  $py = Get-Version "python --version" "Python (3\.\d+\.\d+)"
  if (-not $py -or [int]($py.Split(".")[1]) -lt 10) {
    Install-WithWinget "python" "Python.Python.3.12" | Out-Null
    $py = Get-Version "python --version" "Python (3\.\d+\.\d+)"
  }
  if ($py) { Set-Step "python" "ok" $py } else { Set-Step "python" "bad" "não instalou (se abrir a Microsoft Store, desative o atalho em Configurações → Aplicativos → Aliases de execução)"; $failed += "Python" }

  # 4) FFmpeg
  Set-Step "ffmpeg" "run"
  $ff = Get-Version "ffmpeg -version" "ffmpeg version (\S+)"
  if (-not $ff) { Install-WithWinget "ffmpeg" "Gyan.FFmpeg" | Out-Null; $ff = Get-Version "ffmpeg -version" "ffmpeg version (\S+)" }
  if ($ff) { Set-Step "ffmpeg" "ok" $ff } else { Set-Step "ffmpeg" "bad" "não instalou"; $failed += "FFmpeg" }

  # 5) Google Chrome
  Set-Step "chrome" "run"
  $chromePaths = @("$env:ProgramFiles\Google\Chrome\Application\chrome.exe", "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe", "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe")
  if (-not ($chromePaths | Where-Object { Test-Path $_ })) { Install-WithWinget "chrome" "Google.Chrome" | Out-Null }
  if ($chromePaths | Where-Object { Test-Path $_ }) { Set-Step "chrome" "ok" } else { Set-Step "chrome" "bad" "instale em google.com/chrome"; $failed += "Google Chrome" }

  # 6) npm install
  Set-Step "npm" "run"
  if ($v) {
    $status.Text = "Baixando as bibliotecas do app (a parte mais demorada)…"
    $code = Invoke-Logged "npm-install" "npm.cmd install --no-audit --no-fund --loglevel=error"
    if ($code -eq 0) { Set-Step "npm" "ok" } else { Set-Step "npm" "bad" "erro (veja o log)"; $failed += "bibliotecas" }
  } else { Set-Step "npm" "bad" "precisa do Node.js"; $failed += "bibliotecas" }

  # 7) navegador do Remotion (monta os vídeos)
  Set-Step "remotion" "run"
  if (Test-Path (Join-Path $root "node_modules\@remotion\cli")) {
    $code = Invoke-Logged "remotion-browser" "npx.cmd remotion browser ensure"
    if ($code -eq 0) { Set-Step "remotion" "ok" } else { Set-Step "remotion" "skip" "baixa sozinho no primeiro vídeo" }
  } else { Set-Step "remotion" "skip" "precisa das bibliotecas" }

  # 8) edge-tts
  Set-Step "edgetts" "run"
  if ($py) {
    $code = Invoke-Logged "pip-edge-tts" "python -m pip install --upgrade --disable-pip-version-check edge-tts"
    Update-Path
    if ($code -eq 0) { Set-Step "edgetts" "ok" } else { Set-Step "edgetts" "bad" "erro (veja o log)"; $failed += "edge-tts" }
  } else { Set-Step "edgetts" "bad" "precisa do Python"; $failed += "edge-tts" }

  # 9) vozes locais (opcional)
  Set-Step "localvoices" "run"
  if (-not $voicesBox.Checked) { Set-Step "localvoices" "skip" "você escolheu não baixar" }
  elseif (-not $py) { Set-Step "localvoices" "skip" "precisa do Python" }
  else {
    $code = Invoke-Logged "pip-local-voices" "python -m pip install --upgrade --disable-pip-version-check kokoro-onnx soundfile piper-tts"
    $models = Join-Path $dataDir "models"
    $files = @(
      @{ url = "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.onnx"; dest = "kokoro\kokoro-v1.0.onnx" },
      @{ url = "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin"; dest = "kokoro\voices-v1.0.bin" },
      @{ url = "https://huggingface.co/rhasspy/piper-voices/resolve/v1.0.0/pt/pt_BR/faber/medium/pt_BR-faber-medium.onnx"; dest = "piper\pt_BR-faber-medium.onnx" },
      @{ url = "https://huggingface.co/rhasspy/piper-voices/resolve/v1.0.0/pt/pt_BR/faber/medium/pt_BR-faber-medium.onnx.json"; dest = "piper\pt_BR-faber-medium.onnx.json" },
      @{ url = "https://huggingface.co/rhasspy/piper-voices/resolve/v1.0.0/pt/pt_BR/cadu/medium/pt_BR-cadu-medium.onnx"; dest = "piper\pt_BR-cadu-medium.onnx" },
      @{ url = "https://huggingface.co/rhasspy/piper-voices/resolve/v1.0.0/pt/pt_BR/cadu/medium/pt_BR-cadu-medium.onnx.json"; dest = "piper\pt_BR-cadu-medium.onnx.json" }
    )
    $okFiles = 0
    foreach ($f in $files) { if (Get-File $f.url (Join-Path $models $f.dest)) { $okFiles++ } }
    if ($code -eq 0 -and $okFiles -eq $files.Count) { Set-Step "localvoices" "ok" }
    else { Set-Step "localvoices" "skip" "parte falhou — as vozes edge-tts funcionam igual" }
  }

  # 10) compilar (o Genio.ps1 recompila sozinho quando o código muda)
  Set-Step "build" "run"
  if ($failed -notcontains "bibliotecas" -and $v) {
    $status.Text = "Preparando o app (1–3 min)…"
    $code = Invoke-Logged "build" "npm.cmd run build"
    if ($code -eq 0) {
      $head = ""
      try { $head = (git -C $root rev-parse HEAD 2>$null) } catch {}
      $dirty = ""
      try { $dirty = (git -C $root status --porcelain -- app lib remotion worker components 2>$null | Out-String).Trim() } catch {}
      Set-Content -Path (Join-Path $root ".next\genio-build.txt") -Value "$head|$($dirty.GetHashCode())"
      Set-Step "build" "ok"
    } else { Set-Step "build" "bad" "erro (veja o log)"; $failed += "compilar" }
  } else { Set-Step "build" "skip" "faltam passos anteriores" }

  # 11) atalhos
  Set-Step "shortcuts" "run"
  if ($NoShortcuts) { Set-Step "shortcuts" "skip" "teste" }
  else { try {
    & powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot "instalar-atalhos.ps1") | ForEach-Object { Write-Log $_ }
    Set-Step "shortcuts" "ok"
  } catch { Set-Step "shortcuts" "skip" "não consegui criar" } }

  $script:running = $false
  $button.Enabled = $true
  if ($failed.Count -eq 0) {
    Set-Content -Path $doneFile -Value "instalado em $(Get-Date -Format 'dd/MM/yyyy HH:mm')" -Encoding utf8
    $status.Text = "Pronto! Clique em Abrir o Gênio. Na primeira tela você conecta a sua IA (Claude ou ChatGPT)."
    $status.ForeColor = $okColor
    $button.Text = "Abrir o Gênio"
    $script:result = "ok"
  } else {
    $status.Text = "Faltou: $($failed -join ', '). Veja o log acima (também em data\logs\instalacao) e clique em Tentar de novo."
    $status.ForeColor = $badColor
    $button.Text = "Tentar de novo"
    $script:result = "failed"
  }
}

$button.Add_Click({
    if ($script:running) { return }
    if ($button.Text -eq "Abrir o Gênio") { $script:result = "ok"; $form.Close(); return }
    if ($button.Text -eq "Fechar") { $form.Close(); return }
    Start-Install
  })
$form.Add_FormClosing({ param($s, $e) if ($script:running) { $e.Cancel = $true } })
if ($Auto) { $form.Add_Shown({ $button.PerformClick(); $form.Close() }) }

Write-Log "Pasta do Gênio: $root"
[void]$form.ShowDialog()
if ($script:result -eq "ok") { exit 0 } else { exit 1 }
