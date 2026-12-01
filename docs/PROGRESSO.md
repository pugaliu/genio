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
