# Progresso

## Fase 2 — Motor Claude (01/12/2026)

- `lib/claude.ts`: `runClaude({ prompt, schema, allowWeb, model })` chama o `claude -p` (CLI 2.1.333) direto pelo `claude.exe`, sem shell, prompt pelo stdin, `--output-format json` + `--json-schema` (saída estruturada), `--tools ""` (sem web) ou `WebSearch,WebFetch` (com web). Remove `ANTHROPIC_API_KEY` do ambiente (usa só a assinatura Pro). Modelo padrão `sonnet`.
- Validação com zod; JSON inválido → 1 nova tentativa pedindo correção; depois erro.
- Limite do Pro: detecta a mensagem, grava `paused_until` no banco (horário de volta lido da mensagem ou +30 min). Enquanto durar a pausa, nenhuma chamada sai. O worker mostra "pausado" e retoma sozinho.
- Logs: um JSON por chamada em `data/logs/claude/<dia>/` + tabela `claude_calls` (duração, tokens, tentativas, sucesso).
- Config: campo de tema + botão **"Testar: pedir 3 títulos"**, aviso de pausa com "Retomar agora" e consumo do dia.
- Testado de verdade: `npm run test:claude` (limite, pausa, 3 títulos, nova tentativa) passou; o botão/API devolveu 3 títulos em ~5 s; a pausa devolve 429 sem chamar o Claude; o worker pausa e retoma.

FASE 2 CONCLUIDA — motor Claude (headless, zod, nova tentativa, pausa por limite do Pro, logs) e botão de teste na Config funcionando (devolve 3 títulos). Nada pendente para o dono nesta fase.

## Fase 4 — Moldes (01/12/2026)

- `lib/templateSchema.ts` (tipos + zod, usado também pela interface) e `lib/templates.ts` (banco): todos os campos do CLAUDE.md — nome, canal, nicho, idioma, objetivo, público, duração-alvo (8–60 min), voz edge-tts + velocidade, estilo visual (`documentario`/`keynote`/`terminal`), regras de roteiro (gancho, estrutura, CTA de inscrição e momento), thumbnail (preset + detalhes), produto (nome, link, frase, momento), conteúdo sintético realista, legendas queimadas, observações, links de referência. Um molde por canal (o banco recusa dois).
- `lib/voices.ts`: lista de vozes do edge-tts (cache de 7 dias em `data/cache/`, lista reserva se faltar internet) e botão **“Ouvir amostra”** que gera um MP3 curto com a voz e a velocidade escolhidas.
- `lib/templateAuto.ts`: modo automático — descrição + links → `claude -p` com WebSearch/WebFetch → rascunho normalizado (idioma, voz do idioma certo, duração, URL do produto só se válida) → o dono revisa no mesmo formulário e salva.
- Telas: `/moldes` (cards), `/moldes/novo` (manual), `/moldes/auto` (automático → revisão), `/moldes/[id]` (editar/apagar). APIs em `app/api/templates` e `app/api/voices`.
- Testado de verdade: `npm run test:templates -- --auto` passou (validação, CRUD, um-por-canal, 318 vozes, MP3 de amostra, molde automático com web em 85 s); pela API HTTP: criar/editar/apagar, amostra de áudio e molde automático (18 s); telas abertas no Chrome sem erros; `next build` ok.

FASE 4 CONCLUIDA — aba Moldes com modo manual (formulário completo, amostra de voz) e automático (Claude com web gera, o dono revisa e salva), tudo testado. Pendente: ligar o molde a um canal só depois que existir o “Conectar canal” (Fase 7); por enquanto o molde fica “sem canal”. Nada exige ação do dono nesta fase.

## Fase 5 — Produção (01/12/2026)

- Pipeline do worker (`worker/pipeline.ts` + `worker/steps/*`), cada etapa grava em `data/jobs/<id>/` e é retomável: `research` (Claude com web → ângulo original e capítulos), `script` (cenas em `scenes.json`, em blocos de até ~7 min para vídeos longos, CTA e produto no momento do molde), `voice` (edge-tts por cena → `narration.wav`, `subtitles.json/.srt`, `timeline.json`), `visuals` (Pexels/Pixabay se houver chave, Wikimedia Commons e Openverse; filtro de relevância; licença e autor em `credits.json`), `render` (Remotion em pedaços de 2 min → FFmpeg junta e mistura narração + música com ducking; legendas queimadas opcionais).
- Estilos `documentario` (Ken Burns, cartões, citações), `keynote` (slides limpos, listas, números) e `terminal` (texto digitado) com a mesma estrutura de cenas.
- Aba Produção: fila, “Produzir tudo”, etapa atual com barra de progresso, log por job, refazer a partir de uma etapa, cancelar, player do vídeo pronto.
- Config: nova seção Produção (chaves Pexels/Pixabay, pasta e volume da música).
- Robustez: worker grava log em `data/logs/worker.log` e não quebra se o terminal que o abriu for fechado (era a causa do erro “service was stopped”/“Failed to launch the browser”); bundle do Remotion refeito quando os estilos mudam; roteiros longos pedem ~12% mais palavras para não ficarem curtos.
- Testado de verdade no Windows: vídeo curto (2 min 15 s, documentario); vídeo longo de **9 min 21 s** (48 cenas, 46 imagens com crédito, narração, música de teste com ducking, legendas) renderizado em 12,6 min sem travar; keynote e terminal renderizados (o terminal pela fila do worker); todos 1920x1080 30 fps + AAC; `next build` e lint ok.

