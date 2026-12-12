# Gênio v2 — melhorias (atualizado em 03/12/2026 a partir do código real)

Mesmas regras do CLAUDE.md: só Claude Pro, nada pago, postagem pelo Chrome.
Cada fase diz o que **já existe** (não refazer) e o que **falta**. Antes de mexer, leia o código citado.

## Estado atual (o que já está pronto além das Fases 1–9)

- **Fase 8 — Painel:** leitura diária do Analytics no Studio (`lib/analytics.ts`, `lib/studio/analytics.ts`) + vendas manuais. Falta só registrar no `docs/PROGRESSO.md`.
- **Fila automática de upload** (`lib/studio/queue.ts`): envia um vídeo por vez, sozinho.
- **Shorts:** formato Short na Produção e "fazer Short" a partir de um vídeo longo (`worker/steps/clip.ts`).
- **7 estilos visuais:** documentário, keynote, terminal, colagem, pixel, livro pop-up e palitinho (com fazenda, espantalho narrador, zumbis, poses e humores). Prévias em `public/style-previews/`.
- **Estilo de edição no molde:** 9 presets, ritmo (calmo/médio/rápido), transição, zoom, quantidade de texto, volume da música, regras escritas e **regras aprendidas com 👍/👎** (`lib/editLearning.ts`).
- **Vozes locais:** Kokoro e Piper além do edge-tts (`worker/tts_local.py`).
- **Produto ↔ molde:** sugerir produtos para um molde e criar moldes a partir de um produto (`lib/productAuto.ts`, `/moldes/produto`).
- **Atalho na Área de Trabalho** com ícone (`launcher/`).

---

## Fase 0 — Atualizar a documentação

> Execute a Fase 0: o CLAUDE.md ainda é o da v1 (fala em 3 estilos, só vídeos longos etc.). Reescreva o CLAUDE.md para refletir o código atual (estilos, presets de edição, Shorts, vozes locais, fila de upload, painel, aprendizado por avaliação, produto ↔ molde, launcher), mantendo as restrições do dono. Registre a Fase 8 no docs/PROGRESSO.md com o que o código já faz. Não mude código.

## Fase 10 — Editor de cenas (ainda não existe)

> Execute a Fase 10: na aba Upload, linha do tempo do vídeo em cenas (miniatura + narração). Por cena: trocar a imagem (nova busca, escolher entre opções ou enviar a minha), tirar a cena, editar a frase (regera só o áudio dela). Botão "Renderizar de novo" refazendo só o necessário. Para o estilo palitinho, permitir trocar cenário/ação/humor da cena.

## Fase 11 — Claude enxergando as imagens (ainda não existe)

Hoje a relevância é só por texto (`lib/images.ts`) e a thumbnail escolhe imagem pelo nome (`worker/steps/thumbnail.ts`).

> Execute a Fase 11: use a visão do Claude (`claude -p` lendo os arquivos de imagem, em lotes/grades para gastar pouco) para aprovar cada imagem antes do render e para escolher a melhor imagem da thumbnail. Reprovadas são trocadas automaticamente.

## Fase 12 — Mais estilos + "aprender estilo" (parcial)

Já existem 7 estilos. Faltam:

> Execute a Fase 12: adicione os estilos sticker, quadro a quadro, cartoon anos 30 e aurora glass (mesma estrutura de cenas, com prévia em public/style-previews e preset de edição). Depois o "Aprender estilo": eu coloco 5 a 10 prints de um vídeo de referência numa pasta, o Claude analisa e cria um estilo novo, com prévia de 20 s para eu aprovar.

## Fase 13 — Criador de infoproduto + divulgação (parcial)

Já existe: sugestão de produtos e moldes a partir de produto. Falta:

> Execute a Fase 13: aba Produtos: para um molde, o Claude sugere ideias de infoproduto (e-book, checklist, guia, planner, minicurso em vídeo); eu escolho; ele faz o sumário para eu aprovar e escreve capítulo por capítulo (salvando o progresso se o limite do Pro acabar); gera PDF diagramado pelo Chrome, capa PNG, mockup e texto de vendas. Também: CTA animado na tela no Remotion no momento do molde, comentário fixado com o link ao postar e link com `utm` diferente por canal. No final, passo a passo para cadastrar na Kiwify (vai para docs/PENDENTE.md).

