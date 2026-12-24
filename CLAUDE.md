# Gênio — automação pessoal de canais no YouTube

App **pessoal** (um único usuário, rodando só no PC dele) que leva um vídeo da ideia até o YouTube:
caçar ideias outliers → aplicar um molde de canal → produzir (roteiro, voz, visual, edição, thumbnail, metadados) → enviar/agendar pelo Chrome → acompanhar num painel.
Inspirado no "Genie" (genieytb.com), mas construído do zero.

Estado: Fases 1–9 de `docs/PLANO.md` prontas (ver `docs/PROGRESSO.md`). As melhorias seguintes estão em `docs/PLANO-V2.md`.
O que depende do dono fica em `docs/PENDENTE.md`.

## Restrições do dono (não mudar sem perguntar)

- **Sistema:** Windows 11 x64. Tudo precisa funcionar no Windows (caminhos com `path.join`, nada de comandos só-Linux, scripts `npm` que rodem no PowerShell).
- **Orçamento:** só a assinatura **Claude Pro**. Nenhum serviço pago. Nada de chave da API da Anthropic.
- **Motor de IA:** o próprio **Claude Code em modo headless** (`claude -p`), que usa a assinatura Pro do dono. Não usar Hermes nem outro agente de terceiros com login da assinatura.
  Alternativa oficial para quem usa ChatGPT (amigos que baixam do GitHub): **Codex CLI** (`codex exec`, da OpenAI) com o login da conta ChatGPT, escolhido em `settings.ai_provider` (`lib/aiProvider.ts`, `lib/codex.ts`). Nunca chave de API.
- **Formatos:** vídeos **longos** (1–60 min, padrão do molde 8–60), 16:9, 1080p30; e **Shorts** verticais (15 s–3 min), do zero ou recortados de um vídeo longo.
- **Interface em português (pt-BR).** Código e nomes de variáveis em inglês.
- **Upload só pelo navegador do dono** (Playwright + Chrome real). Nunca pela API do YouTube.

## Stack

| Parte | Escolha |
|---|---|
| App + UI | Next.js 16 (App Router) + React 19 + TypeScript + Tailwind 4, em `localhost:3000` |
| Banco | SQLite (`better-sqlite3`) em `data/genio.db`; migrações em `lib/schema.ts`, aplicadas por `getDb()` (`lib/db.ts`) |
| Fila/worker | Processo Node separado (`npm run worker`, `worker/index.ts`) que lê jobs do SQLite; um job por vez; retomável; recusa abrir duas vezes; o app liga o worker sozinho se precisar (`lib/workerProcess.ts`) |
| Roteiro, molde automático, títulos, aprendizado | `claude -p` (headless) via `lib/claude.ts`. **Versão do Claude por molde** (`aiModel`, `CLAUDE_MODELS` em `lib/templateSchema.ts`: Opus 5.6 — padrão —, Fable 5.2, Sonnet 5.6, Haiku 5.5, pelo nome completo `claude-opus-5-6`…) e troca só num vídeo na Produção (`jobs.ai_model`, ação `model`); `runClaude` usa `modelForJob(jobId)` nas chamadas de um vídeo e `sonnet` no resto (ideias, moldes, sons). Opus/Fable têm +50% de tempo-limite |
| Voz | **Estúdio** (as melhores): **Qwen3-TTS** (Apache-2.0) na placa NVIDIA, vozes criadas por descrição em `assets/voices/` (nunca clone de pessoa), ambiente Python e modelos em `%LOCALAPPDATA%\Genio\voz` (fora do projeto: dentro de `data/` o build do Next trava; `Instalar-Vozes.bat`), `worker/tts_studio.py`: gera em lotes, um reconhecedor de fala ouve e compara com o texto, regrava o que errou e devolve o tempo real de cada palavra; texto falado em `lib/speechText.ts`; tratamento de som igual para todas as vozes em `lib/voiceMaster.ts`; criar/medir vozes em `scripts/voices/` e na skill `.claude/skills/voz-narracao`. Também `edge-tts` (Python, grátis, tempos de palavra → legendas) e vozes **locais** sem internet: **Kokoro** e **Piper** (`worker/tts_local.py`, `lib/localVoices.ts`, modelos em `data/models/`). Ids no molde: `studio:heitor`, `pt-BR-AntonioNeural`, `kokoro:pm_alex`, `piper:pt_BR-faber-medium` |
| Imagens/clipes | Grátis: Wikimedia Commons e Openverse (sem chave), Pexels e Pixabay (chave grátis, opcional), com filtro de relevância por texto (`lib/images.ts`). Sem geração de imagem paga |
| Edição/render | Remotion (React → MP4) + FFmpeg. Render em pedaços de 2 min, juntados pelo FFmpeg; bundle em cache em `data/cache/remotion-bundle/`. FPS do molde (12/24/30/60): os estilos contam quadros "a 30 qps" via `remotion/clock.ts` (use sempre `useCurrentFrame`/`useVideoConfig` de lá, nunca os do `remotion`) |
| Música | Pasta `assets/music/` (ou outra na Config) **organizada em subpastas por clima** (`terror/`, `calmo/`…, + `_entrada/` e faixas soltas como plano B) com faixas da Biblioteca de Áudio do YouTube (`lib/music.ts`; importar e classificar em `lib/musicImport.ts`) e/ou **trilha gerada em código** no clima do vídeo (`lib/musicSynth.ts`: 12 climas × 4 variações, loop que emenda sem corte, FLAC em `data/cache/music/`); com ducking |
| Efeitos sonoros | Gerados em código, nada baixado: sintetizador próprio (`lib/synth.ts`, receita JSON → WAV) + FFmpeg. Catálogo por clima (`lib/soundCatalog.ts`), sons novos criados pelo Claude como receita (`lib/soundLibrary.ts`, tabela `sounds`), posição e trilha em `lib/sfx.ts` |
| Ideias | YouTube Data API v3 só com **chave de API** (leitura pública, sem OAuth, grátis) |
| Upload, agendamento, painel | **Navegador do dono** controlado por Playwright (`playwright-core`): Google Chrome real, um perfil por canal, no YouTube Studio |
| Atalho | `launcher/` — ícone "Gênio" na Área de Trabalho/Menu Iniciar, opção de ligar com o Windows |

