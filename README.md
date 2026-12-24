# 🧞 Gênio — da ideia ao vídeo no YouTube

App para **Windows** que leva um vídeo da ideia até o YouTube quase sozinho:
caça ideias que estão explodindo → escreve o roteiro → gera a voz → busca imagens → edita → faz thumbnail e títulos → agenda no seu canal pelo seu Chrome → mostra os números num painel.

Tudo roda **no seu PC** e é **grátis**. Você só precisa de uma assinatura de IA que provavelmente já tem:

| IA | Assinatura | Programa que o Gênio usa |
|---|---|---|
| 🟢 **ChatGPT** | ChatGPT Plus ou Pro | Codex CLI (oficial da OpenAI) |
| 🟠 **Claude** | Claude Pro ou Max | Claude Code (oficial da Anthropic) |

Nada de chave de API paga: o Gênio usa o login da sua assinatura.

## Como instalar (uma vez só)

1. Nesta página, clique no botão verde **Code** → **Download ZIP**.
2. Extraia o ZIP numa pasta fácil, por exemplo `Documentos\genio` (clique com o botão direito no ZIP → **Extrair tudo**).
   Evite deixar dentro de Downloads ou do OneDrive.
3. Abra a pasta e dê dois cliques em **`Instalar-Genio.bat`**.
   - Se o Windows mostrar "O Windows protegeu o computador", clique em **Mais informações → Executar assim mesmo**.
4. Abre a janela **Instalando o Gênio**. Clique em **Instalar** e espere (10 a 30 minutos, conforme a internet).
   Ela instala sozinha o que faltar: Node.js, Python, FFmpeg, Google Chrome, as bibliotecas do app, a voz e as vozes locais.
   Quem tem placa de vídeo **NVIDIA com 8 GB** pode dar dois cliques também em `Instalar-Vozes.bat` (opcional, uns 12 GB): são as **vozes do Estúdio**, bem mais naturais, sem mensalidade.
   Se o Windows pedir permissão para instalar (janela de "Deseja permitir…"), clique em **Sim**.
5. No fim, clique em **Abrir o Gênio**. Também aparece um atalho **Gênio** na Área de Trabalho.

Na primeira vez o app abre o **guia de boas-vindas**, que mostra como tudo funciona e conecta a sua IA:
escolha **ChatGPT** ou **Claude** → **Instalar** → **Fazer login** (abre o navegador para você entrar na sua conta) → **Testar**.
Depois dá para voltar ao guia pelo ícone 🧭 no menu.

## Como usar

- **Ideias** — escreva o que procura ("cace 15 ideias de histórias de terror") e veja os vídeos que mais explodiram. Precisa de uma chave grátis do YouTube (o guia ensina a pegar).
- **Moldes** — um molde por canal (voz, estilo visual, ritmo, roteiro, thumbnail). Já vêm 6 prontos: *Stickerman Noir* (animação 2D com cara de filme noturno, para qualquer assunto), *Espantalho* (histórias de fazenda em animação de palitinho), *Frente de Batalha* (documentário de história militar), *Mundo Torto* (humor em palitinho) e dois para Shorts: *Mundo Estranho* (situações absurdas em palitinho) e *Mundo 3D* (animação 3D).
- **Produção** — fila de vídeos. Comece com um vídeo de ~2 minutos para testar.
- **Upload** — confira o vídeo, troque título/thumbnail e agende. O Gênio posta pelo seu Chrome (você conecta o canal uma vez na Config).
- **Painel** — inscritos, views e horas de cada canal.

## Problemas comuns

- **Algo ficou vermelho no instalador:** clique em **Tentar de novo**. Os detalhes ficam em `data\logs\instalacao`.
- **A IA não responde:** abra o 🧭 Guia → passo "Conecte a sua IA" e confira se está ✓ instalado e ✓ logado.
- **"Limite atingido":** a assinatura de IA tem limite por algumas horas. O Gênio pausa sozinho e continua quando o limite volta.
- **Abrir de novo:** atalho **Gênio** na Área de Trabalho (ou `Abrir-Genio.bat` na pasta).

Seus vídeos, canais e chaves ficam só no seu PC, na pasta `data\`. Ela não vai para o GitHub.

## Créditos dos desenhos e movimentos do palitinho

- Mapas dos documentários: fronteiras do [Natural Earth](https://www.naturalearthdata.com) (domínio público), pelo pacote world-atlas; relevo da [NOAA ETOPO 2022](https://www.ncei.noaa.gov/products/etopo-global-relief-model). Animação 3D: [three.js](https://threejs.org) (MIT).
- Desenhos: [Tabler Icons](https://tabler.io/icons) (MIT) e [Game-icons.net](https://game-icons.net) (CC BY 3.0, Lorc, Delapouite e colaboradores). Quando um vídeo usa desenhos do Game-icons, o crédito entra sozinho na descrição.
- Movimentos: "The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217." (conversão para BVH: B. Hahne)
