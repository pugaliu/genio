# Progresso

## Fase 2 — Motor Claude (01/12/2026)

- `lib/claude.ts`: `runClaude({ prompt, schema, allowWeb, model })` chama o `claude -p` (CLI 2.1.333) direto pelo `claude.exe`, sem shell, prompt pelo stdin, `--output-format json` + `--json-schema` (saída estruturada), `--tools ""` (sem web) ou `WebSearch,WebFetch` (com web). Remove `ANTHROPIC_API_KEY` do ambiente (usa só a assinatura Pro). Modelo padrão `sonnet`.
- Validação com zod; JSON inválido → 1 nova tentativa pedindo correção; depois erro.
- Limite do Pro: detecta a mensagem, grava `paused_until` no banco (horário de volta lido da mensagem ou +30 min). Enquanto durar a pausa, nenhuma chamada sai. O worker mostra "pausado" e retoma sozinho.
- Logs: um JSON por chamada em `data/logs/claude/<dia>/` + tabela `claude_calls` (duração, tokens, tentativas, sucesso).
- Config: campo de tema + botão **"Testar: pedir 3 títulos"**, aviso de pausa com "Retomar agora" e consumo do dia.
- Testado de verdade: `npm run test:claude` (limite, pausa, 3 títulos, nova tentativa) passou; o botão/API devolveu 3 títulos em ~5 s; a pausa devolve 429 sem chamar o Claude; o worker pausa e retoma.

FASE 2 CONCLUIDA — motor Claude (headless, zod, nova tentativa, pausa por limite do Pro, logs) e botão de teste na Config funcionando (devolve 3 títulos). Nada pendente para o dono nesta fase.
