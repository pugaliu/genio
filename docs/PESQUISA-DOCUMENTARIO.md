# Documentário: o que veio do vídeo de referência

Vídeo indicado pelo dono: https://www.youtube.com/watch?v=1dYjXP16_4w (canal BMA, 12:51). O autor mede quadro a quadro um canal de ciência e monta outro, de países, com a mesma estrutura e cara própria. Lido pela legenda e pelas miniaturas públicas da linha do tempo; nada do vídeo foi baixado ou reaproveitado.

## O que entrou

| No vídeo | No Gênio |
|---|---|
| A pergunta aparece na tela antes da voz | `punch` na cena 1 e 0,9 s de silêncio antes da narração |
| Abre em algo do dia a dia e cresce a cada cena (15 s) | regra "escalada" no roteiro |
| Texto de 1 a 5 palavras, grosso, sempre trocando | `punch` nas fotos |
| A palavra ganha cor e tranco quando a voz diz | `punchWord`, pelo tempo real da voz |
| Câmera nunca para, sem corte seco | foto vira detalhe por dissolvência; globo e desenhos com deriva |
| Globo 3D iluminado que viaja até o país | cena `map` com lat/lon |
| Comparar tamanhos lado a lado com medida | cena `compare` |
| Corte do terreno em camadas com régua | cena `section` |
| Países com relevo de verdade | sombra do relevo no globo e corte do terreno entre dois lugares (`section` com `route`), com altitude real |
| Número gigante com explicação pequena | cena `stat` |
| Uma cor de fundo, um destaque, letra e uma linha próprias em toda cena | identidade por canal: 10 cores, 6 letras, 6 linhas |
| Dois fatos que não combinam; cada resposta abre outra dúvida; cena real com data; fatos com fonte | regras de pesquisa e roteiro |
| Título: o conhecido + o que deveria acontecer e não aconteceu, sem parênteses | regra nos títulos |

## O que ficou de fora

- **Fotos por IA no Google Flow:** é manual, no site. O Gênio segue com fotos livres.
- **Fish Audio:** pago para monetizar. O Gênio tem as vozes do Estúdio.
- **As cores e a linha do autor** (vinho com amarelo, traço-ponto): copiar a cara de outro canal é o risco que ele mesmo aponta.

Fronteiras: Natural Earth, domínio público.

Relevo: [NOAA ETOPO 2022](https://www.ncei.noaa.gov/products/etopo-global-relief-model), 60 segundos de arco (~1,8 km por ponto). O original (466 MB) fica em `data/relief/`, fora do git; o projeto leva a sombra pronta (`public/relief/`, 16 MB) e a altitude reduzida (`assets/relief/elev.png`, 22 MB). Sem o original, o corte usa a reduzida. Recriar: `npx tsx scripts/build-relief.ts`. Limite: picos isolados saem mais baixos que o número oficial, porque cada ponto cobre ~1,8 km.
