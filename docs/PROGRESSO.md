# Progresso

## Fase 2 — Motor Claude (01/12/2026)

- `lib/claude.ts`: `runClaude({ prompt, schema, allowWeb, model })` chama o `claude -p` (CLI 2.1.333) direto pelo `claude.exe`, sem shell, prompt pelo stdin, `--output-format json` + `--json-schema` (saída estruturada), `--tools ""` (sem web) ou `WebSearch,WebFetch` (com web). Remove `ANTHROPIC_API_KEY` do ambiente (usa só a assinatura Pro). Modelo padrão `sonnet`.
- Validação com zod; JSON inválido → 1 nova tentativa pedindo correção; depois erro.
- Limite do Pro: detecta a mensagem, grava `paused_until` no banco (horário de volta lido da mensagem ou +30 min). Enquanto durar a pausa, nenhuma chamada sai. O worker mostra "pausado" e retoma sozinho.
- Logs: um JSON por chamada em `data/logs/claude/<dia>/` + tabela `claude_calls` (duração, tokens, tentativas, sucesso).
- Config: campo de tema + botão **"Testar: pedir 3 títulos"**, aviso de pausa com "Retomar agora" e consumo do dia.
- Testado de verdade: `npm run test:claude` (limite, pausa, 3 títulos, nova tentativa) passou; o botão/API devolveu 3 títulos em ~5 s; a pausa devolve 429 sem chamar o Claude; o worker pausa e retoma.

FASE 2 CONCLUIDA — motor Claude (headless, zod, nova tentativa, pausa por limite do Pro, logs) e botão de teste na Config funcionando (devolve 3 títulos). Nada pendente para o dono nesta fase.

## Fase 3 — Caçada de ideias (01/12/2026)

- `lib/youtube.ts`: YouTube Data API v3 só com chave (search.list, videos.list, channels.list), mensagens de erro em português (chave inválida, API não ativada, cota esgotada, restrição errada) e contador da cota do dia (zera no horário do Pacífico).
- `lib/ideas.ts`: texto → `claude -p` (sonnet, sem web) gera os parâmetros (termos no idioma dos vídeos, idioma, período, quantidade, duração mínima 8 min, views mínimas) → busca até 3 termos × 50 vídeos → filtra (duração, views, ao vivo, idioma) → **pontuação outlier** (`lib/outlier.ts`: views ÷ views totais do canal ÷ nº de vídeos) → ordena e grava em `ideas`.
- Cache em duas camadas: mesmo texto reaproveita os parâmetros (não chama o Claude); mesmos parâmetros nas últimas 24 h reaproveitam os resultados (0 cota). Botão "Atualizar" renova só os resultados. Buscas recentes reabrem sem gastar nada.
- Aba Ideias: campo em linguagem natural com exemplos, resumo e parâmetros da busca, cards com thumbnail, pontuação (cor por faixa), views, média do canal, inscritos, duração e data; "Adicionar à fila" (com o molde escolhido, lembrado), "Descartar/Restaurar". Na Produção o job mostra o título do vídeo de referência; apagar o job devolve a ideia.
- Config: seção "YouTube Data API" com passo a passo, testar e salvar a chave, cota usada hoje.
- `getDb` aplica migrações novas mesmo com o servidor dev já aberto (hot reload).
- Testado: `npm run test:ideas` (duração, pontuação, filtros, hash do cache), typecheck, lint, rotas HTTP (sem chave → aviso sem gastar o Claude; chave falsa → mensagem certa). Com a chave real: `npm run test:ideas -- --live` → "cace 10 ideias do nicho aquarismo em inglês" trouxe 10 vídeos ordenados (56× a 10×) em ~10 s, gastando 304 unidades; a repetição veio do cache (0 cota, 0 Claude). Cards conferidos no Chrome.

FASE 3 CONCLUIDA — aba Ideias (texto → Claude → YouTube Data API → pontuação outlier → cards, fila, cache) e chave na Config funcionando. Nada pendente para o dono.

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

## Fase 7 — Upload pelo navegador (01/12/2026)

