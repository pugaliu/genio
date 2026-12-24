# Cenários de animação: de onde vêm

Pedido do dono: um repositório de fundos de animação, porque saíam sempre os mesmos, e uma lógica que varie e entenda o fundo certo.

## Usados (todos CC0, domínio público: pode usar em vídeo monetizado, sem crédito obrigatório)

| Fonte | O que entrou | Link |
|---|---|---|
| Glitch, de Tiny Speck | árvores, montanhas, cavernas, pântano, neve, ruínas, mundo mágico | https://opengameart.org/content/glitch-background-assets |
| Kenney, Background Elements Redux | castelos, pirâmides, palmeiras, cactos, árvores de outono | https://opengameart.org/content/background-elements-redux |
| zuujis-cc0 | panoramas em camadas (campo, cânion, neve, outro planeta) | https://github.com/zuujis-cc0/free-game-assets-backgrounds |

Cidades, ruas e cômodos são desenhados em código: os pacotes grátis de interiores e cidades eram fotos ou tinham traço diferente do boneco.

## Vistos e recusados

- Interiores e cidades avulsos do OpenGameArt: estilos misturados, parte com foto.
- `@streetmix/illustrations`: licença CC BY-SA, que obrigaria a compartilhar igual.

## Recriar

`npx tsx scripts/build-scenery.ts --from <pasta com glitch/, kenney/ e zuujis/>` recorta, reduz, converte para WebP e refaz o índice.
