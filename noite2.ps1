# noite2.ps1 - fases da v2 do Genio durante a noite, sem videos de teste
$ErrorActionPreference = "Continue"
Set-Location $PSScriptRoot

# impede o Windows de suspender enquanto o script roda (solta sozinho quando a janela fecha)
Add-Type -Namespace Genio -Name Power -MemberDefinition '[DllImport("kernel32.dll")] public static extern uint SetThreadExecutionState(uint esFlags);'
[Genio.Power]::SetThreadExecutionState([uint32]2147483649) | Out-Null
New-Item -ItemType Directory -Force -Path "logs-noite" | Out-Null
if (-not (Test-Path "docs\PROGRESSO.md")) { "# Progresso" | Out-File "docs\PROGRESSO.md" -Encoding utf8 }
if (-not (Test-Path "docs\PENDENTE.md")) { "# Pendente" | Out-File "docs\PENDENTE.md" -Encoding utf8 }

# ordem escolhida pelo dono (03/12/2026)
$fases = @(25, 28, 15, 13, 17, 26, 21, 18, 16)
$maxTentativas = 12   # 12 x 30 min = ate 6 horas esperando o limite do Pro

foreach ($f in $fases) {
  $pronta = $false
  for ($t = 1; $t -le $maxTentativas; $t++) {
    if (Select-String -Path "docs\PROGRESSO.md" -Pattern "FASE V2-$f CONCLUIDA" -Quiet) { $pronta = $true; break }
    $log = "logs-noite\v2-fase$f.txt"
    "`n===== Fase $f - tentativa $t - $(Get-Date) =====" | Out-File $log -Append -Encoding utf8
    $prompt = @"
Leia CLAUDE.md, docs/PLANO-V2.md, docs/PROGRESSO.md e docs/PENDENTE.md. Execute a Fase $f do docs/PLANO-V2.md por completo, sozinho: o dono esta dormindo e nao pode responder.
Regras:
- O PLANO-V2 diz o que JA EXISTE em cada fase. Leia o codigo citado antes e NAO refaca o que ja funciona; implemente so o que falta.
- NAO produza nenhum video de teste e NAO rode o pipeline completo de producao. Para testar use testes automatizados, typecheck, lint, build e no maximo imagens estaticas (renderStill). Gaste o minimo possivel do limite do Claude.
- Se a fase ja foi comecada antes, continue de onde parou (veja git log e docs/PROGRESSO.md). Se ja estiver pronta, apenas confira.
- Nao pergunte nada. Tudo que nao der para fazer agora (precisa do dono, de login, de conta, de chave, de um video de teste real, de baixar algo pesado, ou faltou limite) deve ser anotado em docs/PENDENTE.md, numa secao "V2 - Fase $f", explicando em portugues simples o que falta e como o dono resolve.
- Trabalhe somente dentro desta pasta do projeto. Nao apague nada fora dela.
- Faca git commit ao final de cada parte que funcionar. Atualize o CLAUDE.md quando mudar a arquitetura.
- No final, escreva no fim de docs/PROGRESSO.md a linha: FASE V2-$f CONCLUIDA, seguida de um resumo curto do que foi feito e do que ficou pendente.
"@
    claude -p $prompt --dangerously-skip-permissions 2>&1 | Out-File $log -Append -Encoding utf8
    if (Select-String -Path "docs\PROGRESSO.md" -Pattern "FASE V2-$f CONCLUIDA" -Quiet) { $pronta = $true; break }
    "Fase $f nao terminou (limite do Pro ou erro). Esperando 30 min..." | Out-File $log -Append -Encoding utf8
    Start-Sleep -Seconds 1800
  }
  if (-not $pronta) {
    "Fase $f nao terminou depois de $maxTentativas tentativas. Pulei para a proxima." | Out-File "logs-noite\resumo-v2.txt" -Append -Encoding utf8
    "`n## V2 - Fase $f`n- Nao terminou durante a noite (limite do Pro ou erro). Ver logs-noite\v2-fase$f.txt e rodar de novo." | Out-File "docs\PENDENTE.md" -Append -Encoding utf8
  }
}
"Fim: $(Get-Date)" | Out-File "logs-noite\resumo-v2.txt" -Append -Encoding utf8
