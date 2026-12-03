# noite.ps1 - roda as fases do Genio sozinho durante a noite
$ErrorActionPreference = "Continue"
Set-Location $PSScriptRoot
New-Item -ItemType Directory -Force -Path "logs-noite" | Out-Null
if (-not (Test-Path "docs\PROGRESSO.md")) { "# Progresso" | Out-File "docs\PROGRESSO.md" -Encoding utf8 }

$fases = @(2, 4, 5, 6, 9)
$maxTentativas = 12   # 12 x 30 min = ate 6 horas esperando o limite do Pro

:fases foreach ($f in $fases) {
  $pronta = $false
  for ($t = 1; $t -le $maxTentativas; $t++) {
    if (Select-String -Path "docs\PROGRESSO.md" -Pattern "FASE $f CONCLUIDA" -Quiet) { $pronta = $true; break }
    $log = "logs-noite\fase$f.txt"
    "`n===== Fase $f - tentativa $t - $(Get-Date) =====" | Out-File $log -Append -Encoding utf8
    $prompt = @"
Leia CLAUDE.md, docs/PLANO.md e docs/PROGRESSO.md. Execute a Fase $f do plano por completo, sozinho: o dono esta dormindo e nao pode responder.
Regras:
- Se a fase ja foi comecada antes, continue de onde parou (veja git log e docs/PROGRESSO.md). Se ja estiver pronta, apenas confira.
- Nao pergunte nada. Se algo exigir acao do dono (login, chave de API, conta Google), pule essa parte, deixe o codigo pronto e anote em docs/PENDENTE.md.
- Trabalhe somente dentro desta pasta do projeto. Nao apague nada fora dela.
- Teste de verdade. Faca git commit ao final de cada parte que funcionar.
- No final, escreva no fim de docs/PROGRESSO.md a linha: FASE $f CONCLUIDA, seguida de um resumo curto do que foi feito e do que ficou pendente.
"@
    claude -p $prompt --dangerously-skip-permissions 2>&1 | Out-File $log -Append -Encoding utf8
    if (Select-String -Path "docs\PROGRESSO.md" -Pattern "FASE $f CONCLUIDA" -Quiet) { $pronta = $true; break }
    "Fase $f nao terminou (limite do Pro ou erro). Esperando 30 min..." | Out-File $log -Append -Encoding utf8
    Start-Sleep -Seconds 1800
  }
  if (-not $pronta) {
    "Fase $f nao terminou depois de $maxTentativas tentativas. Parei aqui." | Out-File "logs-noite\resumo.txt" -Append -Encoding utf8
    break fases
  }
}
"Fim: $(Get-Date)" | Out-File "logs-noite\resumo.txt" -Append -Encoding utf8