- `playwright-core` (usa o Google Chrome instalado, não baixa navegador). Config verifica Chrome e Playwright.
- Config → **Canais do YouTube**: um perfil de Chrome por canal em `data/browser-profiles/<slug>/`. **Conectar canal** abre um Chrome NORMAL (sem automação, porque o Google costuma recusar login em navegador automatizado) no Studio; o dono faz login, escolhe o canal e fecha a janela; o Gênio guarda o ID (pela URL do Studio) e o nome (página pública do canal). Opção "Revisar antes de agendar" por canal (ligada por padrão).
- Upload (`lib/studio/upload.ts`, processo separado `scripts/studio.ts`, um por vez): Playwright com o perfil do canal → confere o ID do canal no Studio (canal errado = para sem enviar) → Criar → Enviar vídeos → título → miniatura → descrição → não é para crianças → Mostrar mais (tags, conteúdo alterado/sintético do molde) → Avançar ×3 → visibilidade (Agendar com data/hora no formato do Studio, ou Privado/Não listado/Público) → espera o envio a 100% → no modo revisão espera o dono clicar no botão final. Screenshots + árvore de acessibilidade em `data/logs/upload/<id>-video<id>/`; erro = "precisa de atenção" sem repetir; aviso de limite diário = canal parado até o dia seguinte. Seletores (pt e en) em `lib/studio/selectors.ts`.
- Aba Upload: painel de envio por vídeo (canal, visibilidade, data/hora), progresso ao vivo, aba **Agendados** por canal.
- Testado de verdade: canal de teste conectado ("Espantalho Assustado"); vídeo curto (1:52) enviado como **Privado** em modo revisão → https://youtu.be/-xesjSWITv4. Ajustes feitos com os screenshots: o atalho de URL do diálogo de envio não funciona mais (usa Criar → Enviar vídeos), texto da descrição em pt ("Fale sobre seu vídeo…"), nome do botão "Mostrar mais" ("Exibir configurações avançadas").
- Miniatura pelo botão "Enviar arquivo" da seção Miniatura (precisa do telefone do canal verificado em youtube.com/verify); conferida pelo "Miniatura enviada".
- Teste final: vídeo curto (2:16) **agendado** para 02/12/2026 10:00 em modo revisão, com miniatura, título, descrição, não é para crianças, conteúdo sintético "não" e 21 tags → https://youtu.be/JOAGv8vqb-I. Também enviado como privado com tudo preenchido: https://youtu.be/eMkZrFLyfkk.

FASE 7 CONCLUIDA — Conectar canal (Chrome normal, login do dono), conferência do canal, upload e agendamento no YouTube Studio com "Revisar antes de agendar", screenshots e paradas seguras, testado num canal de teste. Pendente para depois: desligar a revisão e fazer a fila de upload agendar sozinha (segundo prompt da Fase 7 no PLANO).

## Fase 8 — Painel (01/12/2026, registrada em 02/12/2026)

- Aba **Painel** (`app/painel/PainelView.tsx`, API `app/api/painel`): por canal e total — inscritos atuais (com variação em 7 dias), visualizações e horas assistidas dos últimos 28 dias, receita estimada (se o canal tiver), vendas do canal (28 dias e total) e histórico das leituras.
- Leitura pelo navegador (`lib/studio/analytics.ts`): abre o Chrome de cada canal conectado (mesmo perfil do upload, processo `scripts/studio.ts`, uma tarefa de navegador por vez), vai ao Painel do canal no Studio e lê o texto da tela. `lib/analytics.ts` entende números como o Studio mostra em pt e en ("1,2 mil", "3,4 mi", "R$ 1.234,56", "1.2K", "$1,234.56"). Cada leitura vira uma linha em `analytics_snapshots`; se falhar, grava a tentativa como falha e o Painel continua mostrando o último valor bom (com aviso).
- **Atualização diária:** o worker e a abertura do Painel chamam `maybeStartDailyAnalytics()` — lê de novo se a última leitura tiver mais de ~20 h e o navegador estiver livre (não atrapalha upload nem "Conectar canal"). Botão "Atualizar agora" no Painel.
- **Vendas manuais:** formulário por canal (data, quantidade, valor, observação), lista e apagar (`app/api/sales`, tabela `sales`).
- Testado: `npm run test:painel` (14 formatos de número pt/en, leitura de um Painel real em pt e de canais grandes em pt/en, soma das vendas) passou — conferido de novo em 02/12/2026. `npm run test:painel -- --live` lê o Studio de verdade nos canais conectados.

FASE 8 CONCLUIDA — aba Painel lendo o Studio pelo Chrome de cada canal 1x por dia (último valor salvo se falhar), por canal e total, com vendas manuais por canal. Nada exige ação do dono além de conectar os canais (Config).

## Fase 9 — Modo noturno (01/12/2026)

