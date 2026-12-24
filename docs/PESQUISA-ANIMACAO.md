# Pesquisa: animação com o Claude, documentário dark e Shorts (23/12/2026)

44 páginas lidas, 26 delas sobre animação com o Claude, Remotion, SVG ou 3D. As dicas estão com as nossas palavras. Muitas fontes são
blogs de quem vende ferramenta: os números delas (porcentagens de retenção, "duração ideal") **não** viraram meta no Gênio. Entrou o
que várias repetem, o que é princípio de animação ou o que está em documentação oficial.

## O que foi aprendido e onde está no Gênio

| Dica | Onde foi aplicada |
|---|---|
| Planejar antes de desenhar: história em batidas, depois as cenas | `worker/steps/research.ts` (enredo) → `script.ts` |
| Uma ação clara por cena, que se entende sem som; causa e efeito entre cenas | `animationCraftLines` em `lib/craft.ts` |
| Tudo sai do quadro atual, nada de relógio ou sorteio solto | `remotion/toy/`, `remotion/stick/` (regra no topo de `toy/world.tsx`) |
| Entrada rápida que assenta, saída que acelera, deslocamento suave nas pontas; uma curva por tipo de elemento | `remotion/ease.ts`: 7 curvas (`EASE`) e 5 molas (`SPRINGS`), usadas por todos os estilos, pelo palitinho, pelo 3D e pelos mapas. `npm run test:motion` falha se aparecer curva solta fora dali. (Antes desta correção só os desenhos, a câmera e os mapas seguiam a regra, cada um com a sua cópia) |
| Cada coisa aparece quando é dita | `lib/wordCues.ts`: desenhos do palitinho/3D (`items[].word`), itens de lista e números entram na palavra, pelo tempo real da voz |
| Corte na batida da música | `lib/beat.ts`: a imagem troca até 0,3 s antes ou depois para cair na batida; a voz não sai do lugar. Música sem batida clara não mexe em nada |
| Silêncio antes da revelação | `lib/reveal.ts`, campo `reveal` do roteiro: pausa de 0,75 s (Short 0,45 s), música e efeitos mudos, corte seco e impacto na palavra |
| O fim de uma cena vira o começo da outra | `remotion/link.tsx`: recorte na forma do objeto, mergulho e arrasto, só em algumas trocas |
| Preparação antes da ação e reação exagerada depois | `remotion/stick/cartoon.ts`: agacha, estica e amassa, no 2D e no 3D; mais forte no humor, contido no drama |
| Elementos entram um depois do outro, não juntos | desenhos, clones, olhos no céu, listas |
| Fundo, meio e frente em profundidades diferentes | cenários 3D (`toy/set.tsx`), paralaxe do palitinho |
| Movimento de corpo de verdade vale mais que pose trocada | movimento capturado, agora também no 3D |
| Movimento secundário acompanha o principal | poeira da corrida, lascas da lenha, luminária balançando |
| Segurar a pose depois do momento forte, para o olho ler | `animationCraftLines` |
| Muitas peças prontas com nome, em vez de código novo a cada vídeo | bibliotecas `stick/` e `toy/`, listas fechadas no roteiro |
| Conferir quadros parados antes de renderizar tudo; checar que nada saiu vazio | `npm run test:3d` (folha de contato) e a nota de qualidade |
| 3D no Remotion: canvas com tamanho fixo, `gl: angle`, render em pedaços | `ThreeCanvas` em `toy/world.tsx`, render de 2 em 2 min |
| Documentário: começar dentro da cena, perguntas abertas que se fecham, maior virada perto de 2/3, sem recapitular | `longCraftLines`, `documentaryCraftLines` |
| Documentário: trocar a imagem quando a informação dela acabou; plano geral → detalhe | guia `documentario` e corte para o detalhe (`styles/documentario.tsx`) |
| Documentário: mapa e selo de data/lugar situam sem gastar narração | `remotion/atlas.tsx`, campos `lat`/`lon`/`stamp` |
| YouTube não monetiza empilhado de imagens sem narrativa nem leitura de material dos outros | regra de análise própria em `longCraftLines` |
| Short: imagem, som e fala no primeiro instante; uma ideia; entrega no fim; final que emenda | `shortCraftLines` |
| Mundo estranho: lugar comum + uma regra absurda + voz calma + nenhuma explicação + elenco fixo | `weirdWorldLines`, moldes "Mundo Estranho" e "Mundo 3D" |

## Fontes lidas

### Animação com o Claude, Remotion, SVG e 3D (26)

