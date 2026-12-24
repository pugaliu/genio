// Ofício: o que a pesquisa (docs/PESQUISA-ANIMACAO.md) mostrou que funciona, em regras curtas que entram na pesquisa e
// no roteiro de todo vídeo. Cada estilo visual tem o próprio guia, para o molde usar o que ele faz de melhor.
// Números de blog de ferramenta não viram meta aqui: só o que várias fontes repetem ou o YouTube escreve nas regras.
import type { VisualStyleId } from "./templateSchema";

/** Estilos que contam uma HISTÓRIA animada em código (cenas "stick"), sem fotos. */
export const isStoryStyle = (style: string): boolean => style === "palitinho" || style === "mundo3d" || style === "noir";
/** Estilo animado que serve para QUALQUER assunto: o tema real é pesquisado na web; só o pedido de ficção vira história inventada. */
export const isUniversalStory = (style: string): boolean => style === "noir";

/** Guia de cada estilo com fotos/textos: o que mostrar, em que ordem e o que evitar. */
const STYLE_GUIDES: Partial<Record<VisualStyleId, string[]>> = {
  documentario: [
    "Estilo visual: DOCUMENTÁRIO. Mistura-alvo: ~60% stock_image; o resto map, stat, quote, text_card e list, sempre com motivo.",
    "- Monte em SEQUÊNCIAS de 3 a 5 cenas que se completam: plano geral do lugar → pessoa ou rosto → detalhe/objeto → documento, mapa ou número. Nunca 3 cenas seguidas com o mesmo tipo de imagem.",
    "- Troque de imagem quando a informação dela acabou, não por relógio: detalhe rico pode ficar mais; imagem simples sai logo.",
    "- map: use SEMPRE que a narração citar um lugar novo ou um deslocamento. Preencha place, lat e lon (graus decimais; sul e oeste negativos): o Gênio desenha um mapa-múndi animado que viaja até o ponto.",
    "- stamp: selo curto de data e/ou lugar no canto da imagem (ex.: '6 JUN 1944 · NORMANDIA', até 40 letras). Use quando a história muda de tempo ou de lugar, e só com data/lugar confirmados na pesquisa.",
    "- stat: um número por vez, com comparação que dê a dimensão. quote: só citação REAL que esteja na pesquisa, com autor; sem fonte, conte em narração.",
    "- searchTerms: época + lugar + coisa concreta ('1944 soldiers landing craft', 'medieval manuscript page'); evite 'war', 'history', 'sadness'.",
  ],
  keynote: [
    "Estilo visual: SLIDES LIMPOS. Mistura-alvo: ~35% list, ~25% stat, ~20% text_card, ~20% stock_image.",
    "- Uma ideia por slide. Título de até 6 palavras que já diz a conclusão ('Juros comem 40% do salário', não 'Sobre juros').",
    "- list: 2 a 4 itens de até 6 palavras, na ordem em que a narração fala (eles entram um a um).",
    "- Alterne: slide de número → explicação com imagem → lista → frase de fecho. A tela mostra a palavra-chave; a voz explica. Nunca escreva na tela a frase inteira que a voz lê.",
  ],
  terminal: [
    "Estilo visual: TERMINAL (texto digitado). Mistura-alvo: ~40% text_card, ~25% list, ~20% stat, ~15% stock_image.",
    "- Pense na tela como comandos e respostas: heading curto como um comando ('scan --rede', 'acesso negado'), list como saída do programa, stat como resultado.",
    "- Linhas de até 45 caracteres. Crie suspense: a pergunta é digitada numa cena e a resposta só aparece na seguinte.",
  ],
  colagem: [
    "Estilo visual: COLAGEM/scrapbook. Mistura-alvo: ~60% stock_image (polaroides), o resto text_card, quote, list e stat.",
    "- Trate como o álbum de alguém: heading vira anotação à mão, íntima e curta ('a última foto dela'). Um objeto por foto; recortes de coisas concretas rendem mais que paisagens.",
    "- Feche cada bloco com um post-it (text_card) que muda o sentido das fotos anteriores.",
  ],
  popup: [
    "Estilo visual: LIVRO POP-UP. Mistura-alvo: ~60% stock_image (a ilustração levanta da página), o resto text_card e quote.",
    "- Cada cena é uma página: uma imagem com UM assunto central bem recortável (castelo, animal, navio) e uma frase de livro.",
    "- Prefira gravuras e ilustrações antigas nos searchTerms ('vintage engraving ship', 'storybook castle illustration').",
  ],
  pixel: [
    "Estilo visual: PIXEL ART de videogame. Mistura-alvo: ~45% stock_image, ~20% text_card (caixa de diálogo), ~20% list (menu), ~15% stat (barra de energia).",
    "- Conte como uma fase de jogo: missão, obstáculos, chefe, recompensa. list = menu de escolhas; stat = pontos, vida ou recorde.",
    "- Imagens de contorno simples e muito contraste (viram pixels): objetos e prédios isolados, nunca multidões.",
  ],
  sticker: [
    "Estilo visual: ADESIVOS. Mistura-alvo: ~50% stock_image (recortes), ~25% text_card, ~15% list, ~10% stat.",
    "- Texto de 2 a 5 palavras, gordo e divertido. Um adesivo principal por cena; assunto isolado no searchTerms ('single red apple', 'astronaut portrait').",
    "- Alterne foto e texto a cada 1 ou 2 cenas: a graça é o 'tapa' de cada adesivo novo.",
  ],
  quadro: [
    "Estilo visual: DESENHO À MÃO quadro a quadro. Mistura-alvo: ~45% stock_image (viram lápis), ~25% text_card, ~20% list, ~10% quote.",
    "- Escreva como quem desenha enquanto explica: cada cena acrescenta um traço à ideia anterior. Frases escritas de até 6 palavras; lista com 2 a 4 itens (cada um ganha um ✓).",
    "- Fotos com formas claras e fundo limpo viram desenhos melhores.",
  ],
  cartoon30: [
    "Estilo visual: CARTOON DOS ANOS 30 em preto e branco. Mistura-alvo: ~50% stock_image, ~30% text_card (cartelas de cinema mudo), ~20% quote e list.",
    "- Ritmo de cinema mudo: imagem → cartela curta e exagerada ('Que desastre!') → consequência. Nunca duas cartelas seguidas.",
    "- Prefira fotos antigas ou de aparência antiga nos searchTerms ('1920s street', 'vintage factory worker').",
  ],
  aurora: [
    "Estilo visual: AURORA GLASS (vidro fosco sobre luzes). Mistura-alvo: ~40% stock_image, ~30% stat, ~20% list, ~10% text_card.",
    "- Porcentagens rendem no anel: use stat com % real sempre que houver. Um cartão por cena, título de até 6 palavras, muito respiro.",
    "- Imagens abstratas e limpas de tecnologia ou ciência ('circuit board macro', 'night city lights').",
  ],
};