## Fase 14 — Vendas da Kiwify no Painel (parcial)

Já existe: vendas manuais. Falta:

> Execute a Fase 14: importar o CSV de vendas da Kiwify (arrastar o arquivo), sem duplicar, separando por canal pelo `utm` da Fase 13. Se a conta Kiwify tiver API, deixe a sincronização pronta e anote o que falta em docs/PENDENTE.md.

## Fase 15 — Kit do canal (feita em 03/12/2026, ver PROGRESSO)

> Execute a Fase 15: botão "Montar canal" no molde: banner 2560x1440, foto de perfil, texto do "Sobre", marca d'água e 3 playlists. Mostra para eu aprovar e aplica no Studio pelo Chrome (com o perfil do canal).

## Fase 16 — Responder comentários (com aprovação)

> Execute a Fase 16: pelo Chrome, ler comentários novos de cada canal no Studio; o Claude escreve respostas no tom do canal; lista para eu aprovar/editar/descartar; só então responde. Limite diário por canal. Nunca responder sem aprovação.

## Fase 17 — Shorts (parcial)

Já existe: Short do zero e Short a partir de vídeo longo. Falta:

> Execute a Fase 17: (1) caçada de Shorts virais na aba Ideias (hoje a busca exclui Shorts); (2) gerar 3 Shorts de uma vez de um vídeo longo, com legenda grande e chamada para o vídeo longo; (3) colocar os Shorts na fila automática de upload.

## Fase 18 — Achar nicho

> Execute a Fase 18: na aba Ideias, modo "Achar nicho": tema amplo → canais pequenos com outliers agrupados por subnicho → o Claude avalia (produto para vender, facilidade com os estilos do Gênio, idioma) → botão "Criar molde a partir deste nicho".

## Fase 19 — Traduzir vídeo pronto

> Execute a Fase 19: botão "Traduzir para…" num vídeo pronto: traduz o roteiro, gera a voz no idioma, refaz legendas, thumbnail e metadados e manda para a fila de upload de outro canal.

## Fase 20 — Bot no Telegram

> Execute a Fase 20: bot do Telegram só para mim: avisa vídeo pronto, fim da noite e falhas, com botões para aprovar upload e iniciar a produção noturna. O passo a passo do BotFather vai para docs/PENDENTE.md.

## Fase 21 — Música por clima (feita em 03/12/2026, ver PROGRESSO)

Hoje a música é sorteada da pasta (`lib/music.ts`).

> Execute a Fase 21: organize assets/music em pastas por clima; o roteiro marca o clima de cada capítulo e o render usa a pasta certa, com transição entre faixas. Botão na Config para importar e classificar músicas baixadas.

---

# Ideias do dono (02/12/2026)

Referência: https://youtu.be/ZBE7JIoPTtQ

## Fase 22 — Moldes e estilos como skills

> Execute a Fase 22: transforme cada estilo, preset de edição e molde em skills (pasta com instruções + código + exemplos) que se complementam; o molde combina skills de estilo, voz, música, legenda e thumbnail. Índice de skills consultado antes de produzir. Sem quebrar os moldes existentes (migração).

## Fase 23 — Ritmo da história (parcial)

Já existe: ritmo calmo/médio/rápido controlando o tamanho das cenas. Falta:

> Execute a Fase 23: troque por uma escala de 1 a 5 (migrando os moldes atuais) que controla também quantidade de animações e efeitos sonoros, velocidade e entonação da voz e transições. O roteiro marca o ritmo de cada trecho (acelera no clímax).

## Fase 24 — Animação fluida e biblioteca que cresce (parcial)

Já existe: palitinho com poses, cenários e ameaças fixos. Falta:

> Execute a Fase 24: deixe todos os estilos mais dinâmicos (câmera, partículas, elementos entrando/saindo, texto animado). Transforme cenários, ações, objetos e personagens do palitinho numa biblioteca em arquivos separados; quando um roteiro pedir algo que não existe, o Claude cria a peça, valida com renderStill e guarda para reutilizar. FPS configurável no molde (12, 24, 30, 60).

## Fase 25 — Efeitos sonoros e músicas em código (feita em 03/12/2026, ver PROGRESSO)

> Execute a Fase 25: biblioteca de efeitos sonoros e trilhas simples gerados por código (FFmpeg/síntese), catalogados por clima; o roteiro marca onde entra cada efeito; se faltar um som, o Claude cria e guarda.

