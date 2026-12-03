# Pendências que dependem do dono

- **Moldes → canal (Fase 4/7):** agora que existe o “Conectar canal”, edite cada molde e escolha o canal dele (campo “Canal do YouTube”). Assim a aba Upload já sugere o canal certo.
- **Canal de teste (Fase 7):** as tentativas de teste deixaram rascunhos privados repetidos no canal “Espantalho Assustado”; apague em Studio → Conteúdo se quiser.
- **Música de fundo (Fase 5):** a pasta `assets/music/` está vazia. Baixe algumas faixas da Biblioteca de Áudio do YouTube (YouTube Studio → menu da esquerda “Biblioteca de áudio” → filtre por “Sem atribuição necessária” → botão de download) e coloque os MP3 em `assets/music/` (ou escolha outra pasta na Config). Sem música, os vídeos saem só com a narração. Nos testes usei um tom de teste gerado pelo FFmpeg, só para conferir a mixagem e o ducking.
- **Imagens melhores (opcional, Fase 5):** com uma chave grátis do Pexels (pexels.com/api) e/ou do Pixabay (pixabay.com/api/docs), o Gênio acha fotos mais bonitas; sem chave ele usa só Wikimedia Commons e Openverse. Cole as chaves na Config.
- **Worker (Fase 5):** para produzir, deixe o worker ligado (`npm run worker` num terminal) e clique em “Produzir tudo” na aba Produção. O que ele faz fica também em `data/logs/worker.log`. Se você mudar algo nos estilos do Remotion, ele refaz o bundle sozinho no próximo render.
- **Thumbnail e metadados (Fase 6):** nada obrigatório. Dicas:
  - O Claude escolhe a imagem de fundo da thumbnail só pelo **nome** da imagem (ele não vê a foto). Às vezes o nome engana (ex.: uma foto de banda chamada “Ultramarine”). Na aba **Upload → Revisar e editar → editar** (na thumbnail), clique na imagem de fundo e escolha outra da lista, depois **Renderizar**.
  - Se você mudar o link/frase do produto no molde depois que o vídeo ficou pronto, clique em **↻ Remontar descrição** (não gasta o Claude).
  - Os vídeos que fizer antes desta fase mostram o botão **“✨ Gerar thumbnail e metadados”** na aba Upload (precisa do worker ligado).
- **Modo noturno (Fase 9):** nada obrigatório. Como usar e cuidados:
  - Coloque os vídeos na fila (aba Produção) e clique em **🌙 Produzir durante a noite**. Se o worker estiver desligado, o Gênio liga ele sozinho em segundo plano (log em `data/logs/worker.log`). O app (`npm run dev`) não precisa ficar aberto no navegador, mas o PC precisa ficar **ligado e na tomada**.
  - Enquanto a noite roda, o Gênio impede o Windows de **suspender** (dormir) sozinho. Ele **não** impede: fechar a tampa do notebook, desligar/hibernar à mão ou o **reinício do Windows Update**. Para evitar o reinício, em Configurações → Windows Update → Opções avançadas → **Horário ativo**, inclua as horas da madrugada.
  - Se o PC reiniciar no meio da noite: abra um PowerShell na pasta e rode `npm run worker` — a noite continua de onde parou (o job em andamento retoma da etapa em que estava).
  - Opcional: marque “Não começar vídeo novo depois das HH:MM” para o PC estar livre de manhã (o vídeo em andamento termina).
  - De manhã, o **resumo** aparece no topo da aba Produção (e um ☀️ ao lado do nome da aba). Também fica salvo em `data/logs/noite/`.
  - O upload/agendamento no YouTube **não** faz parte da noite (é feito na aba Upload, um vídeo por vez).
- **Voz local (Kokoro/Piper):** já instalada neste PC (`pip install kokoro-onnx soundfile piper-tts`) com os modelos em `data/models/` (Kokoro: `kokoro-v1.0.onnx` + `voices-v1.0.bin` do GitHub thewh1teagle/kokoro-onnx; Piper: `pt_BR-faber-medium` e `pt_BR-cadu-medium` do Hugging Face rhasspy/piper-voices). Se apagar a pasta `data/`, baixe de novo. Nos Moldes, as vozes `kokoro:…` e `piper:…` aparecem no topo da lista; ouça a amostra antes de escolher. Elas não dão o tempo exato de cada palavra, então as legendas são distribuídas pelo tamanho do texto (ficam um pouco menos precisas que no edge-tts).
- **Shorts:** o Studio não aceita miniatura personalizada em Shorts; o Gênio pula essa etapa neles.

