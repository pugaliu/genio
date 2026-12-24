// Tipos compartilhados entre o worker (Node) e o Remotion (navegador). Sem imports de Node aqui.
import type { CaptionStyle } from "./captions/style";
import type { DocLook } from "./doc/look";
import type { LearnedStyleSpec } from "./learned";
import type { StickExtra, StickPiece } from "./stick/pieces";

export const VISUAL_TYPES = ["stock_image", "text_card", "quote", "list", "stat", "map", "stick", "compare", "section"] as const;
export type VisualType = (typeof VISUAL_TYPES)[number];

/** Um lado da comparação de tamanhos; com lat/lon dentro de um país, vira a silhueta dele na mesma escala do outro. */
export type DocCompare = { name: string; value?: string; lat?: number; lon?: number };
/** Uma camada do corte do chão, de cima para baixo ("Fundo do mar", "3.700 m"). */
export type DocLayer = { name: string; depth?: string };

/** O que a cena mostra (vem do roteiro). Campos de texto já no idioma do vídeo. */
export type SceneVisual = {
  type: VisualType;
  searchTerms: string[]; // termos (em inglês) para buscar imagem
  heading?: string; // título curto (text_card, list, stat, map)
  items?: string[]; // list
  quoteText?: string; // quote
  quoteAuthor?: string; // quote
  statValue?: string; // stat: "97%", "1.200 km"
  statLabel?: string; // stat: o que o número significa
  place?: string; // map: nome do lugar
  lat?: number; // map: posição (graus decimais) → mapa-múndi animado; sem isto, só o nome sobre a foto
  lon?: number;
  stamp?: string; // selo de data/lugar sobre a imagem (documentário), ex.: "6 JUN 1944 · NORMANDIA"
  punch?: string; // documentário: 1 a 5 palavras grossas na tela (na 1ª cena, a pergunta)
  punchWord?: string; // a palavra do punch que acende quando é dita
  compare?: DocCompare[]; // compare: 2 lados
  layers?: DocLayer[]; // section: 2 a 6 camadas
  from?: { lat: number; lon: number }; // map: lugar do mapa anterior (posto pelo render): a câmera parte dele
  stick?: StickScene; // stick: cena de animação de palitinho (estilo "palitinho")
  /** documentário, tipo section: corte do terreno real entre dois lugares; `terrain` é posto pelo render (lib/relief.ts) */
  route?: { from: { name: string; lat: number; lon: number }; to: { name: string; lat: number; lon: number } };
  terrain?: TerrainProfile;
  /** cartela no meio da história animada: o lugar da cena anterior continua atrás (posto pelo render) */
  behind?: Pick<StickScene, "setting" | "time" | "backdrop">;
};

/** Altitude (m) em pontos igualmente espaçados ao longo de `km` quilômetros. */
export type TerrainProfile = { km: number; m: number[] };

// ───────────────────────── animação de palitinho ─────────────────────────
export const STICK_SETTINGS = ["quarto", "casa", "rua", "cidade", "mercado", "telhado", "floresta", "estrada", "abrigo", "hospital", "escola", "praia", "fazenda", "celeiro", "milharal"] as const;
export const STICK_THREATS = ["zumbi", "vulto", "fantasma", "lobo", "corvo"] as const; // o que aparece no lugar dos zumbis
export const STICK_LOOKS = ["homem", "mulher", "bone", "chapeu", "menina", "idoso"] as const; // aparência de quem age na cena
export const STICK_ACTIONS = [
  "parado", "andar", "correr", "fugir", "esconder", "espiar", "lutar", "pular", "comer", "dormir", "acordar",
  "assustado", "comemorar", "pensar", "falar", "procurar", "barricar", "cair", "dirigir", "acenar",
  // movimentos capturados de pessoas (remotion/stick/motion.ts)
  "sentar", "chorar", "rir", "dancar", "frio", "andar_triste", "bebado", "mancar", "esgueirar", "engatinhar", "marchar",
  "cavar", "rastelar", "varrer", "cortar_lenha", "plantar", "pescar", "remar", "cozinhar", "beber", "telefonar", "digitar",
  "escrever", "investigar", "pendurar", "carregar", "empurrar", "escalar", "arremessar", "chutar", "arco_flecha",
  "tocar_violino", "tocar_bateria", "estrelinha",
] as const;
export const STICK_TIMES = ["amanhecer", "manha", "tarde", "entardecer", "noite"] as const;
export const STICK_PROPS = ["taco", "mochila", "lanterna", "comida", "carro", "radio", "tabuas", "mapa", "garrafa", "chave"] as const;
export const STICK_MOODS = ["calmo", "tenso", "panico", "alivio", "triunfo", "triste", "engracado"] as const;
/** Desenho pronto (mais de 8 mil, dos pacotes Tabler e Game-icons) pedido pelo roteiro em palavras. */
export const DRAWING_PLACES = ["mao", "chao", "fundo", "ceu"] as const;
export const DRAWING_SIZES = ["p", "m", "g"] as const;
export type StickItem = {
  name: string; // substantivo em inglês: "tractor", "oil lantern"
  place: (typeof DRAWING_PLACES)[number];
  color?: string; // #rrggbb
  size?: (typeof DRAWING_SIZES)[number];
  word?: string; // palavra da narração em que o desenho entra
};
/** O desenho achado (o render põe na cena; o Remotion não lê os pacotes). */
export type StickDrawing = StickItem & { id: string; body: string; box: number; line: boolean; at?: number /* s: entra aqui (na palavra); negativo = já estava na cena anterior */ };