## Fase 26 — Vozes com entonação e por personagem (parcial)

Já existe: edge-tts, Kokoro e Piper. Falta:

> Execute a Fase 26: (1) pesquise os modelos de voz open-source mais populares e confira licença comercial, português, controle de emoção e se rodam neste PC; anote os 5 melhores com o estilo de cada um em docs/VOZES.md (baixar modelos pesados só se couber; senão vai para PENDENTE). Candidatos: Chatterbox Multilingual, Kokoro, Orpheus, XTTS-v2, F5-TTS, Fish Speech, Dia. (2) Biblioteca de vozes com amostras. (3) Entonação por frase: o roteiro marca a emoção (30+ situações) e o Gênio ajusta voz, velocidade, pausas e ênfase. (4) Uma voz por personagem. Nada de clonar voz de pessoa real.

## Fase 27 — Nota de qualidade com corte (parcial)

Já existe: avaliação 👍/👎 do dono que vira regra aprendida. Falta:

> Execute a Fase 27: avaliação automática pelo Claude (quadros do vídeo em grade, roteiro, thumbnail, título) com nota 0–10 por critério (gancho, ritmo, imagem×narração, dinamismo, voz, thumbnail, título). Nota de corte no molde; abaixo dela, refaz só as partes fracas (até 2 vezes). O resultado também alimenta as regras aprendidas.

## Fase 28 — Caçada gringa e thumbnails com contexto (feita em 03/12/2026, ver PROGRESSO)

Hoje o país só entra se o pedido citar (`lib/ideas.ts`).

> Execute a Fase 28: (1) caçada prioriza conteúdo gringo por padrão (EUA e outros), com opção de mudar. (2) Antes de criar thumbnails, o Claude analisa as thumbs dos outliers do mesmo nicho e cria no mesmo padrão de sucesso, no estilo visual do canal. Inspiração, nunca cópia (risco de strike e de "conteúdo reutilizado").

## Fase 29 — Legendas: estilos (parcial)

Já existe: liga/desliga legenda queimada. Falta:

> Execute a Fase 29: galeria de estilos de legenda com prévia (karaokê, palavra destacada, caixa com fundo, contorno estilo Shorts, minimalista, cinema, máquina de escrever, ênfase em palavras-chave e outros), opções por estilo (fonte, tamanho, cores, posição, palavras por linha, animação), "Criar estilo de legenda" a partir de descrição ou print, e opção de enviar .srt ao YouTube em vez de queimar.

---

# Ideias futuras do dono

## Fase 30 — Títulos inteligentes (FUTURA, pedida em 07/12/2026)

Hoje o Claude escreve 3 títulos a partir do roteiro, e eles saem genéricos ("O Espantalho Viu Tudo: …" se repete em quase todos). Decisão do dono: sem etapa de verificação separada — o modo inteligente tem que acertar de primeira.

> Execute a Fase 30: sistema inteligente de títulos que acerte de primeira, sem chamada extra de verificação (no máximo a mesma 1 chamada que já existe para os metadados). Tudo acontece numa única chamada bem preparada: (1) o código junta antes, sem gastar o Claude, os títulos dos vídeos outliers do mesmo nicho (caçadas da aba Ideias), os títulos com mais views/CTR dos meus canais (Painel) e os últimos 10 títulos do canal; (2) o prompt traz esses exemplos, os padrões que funcionam (curiosidade, número, conflito, promessa, pergunta, contraste, palavra forte no começo), o gancho real do roteiro e o texto da thumbnail; (3) na mesma resposta o Claude pensa em vários ângulos, descarta os genéricos e devolve os 5 melhores já em ordem, cada um com o ângulo usado; (4) o código (sem Claude) bloqueia repetição: descarta os que repetem a abertura ou a estrutura de algum dos últimos 10 títulos do canal e mostra os 3 primeiros que sobrarem; (5) nada de clickbait enganoso: o título precisa ser cumprido pelo vídeo; (6) opções no molde: tamanho máximo, maiúsculas e emojis; (7) aprender com o resultado: comparar o CTR de cada vídeo no Painel com o ângulo usado e guardar nas regras aprendidas do molde quais ângulos funcionam melhor, para os próximos títulos já virem nesse caminho.
