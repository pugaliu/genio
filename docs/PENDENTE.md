# Pendências que dependem do dono

- **Chave da YouTube Data API (Fase 3):** sem ela a aba Ideias não busca. Passo a passo na aba **Config → YouTube Data API** (grátis, sem cartão). Depois de salvar, teste com "cace 10 ideias do nicho aquarismo em inglês" ou rode `npm run test:ideas -- --live`.
- **Moldes → canal (Fase 4):** o campo “Canal do YouTube” do molde já existe, mas só terá opções depois do botão “Conectar canal” (Fase 7), em que você faz o login no Chrome. Até lá, crie os moldes “sem canal” e ligue depois.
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
  - O upload/agendamento no YouTube **não** faz parte da noite (as Fases 7 e 8 — Chrome/Studio — ainda não foram construídas).