## V2

- **Fase 0 (documentação):** nada pendente. O `CLAUDE.md` foi reescrito para o estado atual do Gênio; se algo nele não bater com o que você quer, é só ajustar a seção "Restrições do dono".
- **Fase 10 (editor de cenas):** para poupar tempo e limite, não renderizei nenhum vídeo de teste. Quando puder, faça uma conferência rápida com um vídeo **curto** já pronto: aba Upload → "Revisar e editar" → "🎬 Cenas do vídeo" → troque a imagem de uma cena, edite uma frase e clique em **"🎞️ Renderizar de novo"**; o vídeo some da lista enquanto refaz (acompanhe na aba Produção) e volta pronto. Confira a cena mudada no player.
  - Vídeos feitos **antes** do editor são renderizados inteiros na primeira vez (eles não têm a "impressão digital" dos pedaços). Daí em diante, só os trechos de 2 min que mudaram.
  - Frase editada com voz edge-tts precisa de internet (as vozes Kokoro/Piper não).
  - A thumbnail não muda sozinha quando você troca a imagem de uma cena; se quiser, troque o fundo dela no painel de thumbnails ao lado.
- **Fase 11 (Claude vendo as imagens):** nada obrigatório. Para poupar tempo e limite, não produzi vídeo de teste (só 1 chamada real com 4 imagens, que funcionou). Quando puder, produza um vídeo **curto (~2 min)** em estilo com fotos (ex.: documentário) e confira:
  - Na aba **Produção**, no log do job, a etapa **Imagens** termina com "Revisão das imagens: X aprovadas, Y trocadas…".
  - Na aba **Upload → Revisar e editar → 🎬 Cenas do vídeo**, as cenas marcadas com **🔍 trocada** mostram o motivo; veja se a troca fez sentido.
  - Se achar o Claude rigoroso ou frouxo demais, me diga e ajusto as regras (ficam em `lib/imageReview.ts`).
  - Custo: cerca de 1 chamada a cada 48 imagens + 1 se houver reprovadas (aparece como `image-review`/`image-replace` no consumo da Config). Palitinho não gasta.
  - O aviso antigo da Fase 6 ("o Claude escolhe a imagem da thumbnail só pelo nome") não vale mais para vídeos novos: agora ele vê as fotos.

- **Fase 29 (estilos de legenda):** nada obrigatório. Para poupar tempo e limite, não produzi vídeo nem fiz envio de teste. Quando puder:
  - Em **Moldes → (um molde) → Legendas**, passe o mouse nos cartões para ver cada estilo animando, escolha um e ajuste fonte, cores, posição e palavras por vez na prévia. Marque **"Queimar a legenda no vídeo"** (nos Shorts ela sempre aparece) e salve. O molde continua com a legenda antiga até você escolher outro cartão ("Do estilo visual" é o padrão).
  - Produza um vídeo **curto (~2 min)** com esse molde e confira a legenda no player. Vídeos já prontos só mudam se você renderizar de novo.
  - **"✨ Criar estilo de legenda":** escreva como quer a legenda ou envie um print de um vídeo que você gosta. Gasta **1 chamada** do seu limite. Ainda não testei com o Claude de verdade (dá para testar com `npm run test:captions -- --live`). Se gostar, clique em **⭐ Salvar na galeria** para usar em outros moldes.
  - **Enviar .srt ao YouTube:** marque "Enviar a legenda (.srt) ao YouTube" no molde e faça um envio de teste como **Privado** no canal de teste, com "Revisar antes de agendar" ligado. Na revisão, confira na janela do Chrome (passo "Elementos do vídeo" → Legendas) se a legenda entrou. Os botões desse diálogo do Studio eu não consegui ver de verdade; se der aviso "Não consegui enviar a legenda", me mande os screenshots de `data/logs/upload/` (pasta do envio, arquivo `legenda`) que eu ajusto. Mesmo se falhar, o vídeo é enviado normalmente e dá para pôr a legenda depois no Studio → Legendas.