// Estranhezas do mundo fictício (palitinho e 3D): o que está "errado" na cena
export const STICK_ODDS = ["gigante", "minusculo", "clones", "flutuando", "cabeca_para_baixo", "cores_trocadas", "olhos_no_ceu", "duas_luas", "chuva_de_coisas", "cabeca_solta", "nas_alturas"] as const;
export type StickOdd = (typeof STICK_ODDS)[number];
// Só no estilo 3D: enquadramento e elenco
export const SHOTS = ["geral", "medio", "close", "baixo", "alto", "orbita"] as const;
export type Shot = (typeof SHOTS)[number];
export const CAST_HEADS = ["bola", "cubo", "tv", "lampada", "peixe", "nuvem", "olho", "flor", "vela", "balao", "relogio", "aquario"] as const;
export type CastActor = { head: (typeof CAST_HEADS)[number]; color: string; action?: (typeof STICK_ACTIONS)[number] };

export type StickScene = {
  /** estranhezas da cena (no máximo 2) */
  odd?: StickOdd[];
  /** 3D: enquadramento, protagonista e coadjuvantes */
  shot?: Shot;
  hero?: CastActor;
  others?: CastActor[];
  setting: (typeof STICK_SETTINGS)[number];
  /** lugar exato (remotion/stick/places/catalog.ts); `setting` é o cenário simples equivalente */
  place?: string;
  /** nome fixo do lugar na história (ex.: "casa da Ana"): o mesmo nome é sempre o mesmo lugar */
  spot?: string;
  weather?: import("./stick/places/catalog").Weather;
  /** variação sorteada para esta cena (lib/backdrops.ts, posta pelo render); sem ela, o cenário simples de antes */
  backdrop?: import("./stick/places/catalog").Backdrop;
  action: (typeof STICK_ACTIONS)[number];
  time: (typeof STICK_TIMES)[number];
  zombies: number; // 0 a 6 zumbis na cena
  props: (typeof STICK_PROPS)[number][]; // objetos que aparecem (com o boneco ou no cenário)
  mood: (typeof STICK_MOODS)[number];
  say?: string; // fala curta do boneco num balão (até ~40 caracteres)
  clock?: string; // relógio da história, ex.: "07:30"
  label?: string; // etiqueta antes do relógio, ex.: "DIA 1", "1987", "A LENDA"
  threat?: (typeof STICK_THREATS)[number]; // tipo de ameaça (padrão: zumbi); a quantidade vem de "zombies"
  look?: (typeof STICK_LOOKS)[number]; // aparência de quem age na cena (padrão: homem)
  // direção de cinema (remotion/stick/cine): nome fixo de quem age, roupa, com quem está, figurantes e o plano de detalhe
  who?: string;
  wear?: import("./stick/cine/look").Wear;
  partner?: { who?: string; look: (typeof STICK_LOOKS)[number]; wear?: import("./stick/cine/look").Wear; action?: (typeof STICK_ACTIONS)[number] };
  crowd?: number;
  insert?: import("./stick/cine/look").Insert;
  narrator?: boolean; // cena do NARRADOR (o espantalho no milharal falando com o público)
  flashback?: boolean; // cena de lembrança contada pelo narrador (sépia, filme antigo, narrador no canto)
  /** peças da biblioteca (Fase 24) que a cena usa no lugar das prontas (ids); as prontas acima são o "plano B" */
  extra?: StickExtra;
  /** desenhos prontos da biblioteca grande, pedidos por nome */
  items?: StickItem[];
  drawings?: StickDrawing[];
  /** ação da cena anterior no mesmo cenário (posta pelo render): o corpo passa de uma para a outra sem pulo */
  from?: (typeof STICK_ACTIONS)[number];
  /** receitas dessas peças, postas pelo render (o Remotion não lê o banco) */
  pieces?: StickPiece[];
};

/** Uma cena do scenes.json */
export type Scene = {
  id: string; // "s001"
  chapterIndex: number;
  chapterTitle: string;
  narration: string;
  /** ritmo deste trecho, 1 a 5 (Fase 23); ausente = o ritmo base do molde */
  pace?: number;
  visual: SceneVisual;
  /** efeitos sonoros desta cena (Fase 25): id do catálogo/biblioteca e a palavra da narração em que toca */
  sfx?: SceneSfx[];
  /** palavra que revela: antes dela a voz faz uma pausa e a música some (lib/reveal.ts) */
  reveal?: string;
  /** Fase 13: esta é a cena da chamada do produto (o render põe o cartão animado se o molde pedir) */
  productCta?: boolean;
};

export type SceneSfx = { id: string; word?: string };
/** som novo que o roteiro pediu (Fase 25): o Claude cria a receita na etapa Imagens e guarda na biblioteca */
export type SoundRequest = { id: string; mood: string; description: string };

