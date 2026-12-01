# Pendências que dependem do dono

- **Moldes → canal (Fase 4):** o campo “Canal do YouTube” do molde já existe, mas só terá opções depois do botão “Conectar canal” (Fase 7), em que você faz o login no Chrome. Até lá, crie os moldes “sem canal” e ligue depois.
- **Música de fundo (Fase 5):** a pasta `assets/music/` está vazia. Baixe algumas faixas da Biblioteca de Áudio do YouTube (YouTube Studio → menu da esquerda “Biblioteca de áudio” → filtre por “Sem atribuição necessária” → botão de download) e coloque os MP3 em `assets/music/` (ou escolha outra pasta na Config). Sem música, os vídeos saem só com a narração. Nos testes usei um tom de teste gerado pelo FFmpeg, só para conferir a mixagem e o ducking.
- **Imagens melhores (opcional, Fase 5):** com uma chave grátis do Pexels (pexels.com/api) e/ou do Pixabay (pixabay.com/api/docs), o Gênio acha fotos mais bonitas; sem chave ele usa só Wikimedia Commons e Openverse. Cole as chaves na Config.