- **Fase 23 (ritmo da história, escala 1 a 5):** nada obrigatório. Para poupar tempo e limite, não produzi vídeo de teste (só testes automáticos e 2 imagens estáticas). Quando puder:
  - Em **Moldes → (um molde) → Estilo de edição**, o "Ritmo da história" agora vai de **1 (bem calmo) a 5 (frenético)**. Seus moldes antigos foram convertidos sozinhos: calmo → 2, médio → 3, rápido → 4 (o Espantalho ficou no 3). Escolher um estilo pronto também ajusta o ritmo.
  - Produza um vídeo **curto (~2 min)** e confira: no log da etapa **Voz** aparece "velocidade … conforme o ritmo"; no **Render**, "Efeitos sonoros do ritmo: X whoosh, Y impacto(s)". No player, os trechos mais intensos (clímax) devem soar um pouco mais rápidos e animados, com cortes mais curtos e um "zoom de impacto" na troca de cena (ritmos 4 e 5).
  - Os efeitos sonoros (whoosh e batida grave) são **gerados pelo FFmpeg**, sem baixar nada; ficam em `data/cache/sfx/`. No ritmo 1 não há efeitos. Se achar alto/baixo demais ou não gostar do som, me diga (volume em `SFX_VOLUME`, `worker/steps/render.ts`). A Fase 25 vai trazer uma biblioteca maior de efeitos e marcar no roteiro onde entra cada um.
  - Tom e volume da voz por ritmo só funcionam com as vozes **edge-tts**; Kokoro e Piper mudam só a velocidade.
  - Vídeos já prontos só mudam se você renderizar de novo (com ritmo 3 nada muda neles).

- **Fase 27 (nota de qualidade com corte):** nada obrigatório. Para poupar tempo e limite, não produzi vídeo de teste e não fiz nenhuma chamada real ao Claude (só testes automáticos com o "Claude" simulado e a grade de quadros montada a partir do vídeo do Espantalho, que ficou boa). Quando puder:
  - A nota vem **ligada** em todos os moldes (o Espantalho também), com **nota de corte 7** e **até 2 refeitas**. Para mudar ou desligar: **Moldes → (um molde) → Nota de qualidade**.
  - Produza um vídeo **curto (~2 min)** e confira: no log do job aparece a etapa **Nota de qualidade** com as notas; na aba **Upload → Revisar e editar**, o cartão **⭐ Nota de qualidade** mostra a nota de cada critério, o que o Claude achou e o que o Gênio refez sozinho.
  - Se o vídeo ficar abaixo do corte em algo, o Gênio reescreve as frases fracas (a voz e o render são refeitos no seu PC, só dos trechos que mudaram — mas se o gancho mudar, os trechos seguintes mudam de tempo e o render do vídeo inteiro é refeito), troca imagens, refaz a thumbnail/títulos. Isso leva alguns minutos a mais.
  - **Gasto do limite:** 1 chamada por vídeo quando passa direto; cada refeita custa 1 avaliação a mais (+1 se refizer a thumbnail, +1 se refizer os títulos). A cada 3 notas automáticas, o molde atualiza as regras aprendidas (+1 chamada). Aparece como `quality` e `edit-learning` no consumo da Config.
  - O Claude **não ouve** o áudio: a nota de "voz" vem do texto (frases fáceis de falar) e dos tempos (palavras por minuto, pausas). Se achar o Claude rigoroso ou frouxo demais, mude a nota de corte ou me diga para ajustar o prompt (`lib/quality.ts`).
  - Vídeos que já estavam prontos não têm nota; no cartão, **🔍 Avaliar de novo** dá a nota (1 chamada, não muda o vídeo). O mesmo botão serve depois de você editar cenas.
  - Um vídeo abaixo do corte continua aparecendo como pronto (com o aviso ⚠️ no cartão); ele **não** é bloqueado na fila de upload. Se preferir que fique fora da fila automática, me diga.