## Como chamar o Claude (motor)

- **IA escolhida** (`lib/aiProvider.ts`, Config → "IA do Gênio" e tela de boas-vindas): `claude` (padrão) ou `codex`. O `runClaude` é o mesmo para as duas; com `codex` ele chama `codex exec -` (`lib/codex.ts`): prompt pelo stdin, `--output-last-message`, `--json` (tokens/erros), `--sandbox read-only`, `--output-schema` com o schema convertido para o modo strict da OpenAI (`toStrictSchema`; nulls tirados antes do zod com `stripNulls`), `--image=` para as grades, `--search` para web. Os flags vêm do `codex exec --help` da versão instalada (`codexCaps`). Tira `OPENAI_API_KEY` do ambiente. Limite do ChatGPT ("try again in 2 hours…") entra na mesma pausa.

- Função única `runClaude({ prompt, schema, allowWeb, model })` em `lib/claude.ts`.
- Chama o `claude.exe` direto (sem shell), prompt pelo stdin, `--output-format json` + `--json-schema` (saída estruturada), `--tools ""` sem web ou `WebSearch,WebFetch` com `allowWeb`. Remove `ANTHROPIC_API_KEY` do ambiente (usa só a assinatura).
  Antes de mexer nos flags, rode `claude --help` e use os que existirem na versão instalada.
- Com `images: [...]` o Claude **vê** imagens: vão na própria mensagem (`--input-format stream-json --output-format stream-json --verbose`), numa chamada só, sem ferramentas. Mande grades (`lib/vision.ts`), não fotos soltas.
- A resposta é JSON validado com `zod`. Se vier inválido: 1 nova tentativa pedindo correção; depois marca o job como erro.
- **Limite do Pro:** se a saída indicar limite de uso atingido, grava `paused_until` (horário lido da mensagem ou +30 min); nenhuma chamada sai durante a pausa; o worker pausa a fila e retoma sozinho. Nunca entra em loop gastando o limite.
- Cada chamada é registrada em `data/logs/claude/<dia>/` e na tabela `claude_calls` (duração, tokens, tentativas, sucesso); o consumo do dia aparece na Config.

## Telas (abas)

