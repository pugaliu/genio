# Comece aqui — preparando seu PC para construir o Gênio

Você só faz isto uma vez. Depois o Claude Code faz o resto.

## 1. Instale os programas (Windows)

Abra o **PowerShell** (tecla Windows → digite "PowerShell") e cole uma linha por vez:

```powershell
winget install Microsoft.VisualStudioCode
winget install Git.Git
winget install OpenJS.NodeJS.LTS
winget install Python.Python.3.12
winget install Gyan.FFmpeg
```

Feche e abra o PowerShell de novo, e instale a voz grátis:

```powershell
pip install edge-tts
```

## 2. Instale o Claude Code no VS Code

1. Abra o VS Code → ícone de **Extensões** (ou `Ctrl+Shift+X`).
2. Procure **Claude Code** (da Anthropic) e instale.
3. Clique no ícone do Claude que aparece e faça login com a **sua conta Claude Pro**.

O Gênio também vai usar o Claude Code por linha de comando. Instale com:

```powershell
npm install -g @anthropic-ai/claude-code
claude
```

Na primeira vez, faça o login com a conta Pro e depois feche com `/exit`.

## 3. Abra a pasta do Gênio

No VS Code: **File → Open Folder** → escolha `Documentos\genio` (esta pasta).
Abra o painel do Claude Code e cole o prompt da **Fase 1** que está em `docs/PLANO.md`.

## Bom saber

- **Limite do Pro:** construir o app e produzir vídeos gastam o mesmo limite da sua assinatura (ele renova a cada poucas horas). Construir o Gênio inteiro deve levar algumas sessões, em dias diferentes. Na produção, conte com **alguns vídeos longos por dia**, não dezenas.
- **Postagem:** o Gênio abre o **seu Google Chrome** (um perfil separado para cada canal) e agenda o vídeo no YouTube Studio. Você faz o login de cada canal uma vez, à mão; ele nunca guarda senha.
- **Risco:** automatizar cliques no YouTube Studio vai contra os termos do YouTube e pode quebrar quando o YouTube muda a tela. Por isso o Gênio começa no modo "Revisar antes de agendar" (você dá o último clique) e para sozinho em qualquer erro.
- Se algo der erro, copie a mensagem e cole para o Claude Code. Ele corrige.