export type ScenesFile = {
  title: string;
  language: string;
  /** musicMood do capítulo (Fase 21): clima da trilha naquele trecho; o render troca de música com transição */
  chapters: { title: string; musicMood?: string }[];
  scenes: Scene[];
  /** palitinho (Fase 24): peças novas que o roteiro pediu (o Claude cria na etapa Imagens e guarda na biblioteca) */
  stickRequests?: StickRequest[];
  /** Fase 25: clima da trilha de fundo escolhido pelo roteiro e sons novos pedidos */
  musicMood?: string;
  soundRequests?: SoundRequest[];
};

export type StickRequest = { id: string; kind: import("./stick/pieces").PieceKind; description: string };

/** Uma palavra falada: texto, início e fim (segundos, absolutos). */
export type CaptionWord = { t: string; s: number; e: number };
export type Caption = { start: number; end: number; text: string; words?: CaptionWord[] }; // segundos, absolutos

export type StyleId = "documentario" | "keynote" | "terminal" | "colagem" | "pixel" | "popup" | "palitinho" | "mundo3d" | "noir" | "sticker" | "quadro" | "cartoon30" | "aurora" | "aprendido";
export type VideoFormat = "long" | "short";

/** Cena pronta para render (tempos em frames, imagem já baixada). */
export type RenderScene = {
  index: number;
  id: string;
  chapterIndex: number;
  chapterTitle: string;
  isChapterStart: boolean;
  startFrame: number;
  durationInFrames: number;
  speechFrames: number; // quanto da cena é fala (o resto é respiro)
  narration: string;
  /** ritmo da cena (1 a 5), só quando o roteiro marcou */
  pace?: number;
  visual: SceneVisual;
  imageUrl: string | null;
  blurUrl: string | null;
  /** momentos em que as coisas da tela são ditas (s desde o começo da cena): itens da lista e número */
  on?: { items?: number[]; stat?: number; punch?: number };
  /** a cena começa logo depois do silêncio da revelação: corte seco */
  reveal?: boolean;
  /** Fase 13: cartão animado da chamada do produto (só na cena da chamada, se o molde pedir) */
  cta?: SceneCta;
};

/** Cartão da chamada do produto na tela (Fase 13). */
export type SceneCta = { name: string; line: string; accent?: string };

export type VideoProps = {
  style: StyleId;
  format?: VideoFormat; // "short" = vertical 1080x1920, legendas grandes no centro
  // estilo de edição do molde; pace = ritmo base 1 a 5 (ausente = 3, assim jobs antigos mantêm o mesmo hash dos pedaços)
  // dynamics = movimento extra (Fase 24: câmera, partículas, elementos entrando/saindo, texto animado), 0–3; ausente = 0
  edit?: { transition: "fade" | "corte" | "slide"; zoom: "nenhum" | "suave" | "forte"; pace?: number; dynamics?: number; link?: boolean /* emenda visual (remotion/link.tsx) */ };
  fps: number;
  width: number;
  height: number;
  totalFrames: number;
  title: string;
  burnSubtitles: boolean;
  /** Estilo de legenda do molde (Fase 29). Ausente = legenda própria do estilo visual. */
  captionStyle?: CaptionStyle;
  /** Receita do estilo "aprendido" (Fase 12). Só existe quando style = "aprendido". */
  custom?: LearnedStyleSpec;
  /** Identidade do canal de documentário (remotion/doc). Ausente = visual antigo (vídeos já feitos). */
  doc?: DocLook;
  /** Direção de cinema das animações 2D (remotion/stick/cine). Ausente = desenho antigo (vídeos já feitos). */
  cine?: import("./stick/cine/look").CineId;
  /** quadro para a miniatura (direção de cinema): rosto grande à direita com o objeto da cena, esquerda livre para o texto */
  poster?: boolean;
  scenes: RenderScene[];
  captions: Caption[];
};

/** Frames de sobreposição entre cenas (transição). */
export const FADE_FRAMES = 12;

// ───────────────────────── thumbnail ─────────────────────────

export const THUMB_PRESETS = ["impacto", "minimalista", "comparacao", "numero"] as const;
export type ThumbPreset = (typeof THUMB_PRESETS)[number];

/** Uma opção de thumbnail (1280x720). Textos já no idioma do vídeo. */
export type ThumbnailProps = {
  preset: ThumbPreset;
  text: string; // 2–5 palavras grandes
  highlight: string; // palavra(s) do texto pintadas com a cor de destaque ("" = nenhuma)
  subText: string; // etiqueta pequena opcional ("" = nenhuma)
  bigNumber: string; // preset "numero" ("" = nenhum)
  leftLabel: string; // preset "comparacao"
  rightLabel: string; // preset "comparacao"
  accent: string; // cor de destaque (#rrggbb)
  imageUrl: string | null;
  image2Url: string | null; // preset "comparacao" (lado direito)
  focus?: [boolean, boolean]; // a pessoa está à direita na 1ª / na 2ª imagem (quadros feitos para miniatura)
};