1. **Ideias** (`app/ideias`, `lib/ideas.ts`) — campo em linguagem natural ("cace 15 ideias do nicho pinturas, em inglês, últimos 30 dias"). O Claude converte em parâmetros; a API busca; cards com thumbnail, views, inscritos, média do canal e **pontuação outlier** = views do vídeo ÷ média de views por vídeo do canal (`lib/outlier.ts`). Ordena pela pontuação. "Adicionar à fila" com o molde escolhido. Cache dos parâmetros (mesmo texto + mercado) e dos resultados (24 h). A busca exclui Shorts. **Onde caçar** (mercado, `MARKETS` em `lib/ideas.ts`, lembrado em settings `ideas_market`): **🌎 Gringo** (padrão: inglês, países US/GB/CA/AU em rodízio por termo, sem canais do Brasil/Portugal), 🇧🇷 Brasil ou 🗺️ Qualquer lugar; idioma/país citados no pedido sempre vencem. Cards mostram a bandeira do país do canal.
2. **Moldes** (`app/moldes`) — um molde por canal (`lib/templateSchema.ts` + `lib/templates.ts`): nome, canal, nicho, idioma, objetivo, público, duração-alvo, **formato padrão** (longo ou Short, com `shortSeconds` 15–180), voz (+ velocidade, "Ouvir amostra"), estilo visual, regras de roteiro (gancho, estrutura, CTA de inscrição e momento), estilo de thumbnail (4 presets), **estilo de edição**, **produto** (nome, link, frase e momento), conteúdo sintético realista, **legendas** (queimar no vídeo e/ou enviar o `.srt` ao YouTube; estilo de legenda), observações, links de referência.
   - **Estilo de legenda** (`remotion/captions/style.ts` com `CAPTION_PRESETS`, desenho em `remotion/captions/CaptionView.tsx`, seção `app/moldes/_components/CaptionSection.tsx`): 13 estilos prontos com prévia animada (do estilo visual, karaokê, palavra destacada, caixa com fundo, contorno estilo Shorts, minimalista, cinema, máquina de escrever, ênfase em palavras-chave, caixa na palavra, uma palavra por vez, neon, gibi), opções (fonte, tamanho, cores, contorno, fundo, posição, palavras por vez, animação, destaque), "Criar estilo de legenda" a partir de descrição ou print (`lib/captionStyles.ts`, 1 chamada; com print o Claude vê a imagem) e galeria dos estilos salvos pelo dono (tabela `caption_styles`).
   - Modos: **manual** (`/moldes/novo`), **automático** (`/moldes/auto`: descrição + links → `claude -p` com web → o dono revisa) e **a partir de um produto** (`/moldes/produto`: o Claude cria 3 moldes feitos para vender o produto). No molde, botão para **sugerir produtos** que combinam com o nicho (`lib/productAuto.ts`).
   - **Estilo de edição** (`EditStyleSchema`, `EDIT_PRESETS`): 17 presets com prévia animada (documentário clássico, YouTube dinâmico, aula em slides, terminal hacker, scrapbook, retrô 8-bit, livro de histórias, espantalho narrador, história animada, adesivos coloridos, desenho à mão, cartoon anos 30, aurora glass, documentário dark e, para Shorts, mundo estranho e mundo 3D) + os estilos aprendidos aprovados, **ritmo de 1 a 5** (`remotion/pace.ts`: tamanho das cenas, respiro, velocidade/tom/volume da voz, transições, animações e efeitos sonoros; o roteiro marca o ritmo de cada cena e acelera no clímax), transição (dissolver/corte/deslizar), zoom, quantidade de texto, volume da música, **movimento 0–3** (`remotion/motion.tsx`: câmera que respira, partículas do estilo, elementos entrando/saindo, texto palavra por palavra; padrão 2; 0 = como antes), **quadros por segundo** (12/24/30/60, padrão 30), regras escritas pelo dono e **regras aprendidas**.
   - **Biblioteca do palitinho** (`/moldes/biblioteca`, `lib/stickLibrary.ts`, tabela `stick_pieces`): peças prontas (catálogo em `remotion/stick/catalog.ts`) e as criadas pelo Claude; criar uma peça por descrição (1 chamada) ou apagar.
   - **Aprender estilo** (`/moldes/estilo`, `lib/learnedStyles.ts`, tabela `learned_styles`): o dono põe 5–10 prints de um vídeo numa subpasta de `data/aprender-estilo/` (ou envia pela tela); o Claude vê os prints em grades grandes (1 chamada) e devolve uma **receita** (`LearnedStyleSpec`, `remotion/learned.ts`: paleta, fundo, fontes, moldura/filtro/movimento das fotos, caixas e animação de texto, enfeites, texturas, quadros por segundo, legenda, % de fotos) validada pelo zod — nunca código. O estilo `aprendido` do Remotion desenha a receita. Prévia de 20 s (`renderLearnedPreview`, `lib/stylePreview.ts`) em `data/learned-styles/<id>/`; o dono aprova (aparece nos moldes), ajusta à mão (grátis) ou por escrito (1 chamada) ou apaga. O molde guarda `learned_style_id`; cada job copia a receita para `learned-style.json` (mexer no estilo não muda vídeos feitos).
   - **Kit do canal** (`/moldes/<id>/canal`, `lib/channelKit.ts` + `lib/channelKitSchema.ts`, tabela `channel_kits`): botão "Montar canal" no molde → o Claude (1 chamada) monta banner, foto de perfil, marca d'água, "Sobre", palavras-chave e 3 playlists; o Gênio desenha banner 2560x1440 (texto na área segura 1235x338), avatar 800x800 e marca d'água 150x150 PNG com `renderStill` (`remotion/kit/ChannelKit.tsx`, `scripts/render-kit.ts`) em `data/channel-kits/<id>/`; o dono edita (grátis), refaz com o Claude, aprova e manda aplicar no Studio (tarefa `kit` do navegador, `lib/studio/kit.ts`: confere o canal, Personalização → imagens + descrição → Publicar, Playlists sem duplicar). Não muda nome/@ do canal.
   - **Aprendizado por avaliação** (`lib/editLearning.ts`): cada vídeo pronto recebe 👍/👎 + comentário (e a nota de qualidade 🤖 automática, com menos peso); o Claude transforma as avaliações em até 12 regras curtas que entram em todo roteiro seguinte do molde.
   - **Nota de qualidade** (`QualitySection.tsx`): ligada/desligada, nota de corte (padrão 7) e quantas vezes refazer (0–2).
   - **Som** (no Estilo de edição): música de fundo (automático = pasta se tiver faixas, senão gerada · minha pasta · gerada · sem música), clima da música (automático = o roteiro escolhe, ou fixo) e efeitos sonoros ligados/desligados.
   - **Sons e músicas** (`/moldes/sons`, rotas `app/api/sounds/*`): ouvir as trilhas geradas por clima (4 variações), os efeitos prontos por clima e os sons criados pelo Claude; criar um som por descrição (1 chamada) ou apagar.