export const styleGuide = (style: string): string => (STYLE_GUIDES[style as VisualStyleId] ?? STYLE_GUIDES.documentario!).join("\n");

/** Regras de retenção para vídeo longo sem rosto. */
export function longCraftLines(story: boolean): string[] {
  return [
    "",
    "## O que prende num vídeo longo sem rosto",
    "- Primeiras frases: confirme JÁ a promessa do título com algo concreto (a cena, o número, o objeto). Depois, o que está em jogo. Só então, em uma frase, para onde o vídeo vai. Sem saudação, sem 'neste vídeo', sem contexto antes da cena.",
    "- Entregue uma primeira resposta de verdade cedo e abra outra pergunta com ela. No máximo 3 perguntas abertas ao mesmo tempo, e TODAS respondidas até o fim. Nada de 'fique até o final'.",
    "- Cada capítulo: abre com uma pergunta ou imagem nova, muda alguma coisa, e termina numa consequência ('por isso…', 'mas…'), nunca em 'e então'.",
    "- Guarde a maior virada para perto de dois terços do vídeo. Depois dela, só o que muda por causa dela.",
    "- Corte rodeio, repetição e frase que não ajuda a entender nem a querer saber o que vem.",
    story ? "" : "- Traga análise própria: compare, explique o porquê, diga o que é fato e o que é versão. Vídeo que só lê fontes ou empilha fotos sem narrativa não monetiza no YouTube.",
    "- Fim: responda a pergunta do começo e feche com uma imagem ou consequência. Sem 'recapitulando' e sem arrastar depois do último acontecimento.",
  ].filter(Boolean);
}