- **Fase 12 (mais estilos + aprender estilo):** nada obrigatório. Para poupar tempo e limite, não produzi vídeo de teste e não fiz chamada real ao Claude (só testes automáticos com o "Claude" simulado e imagens estáticas, conferidas a olho). Quando puder:
  - **Estilos novos:** em **Moldes → (um molde) → Estilo de edição** aparecem 4 cartões novos: **Adesivos coloridos** (sticker), **Desenho à mão** (quadro a quadro), **Cartoon anos 30** e **Aurora glass**. Passe o mouse para ver a prévia. Produza um vídeo **curto (~2 min)** com cada um que te interessar e confira no player.
  - **Aprender estilo:** em **Moldes → 🎓 Aprender estilo**:
    1. Abra um vídeo de que você gosta e tire **5 a 10 prints** (tecla `Win + Shift + S`) de momentos diferentes: abertura, foto, texto na tela, lista, legenda.
    2. Crie uma pasta dentro de `C:\Users\pugaliu\Documents\genio\data\aprender-estilo\` (ex.: `meu-estilo`) e salve os prints lá — ou, na tela, use "…ou escolha os arquivos".
    3. Escolha a pasta, dê um nome (opcional), escreva o que gostou no vídeo e clique em **🎓 Aprender estilo**. Gasta **1 chamada** do seu limite (~1 min).
    4. A **prévia de 20 s** começa sozinha (leva 1–3 min no seu PC, sem gastar limite; "🎞️ Gerar prévia de novo" refaz, e dá para marcar "como Short"). Se gostar, **✅ Aprovar**; se não, **🎨 Ajustar à mão** (grátis) ou escreva o que mudar em **✏️ Ajustar** (1 chamada) e gere a prévia de novo.
    5. Depois de aprovado, o estilo aparece no **Estilo de edição** de todos os moldes. Escolha-o num molde e produza um vídeo curto para conferir.
  - A prévia de 20 s ainda **não foi renderizada como vídeo** aqui (só a imagem dela); se der erro ao gerar, a mensagem aparece no cartão do estilo — me mande.
  - O estilo aprendido é uma **receita** (cores, fontes, molduras, texturas, animações) montada com as peças que o Gênio sabe desenhar. Ele imita o **jeito** do vídeo, não copia logotipos, personagens nem desenhos próprios; o que não deu para imitar aparece na nota do estilo.
  - Para testar o aprender com o Claude de verdade sem a tela: `npm run test:learn-style -- --live` (1 chamada).


- **Fase 24 (movimento, biblioteca do palitinho e FPS):** nada obrigatório. Para poupar tempo e limite, não produzi vídeo de teste e não fiz chamada real ao Claude (só testes automáticos com o "Claude" simulado e imagens estáticas, conferidas a olho). Quando puder:
  - **Movimento:** em **Moldes → (um molde) → Estilo de edição** apareceu **"Movimento"** (Parado, Leve, Médio, Forte). Todos os moldes — inclusive o Espantalho — ficaram no **Médio**: câmera passeando, partículas, textos entrando palavra por palavra e saindo no fim da cena; no palitinho, vaga-lumes, folhas, pássaros e poeira. Se preferir o visual de antes, escolha **Parado**. Produza um vídeo **curto (~2 min)** e confira no player; se achar exagerado ou fraco, me diga em qual estilo.
  - **Quadros por segundo:** no mesmo lugar, **12, 24, 30 ou 60** (padrão 30). 12 dá cara de animação feita à mão; 60 fica bem fluido mas o render demora **cerca de 2x** e o arquivo fica maior. Vale para vídeos **novos** (os prontos mantêm o fps deles). Ainda não renderizei um vídeo inteiro a 12/24/60 — só imagens estáticas (que bateram com as de 30). Faça um vídeo curto a 24 ou 60 e confira se a voz continua batendo com a imagem.
  - **Biblioteca do palitinho:** em **Moldes → 🧩 Biblioteca do palitinho** você vê tudo que o palitinho sabe desenhar. Quando um roteiro de palitinho pedir algo que não existe (ex.: um cemitério, um dragão), o Claude cria a peça na etapa **Imagens** (gasta **1 chamada**, +1 se precisar corrigir; aparece como `stick-pieces` no consumo da Config), o Gênio confere desenhando uma imagem e guarda. Se a peça não passar, a cena usa a peça pronta mais parecida (nada trava). No log do job aparecem as linhas "Biblioteca do palitinho: …".
  - Dá para criar uma peça à mão na mesma tela (nome + como é → **✨ Criar peça**, 1 chamada, 1–2 min). Ainda não testei com o Claude de verdade: a primeira peça real pode sair simples ou torta; se sair ruim, apague (🗑️) e me mande a imagem que eu ajusto as instruções (ficam em `pieceGuide`, `lib/stickLibrary.ts`).
  - As peças novas são **desenhos simples de formas** (como o resto do palitinho), não ilustrações detalhadas.