3. **Produção** (`app/producao`) — fila: cada item = ideia (ou tema) + molde. Escolher/trocar molde, formato (longo/Short), duração e estilo antes de começar. "Produzir tudo", etapa atual com barra de progresso, log por job, refazer a partir de uma etapa, cancelar, player. Botão **"Fazer Short"** num vídeo longo pronto. **🌙 Produzir durante a noite** (ver Modo noturno).
4. **Upload** (`app/upload`) — vídeos prontos com player, título (3 opções), descrição, tags e thumbnails editáveis (trocar texto/layout/imagem, renderizar de novo, enviar imagem própria, novas opções pelo Claude, "↻ Remontar descrição" sem Claude). Painel de envio (canal, visibilidade, data/hora) e **fila automática de upload**. Aba "Agendados" por canal.
   - **⭐ Nota de qualidade** (`app/upload/QualityCard.tsx`, `app/api/videos/[id]/quality`): notas por critério, o que foi refeito e "Avaliar de novo" (só a nota).
   - **Editor de cenas** (`app/upload/SceneEditor.tsx`, `lib/sceneEdit.ts`, `app/api/videos/[id]/scenes`): linha do tempo em cenas; por cena trocar a imagem (nova busca/opções/enviar a sua), editar a frase, tirar a cena e, no palitinho, cenário/ação/humor. "Renderizar de novo" refaz só a voz das frases editadas e os pedaços de 2 min do render que mudaram (hash em `render/parts.json`); thumbnail/título/tags ficam e a descrição é remontada sem Claude.
5. **Painel** (`app/painel`, `lib/analytics.ts`, `lib/studio/analytics.ts`) — por canal e total: inscritos (com variação em 7 dias), views e horas assistidas dos últimos 28 dias, receita estimada (se houver), vendas manuais por canal. Atualiza 1x por dia (pelo worker ou ao abrir o Painel) lendo o Studio pelo Chrome de cada canal; se a leitura falhar, mostra o último valor salvo.
6. **Config** (`app/config`) — verificação de dependências (node, ffmpeg, python, edge-tts, claude CLI logado, Google Chrome, Playwright), teste do Claude e consumo do dia, chave da YouTube Data API e cota, chaves opcionais (Pexels/Pixabay), pasta e volume da música, **🎵 Músicas por clima** (`MusicLibrarySettings.tsx`, rotas `app/api/music/*`: faixas por clima com player e troca de clima; "Procurar músicas" numa pasta como Downloads + soltas + `_entrada` ou "Enviar arquivos"; clima sugerido pelo nome/etiquetas e pelo som medido pelo FFmpeg — andamento, pulso, volume, brilho —; "Pedir ao Claude" opcional, 1 chamada só com nomes e medidas; importar copia de fora e move de dentro), **canais do YouTube** (perfis do Chrome, "Conectar canal", "Revisar antes de agendar", horário e frequência de postagem por canal).

## Pipeline de produção (`worker/pipeline.ts`, uma etapa por arquivo em `worker/steps/`)

Cada etapa grava em `data/jobs/<id>/` e pode ser retomada. Lista em `lib/steps.ts`.