/** Documentário "dark" (sem rosto): tom, tensão e silêncio. */
export function documentaryCraftLines(): string[] {
  return [
    "",
    "## Tom de documentário",
    "- Comece DENTRO de um instante: data, lugar, uma pessoa fazendo algo, um detalhe físico. O contexto entra depois, só o necessário para a próxima cena.",
    "- Conte por pessoas: alguém quer algo, algo impede, há um preço. Números entram para dar a dimensão do que aconteceu com ela.",
    "- Alterne o grande e o pequeno: mapa ou número → uma pessoa ou objeto. Alterne também a tensão: depois de um trecho pesado, um respiro (pace menor).",
    "- Antes da revelação, uma frase curtíssima sozinha numa cena. O silêncio em volta dela faz o trabalho; não adjetive ('chocante', 'incrível', 'inacreditável').",
    "- Onde as versões divergem, diga. Sobriedade com mortes e violência: consequência, não detalhe gráfico.",
  ];
}

/** Stickerman Noir: animação 2D para qualquer assunto, com pouca luz e uma cor só (referências em docs/PESQUISA-NOIR.md). */
export function noirCraftLines(): string[] {
  return [
    "",
    "## Direção noir (preto, branco e um vermelho só)",
    "- O 1º item de cada cena (o que tem word) aparece em VERMELHO e é a única cor da tela: escolha o objeto que carrega a frase (a prova, o dinheiro, a chave, o remédio). Cena sem objeto importante fica sem items, toda em preto e branco: é isso que dá força ao vermelho.",
    "- Pense em silhueta: a cena se entende só pela forma. Um personagem, uma ação, um objeto. O resto é escuro.",
    "- Transforme o abstrato em algo que se vê: ansiedade = ele anda sozinho na rua à noite e um vulto o segue; dívida = empurra um peso; mentira = esconde algo; decisão = para na estrada com um mapa. Nunca um boneco parado explicando.",
    "- Varie a luz e o lugar: noite na rua (chuva), casa ou quarto (persiana), telhado, estrada. Não passe de 3 cenas no mesmo cenário.",
    "- Tom de quem investiga: sóbrio, frases curtas, um detalhe concreto por cena, ironia seca de vez em quando. O clima vem da imagem, não de adjetivos. Combina também com assunto leve: aí a graça é tratar o banal como um caso a resolver.",
  ];
}

/** Regras de Shorts (vertical, sem rosto). */
export function shortCraftLines(story: boolean, seconds: number): string[] {
  const beats = story
    ? "situação estranha já acontecendo → a regra ou o detalhe que não bate → piora 1 → piora 2 (maior e diferente) → virada na última frase"
    : "afirmação ou imagem que surpreende → por que isso importa → prova 1 → prova 2 (mais forte) → conclusão que responde a primeira frase";
  return [
    "",
    "## O que prende num Short",
    "- Cena 1 = o gancho: imagem, som e fala no MESMO instante, no meio da ação e com o elemento mais estranho ou forte já visível. Frase de até 9 palavras. Proibido: apresentação, 'você sabia', 'neste vídeo', cena de lugar vazio.",
    `- Batidas (${seconds} s): ${beats}.`,
    "- Cada cena muda algo que se VÊ (ação, lugar, tamanho, personagem). Se der para tirar uma cena sem perder a história, tire.",
    "- A entrega fica nos últimos 3 segundos e acaba ali: nada depois da virada, sem pedir inscrição.",
    "- Final que emenda: a última frase ou imagem deve encaixar de volta na primeira e dar outro sentido a ela, sem repetir a frase.",
    "- Uma ideia só, e a promessa da primeira frase precisa ser cumprida.",
  ];
}