- Botão **🌙 Produzir durante a noite** no topo da aba Produção (com opção “não começar vídeo novo depois das HH:MM”). Cada noite é um registro em `night_runs` (migração 4) com os jobs, eventos (pausas, retomadas, fim de cada job, segunda chance) e o resumo. Lógica em `lib/night.ts`, API em `app/api/night`.
- Worker (`worker/index.ts`): processa a fila inteira; no limite do Claude Pro pausa sozinho e retoma no horário (como antes), e **durante a pausa adianta as etapas que não usam o Claude** (voz, imagens, render) dos outros jobs, parando antes da thumbnail/metadados (`runJob(..., { stopBeforeClaude })`). Fila vazia → dá **uma segunda chance** a cada job que falhou na noite (continua de onde parou; molde apagado não insiste) → encerra e grava o resumo. Horário-limite → não começa vídeo novo, encerra e para a fila.
- **PC sem dormir:** enquanto a noite roda, um PowerShell escondido chama `SetThreadExecutionState` (não mexe nas opções de energia; solta ao terminar ou se o worker morrer). Conferido com `powercfg /requests`.
- Se o worker estiver desligado, o botão **liga ele sozinho** em segundo plano (`lib/workerProcess.ts`); o worker agora se recusa a abrir duas vezes. Se o PC reiniciar, `npm run worker` continua a noite de onde parou.
- **Resumo da manhã:** cartão no topo da Produção (☀️ ao lado do nome da aba até clicar “Ok, li o resumo”): prontos (com link para Upload), com erro (etapa, **por quê** em português simples e o erro original), não terminados e o motivo, pausas pelo limite e tempo parado, chamadas ao Claude. Também salvo em `data/logs/noite/AAAA-MM-DD-noite-N.md`. Durante a noite, o mesmo cartão mostra o andamento ao vivo e o botão “Parar modo noturno”.
- Testado de verdade no Windows: `npm run test:night` (banco temporário: horário-limite, explicações de erro, início/fim, pausas, segunda chance, resumo/arquivo, parada pelo dono, bloqueio de suspensão) passou. Noite real pelo botão/API com o worker desligado (ligou sozinho) e limite do Pro simulado por 8 min: durante a pausa adiantou voz+imagens+render de um job e registrou o erro de outro (voz inválida de propósito); ao acabar a pausa produziu um vídeo novo de 2 min do zero e terminou o adiantado; deu a segunda chance ao que falhou (falhou de novo, como esperado) e encerrou com “2 prontos, 1 com erro, 1 pausa pelo limite do Claude” (16 min, 6 chamadas ao Claude). Segunda noite real testou o horário-limite. Achei e corrigi um bug no “por quê” (o erro do edge-tts fala em “rate limiting” e era explicado como limite do Claude). `tsc`, `eslint` e `next build` ok; tela conferida no Chrome.

FASE 9 CONCLUIDA — botão “Produzir durante a noite”: processa a fila inteira, pausa sozinho no limite do Claude Pro e retoma depois (adiantando voz/imagens/render na pausa), segunda chance para o que falhar, horário-limite opcional, PC sem suspender, worker ligado sozinho, e resumo da manhã (prontos, falhas com o porquê, não terminados, pausas) na aba Produção e em data/logs/noite/. Pendente (docs/PENDENTE.md): nada obrigatório; deixar o PC ligado na tomada e ajustar o “Horário ativo” do Windows Update para ele não reiniciar de madrugada. O upload noturno não entra porque as Fases 3, 7 e 8 ainda não foram feitas.

## V2 — Fase 0: documentação atualizada (02/12/2026)

- `CLAUDE.md` reescrito a partir do código atual: 7 estilos visuais (documentário, keynote, terminal, colagem, pixel, livro pop-up, palitinho com fazenda e espantalho narrador), 9 presets de edição (ritmo, transição, zoom, texto, música, regras escritas e aprendidas com 👍/👎), Shorts (do zero e recortados de vídeo longo), vozes locais Kokoro/Piper, fila automática de upload (horário e frequência por canal), Painel, modo noturno, produto ↔ molde e launcher. Restrições do dono mantidas (Windows, só Claude Pro, `claude -p`, upload só pelo Chrome, pt-BR, nada de antidetecção/senhas/reuso de vídeos) e acrescentado "nada de clonar voz de pessoa real".
- Fase 8 registrada acima (o código já existia desde o commit 8f63316). Cabeçalho da Fase 9 corrigido (tinha sumido).
- Nenhum código mudou. Conferido: `npm run test:painel`.

FASE V2-0 CONCLUIDA — CLAUDE.md reflete o código atual e a Fase 8 está registrada no PROGRESSO. Nada pendente para o dono.

