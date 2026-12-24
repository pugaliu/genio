# Pesquisa: visual noir para o molde "Stickerman Noir" (24/12/2026)

Não achei nenhum estilo, canal ou modelo público chamado "Stickerman Noir" (as buscas trouxeram anúncios de animação de boneco de
palito e trabalhos noir soltos). O molde junta o que as referências têm em comum. Li os resumos das buscas, não as páginas inteiras.

| O que as referências mostram | Onde está no Gênio |
|---|---|
| Sin City: preto e branco duro, com cor só em pontos escolhidos (vestido, sangue); nos quadrinhos, quase sem cinza | cinza em degraus chapados e um vermelho só, no objeto da frase (`remotion/stick/noir.tsx`) |
| Jogos noir em preto e branco com "um pouco de vermelho": cada cor a mais precisa de motivo; a cor marca o momento emocional | `noirCraftLines`: cena sem objeto importante fica sem vermelho |
| Em preto e branco, a leitura vem primeiro: frente, fundo e objetos precisam se separar; a silhueta conta o que é | borda branca de adesivo em personagens e objetos |
| Luz dura, persiana, luz de contorno, muito preto em volta | cone de luz na rua, persiana em lugar fechado, sombra comprida, bordas escuras |
| Genesis Noir: formas simples e muito preto para sugerir em vez de desenhar tudo | um personagem, uma ação, um objeto |
| Boneco de palito funciona em psicologia, história e crime: visual simples + história com curiosidade (fontes de marketing, números não confirmados) | molde universal: assunto real pesquisado na web ou ficção |

## Fontes

- [Colour Culture: a fotografia de Sin City](https://colorculture.org/sin-city-cinematography-analysis/)
- [CGW: The Devil's in the Details (Sin City)](https://www.cgw.com/Publications/CGW/2005/Volume-28-Issue-4-April-2005-/The-Devils-in-the-Details.aspx)
- [Game Developer: a direção de arte de Bloodless](https://gamedeveloper.com/art/deep-dive-behind-the-starkly-stylish-art-direction-of-bloodless)
- [Game Developer: o visual noir de Interrogation](https://gamedeveloper.com/production/how-we-combined-film-and-comics-to-create-the-noir-aesthetic-of-interrogation)
- [Motionographer: bastidores de Genesis Noir](https://motionographer.com/2018/01/17/behind-the-making-of-genesis-noir)
- [Pixune: arte monocromática em jogos e animação](https://pixune.com/blog/monochrome-art-style)
- [PremiumBeat: iluminação de film noir](https://www.premiumbeat.com/blog/lighting-for-film-noir/)
- [FilmLocal: técnicas de luz noir](https://filmlocal.com/filmmaking/film-noir-lighting-techniques/)

## Canal de referência do dono: linguagem visual (24/12/2026)

Cinco vídeos de @SobreviventePalito, 45 a 60 s de cada, vistos em sequência de quadros e medidos com a skill `reverse-engineer-video`:
[1](https://youtu.be/HUlCC02_mNI), [2](https://youtu.be/TuC8rgoKB-0), [3](https://youtu.be/cgRThnR1FHc), [4](https://youtu.be/U0iV_yJL89A), [5](https://youtu.be/4tY1YXvoK9w).
Os trechos foram usados só para análise e apagados. Resultado: **direção de cinema** (`remotion/stick/cine/`, `lib/cineLook.ts`).

| O que o canal faz | No Gênio |
|---|---|
| Fundo ameixa/azul bem escuro, luz âmbar de lâmpada | paletas `noir`, `torto` e `lampiao` (`look.ts`), cenário com correção de cor |
| Cabeça preta redonda, olhos claros que piscam, contorno de luz | `ink.tsx`, com 9 roupas e 12 cores |
| Aberto → médio → rosto sobre fundo desfocado → objeto na tela inteira | `shots.ts` corta a cena sozinho |
| O detalhe conta a história: celular, caderno sendo escrito, crachá, placa, relógio, rota | `stick.insert`, 9 tipos, na palavra dita |
| Corte seco e empurrão lento e constante da câmera | sem emenda em íris; câmera +5,5% por plano |
| "DIA N" e a hora discretos, que somem depois de 3 a 4 s | `CineHud` (no Mundo Torto o contador fica) |
| Figurantes escuros ao fundo, outra pessoa de frente | `crowd` e `partner` |

**Não entrou:** nada de apocalipse zumbi, personagens, cenas, textos ou roteiros do canal. O vermelho único, a chuva e o clima de investigação já eram do molde.
Cada molde tem cara própria: Noir (âmbar e vermelho), Mundo Torto (roxo, turquesa e cores vivas), Espantalho (luz de lampião).