/** Mundo fictício estranho: o absurdo com regra, contado a sério. */
export function weirdWorldLines(): string[] {
  return [
    "",
    "## Situações estranhas de um mundo fictício (quando o molde pedir)",
    "- UMA regra absurda por vídeo, simples de dizer em uma frase ('aqui, toda sombra chega um dia antes do dono'). Tudo o que acontece é consequência lógica dela.",
    "- Comece num lugar banal (padaria, escola, ponto de ônibus) e acrescente uma camada de estranheza por cena, até a última imagem ser a mais estranha.",
    "- Ninguém ali acha estranho. O narrador é calmo e burocrático, como quem lê um aviso do condomínio; nunca diz 'estranho', 'bizarro' ou 'maluco'.",
    "- NUNCA explique a origem da regra. Dê um detalhe específico e inútil que a torne real (um horário, uma multa, um formulário).",
    "- Contenção: um efeito estranho por cena rende mais que cinco. Deixe algo acontecer fora do quadro (um som antes de a coisa aparecer).",
    "- O mundo tem memória: mesma cidade, mesmos nomes e bordões de um vídeo para o outro, mas cada vídeo se entende sozinho, com regra e situação NOVAS.",
    "- Tudo inventado: sem pessoas, marcas ou obras reais; sem crueldade com crianças ou animais, sem sangue.",
  ];
}

/** Princípios de animação para as cenas desenhadas em código. */
export function animationCraftLines(): string[] {
  return [
    "",
    "## Direção de animação",
    "- Uma ação clara por cena, que se entende SEM som. Escolha a ação e os objetos que mostram a frase, não um boneco parado enquanto a voz conta.",
    "- Causa e efeito entre cenas vizinhas: ele olha → vê → reage. Mantenha o cenário por 2 ou 3 cenas quando a ação continua (o movimento emenda sozinho) e troque quando a história anda.",
    "- Contraste dá vida: cena agitada → cena quase parada → agitada. A quietude logo antes da virada é o que faz a virada funcionar.",
    "- Depois do momento mais forte, segure: a cena seguinte repete o lugar quase sem movimento, com frase curta, para o olho assentar.",
    "- O objeto importante aparece na MESMA cena em que a voz o cita, nunca uma cena antes ou depois.",
    "- Poucos elementos: um protagonista, uma ameaça ou coadjuvante e 1 ou 2 objetos que importam. Tela cheia não se lê no celular.",
  ];
}

/** Escrever para a voz: regras das skills de narração (docs/PESQUISA-VOZ.md). A voz só interpreta o que o texto e a pontuação dão. */
export function voiceCraftLines(language: string): string[] {
  const pt = language.toLowerCase().startsWith("pt");
  return [
    "",
    "## Escreva para o OUVIDO (a voz interpreta a pontuação)",
    "- Leia em voz alta: uma ideia por frase, 6 a 18 palavras. Alterne: duas frases médias, uma bem curta. Frase longa sem respiro sai corrida.",
    "- A palavra mais forte vai no FIM da frase: é nela que a voz cai.",
    "- Pontuação é direção: ponto = queda firme; vírgula = respiro; reticências (…) = hesitação ou suspense, no máximo 1 a cada 5 frases; interrogação sobe o tom; exclamação só no auge. Não use travessão, parênteses nem ponto e vírgula.",
    "- Emoção vem das palavras e do ritmo, não de maiúsculas. Nada de PALAVRAS EM CAIXA ALTA na narração.",
    "- Listas faladas: diga quantos são, um item por frase, e feche com uma frase de conclusão.",
    pt
      ? "- Português do Brasil falado: \"a gente\", \"pra\" e \"tá\" quando o tom do canal deixar. Evite três consoantes duras seguidas, rimas sem querer e cacofonia (\"por cada\", \"uma mão\")."
      : "- Use contractions and spoken phrasing; avoid tongue twisters and unintended rhymes.",
    "- Nome estrangeiro difícil: use uma vez e depois troque por \"ele\", \"a cidade\", \"o navio\". Sigla pouco conhecida: escreva por extenso.",
  ];
}

/** Silêncio antes da revelação. */
export function revealLines(short: boolean): string[] {
  return [
    "",
    "## Silêncio antes da revelação (campo reveal)",
    `- ${short ? "No máximo UMA cena do Short" : "De 1 a 3 cenas do vídeo inteiro (no máximo uma por capítulo)"}: a da maior revelação. Preencha reveal com UMA palavra da narração dessa cena, escrita igual: a que entrega a surpresa.`,
    "- O Gênio faz uma pausa de verdade antes da frase dessa palavra, a música some e volta de uma vez. Monte a frase para isso: suspense, ponto ou reticências, e então a frase curta que revela.",
    "- Sem uma virada forte, não use: silêncio à toa parece defeito.",
  ];
}