1. [AutoAE: tutorial de Remotion com Claude Code](https://autoae.online/blog/claude-code-remotion-tutorial)
2. [Zero Future Tech: guia prático de vídeos com Claude Code](https://zerofuturetech.substack.com/p/generate-videos-with-claude-code)
3. [Mejba: motion graphics para YouTube](https://mejba.me/pt/blog/claude-code-remotion-youtube-motion-graphics) (PT)
4. [Mejba: fluxo de vídeo com Remotion](https://mejba.me/pt/blog/remotion-video-workflow-claude-code) (PT)
5. [Hora de Codar: Remotion com Claude Code, parte 1](https://horadecodar.com.br/?p=44183) (PT)
6. [Hora de Codar: Remotion com Claude Code, parte 2](https://horadecodar.com.br/?p=44195) (PT)
7. [danyuchn: vídeos com Remotion e Claude Code](https://danyuchn.github.io/blog/posts/en/remotion-claude-code-videos)
8. [Heyuan110: Claude Code + Remotion](https://heyuan110.com/posts/ai/2026-01-26-claude-code-remotion-video/)
9. [WellsTsai: animação em Remotion](https://wellstsai.com/en/post/remotion-video-animation-tutorial/)
10. [Remotion: React Three Fiber](https://remotion.dev/docs/three) (oficial)
11. [Remotion: ThreeCanvas](https://remotion.dev/docs/three-canvas) (oficial)
12. [Remotion: opções de GL](https://remotion.dev/docs/gl-options) (oficial)
13. [Regras de 3D da skill de boas práticas do Remotion](https://unpkg.com/@kolbo/mcp@1.153.1/skills/remotion-best-practices/rules/3d.md)
14. [Skill de animação em React Three Fiber](https://vibehackers.io/claude-code/skills/r3f-animation)
15. [Skill dos 12 princípios da animação](https://tessl.io/registry/skills/github/marchatton/agent-skills/12-principles-of-animation)
16. [Codrops: as animações do mascote do Claude desmontadas](https://tympanus.net/codrops/2026/05/05/reverse-engineering-claude-ais-mascot-animations-with-svg-and-gsap/)
17. [Fliki: pedidos de animação para o Claude](https://fliki.ai/blog/claude-animation-prompts)
18. [Why Try AI: vídeos animados com Claude Code](https://www.whytryai.com/p/how-to-make-animated-videos-claude-code)
19. [Rob Cressy: animações com o Claude](https://robcressy.com/claude-animations)
20. [DEV: refazendo um vídeo quadro a quadro com o Claude Code](https://dev.to/jeswin_cyriac_f824e27acc9/how-i-used-claude-code-to-reverse-engineer-a-saas-promo-video-and-build-my-own-frame-by-frame-766)
21. [Roboto Studio: animações com Remotion](https://community.vercel.com/t/creating-our-animations-on-roboto-studio-with-remotion/45243)
22. [SVGator: boas práticas para animar com IA](https://www.svgator.com/blog/best-practices-for-svgator-mcp/)
23. [Keyframer: estudo sobre animação feita por modelos de linguagem](https://arxiv.org/html/2402.06071v2) (lido em parte)
24. [Smashing Magazine: estudo de caso de animação em SVG](https://www.smashingmagazine.com/2016/07/an-svg-animation-case-study/) (lido em parte)
25. [MindStudio: motion graphics com Claude Code](https://www.mindstudio.ai/blog/claude-code-video-editing-motion-graphics)
26. [Skill de vídeo com Manim](https://vibehackers.io/claude-code/skills/manim-video)

### Documentário e canal dark (9)

27. [OverseerOS: arquitetura de retenção](https://overseeros.com/blog/youtube-retention-architecture)
28. [OverseerOS: como editar vídeo sem rosto](https://overseeros.com/blog/how-to-edit-faceless-youtube-videos)
29. [FluxNote: retenção em canal sem rosto](https://fluxnote.io/guides/faceless-channel-retention-strategies-2026)
30. [OutlierKit: ganchos e retenção](https://outlierkit.com/resources/youtube-hooks-and-retention/)
31. [Pixflow: edição de documentário](https://pixflow.net/blog/?p=93140)
32. [Metricool: como criar um canal dark](https://metricool.com/pt/como-criar-canal-dark-youtube/) (PT)
33. [Pixo: guia de canal sem rosto](https://pixo.video/pt/blog/faceless-youtube-channel-guide) (PT)
34. [CapCut Dreamina: retenção de audiência](https://dreamina.capcut.com/pt-br/ai-video/youtube-audience-retention) (PT)
35. [YouTube: políticas de monetização](https://support.google.com/youtube/answer/1311392) (oficial)

### Shorts e mundos estranhos (9)

36. [Virvid: os 3 primeiros segundos](https://virvid.ai/blog/first-3-seconds-hook-faceless-shorts-2026)
37. [ShortsFast: ganchos e retenção](https://shortsfast.com/blog/faceless-shorts-hooks-retention-2026/)
38. [EasyViral: análise de Shorts sem rosto](https://easyviral.ai/blog/we-analyzed-500-viral-faceless-shorts)
39. [Opus: duração e formato](https://opus.pro/blog/ideal-youtube-shorts-length-format-retention)
40. [Pixo: ideias de canal sem rosto](https://pixo.video/pt/blog/faceless-youtube-channel-ideas) (PT)
41. [Satura: Shorts de animação 2D](https://saturaai.com/blog/how-to-make-viral-2d-animation-shorts-with-free-ai-tools-workflow-is-simpler-than-wpsagg)
42. [The Conversation: por que Salad Fingers funciona](https://theconversation.com/salad-fingers-wasnt-just-strange-it-was-art-heres-how-its-still-influencing-the-weird-part-of-youtube-2-decades-on-216911)
43. [It's Nice That: Cool 3D World](https://itsnicethat.com/articles/cool-3d-world-animation-250719)
44. [It's Nice That: Uncanny Alley](https://itsnicethat.com/articles/rodrigo-sousa-uncanny-alley-adult-swim-animation-project-190624)
