# Gênio — automação pessoal de canais no YouTube

App **pessoal** (um único usuário, rodando só no PC dele) que leva um vídeo da ideia até o YouTube:
caçar ideias outliers → aplicar um molde de canal → produzir (roteiro, voz, visual, edição, thumbnail, metadados) → enviar/agendar → acompanhar num painel.
Inspirado no "Genie" (genieytb.com), mas construído do zero.

## Restrições do dono (não mudar sem perguntar)

- **Sistema:** Windows 11 x64. Tudo precisa funcionar no Windows (caminhos com `path.join`, nada de comandos só-Linux, scripts `npm` que rodem no PowerShell).
- **Orçamento:** só a assinatura **Claude Pro**. Nenhum serviço pago. Nada de chave da API da Anthropic.
- **Motor de IA:** o próprio **Claude Code em modo headless** (`claude -p`), que usa a assinatura Pro do dono. Não usar Hermes nem outro agente de terceiros com login da assinatura.
- **Formato inicial:** vídeos **longos** (8–60 min), 16:9, 1080p. Shorts ficam para depois.
- **Interface em português (pt-BR).** Código e nomes de variáveis em inglês.

## Stack

| Parte | Escolha |
|---|---|
| App + UI | Next.js (App Router) + TypeScript + Tailwind, rodando em `localhost:3000` |
| Banco | SQLite (`better-sqlite3`) em `data/genio.db` |
| Fila/worker | Processo Node separado (`npm run worker`) que lê jobs do SQLite; um job por vez; retomável |
| Roteiro, molde automático, títulos | `claude -p` (headless), modelo `sonnet` por padrão para economizar o limite do Pro |
| Voz | `edge-tts` (Python, grátis, vozes neurais da Microsoft, devolve tempos de palavra → legendas). Fallback local: Piper (tem voz pt-BR) |
| Imagens/clipes | Grátis: Wikimedia Commons API e Openverse API (sem chave), Pexels e Pixabay (chave grátis, opcional). Sem geração de imagem paga |
| Edição/render | Remotion (React → MP4) + FFmpeg. Cenas feitas em código (estilos) |
| Música | Pasta `assets/music/` com faixas que o dono baixa da Biblioteca de Áudio do YouTube |
| Ideias | YouTube Data API v3 só com **chave de API** (leitura pública, sem OAuth, grátis) |
| Upload, agendamento, painel | **Navegador do dono** controlado por Playwright: Google Chrome real, um perfil por canal, no YouTube Studio. **Não usar a API do YouTube para upload** |

## Como chamar o Claude (motor)

- Função única `runClaude({ prompt, schema, allowWeb, model })` em `lib/claude.ts`.
- Usa `child_process.spawn("claude", ["-p", prompt, "--output-format", "json", "--model", model, ...])`.
  Rode `claude --help` antes de implementar e use os flags que existirem na versão instalada (ex.: saída estruturada, `--allowedTools "WebSearch,WebFetch"` quando `allowWeb`).
- A resposta deve ser JSON validado com `zod`. Se vier inválido: 1 nova tentativa pedindo correção; depois marca o job como erro.
- **Limite do Pro:** se a saída indicar limite de uso atingido, o worker **pausa a fila**, grava o horário e tenta de novo mais tarde (a cada 30 min). Nunca entra em loop gastando o limite.
- Registrar em `data/logs/claude/` cada chamada (prompt, duração, sucesso) para o dono ver o consumo.

## Telas (abas)

1. **Ideias** — campo em linguagem natural ("cace 15 ideias do nicho pinturas, em inglês, últimos 30 dias"). O Claude converte em parâmetros; a API busca; mostra cards com thumbnail, views, inscritos do canal e **pontuação outlier** = views do vídeo ÷ média de views por vídeo do canal. Ordena pela pontuação. Botão "Adicionar à fila". Cache das buscas para poupar cota (search.list custa 100 unidades).
2. **Moldes** — um molde por canal: nome, nicho, idioma, objetivo, público, duração-alvo, voz (id edge-tts + velocidade), estilo visual (preset), regras de roteiro (gancho, estrutura, CTA de inscrição), estilo de thumbnail, **produto** (nome, link, frase e momento da chamada), observações, links de referência. Modo **manual** (formulário) e **automático** (descrição + links → `claude -p` com web gera o molde; o dono revisa).
3. **Produção** — fila: cada item = ideia + molde. Botão "Produzir tudo". Mostra etapa atual e log de cada job.
4. **Upload** — vídeos prontos com player, título, descrição, tags, thumbnail editáveis. Escolher canal, data e hora → o Gênio abre o Chrome daquele canal e agenda no YouTube Studio. Aba "Agendados" por canal.
5. **Painel** — por canal e total: views, inscritos, horas assistidas, receita estimada (se disponível), vendas (campo manual por enquanto). Atualiza 1x por dia, lendo o Studio pelo navegador.
6. **Config** — verificação de dependências (node, ffmpeg, python, edge-tts, claude CLI logado, Google Chrome, Playwright), chave da YouTube Data API (só para Ideias), chaves opcionais (Pexels/Pixabay), canais conectados (perfis do Chrome), pasta de músicas.

## Pipeline de produção (cada etapa grava em `data/jobs/<id>/` e pode ser retomada)