FASE 5 CONCLUIDA — pipeline completo (pesquisa, roteiro em capítulos, voz, imagens com créditos, render longo em pedaços com música e legenda) e os 3 estilos funcionando, com progresso na aba Produção. Pendente (ver docs/PENDENTE.md): colocar músicas de verdade em `assets/music/` (testei com um tom gerado) e, opcional, chaves grátis Pexels/Pixabay para imagens melhores. O vídeo longo de teste saiu com 9 min 21 s (pedido 10); o roteiro agora pede um pouco mais de texto para chegar mais perto.

## Fase 6 — Thumbnail e metadados (01/12/2026)

- Duas etapas novas no pipeline do worker (depois do render), retomáveis como as outras: `thumbnail` e `metadata` (`worker/steps/thumbnail.ts`, `worker/steps/metadata.ts`; lista de etapas em `lib/steps.ts`).
- **Thumbnail:** composição `Thumbnail` 1280x720 no Remotion (`remotion/thumbnail/Thumbnail.tsx`) com os 4 presets do molde — impacto, minimalista, comparação (VS) e número grande — texto que se ajusta sozinho ao espaço, palavra em destaque colorida e etiqueta. O Claude (sonnet, ~5 s) cria 3 opções (texto, preset, cor, imagem do próprio vídeo) seguindo o estilo do molde; `renderStill` gera JPGs < 2 MB em `data/jobs/<id>/thumbnails/` (opções em `thumbnails.json`).
- **Metadados:** o Claude (~8 s) escreve 3 títulos (≤ 100 caracteres), o texto de abertura, 12–25 tags e 3 hashtags. A descrição é montada pelo código: abertura + frase e link do produto do molde + capítulos pelos tempos reais das cenas (0:00, mínimo 10 s cada) + créditos das imagens (autor, licença, fonte; encolhe sozinho para caber em 5000 caracteres, mantendo o link de quem exige atribuição CC BY) + hashtags. Rótulos no idioma do molde. Tags limitadas a 500 caracteres; sem `<` `>`. Salvo em `metadata.json` e na tabela `videos`.
- **Aba Upload:** lista dos vídeos prontos com a thumbnail escolhida; “Revisar e editar” abre o player, título (com as 3 opções clicáveis), descrição e tags com contadores de limite, “Salvar textos”, “↻ Remontar descrição” (sem Claude) e “✨ Novos títulos/descrição”. Thumbnails: escolher, editar (layout, texto, destaque, etiqueta, cor, imagem de fundo escolhida entre as imagens do vídeo) e renderizar de novo, nova variação, enviar imagem própria (cortada para 16:9, < 2 MB), apagar e “✨ Novas thumbnails (Claude)”. Vídeos antigos ganham o botão “Gerar thumbnail e metadados”.
- Bundle do Remotion agora fica em cache no disco (`data/cache/remotion-bundle/`) e é reaproveitado pelo worker e pelo re-render de thumbnail (renderizar de novo leva ~3 s).
- Testado de verdade no Windows: `npm run test:packaging -- --offline` (funções de capítulos/descrição/tags/créditos + render dos 4 presets) passou; os 4 vídeos de teste da Fase 5 (2 min documentario/keynote/terminal e o de 9 min 21 s com 46 imagens) receberam thumbnails e metadados pelo worker real (~15 s cada); todas as ações da aba Upload testadas pela API e a tela aberta no Chrome (sem erros no console); `tsc`, `eslint` e `next build` ok.

FASE 6 CONCLUIDA — thumbnails (3 opções por vídeo, 4 layouts, renderStill) e metadados (3 títulos, descrição com capítulos, link do produto, créditos das imagens e hashtags, tags) gerados pelo worker e tudo editável na aba Upload (inclui trocar imagem/texto da thumbnail, enviar imagem própria e remontar a descrição sem Claude). Pendente: nada exige ação do dono; o agendamento/envio pelo Chrome fica para a Fase 7. Limitação conhecida: o Claude escolhe a imagem da thumbnail pelo nome do arquivo (não vê a foto), então vale conferir e trocar na aba Upload se precisar.
