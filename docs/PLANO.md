# Plano de construção do Gênio

Cada fase tem um **prompt pronto** para colar no Claude Code. Faça uma fase por vez e só passe para a próxima quando a anterior estiver funcionando.
Dica: antes de mandar o prompt, aperte `Shift+Tab` até aparecer **plan mode**. O Claude mostra o plano, você aprova, e ele constrói.

---

## Fase 1 — Esqueleto do app

> Leia o CLAUDE.md e o docs/PLANO.md. Execute a Fase 1: crie o app Next.js + TypeScript + Tailwind com as 6 abas (Ideias, Moldes, Produção, Upload, Painel, Config) vazias, o banco SQLite com as tabelas necessárias para todo o projeto, o worker vazio (`npm run worker`) e a tela Config verificando se node, ffmpeg, python, edge-tts e o claude CLI estão instalados. Inicie o git com um .gitignore que exclua `data/`. Rode tudo e me mostre funcionando.

**Pronto quando:** `npm run dev` abre o app em localhost:3000 e a Config mostra tudo verde.

## Fase 2 — Motor Claude

> Execute a Fase 2: implemente `lib/claude.ts` conforme o CLAUDE.md (headless, JSON validado com zod, nova tentativa, detecção de limite do Pro, logs). Crie um botão de teste na Config que pede ao Claude 3 títulos para um tema e mostra o resultado.

**Pronto quando:** o botão de teste devolve 3 títulos.

## Fase 3 — Caçada de ideias

> Execute a Fase 3: me guie passo a passo para criar o projeto no Google Cloud, ativar a YouTube Data API v3 e gerar uma chave de API (só leitura, para buscar ideias; eu nunca fiz isso). Depois implemente a aba Ideias: texto em linguagem natural → Claude converte em parâmetros → busca na API → calcula a pontuação outlier → mostra os cards ordenados, com botão "Adicionar à fila" e cache das buscas.

**Pronto quando:** "cace 10 ideias do nicho aquarismo em inglês" mostra vídeos com pontuação.

## Fase 4 — Moldes

> Execute a Fase 4: aba Moldes com modo manual (formulário com todos os campos do CLAUDE.md) e modo automático (descrição + links → Claude com web gera o molde → eu reviso e salvo).

## Fase 5 — Produção (a parte grande)

> Execute a Fase 5: implemente o pipeline do worker (research → script → voice → visuals → render) e o estilo `documentario` no Remotion. Teste com um vídeo de ~2 minutos. Mostre o progresso de cada etapa na aba Produção.

Depois que o vídeo curto ficar bom:

> Agora faça vídeos longos funcionarem: roteiro em capítulos, render de 10+ minutos sem travar, e adicione os estilos `keynote` e `terminal`. Teste um vídeo de 10 minutos.

**Pronto quando:** sai um MP4 de 10 min com narração, imagens, música e legenda.

## Fase 6 — Thumbnail e metadados

> Execute a Fase 6: thumbnail (renderStill, 2–3 opções) e metadados (3 títulos, descrição com capítulos, link do produto, créditos das imagens, tags). Tudo editável na aba Upload.

## Fase 7 — Upload pelo navegador

> Execute a Fase 7 conforme a seção "YouTube — upload pelo navegador" do CLAUDE.md: instale o Playwright usando o meu Google Chrome, crie o botão "Conectar canal" (um perfil de Chrome por canal, eu faço o login à mão), a conferência do canal certo antes de postar e o upload com agendamento no YouTube Studio, começando no modo "Revisar antes de agendar". Teste primeiro com um vídeo curto como **Privado** num canal de teste.

**Pronto quando:** o Gênio abre o Chrome do canal certo, preenche tudo e o vídeo aparece agendado no Studio.

Quando já tiver confiança:

> Desligue o "Revisar antes de agendar" para o canal X e faça a fila de upload agendar sozinha, um vídeo por vez, com screenshots de cada etapa.

## Fase 8 — Painel

> Execute a Fase 8: aba Painel lendo o Analytics do YouTube Studio pelo navegador (perfil de cada canal), por canal e total, atualização diária, e campo manual de vendas por canal.

## Fase 9 — Modo noturno

> Execute a Fase 9: botão "Produzir durante a noite" que processa a fila inteira, pausa sozinho quando o limite do Claude Pro acaba e retoma depois, com resumo de manhã (o que ficou pronto, o que falhou e por quê).

---

## Depois (opcional)

- Shorts verticais a partir dos vídeos longos.
- Mais estilos (colagem, pixel art, livro pop-up…).
- Voz local melhor (Kokoro/Piper) se o edge-tts parar de funcionar.