1. `research` — `claude -p` com web: entende o tema da ideia de referência e define um **ângulo original** e capítulos. Não copiar o roteiro de ninguém. (Nos estilos de história, o roteiro adapta a história de referência com outra narrativa.)
2. `script` — roteiro dividido em **cenas** (`scenes.json`): narração, **efeitos sonoros da cena** (`sfx`: id do som + a palavra da narração em que toca; sons que faltam descritos em `newSounds`; `musicMood` = clima da trilha do vídeo e de cada capítulo, `chapters[].musicMood`), tipo de visual (`stock_image`, `code_scene`, `text_card`, `quote`, `list`, `map`…), termos de busca, dados da cena (no palitinho: cenário, ação, humor, hora do dia, look do personagem, narrador/flashback, ameaças). Tamanho das cenas pelo ritmo (1–5) do molde e `pace` por cena; regras de edição e aprendidas no prompt. Chamada do produto e CTA no ponto do molde. Vídeos longos em blocos (capítulos de até ~7 min).
3. `voice` — TTS por cena (Estúdio, edge-tts, Kokoro ou Piper; pausa de verdade antes da palavra `reveal`, `lib/reveal.ts`; velocidade/tom/volume pelo ritmo da cena) → `narration.wav`, `subtitles.json/.srt`, `timeline.json`. Cada legenda guarda o tempo de cada palavra (`words`; karaokê/palavra destacada). Vozes locais não dão tempo de palavra: distribuídas pelo tamanho do texto.
4. `visuals` — baixa imagens (licença e autor em `credits.json`) ou prepara as cenas em código (palitinho não usa imagens; as **peças novas** que o roteiro pediu em `extra`/`newPieces` são criadas aqui pelo Claude numa chamada só, como receita de formas validada pelo zod e conferida com renderStill com/sem a peça, guardadas na biblioteca e copiadas para `stick-pieces.json`; no limite do Pro ficam pendentes e a `thumbnail` cria depois). Também os **sons novos** que o roteiro pediu (1 chamada, receita do sintetizador conferida para não sair muda, guardada na biblioteca e copiada para `sounds.json`; no limite do Pro entra o som pronto mais parecido e o `render` tenta de novo). Depois o **Claude olha as imagens** (`lib/imageReview.ts`): grades numeradas de 12 fotos (`lib/vision.ts`, FFmpeg) enviadas junto com o prompt; reprovadas (não combina, marca d'água, texto, baixa qualidade, imprópria) ganham até 3 alternativas e o Claude escolhe uma, ou a cena repete a vizinha aprovada. Resultado e nota de thumbnail em `image-review.json`. Se o Claude estiver no limite, a revisão fica pendente e a etapa `thumbnail` faz antes (refazendo só os pedaços do vídeo que mudaram).
5. `render` — Remotion lê `scenes.json` + áudio e renderiza `video.mp4` (1080p30; Short vertical 1080x1920). Música com ducking **por clima de capítulo** (`chooseMusic`/`musicBedFilter`: trechos de ≥ 25 s, cada um da subpasta do clima → faixas soltas → trilha gerada em loop; transição cruzada de 4 s no início do capítulo e de 3 s entre faixas; clima fixo no molde ou Short = um trecho só) e efeitos sonoros: os marcados pelo roteiro na palavra exata (tempo real da voz; estimado nas vozes locais), espaçados e limitados por minuto conforme o ritmo, mais os do ritmo (whoosh/impacto nas trocas), tudo numa trilha `sfx.wav` (`lib/sfx.ts`). Legendas queimadas opcionais (nos Shorts, sempre); com estilo de legenda no molde, as legendas são reagrupadas em N palavras e desenhadas por `StyledCaptions`; senão, a legenda própria do estilo visual.
6. `thumbnail` — `renderStill` da composição `Thumbnail` (`remotion/thumbnail/`, 4 layouts: impacto, minimalista, comparação, número) com 3 opções de texto do Claude, que escolhe o fundo **vendo** uma grade com as 12 melhores imagens (`thumbnails/candidatas.jpg`). **Thumbnails com contexto** (`lib/thumbReferences.ts`, campo do molde `thumbnailStyle.references`, ligado por padrão): na mesma chamada o Claude vê uma 2ª grade (`thumbnails/referencias.jpg`, R1…R12) com as thumbs dos outliers do nicho (ideia de origem + mesma caçada + caçadas do molde; se faltar, 1 busca pelo nicho na API com cache de 7 dias), descreve o padrão de sucesso (`referencias.json`) e cria no mesmo padrão, no estilo do canal — inspiração, nunca cópia (opção que repete o título de uma referência é descartada). Nos estilos animados usa quadros limpos do próprio vídeo. Shorts pulam (o Studio não aceita miniatura neles).
7. `metadata` — 3 títulos, abertura da descrição, tags e hashtags pelo Claude; a descrição é montada pelo código (`lib/metadataCompose.ts`): produto, capítulos pelos tempos reais, créditos das imagens (cabendo em 5000 caracteres).
8. `quality` — **nota de qualidade** (`lib/quality.ts`, `worker/steps/quality.ts`): o Claude vê grades de quadros do vídeo + a thumbnail e lê roteiro/tempos/título; nota 0–10 em gancho, ritmo, imagem × narração, dinamismo, voz, thumbnail e título (`quality.json`). Abaixo da nota de corte do molde (`qualityGate`), refaz só as partes fracas com as correções da mesma resposta (frases → Voz/Render só do que mudou; imagens novas ou cenário/ação/humor do palitinho; thumbnail/títulos com a crítica no prompt) e avalia de novo (até 2 vezes). A nota vira avaliação 🤖 do molde (`template_feedback.source = 'auto'`); a cada 3, o molde reaprende as regras.
9. Status → `ready` (aparece na aba Upload).

**Short a partir de vídeo longo** (`worker/steps/clip.ts`): o Claude escolhe um trecho contínuo de cenas (20–58 s) que funcione sozinho; o Gênio reaproveita roteiro, áudio e imagens dessas cenas.

## Estilos visuais (Remotion, em `remotion/styles/`)

Registro em `remotion/styles/index.ts` (`STYLES`) e em `VISUAL_STYLES` (`lib/templateSchema.ts`). Todos recebem a mesma estrutura de `scenes.json` e suportam Shorts (nativo vertical ou cena 16:9 encaixada com fundo desfocado).

- `documentario` — fotos em movimento com **identidade por canal** (`remotion/doc/`): cor de fundo + UM destaque, letra e linha-assinatura em toda cena. `editStyle.docLook` no molde (null = automática pelo nicho, sem repetir a de outro molde: `lib/docLook.ts`); o roteiro grava `doc-look.json` no job e **vídeo sem esse arquivo mantém o visual antigo dourado** (`Classic` em `styles/documentario.tsx`). Campos: `visual.punch`/`punchWord` (palavras grossas; a marcada acende quando é dita; na cena 1 é a pergunta, na tela 0,9 s antes da voz, `HOOK_LEAD`), tipos `compare` (dois tamanhos; países viram silhuetas na mesma escala) e `section` (corte em camadas com régua), que nos outros estilos viram lista (`plainVisual`); `map` com lat/lon = globo iluminado (`doc/globe.tsx`) que parte do último lugar. Regras de roteiro e título em `lib/craft.ts`. Origem: `docs/PESQUISA-DOCUMENTARIO.md`. Teste: `npm run test:documentary [-- --render] [--v] [--video]`; amostras da tela: `scripts/make-doc-samples.ts`.
- `keynote` — slides limpos animados: títulos, listas, números grandes.
- `terminal` — texto sendo digitado estilo terminal/ASCII.
- `colagem` — scrapbook: polaroides com fita, recortes de revista, post-its.
- `pixel` — pixel art 8-bit: fotos pixeladas, HUD, caixas de diálogo de RPG.
- `popup` — livro pop-up: página virando, ilustração levantando como recorte de papel.
- `sticker` — tudo vira adesivo: fotos com borda branca recortada, letras gordas, pílulas e estrelas.
- `quadro` — quadro a quadro desenhado à mão (10 qps): fotos em lápis, contornos tremendo, letra de mão.
- `cartoon30` — desenho dos anos 30 em P&B: película com grão e riscos, íris, cartelas art déco.
- `aurora` — luzes de aurora com cartões de vidro fosco, números em anéis.
- `aprendido` — desenha a receita de um estilo aprendido (`remotion/styles/aprendido.tsx`); só via molde (o job não aceita esse estilo avulso).
- `palitinho` — animação de boneco de palito em código, sem imagens de banco. É uma **biblioteca em `remotion/stick/`**, um arquivo por tipo de peça: `core.ts` (esqueleto), `actions.ts`, `figure.tsx`, `objects.tsx`, `sky.tsx`, `settings/` (indoor, outdoor, farm + registro), `characters.tsx` (Espantalho narrador, ameaças vulto/fantasma/lobo/corvo, looks), `effects.tsx` (balão, chuva, flashback, partículas do ambiente), `world.tsx` (monta a cena), **movimento capturado** (`motion.ts` + `motion-data.json`: 48 movimentos do CMU MoCap em 2D, gerados por `scripts/build-stick-motion.ts`; passo na velocidade do chão, emenda suave com a ação anterior via `stick.from`), `tools.tsx` (ferramentas das ações: pá, ancinho, violino…), **desenhos prontos** (`drawings.tsx` + `lib/stickIcons.ts`: 8.269 desenhos dos pacotes npm Tabler/MIT e Game-icons/CC BY 3.0; o roteiro pede por nome em inglês em `stick.items`, achados sem Claude e copiados para `stick-drawings.json`; o crédito dos Game-icons entra em `credits.json`), `catalog.ts` e as **peças novas** (`pieces.ts` = receita de formas, `custom.tsx` = desenho). A cena pode usar `stick.extra` (ids de peças da biblioteca) com os campos prontos como plano B. Antes/depois de mexer, compare com `npx tsx scripts/stick-snapshots.ts --out <a> [--compare <b>]`.

- `noir` — **Stickerman Noir**, animação 2D UNIVERSAL (`isUniversalStory`: assunto real pesquisado na web, ou ficção se o pedido for ficção). Reusa `StickWorld` com `noir` (`remotion/stick/noir.tsx`: cenário em cinza chapado, personagens com borda branca de adesivo, um vermelho só no 1º item com `word`, cone de luz/persiana, chuva) e tem cartelas próprias (texto, lista, número, citação) e mapa (`remotion/styles/noir.tsx`). Sem fotos, sem narrator/flashback. Direção em `noirCraftLines`; referências em `docs/PESQUISA-NOIR.md`.
- **Lugares (cenários variados)** do palitinho e do noir (`remotion/stick/places/`): 85 lugares em 187 variações. `catalog.ts` (lugares, temas, palavras), `nature.tsx` (camadas de peças CC0 de `public/scenery/`, índice `sprites.json`), `urban.tsx` (fachadas e cenas desenhadas em código), `rooms.tsx` + `furniture.tsx` (cômodos), `index.tsx` (porta de entrada). A inteligência é `lib/backdrops.ts`, sem Claude: entende o lugar (o roteiro escolhe em `stick.setting`, que vira `place` + cenário simples equivalente; `spot` = lugar que volta; `weather`), repete o mesmo lugar na mesma história com outro ângulo e pega nos vídeos seguintes a variação usada há mais tempo (settings `backdrops_recent`). A escolha fica em `backdrops.json` do job (etapa Imagens); **vídeo sem esse arquivo usa os cenários simples e não muda**. Editor de cenas: lista de lugares e "🎲 Outro cenário". O 3D segue com os 15 cenários simples. Teste: `npm run test:places [-- --render]`. Fontes e licenças: `docs/PESQUISA-CENARIOS.md`; recriar as peças: `scripts/build-scenery.ts`.
- **Sem herói fixo:** o antigo boneco de bandana vermelha saiu a pedido do dono (nunca ficava bom). O roteiro escolhe `stick.look` (homem, mulher, bone, chapeu, menina, idoso) conforme quem age na cena; sem look = homem (`heroLook`).
- `mundo3d` — **animação 3D de brinquedo** (three.js via `@remotion/three`), pensada para Shorts. Mesmas cenas `stick` do palitinho (`isStoryStyle` em `lib/craft.ts` = palitinho, mundo3d ou noir), em `remotion/toy/`: `base.tsx` (luz por horário, formas), `actor.tsx` (corpo sobre o movimento capturado + 12 cabeças de objeto, ameaças), `set.tsx` (15 cenários), `things.tsx` (ferramentas e os 8 mil desenhos extrudados), `world.tsx` (câmera, luz, montagem). Campos próprios: `stick.hero`, `stick.others`, `stick.shot`. Regras: tudo sai do quadro (nunca `useFrame`/`Math.random`), sorteio com `rnd(seed)`, câmera em `useLayoutEffect`. Confira com `npm run test:3d -- --set a|b|c|odd2d` (folha em `data/cache/test-3d/`).
- **Ligado à narração** (`lib/wordCues.ts`, `lib/beat.ts`, `lib/reveal.ts`): desenhos do palitinho/3D (`items[].word`), itens de lista e números entram na palavra dita; as trocas de cena vão até 0,3 s para a batida da música (`cuts.json`; a voz não se mexe); na revelação a música e os efeitos somem e voltam na palavra. Liga/desliga no molde: `editStyle.beatCuts`, `editStyle.visualLink`.
- **Movimento:** curvas só em `remotion/ease.ts` (`EASE`, `SPRINGS`; nada de `Easing.*` nos estilos), emendas entre cenas em `remotion/link.tsx`, preparação e impacto do corpo em `remotion/stick/cartoon.ts` (2D e 3D). Testes: `npm run test:motion` e a folha de quadros em sequência `npm run test:motion-sheet`.
- **Estranhezas** (`stick.odd`, até 2 por cena, `STICK_ODDS`): gigante, minúsculo, clones, flutuando, mundo de ponta-cabeça, cores trocadas, olhos no céu, duas luas, chuva de coisas, cabeça solta, nas alturas. Valem no 2D (`stick/world.tsx`, `stick/odd.tsx`) e no 3D.
- **Mapa e selo** (`remotion/atlas.tsx`, ligado em `Root.tsx`): cena `map` com `lat`/`lon` vira um mapa-múndi que viaja até o ponto, nas cores de cada estilo de fotos; `visual.stamp` = selo de data/lugar.
- **Ofício** (`lib/craft.ts`, pesquisa e fontes em `docs/PESQUISA-ANIMACAO.md`): guia por estilo e regras de vídeo longo, documentário, Short, mundo estranho e animação que entram na pesquisa e no roteiro. O schema do roteiro não pode ter `.transform` (deixa de virar JSON Schema). Teste: `npm run test:craft`.

Para criar um estilo: copie um arquivo de `remotion/styles/`, registre nos dois lugares acima (e a orientação do roteiro em `styleGuidance`, `worker/steps/script.ts`) e gere a prévia (`scripts/make-style-previews.ts [--styles x] [--still]` → `public/style-previews/<id>.jpg/.mp4`; cenas de exemplo em `lib/stylePreview.ts`). Teste com `renderStill` (ex.: `npm run test:stick`), nunca com vídeo inteiro sem necessidade. Partículas do estilo em `particles`/`particleColor` do `StyleDef`; títulos animados com `KineticText`.

## YouTube — upload pelo navegador (decisão do dono)

O dono **não quer a API do YouTube para upload**. O Gênio abre o Google Chrome dele e posta pelo YouTube Studio, na conta certa. Código em `lib/studio/` (Playwright roda num processo separado, `scripts/studio.ts`, uma tarefa de navegador por vez via `lib/studio/runner.ts`).

**Contas/canais** (`lib/channels.ts`, `lib/studio/connect.ts`)
- Cada canal tem um **perfil de navegador próprio** em `data/browser-profiles/<canal>/` (no `.gitignore`).
- **"Conectar canal"** abre um Chrome **normal** (sem automação, porque o Google recusa login em navegador automatizado) nesse perfil em `https://studio.youtube.com`; o dono faz login à mão uma vez (senha e 2FA só ele digita, o Gênio nunca guarda senha) e fecha a janela. O Gênio guarda o ID e o nome do canal.
- Upload/Painel usam `chromium.launchPersistentContext(profileDir, { channel: "chrome", headless: false })`.
- Antes de cada upload, **conferir** que o canal aberto no Studio é o do molde (ID). Se não for, para e avisa. Nunca postar em canal errado.

**Fluxo de upload (um vídeo, `lib/studio/upload.ts`)**
1. Abre o perfil do canal → Studio → Criar → Enviar vídeos → `setInputFiles(video.mp4)`.
2. Título, miniatura (botão "Enviar arquivo"; exige canal verificado), descrição, "Não é conteúdo para crianças", Mostrar mais → tags e **conteúdo alterado/sintético** conforme o molde. No passo "Elementos do vídeo", se o molde pedir, envia o `subtitles.srt` (Adicionar legendas → Enviar arquivo → Com marcação de tempo); se falhar, só avisa e segue.
3. Avança até Visibilidade → **Agendar** com data e hora (ou Público/Privado/Não listado).
4. Espera o envio terminar, pega o link, grava no banco, fecha a janela.

**Fila automática de upload** (`lib/studio/queue.ts`): vídeos com status `queued_upload` são enviados um por vez, sozinhos. Cada canal tem horário e frequência (a cada N dias); a fila escolhe o próximo horário livre (≥ 1 h no futuro), dá para enfileirar todos os prontos, pausar/retomar, e reagenda depois do limite diário. A partida vem do worker, do fim de cada upload e das rotas do app.

**Regras para não quebrar e não parecer robô descontrolado**
- Seletores por texto/papel (`getByRole`, `getByText`), nunca classes CSS. Todos em `lib/studio/selectors.ts`, com Studio em português **e** inglês.
- Um upload por vez, com pausas normais; nada de plugins "stealth", falsificação de fingerprint ou proxies.
- Screenshots (+ árvore de acessibilidade) em `data/logs/upload/` a cada etapa; em qualquer erro, para, guarda e marca o vídeo como "precisa de atenção" (sem repetir em loop).
- **"Revisar antes de agendar"** (por canal, padrão ligado): o Gênio preenche tudo e espera o dono clicar no último botão. Desligado, ele clica sozinho.
- Limite diário de uploads do YouTube: se o Studio avisar, o canal fica parado até o dia seguinte e a fila reagenda.
- Campo do molde "conteúdo sintético realista" → o Gênio marca a divulgação de IA no Studio.

**Painel**: o mesmo perfil abre o Painel do canal no Studio 1x por dia (a cada ~20 h) e lê inscritos, views e horas dos últimos 28 dias e receita estimada; grava em `analytics_snapshots`.

## Modo noturno (`lib/night.ts`, `worker/index.ts`, `worker/keepAwake.ts`)

Botão "🌙 Produzir durante a noite" na Produção: processa a fila inteira; no limite do Pro pausa e, durante a pausa, adianta as etapas sem Claude (voz, imagens, render) de outros jobs; segunda chance para o que falhou; horário-limite opcional; impede o PC de suspender (`SetThreadExecutionState`); resumo da manhã na Produção e em `data/logs/noite/`. O upload não faz parte da noite (é a fila de upload).

## Launcher (`launcher/`)

`Genio.vbs` → `Genio.ps1`: liga a versão de produção do Next (recompila só quando o código muda), dá a partida no worker e abre o app numa janela própria do Chrome. `instalar-atalhos.ps1 [-Iniciar]` cria os atalhos (e, opcional, liga com o Windows). Log em `data/logs/launcher.log`.

## Distribuição pelo GitHub (para amigos)

- Quem baixa dá dois cliques em `Instalar-Genio.bat` (ou `Abrir-Genio.bat`; o `Genio.ps1` chama o instalador sozinho se faltar `data/instalado.txt` e o build). `launcher/instalar.ps1` é uma janela (WinForms) que instala pelo **winget** só o que falta (Node LTS, Python 3.12, FFmpeg, Chrome), roda `npm install`, `npx remotion browser ensure`, `pip install edge-tts` (+ opcional `kokoro-onnx soundfile piper-tts` e os modelos em `data/models/`), `npm run build` e os atalhos. Logs em `data/logs/instalacao/`. Teste: `-Auto -NoVoices -NoShortcuts` numa cópia do projeto.
- **Boas-vindas** (`app/bem-vindo`, `components/AiConnect.tsx`, `app/api/setup`): na primeira vez `/` abre o guia (o que o app faz, escolher Claude ou ChatGPT → instalar o CLI → janela de login → testar, dependências, chave do YouTube, conectar canal, dicas). `settings.onboarding_done`; 🧭 no menu reabre.
- **Moldes iniciais** (`seed/moldes.json` + `seed/stick-library/`, `lib/seed.ts`): só entram num banco **novo** (`getDb`). Gere de novo com `npm run export-seed` (tira canal, estilo aprendido, link de venda e contadores). `data/` nunca vai para o git.

## O que NÃO construir

- Nada de navegador antidetecção, proxies, perfis falsos ou qualquer coisa para esconder que os canais são do mesmo dono.
- Nada de guardar senhas ou códigos 2FA; o login é sempre feito pelo dono na janela do Chrome.
- Nada de baixar vídeos de outros canais para reaproveitar.
- Nada de clonar voz de pessoa real.

## Organização do código

```
app/            páginas (ideias, moldes, producao, upload, painel, config) e rotas de API (app/api/*)
lib/            claude.ts, db.ts, schema.ts, youtube.ts, ideas.ts, outlier.ts, templates*.ts, productAuto.ts, backdrops.ts,
                editLearning.ts, voices.ts, localVoices.ts, images.ts, music.ts, thumbnails*.ts, metadata*.ts,
                jobs.ts, videos.ts, channels.ts, analytics.ts, night.ts, workerProcess.ts, steps.ts, quality.ts, stickLibrary.ts,
                stickIcons.ts, synth.ts, soundCatalog.ts, soundLibrary.ts, music.ts, musicImport.ts, musicSynth.ts, sfx.ts, channelKit*.ts
lib/studio/     automação do YouTube Studio (selectors, browser, connect, upload, queue, analytics, kit, runner)
worker/         index.ts (loop da fila + modo noturno), pipeline.ts, steps/*.ts, tts.py, tts_local.py, keepAwake.ts
remotion/       Root.tsx, common.tsx (Shorts/legendas), clock.ts (fps), motion.tsx (movimento), styles/, stick/ (biblioteca do palitinho), thumbnail/, kit/ (banner/avatar/marca d'água), toy/ (mundo 3D), atlas.tsx (mapa e selo)
scripts/        studio.ts (processo do navegador), previews de estilo e testes (npm run test:*)
launcher/       atalho/ícone e script que liga tudo
public/style-previews/   prévias (jpg + mp4) de cada estilo/preset
data/           genio.db, jobs/, browser-profiles/, models/, cache/, logs/   (no .gitignore)
assets/         music/, fonts/
docs/           PLANO.md (v1), PLANO-V2.md (melhorias), PROGRESSO.md, PENDENTE.md
```

## Regras de trabalho para o Claude Code

- Seguir as fases de `docs/PLANO-V2.md`. Cada fase diz o que **já existe**: leia o código citado antes e não refaça o que funciona.
- Ao terminar uma fase: rodar, testar de verdade no Windows (`npm run typecheck`, `npm run lint`, `npm run build`, `npm run test:*`; **`test:production` e `test:claude` gastam o limite do Pro e o primeiro cria um job e um molde de teste no banco real** — só rode quando precisar), registrar em `docs/PROGRESSO.md` e fazer `git commit`.
- Testar a produção sempre primeiro com um vídeo **curto (~2 min)** antes de longos; para estilos/thumbnails, prefira `renderStill`. Poupe o limite do Pro.
- Explicar em português, de forma simples, qualquer passo que o dono precise fazer manualmente (vai para `docs/PENDENTE.md`).
- Não instalar serviço pago nem pedir cartão de crédito.