1. `research` — `claude -p` com web: entende o tema da ideia de referência (título, descrição, buscas) e define um **ângulo original**. Não copiar o roteiro de ninguém.
2. `script` — roteiro dividido em **cenas** (`scenes.json`): texto da narração, tipo de visual (`stock_image`, `code_scene`, `text_card`, `quote`, `list`, `map`…), termos de busca de imagem, dados da cena. Inclui a chamada do produto e o CTA no ponto definido no molde. Vídeos longos: gerar em blocos (capítulos) para não estourar a saída.
3. `voice` — edge-tts por cena → MP3 + tempos de palavra → `subtitles.json` e duração de cada cena.
4. `visuals` — baixa imagens (com licença e autor salvos em `credits.json`) ou prepara dados das cenas em código.
5. `render` — Remotion lê `scenes.json` + áudios e renderiza `video.mp4` 1080p30. Música de fundo com ducking. Legendas queimadas opcionais.
6. `thumbnail` — `renderStill` do Remotion com o template de thumbnail do molde + texto curto gerado pelo Claude (2–3 opções).
7. `metadata` — título (3 opções), descrição com capítulos (a partir dos tempos das cenas), link do produto, créditos das imagens, tags.
8. Status → `ready` (aparece na aba Upload).

## Estilos visuais (Remotion, em `remotion/styles/`)

Começar com 3 e deixar fácil adicionar outros:
- `documentario` — imagens com Ken Burns (zoom/pan lento), transições suaves, legenda embaixo.
- `keynote` — slides limpos animados: títulos, listas, números grandes, ícones.
- `terminal` — texto sendo digitado estilo ASCII/terminal.

Cada estilo recebe a mesma estrutura de `scenes.json`.

## YouTube — upload pelo navegador (decisão do dono)

O dono **não quer a API do YouTube para upload**. O Gênio abre o Google Chrome dele e posta pelo YouTube Studio, na conta certa.

**Contas/canais**
- Cada canal tem um **perfil de navegador próprio** em `data/browser-profiles/<canal>/` (no `.gitignore`).
- Playwright com `chromium.launchPersistentContext(profileDir, { channel: "chrome", headless: false })` → usa o Chrome instalado, com janela visível.
- Na tela Config/Moldes: botão **"Conectar canal"** abre esse perfil em `https://studio.youtube.com`; o dono faz login à mão uma vez (senha e 2FA só ele digita, o Gênio nunca guarda senha). Depois o Gênio lê o nome e o ID do canal ativo e salva no molde.
- Antes de cada upload, **conferir** que o canal aberto no Studio é o do molde (nome/ID). Se não for, para e avisa. Nunca postar em canal errado.

**Fluxo de upload (um vídeo)**
1. Abre o perfil do canal → `studio.youtube.com` → botão Criar → Enviar vídeos → `setInputFiles(video.mp4)`.
2. Preenche título, descrição, thumbnail (`setInputFiles`), "Não é conteúdo para crianças", tags (em "Mostrar mais"), e a pergunta de **conteúdo alterado/sintético** conforme o molde.
3. Avança até Visibilidade → **Agendar** com a data e hora escolhidas (ou Público/Privado).
4. Espera o upload terminar, pega o link do vídeo, grava no banco, fecha a janela.

**Regras para não quebrar e não parecer robô descontrolado**
- Seletores por texto/papel (`getByRole`, `getByText`) e não por classes CSS. Centralizar todos em `lib/studio/selectors.ts`, com suporte a Studio em português **e** inglês.
- Um upload por vez, com pausas normais entre ações; nada de plugins "stealth", falsificação de fingerprint ou proxies.
- Screenshot em `data/logs/upload/` a cada etapa; em qualquer erro, para, guarda o screenshot e marca o vídeo como "precisa de atenção" (não tenta de novo em loop).
- Opção no app: **"Revisar antes de agendar"** (padrão ligado no começo): o Gênio preenche tudo e espera o dono clicar no último botão. Quando o dono confiar, ele desliga e o Gênio clica sozinho.
- Respeitar o limite diário de uploads do próprio YouTube por canal: se o Studio mostrar aviso de limite, parar e reagendar para o dia seguinte.

**Painel**
- Também pelo navegador: abrir o Analytics do Studio de cada canal 1x por dia (mesmo perfil) e ler views, inscritos, horas assistidas e receita estimada (se houver). Se ler a tela falhar, mostrar o último valor salvo.

- Campo do molde "conteúdo sintético realista" → o Gênio marca a divulgação de IA no Studio quando aplicável.

## O que NÃO construir

- Nada de navegador antidetecção, proxies, perfis falsos ou qualquer coisa para esconder que os canais são do mesmo dono.
- Nada de guardar senhas ou códigos 2FA; o login é sempre feito pelo dono na janela do Chrome.
- Nada de baixar vídeos de outros canais para reaproveitar.

## Organização do código

```
app/            páginas e rotas de API (Next.js)
lib/            claude.ts, youtube.ts, db.ts, tts.ts, images.ts, outlier.ts
worker/         index.ts (loop da fila) + steps/*.ts (uma etapa por arquivo)
remotion/       Root.tsx, styles/, thumbnail/
lib/studio/     automação do YouTube Studio (selectors.ts, upload.ts, analytics.ts)
data/           genio.db, jobs/, browser-profiles/, logs/   (no .gitignore)
assets/         music/, fonts/
docs/PLANO.md   fases de construção
```

## Regras de trabalho para o Claude Code

- Seguir as fases de `docs/PLANO.md` na ordem. Ao terminar uma fase: rodar, testar de verdade no Windows e fazer `git commit`.
- Testar a produção sempre primeiro com um vídeo **curto (~2 min)** antes de longos.
- Explicar em português, de forma simples, qualquer passo que o dono precise fazer manualmente (ex.: criar projeto no Google Cloud).
- Não instalar serviço pago nem pedir cartão de crédito.
