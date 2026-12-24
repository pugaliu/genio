// Lugares — o catálogo: que lugares existem, quando usar cada um e as VARIAÇÕES (temas) de cada um. Só dados: serve ao
// roteiro (lista para o Claude), ao código que escolhe e varia (lib/backdrops.ts), ao editor de cenas e ao desenho.
// `base` = o cenário simples equivalente (STICK_SETTINGS): vale para o 3D, os efeitos do ambiente e vídeos antigos.
// Lugar novo: uma linha em PLACES (com temas que já existem ou novos em NATURE/URBAN/LOOKS) e `npm run test:places`.
import type { Pal } from "./furniture";

export type Base = "quarto" | "casa" | "rua" | "cidade" | "mercado" | "telhado" | "floresta" | "estrada" | "abrigo" | "hospital" | "escola" | "praia" | "fazenda" | "celeiro" | "milharal";
export type Weather = "limpo" | "nublado" | "chuva" | "tempestade" | "neve" | "neblina";
export const WEATHERS: readonly Weather[] = ["limpo", "nublado", "chuva", "tempestade", "neve", "neblina"];

// ───────────────────────── natureza (peças recortadas de public/scenery) ─────────────────────────

/** Uma camada: de que montes sorteia (sprites.json), quantas, altura (px), linha do chão, parallax e distância (névoa). */
export type Layer = { g: string[]; n: [number, number]; h: [number, number]; y: [number, number]; k: number; haze?: number };
export type NatureTheme = {
  ground: string[]; // cores possíveis do chão
  pan?: { set: string; layers: number[]; y?: number }; // panorama em camadas ao fundo
  layers: Layer[];
  front?: string[]; // montes para a moldura da frente
  /** água atrás do chão: mar/lago (cor) */
  water?: string[];
  beach?: boolean; // o mar vai até o horizonte (praia, ilha)
  cave?: string[]; // caverna: cores da parede (sem céu)
  sky?: [string, string, string]; // céu próprio (outro planeta, fundo do mar)
  dark?: boolean; // fundo escuro: o boneco ganha contorno claro
  extra?: "vulcao" | "planetas" | "bolhas" | "nuvens" | "ilha" | "tumulos" | "girassol";
  words?: string[]; // palavras da cena que puxam este tema
};
const L = (g: string | string[], n: [number, number], h: [number, number], y: [number, number], k: number, haze?: number): Layer => ({ g: Array.isArray(g) ? g : [g], n, h, y, k, ...(haze ? { haze } : {}) });
const GREEN = ["#5b8f3a", "#6d9a45", "#4f8a4a", "#7a9a3c"];
const DRY = ["#b39a5a", "#a88f52", "#c0a566"];

export const NATURE: Record<string, NatureTheme> = {
  // florestas
  pinhal: { ground: GREEN, layers: [L("mountain", [2, 3], [240, 330], [800, 830], 0.12, 0.25), L(["treeline", "pinehill"], [3, 3], [230, 300], [830, 845], 0.25, 0.15), L("pine", [6, 8], [420, 640], [835, 850], 0.5), L(["bush", "rock"], [4, 6], [70, 130], [850, 868], 0.65)], front: ["grass", "bush"], words: ["pinheiro", "pinheiros", "pine"] },
  gigantes: { ground: ["#4f6f35", "#5a6b3a", "#48663c"], layers: [L(["treeline", "pinehill"], [3, 3], [300, 380], [830, 840], 0.2, 0.1), L("pine", [4, 5], [420, 560], [835, 845], 0.35, 0.1), L("bigpine", [4, 5], [980, 1180], [850, 862], 0.6), L(["bush", "log", "mossrock"], [4, 5], [60, 120], [855, 870], 0.7)], front: ["bush"], dark: true, words: ["densa", "fechada", "gigantes"] },
  bosque: { ground: GREEN, layers: [L("palehill", [3, 4], [200, 300], [820, 835], 0.12, 0.35), L("pinecluster", [3, 4], [150, 210], [830, 840], 0.25, 0.15), L("oak", [6, 7], [320, 480], [835, 852], 0.5), L(["flower", "bush"], [5, 7], [70, 120], [852, 868], 0.65)], front: ["flower", "grass"], words: ["bosque", "arvores"] },
  outono: { ground: ["#a8793a", "#b5853f", "#97753c"], layers: [L("mountain", [2, 3], [220, 300], [805, 830], 0.12, 0.3), L(["treeline", "pinehill"], [3, 3], [180, 240], [830, 840], 0.25, 0.3), L("autumn", [7, 9], [260, 430], [835, 855], 0.5), L(["rock", "log", "grass"], [4, 5], [50, 100], [855, 868], 0.65)], front: ["grass"], words: ["outono", "autumn", "folhas"] },
  mata_seca: { ground: ["#6f6552", "#665e50", "#7a6c55"], layers: [L("rockmount", [2, 3], [260, 380], [820, 835], 0.12, 0.4), L("bare", [7, 9], [460, 720], [835, 852], 0.45), L(["rock", "log"], [4, 6], [50, 110], [855, 868], 0.65)], front: ["grass"], words: ["seca", "morta", "queimada", "dead"] },
  assombrada: { ground: ["#3f4a3a", "#45453c", "#394440"], layers: [L(["treeline", "pinehill"], [3, 3], [300, 360], [830, 840], 0.2, 0.2), L("bare", [5, 6], [560, 820], [835, 850], 0.4), L(["creepy", "swamp"], [3, 4], [260, 380], [845, 858], 0.55), L(["mossrock", "log"], [4, 5], [60, 100], [855, 868], 0.65)], front: ["grass"], dark: true, words: ["assombrada", "amaldicoada", "sombria", "maldita", "haunted", "terror"] },
  selva: { ground: ["#3f7a3a", "#47803c", "#36703f"], layers: [L(["treeline", "pinehill"], [3, 3], [340, 420], [830, 840], 0.15, 0.2), L("palm", [4, 5], [420, 620], [835, 850], 0.35), L("oak", [4, 5], [440, 600], [840, 855], 0.5), L(["bush", "flower", "grass"], [8, 10], [90, 170], [855, 872], 0.7)], front: ["bush", "grass"], dark: true, words: ["selva", "amazonia", "jungle", "tropical"] },
  // campo e savana
  campo_flores: { ground: GREEN, layers: [L("pinehill", [3, 3], [190, 250], [825, 838], 0.12, 0.3), L("oak", [2, 3], [240, 380], [835, 848], 0.4), L("flower", [8, 10], [70, 130], [850, 870], 0.65)], front: ["flower", "grass"], words: ["flores", "primavera", "jardim"] },
  campo_panorama: { ground: ["#4f8a62", "#5a9468", "#6a9a5a"], pan: { set: "meadow", layers: [2, 3, 4], y: 40 }, layers: [L(["bush", "grass"], [4, 6], [60, 110], [852, 868], 0.65)], front: ["grass"] },
  colinas: { ground: GREEN, layers: [L("palehill", [5, 6], [240, 400], [825, 840], 0.12, 0.2), L("acacia", [2, 3], [260, 380], [835, 850], 0.4), L(["rock", "grass", "bush"], [5, 7], [60, 110], [852, 868], 0.65)], front: ["grass"], words: ["colina", "colinas", "morro"] },
  savana: { ground: DRY, layers: [L("mesafar", [3, 4], [240, 380], [825, 838], 0.1, 0.35), L("acacia", [4, 5], [330, 520], [835, 852], 0.45), L(["grass", "rock"], [6, 8], [70, 140], [852, 870], 0.65)], front: ["grass"], words: ["savana", "africa", "safari"] },
  // montanha e neve
  picos: { ground: ["#8a8272", "#7f7a68", "#938873"], layers: [L("mountain", [2, 3], [300, 380], [800, 820], 0.08, 0.2), L("rockmount", [3, 4], [300, 460], [825, 842], 0.2, 0.1), L("pine", [3, 4], [260, 400], [838, 850], 0.45), L("rock", [5, 7], [70, 150], [852, 870], 0.65)], front: ["rock"], words: ["montanha", "pico", "serra"] },
  penhasco: { ground: ["#9a9284", "#8d8778"], layers: [L("mountain", [2, 3], [260, 330], [800, 820], 0.08, 0.3), L("cliff", [4, 5], [420, 640], [840, 850], 0.3), L(["bush", "rock"], [5, 6], [70, 140], [852, 870], 0.65)], front: ["rock"], words: ["penhasco", "paredao", "abismo", "cliff"] },
  neve_pinheiros: { ground: ["#e6eef4", "#dce8f0", "#eef3f6"], layers: [L("snowfar", [3, 4], [300, 440], [815, 835], 0.12, 0.25), L("snowpine", [6, 8], [360, 600], [835, 852], 0.45), L("snowbit", [5, 7], [80, 160], [852, 870], 0.65)], front: ["snowbit"], words: ["neve", "nevado", "gelo", "inverno", "snow"] },
  neve_panorama: { ground: ["#cfdbe6", "#dbe6ee"], pan: { set: "snow", layers: [2, 3, 4], y: 40 }, layers: [L("snowbit", [5, 7], [80, 170], [850, 870], 0.65)], front: ["snowbit"] },
  geleira: { ground: ["#dcecf5", "#e9f3f8"], layers: [L("snowfar", [5, 6], [340, 560], [825, 842], 0.12, 0.1), L("snowbit", [6, 8], [90, 230], [848, 870], 0.6)], front: ["snowbit"], words: ["geleira", "polo", "artico", "antartida", "iceberg", "arctic"] },
  // deserto
  dunas: { ground: ["#dfb566", "#d8ab5c", "#e6c07a"], layers: [L("mesafar", [4, 5], [260, 400], [825, 840], 0.1, 0.25), L("mesa", [1, 2], [300, 460], [838, 848], 0.3), L("cactus", [4, 5], [130, 250], [845, 862], 0.5), L("rock", [3, 4], [50, 100], [856, 870], 0.65)], front: ["rock"], words: ["cacto", "deserto"] },
  canion: { ground: ["#a85a3c", "#b4633f"], pan: { set: "desert", layers: [2, 3, 4], y: 40 }, layers: [L("cactus", [2, 3], [120, 200], [846, 862], 0.5), L("rock", [3, 5], [60, 120], [856, 870], 0.65)], front: ["rock"], words: ["canion", "canyon", "oeste", "faroeste"] },
  piramides: { ground: ["#e2c184", "#d9b672"], layers: [L("pyramid", [3, 4], [440, 760], [830, 845], 0.15), L("palm", [3, 4], [260, 400], [842, 856], 0.45), L("rock", [3, 4], [50, 90], [856, 870], 0.65)], front: ["rock"], words: ["piramide", "piramides", "egito", "farao", "egypt"] },
  oasis: { ground: ["#d9b672", "#cfae6a"], water: ["#4db6c9", "#3fa7c4"], layers: [L("mesafar", [3, 4], [200, 300], [770, 780], 0.1, 0.3), L("palm", [5, 6], [320, 520], [842, 858], 0.45), L(["bush", "grass"], [5, 6], [70, 130], [852, 870], 0.65)], front: ["grass"], words: ["oasis"] },
  // água
  praia_palmeiras: { ground: ["#ecd59a", "#e8cb8a", "#f2dfb0"], beach: true, water: ["#3fa7d6", "#2f98c9", "#4bbcd0"], layers: [L("palm", [3, 5], [380, 600], [846, 860], 0.5), L(["rock", "bush"], [3, 4], [50, 110], [856, 870], 0.65)], front: ["grass"], words: ["palmeira", "tropical"] },
  praia_rochas: { ground: ["#d8c79a", "#cfc09a"], beach: true, water: ["#3b7fa8", "#34749c"], layers: [L("cliff", [1, 2], [340, 520], [850, 858], 0.3), L("rock", [6, 8], [80, 190], [850, 872], 0.6)], front: ["rock"], words: ["rochas", "costa", "costao", "naufragio"] },
  ilha: { ground: ["#e8cb8a"], beach: true, water: ["#35a3c4", "#2b8fbb"], extra: "ilha", layers: [L("palm", [3, 4], [380, 560], [848, 860], 0.5), L(["log", "rock"], [2, 3], [50, 100], [858, 870], 0.65)], front: ["rock"], words: ["ilha", "ilhas", "island"] },
  lago: { ground: GREEN, water: ["#4b9cc0", "#5aa7bf", "#3d86ab"], layers: [L("mountain", [2, 3], [230, 320], [745, 765], 0.1, 0.2), L(["treeline", "pinehill"], [2, 3], [90, 130], [772, 780], 0.2, 0.1), L("pine", [2, 4], [380, 560], [845, 858], 0.5), L(["reed", "grass"], [6, 9], [120, 230], [855, 872], 0.65)], front: ["grass"], words: ["lago", "lagoa"] },
  rio: { ground: ["#6d8a45", "#5f8040"], water: ["#5b93a8", "#6a8f86"], layers: [L("pinehill", [3, 3], [170, 230], [772, 780], 0.12, 0.25), L("oak", [3, 4], [320, 480], [848, 858], 0.5), L(["reed", "rock", "log"], [6, 8], [70, 170], [856, 872], 0.65)], front: ["grass", "rock"], words: ["rio", "margem", "riacho"] },
  pantano: { ground: ["#4a4f35", "#51503a"], water: ["#56704f", "#4d6b5a"], layers: [L(["treeline", "pinehill"], [3, 3], [200, 260], [775, 782], 0.15, 0.35), L("bare", [3, 4], [420, 640], [840, 852], 0.4), L("swamp", [3, 4], [280, 420], [848, 860], 0.5), L(["reed", "mossrock", "log"], [7, 9], [80, 230], [856, 872], 0.65)], front: ["grass"], dark: true, words: ["pantano", "brejo", "mangue", "swamp"] },
  // subterrâneo e outros mundos
  caverna_azul: { ground: ["#1d3f4a", "#21465a"], cave: ["#0f2732", "#12303d"], layers: [L("cavewall", [6, 7], [700, 1000], [850, 860], 0.2), L("caverock", [4, 5], [160, 300], [845, 860], 0.45), L("crystal", [5, 6], [110, 230], [855, 870], 0.6)], dark: true, words: ["cristal", "gelada"] },
  caverna_terra: { ground: ["#6b5a44", "#5e4e3c"], cave: ["#3a2f26", "#33291f"], layers: [L("cliff", [4, 5], [520, 760], [845, 852], 0.2, 0.55), L("stalagmite", [6, 8], [160, 400], [850, 866], 0.45), L("rock", [4, 6], [60, 140], [856, 870], 0.6)], dark: true, words: ["mina", "tunel", "gruta"] },
  caverna_cristal: { ground: ["#3a2f55", "#41345e"], cave: ["#1d1733", "#231b3d"], layers: [L("cavewall", [4, 5], [600, 900], [850, 860], 0.2, 0.35), L("crystal", [8, 10], [150, 380], [850, 870], 0.5)], dark: true, words: ["cristais", "magica", "tesouro"] },
  vulcao: { ground: ["#4a3a38", "#54403a"], extra: "vulcao", layers: [L("rockmount", [2, 3], [220, 320], [830, 842], 0.2, 0.2), L("bare", [2, 3], [320, 480], [842, 852], 0.4), L("rock", [6, 8], [70, 170], [850, 870], 0.6)], front: ["rock"], dark: true, words: ["vulcao", "lava", "volcano"] },
  magico_azul: { ground: ["#3f9a97", "#379089"], sky: ["#5a4bb0", "#9a7fd6", "#f2c6e0"], layers: [L("palehill", [4, 5], [260, 420], [825, 840], 0.1, 0.15), L("magichill", [4, 5], [120, 220], [838, 850], 0.25), L("magictree", [5, 6], [340, 560], [842, 860], 0.5), L(["magicrock", "crystal"], [4, 5], [100, 200], [856, 870], 0.65)], front: ["grass"], words: ["magico", "encantado", "fantasia"] },
  magico_doce: { ground: ["#8fcf8a", "#7cc79a"], sky: ["#ff9ecb", "#ffd0b8", "#fff2c9"], layers: [L("magichill", [6, 7], [160, 300], [830, 850], 0.15), L("magictree", [4, 5], [320, 520], [842, 860], 0.45), L(["magicrock", "flower"], [6, 7], [80, 190], [856, 870], 0.65)], front: ["flower"], words: ["sonho", "doce", "colorido"] },
  planeta_roxo: { ground: ["#5a4a72", "#66507a"], sky: ["#1a1238", "#4a2f6e", "#c06a86"], pan: { set: "alien", layers: [2, 3, 4], y: 40 }, extra: "planetas", layers: [L("rock", [3, 5], [60, 140], [852, 870], 0.6)], front: ["rock"], dark: true, words: ["alienigena", "alien", "planeta"] },
  lua: { ground: ["#b9b8b4", "#a9a8a6"], sky: ["#04050f", "#0a0d22", "#141a38"], extra: "planetas", layers: [L("rockmount", [3, 4], [160, 280], [830, 842], 0.12, 0.2), L("rock", [6, 8], [50, 150], [848, 870], 0.6)], front: ["rock"], dark: true, words: ["lua", "moon", "astronauta"] },
  marte: { ground: ["#b5593a", "#a94f33"], sky: ["#7a3f35", "#d08a5e", "#f0c49a"], pan: { set: "desert", layers: [2, 3], y: 40 }, layers: [L("rock", [7, 9], [60, 170], [846, 870], 0.6)], front: ["rock"], words: ["marte", "mars"] },
  fundo_do_mar: { ground: ["#c9b98a", "#b8ab84"], sky: ["#0f5f8a", "#1c86a8", "#49b3bf"], extra: "bolhas", layers: [L("caverock", [3, 4], [260, 420], [835, 848], 0.2, 0.55), L("crystal", [4, 5], [140, 260], [845, 860], 0.45), L(["mossrock", "rock", "reed"], [7, 9], [80, 200], [854, 872], 0.65)], front: ["mossrock"], words: ["submarino", "mergulho", "atlantida", "underwater"] },
  nas_nuvens: { ground: ["#f4f8fc", "#ffffff"], extra: "nuvens", layers: [], words: ["nuvens", "paraiso", "ceu"] },
  // lugares com história
  ruinas_pedra: { ground: ["#8a9a5a", "#9a9560"], layers: [L("pinehill", [3, 3], [180, 240], [825, 838], 0.12, 0.35), L("ruin", [6, 7], [220, 480], [840, 858], 0.45), L(["mossrock", "bush", "grass"], [5, 7], [60, 120], [854, 870], 0.65)], front: ["grass"], words: ["ruinas", "templo", "antigo", "stonehenge"] },
  ruinas_maias: { ground: ["#5b7f3a", "#52763c"], layers: [L(["treeline", "pinehill"], [3, 3], [220, 280], [830, 838], 0.12, 0.2), L("mayan", [2, 2], [420, 560], [842, 850], 0.25), L("palm", [3, 4], [320, 480], [848, 860], 0.45), L(["bush", "ruin"], [5, 6], [90, 190], [856, 870], 0.65)], front: ["bush"], dark: true, words: ["maia", "asteca", "inca", "piramide", "mayan"] },
  cemiterio: { ground: ["#4a5a44", "#55604c"], extra: "tumulos", layers: [L(["treeline", "pinehill"], [3, 3], [180, 240], [830, 838], 0.12, 0.4), L("bare", [4, 5], [400, 620], [840, 850], 0.35)], front: ["grass"], dark: true, words: ["cemiterio", "tumulo", "enterro", "cemetery"] },
  castelo: { ground: GREEN, layers: [L("mountain", [2, 3], [260, 340], [800, 820], 0.08, 0.2), L("castle", [4, 5], [320, 640], [838, 848], 0.22), L("oak", [2, 3], [240, 340], [845, 856], 0.45), L(["bush", "flower"], [4, 6], [60, 110], [856, 870], 0.65)], front: ["grass"], words: ["castelo", "reino", "castle"] },
  vila_torta: { ground: ["#a9a24e", "#b5a85a"], layers: [L("mesafar", [3, 4], [220, 320], [825, 838], 0.1, 0.35), L("oddhouse", [6, 7], [260, 420], [842, 856], 0.4), L(["flower", "bush"], [3, 5], [60, 110], [858, 870], 0.65)], front: ["grass"], words: ["torta", "estranha", "maluca"] },
};

// ───────────────────────── cidade (fachadas desenhadas em código) ─────────────────────────

export type Facade = "sobrado" | "casinha" | "loja" | "predio" | "torre" | "galpao" | "enxaimel" | "igreja" | "ruina" | "colonial" | "barraco";
export type UrbanTheme = {
  ground: string;
  road?: boolean; // faixas no asfalto
  far?: "predios" | "silhueta" | "morros" | "nada" | "pinheiros";
  row?: Facade[];
  gap?: [number, number];
  props?: string[];
  scene?: "beco" | "posto" | "porto" | "obra" | "estacao" | "estadio" | "aeroporto" | "ponte" | "telhado" | "parque";
  dark?: boolean;
  words?: string[];
};
export const URBAN: Record<string, UrbanTheme> = {
  bairro: { ground: "#77777c", road: true, far: "morros", row: ["sobrado", "casinha", "sobrado"], gap: [20, 90], props: ["poste", "arvore", "cerca", "hidrante", "caixa_correio"], words: ["bairro", "vizinhanca", "suburbio"] },
  comercio: { ground: "#6b6b70", road: true, far: "predios", row: ["loja", "loja", "predio"], gap: [0, 14], props: ["poste", "banco", "lixeira", "semaforo", "ponto_onibus"], words: ["loja", "comercio", "shopping", "compras"] },
  centro: { ground: "#5e5e63", road: true, far: "predios", row: ["predio", "torre", "loja", "predio"], gap: [0, 20], props: ["semaforo", "poste", "ponto_onibus", "lixeira"], words: ["centro", "avenida", "metropole", "downtown"] },
  arranha_ceus: { ground: "#55565b", road: true, far: "silhueta", row: ["torre", "torre", "predio"], gap: [30, 120], props: ["poste", "arvore", "semaforo"], words: ["arranha", "empresas", "financeiro", "skyscraper"] },
  periferia: { ground: "#8a7f72", far: "morros", row: ["barraco", "barraco", "casinha"], gap: [0, 24], props: ["poste_fios", "lixeira", "cerca"], words: ["favela", "periferia", "comunidade", "pobre"] },
  colonial: { ground: "#9a8f80", far: "morros", row: ["colonial", "colonial", "igreja"], gap: [0, 10], props: ["lampiao", "banco", "arvore"], words: ["colonial", "historica", "interior"] },
  medieval: { ground: "#8f7f63", far: "pinheiros", row: ["enxaimel", "enxaimel", "casinha", "igreja"], gap: [10, 60], props: ["barril", "lampiao", "carroca"], words: ["medieval", "aldeia", "idade media", "vila"] },
  apocalipse: { ground: "#5f5a55", road: true, far: "silhueta", row: ["ruina", "ruina", "predio"], gap: [30, 140], props: ["entulho", "carro_velho", "poste_torto"], dark: true, words: ["apocalipse", "destruida", "guerra", "abandonada", "ruinas"] },
  industrial: { ground: "#6d6a66", far: "silhueta", row: ["galpao", "galpao", "torre"], gap: [10, 80], props: ["tambor", "poste", "cerca", "entulho"], words: ["industrial", "fabrica", "usina", "galpao"] },
  beco: { ground: "#4a4a50", scene: "beco", props: ["lixeira", "caixote", "barril"], dark: true },
  posto: { ground: "#7a7a7e", road: true, far: "morros", scene: "posto", props: ["poste", "carro_velho"] },
  porto: { ground: "#8a8780", far: "nada", scene: "porto", props: ["tambor", "caixote", "corda"] },
  obra: { ground: "#a08a68", far: "predios", scene: "obra", props: ["cone", "tambor", "entulho"] },
  estacao: { ground: "#8d8a86", far: "predios", scene: "estacao", props: ["banco", "lixeira", "poste"] },
  estadio: { ground: "#4f9a48", far: "nada", scene: "estadio" },
  aeroporto: { ground: "#74767b", far: "morros", scene: "aeroporto", props: ["cone"] },
  ponte: { ground: "#6d6e73", road: true, far: "silhueta", scene: "ponte", props: ["poste"] },
  telhado_predio: { ground: "#7d6a5a", far: "predios", scene: "telhado", words: ["predio"] },
  telhado_noite: { ground: "#6a6e76", far: "silhueta", scene: "telhado" },
  parque: { ground: "#5f9a4a", far: "predios", scene: "parque", props: ["banco", "arvore", "poste", "lixeira"] },
  parque_diversoes: { ground: "#b5a27a", far: "nada", scene: "parque", props: ["banco", "lampiao", "barraca"], words: ["diversoes", "circo", "roda-gigante", "carnival"] },
  asfalto_serra: { ground: "#5b5c62", road: true, far: "pinheiros", props: ["placa", "guard_rail"], words: ["serra", "curva"] },
  asfalto_deserto: { ground: "#6d625a", road: true, far: "morros", props: ["placa", "poste_fios"], words: ["deserto", "viagem"] },
  feira: { ground: "#9a8a72", far: "predios", row: ["colonial", "loja"], gap: [0, 20], props: ["barraca", "barraca", "caixote"], words: ["feira", "barraca", "ambulante"] },
};

// ───────────────────────── cômodos (móveis em código) ─────────────────────────

export type Look = { pals: Pal[]; wallTex: string[]; floorTex: string[]; dark?: boolean; words?: string[] };
/** Variações que só existem no mundo de hoje: ficam por último numa história de época. */
export const MODERN_THEMES = new Set(["moderno", "nave", "comercio", "centro", "arranha_ceus", "asfalto_deserto"]);
const pal = (wall: string, floor: string, wood: string, fab: string, acc: string): Pal => ({ wall, floor, wood, fab, acc });
export const LOOKS: Record<string, Look> = {
  aconchego: { pals: [pal("#f2d9b0", "#a8743f", "#8a5a33", "#c0705a", "#e0a030"), pal("#dfe6cf", "#9c7a52", "#7a5230", "#6a8f5a", "#d98b4a"), pal("#f0cdbd", "#b08050", "#94603a", "#5b7fa8", "#e8b84a")], wallTex: ["liso", "listras", "lambri"], floorTex: ["tabuas", "tabuas", "tacos"], words: ["familia", "avo", "simples"] },
  moderno: { pals: [pal("#e8e6e1", "#b9b3a8", "#5b5148", "#5f7d8c", "#e07a4a"), pal("#d5dfe6", "#a7a29a", "#6b5d50", "#8a94a6", "#3fa38f"), pal("#e3dcd6", "#c4b8a8", "#4d4640", "#b5835a", "#4f81bd")], wallTex: ["liso", "faixa", "paineis"], floorTex: ["porcelanato", "tabuas", "liso"], words: ["moderno", "novo", "apartamento", "tecnologia"] },
  antigo: { pals: [pal("#b9a489", "#6b4a30", "#4f3524", "#7a3b3b", "#c9a14a"), pal("#8f9a86", "#5d432d", "#46301f", "#5a4a6a", "#b58a4a"), pal("#a58a7a", "#64452f", "#503626", "#3f5f57", "#c08a4a")], wallTex: ["papel", "listras", "lambri"], floorTex: ["tabuas", "tacos"], words: ["antigo", "velho", "vitoriano", "mansao", "old"] },
  colorido: { pals: [pal("#ffd98a", "#c98a5a", "#a8623f", "#4fa3a0", "#e85d4a"), pal("#bfe3d0", "#c79a6a", "#9a6a45", "#f08a7a", "#f2c14e"), pal("#cfd0f5", "#b98a78", "#8f6a8a", "#f2a65a", "#4fb58a")], wallTex: ["bolinhas", "listras", "faixa", "liso"], floorTex: ["tabuas", "xadrez", "carpete"], words: ["crianca", "infantil", "alegre", "colorido"] },
  sombrio: { pals: [pal("#5a5a66", "#3a3431", "#2f2622", "#4a3a4a", "#8a6a3a"), pal("#4f5a55", "#37352f", "#33291f", "#5a3535", "#7a7a4a"), pal("#66574f", "#3b2f28", "#2c211b", "#37474a", "#8f5a3a")], wallTex: ["manchas", "tijolos", "papel"], floorTex: ["tabuas", "concreto"], dark: true, words: ["escuro", "sombrio", "abandonado", "terror", "assombrada", "medo"] },
  clinico: { pals: [pal("#e3f2ee", "#cfd8d6", "#9aa8ac", "#a8d0d8", "#5fb0a8"), pal("#e8eef5", "#c9d2da", "#93a0ab", "#b5c9e6", "#6c9bd2"), pal("#eef2e6", "#d0d4c8", "#9fa898", "#c5dcb5", "#7fae6a")], wallTex: ["azulejo_meio", "liso", "faixa"], floorTex: ["porcelanato", "xadrez", "liso"] },
  industrial: { pals: [pal("#9aa0a6", "#6d7177", "#6b5a48", "#5f7d8c", "#e0a030"), pal("#8a8f88", "#5f625e", "#5d4f40", "#7a8f6a", "#d9653b"), pal("#a59a8c", "#6b655d", "#5a4a3a", "#8a6a5a", "#c9a14a")], wallTex: ["concreto", "tijolos", "chapa"], floorTex: ["concreto", "grade"], words: ["militar", "industrial"] },
  pedra: { pals: [pal("#8f8a80", "#6e675c", "#5a402a", "#7a2f35", "#c9a14a"), pal("#7f8488", "#5c5f63", "#4f3a28", "#2f4f7a", "#d0b05a"), pal("#a39478", "#786a52", "#5f452c", "#3f6a4a", "#d9a93a")], wallTex: ["pedra"], floorTex: ["lajotas", "liso"], dark: true },
  luxo: { pals: [pal("#7a2f35", "#5a3524", "#4a2c1c", "#a83a40", "#e0b040"), pal("#2f4f5a", "#4f3a2a", "#3f2a1c", "#3f7a78", "#e0b85a"), pal("#e9dcc0", "#8a5a38", "#6a4228", "#6a3f6a", "#d9a93a")], wallTex: ["paineis", "papel", "lambri"], floorTex: ["tacos", "xadrez", "carpete"], words: ["rico", "luxo", "milionario", "palacio"] },
  lojinha: { pals: [pal("#f0f0e6", "#d0d0c8", "#a8805a", "#e07a4a", "#4fa36a"), pal("#e6f0f2", "#c9cfd2", "#8f9aa0", "#4f81bd", "#e85d4a"), pal("#fbeccb", "#cbb58f", "#a0703f", "#6a9a5a", "#e0a030")], wallTex: ["liso", "faixa", "azulejo_meio"], floorTex: ["xadrez", "porcelanato", "liso"] },
  areia: { pals: [pal("#d9b878", "#b8935a", "#8a5f35", "#2f6fa8", "#d9a93a"), pal("#c9a86c", "#a5824e", "#7a5230", "#b5452f", "#e8c45a")], wallTex: ["pedra", "pedra"], floorTex: ["lajotas"], dark: true },
  nave: { pals: [pal("#5d6b78", "#3f4954", "#7c8a96", "#4fc3f7", "#ff9e3d"), pal("#cfd8df", "#8f9ba6", "#aab6c0", "#7a6ad0", "#3fd0b0"), pal("#3f4658", "#2b303d", "#6a7288", "#e85d8a", "#5ef0a0")], wallTex: ["chapa", "paineis"], floorTex: ["grade", "liso"], dark: true },
  madeira: { pals: [pal("#8a5a36", "#c9a25a", "#5a3a20", "#b8352a", "#d9b04a"), pal("#9c7248", "#8a6238", "#5f4022", "#5a7a4a", "#e0a030"), pal("#7a5a42", "#6b4a30", "#4a3220", "#8a4a3a", "#d0a050")], wallTex: ["tabuas_parede"], floorTex: ["tabuas", "liso"] },
};

export type Room = { looks: string[]; must: string[]; opt: string[]; wall: string[]; hang?: string[]; win: 0 | 1 | 2 };

// ───────────────────────── os lugares ─────────────────────────

export type Place = {
  id: string;
  label: string; // pt-BR (editor de cenas)
  group: "Casa" | "Cidade" | "Trabalho e serviços" | "Natureza" | "Aventura e outros mundos" | "Campo";
  base: Base;
  nature?: string[]; // temas de NATURE
  urban?: string[]; // temas de URBAN
  farm?: "fazenda" | "milharal" | "celeiro"; // desenho próprio (settings/farm.tsx) sobre um fundo variado
  room?: Room;
  /** palavras (sem acento, minúsculas) que indicam este lugar quando o roteiro só deu o cenário simples */
  words: string[];
};
const room = (id: string, label: string, group: Place["group"], base: Base, words: string, looks: string, must: string, opt: string, wall: string, win: 0 | 1 | 2, hang = "pendente"): Place => {
  const s = (t: string) => t.split(" ").filter(Boolean);
  return { id, label, group, base, words: s(words), room: { looks: s(looks), must: s(must), opt: s(opt), wall: s(wall), hang: s(hang), win } };
};
const out = (id: string, label: string, group: Place["group"], base: Base, words: string, themes: string): Place => {
  const t = themes.split(" ").filter(Boolean);
  const nature = t.filter((x) => NATURE[x]);
  const urban = t.filter((x) => URBAN[x]);
  return { id, label, group, base, words: words.split(" ").filter(Boolean), ...(nature.length ? { nature } : {}), ...(urban.length ? { urban } : {}) };
};

export const PLACES: Place[] = [
  // casa
  room("quarto", "Quarto", "Casa", "quarto", "quarto cama bedroom", "aconchego moderno antigo colorido sombrio", "cama criado", "guarda_roupa comoda planta poltrona abajur mesa_trabalho estante", "quadro quadro espelho prateleira_parede cartaz relogio", 1),
  room("casa", "Casa (sala)", "Casa", "casa", "casa sala sofa living", "aconchego moderno antigo colorido luxo sombrio", "sofa tapete", "tv estante poltrona planta abajur lareira porta comoda mesa piano", "quadro quadro quadro relogio espelho prateleira_parede", 1, "pendente lustre"),
  room("cozinha", "Cozinha", "Casa", "casa", "cozinha fogao geladeira panela kitchen cozinhar", "aconchego moderno colorido antigo", "pia fogao geladeira", "mesa_jantar prateleira planta porta mesa", "armario_parede armario_parede relogio prateleira_parede quadro", 1),
  room("banheiro", "Banheiro", "Casa", "casa", "banheiro chuveiro banho espelho privada bathroom", "clinico moderno colorido sombrio", "lavatorio privada banheira", "planta comoda porta", "espelho chuveiro prateleira_parede quadro", 1, "lampada"),
  room("corredor", "Corredor", "Casa", "casa", "corredor hallway portas", "antigo moderno sombrio luxo", "porta porta porta", "planta comoda abajur porta", "quadro quadro quadro relogio", 0, "pendente lampada"),
  room("porao", "Porão", "Casa", "abrigo", "porao basement embaixo", "sombrio industrial pedra", "escada caixas", "prateleira barris bancada tubos bau colchao engradados", "teia teia ferramentas prateleira_parede", 0, "lampada"),
  room("sotao", "Sótão", "Casa", "casa", "sotao attic", "madeira antigo sombrio", "caixas bau", "engradados cavalete poltrona estante guarda_roupa vasos colchao", "teia quadro espelho teia", 1, "lampada"),
  room("garagem", "Garagem / oficina", "Casa", "abrigo", "garagem oficina mecanico garage", "industrial moderno", "carro_garagem bancada", "pneus tambores prateleira caixas armarios", "ferramentas ferramentas cartaz relogio", 1, "fluorescente lampada"),
  // trabalho e serviços
  room("escritorio", "Escritório", "Trabalho e serviços", "escola", "escritorio trabalho empresa chefe reuniao office", "moderno industrial antigo", "mesa_trabalho mesa_trabalho", "arquivo planta bebedouro estante porta poltrona", "quadro mapa_parede relogio cartaz telas prateleira_parede", 2, "fluorescente pendente"),
  room("escola", "Sala de aula", "Trabalho e serviços", "escola", "escola aula professor aluno classroom prova", "aconchego colorido clinico antigo", "carteiras mesa_professor", "estante armarios planta porta", "lousa mapa_parede relogio cartaz", 1, "fluorescente"),
  room("biblioteca", "Biblioteca", "Trabalho e serviços", "escola", "biblioteca livro livros library leitura", "antigo aconchego luxo sombrio", "estante estante estante", "mesa poltrona abajur estante planta escada", "quadro relogio mapa_parede", 1, "lustre pendente"),
  room("laboratorio", "Laboratório", "Trabalho e serviços", "hospital", "laboratorio cientista experimento quimica lab ciencia", "clinico moderno sombrio", "bancada_lab", "capsula racks monitor armarios bancada_lab arquivo", "telas cartaz lousa relogio", 0, "fluorescente"),
  room("hospital", "Hospital", "Trabalho e serviços", "hospital", "hospital medico doente enfermeira paciente", "clinico sombrio", "maca monitor", "soro armarios poltrona porta bebedouro criado", "cruz_medica relogio cartaz quadro", 1, "fluorescente"),
  room("centro_cirurgico", "Centro cirúrgico", "Trabalho e serviços", "hospital", "cirurgia operacao cirurgiao surgery", "clinico", "mesa_cirurgia monitor", "soro armarios monitor bancada_lab", "telas relogio cruz_medica", 0, "fluorescente"),
  room("mercado", "Mercado", "Trabalho e serviços", "mercado", "mercado supermercado prateleiras supermarket compras", "lojinha", "gondola gondola gondola", "balcao gondola geladeira engradados", "cartaz cartaz placa_saida", 0, "fluorescente"),
  room("loja", "Loja", "Trabalho e serviços", "mercado", "loja vendedor cliente vitrine shop store", "lojinha colorido moderno", "balcao prateleira", "manequim planta porta prateleira", "espelho cartaz quadro neon_loja relogio", 1),
  room("restaurante", "Restaurante", "Trabalho e serviços", "mercado", "restaurante garcom jantar lanchonete cafe restaurant", "aconchego luxo colorido moderno", "mesa_jantar mesa_bar", "balcao planta mesa_jantar mesa_bar adega", "cardapio quadro neon_cafe relogio", 1, "pendente lustre"),
  room("bar", "Bar", "Trabalho e serviços", "mercado", "bar taverna cerveja bebida saloon pub", "madeira antigo sombrio", "bar", "mesa_bar barris mesa_bar piano", "neon_bar quadro cartaz relogio", 0, "pendente lampiao"),
  room("banco", "Banco / cofre", "Trabalho e serviços", "mercado", "banco cofre assalto dinheiro bank vault", "luxo moderno industrial", "cofre balcao", "fardos_dinheiro coluna fardos_dinheiro planta arquivo", "relogio quadro placa_saida", 0, "lustre fluorescente"),
  room("academia", "Academia", "Trabalho e serviços", "escola", "academia treino musculacao gym", "industrial moderno", "esteira halteres", "saco_boxe armarios bebedouro esteira", "espelho cartaz telas relogio", 2, "fluorescente"),
  room("fabrica", "Fábrica (dentro)", "Trabalho e serviços", "abrigo", "fabrica maquina operario producao factory", "industrial sombrio", "engrenagens esteira_fabrica", "tubos tambores engrenagens caixas", "exaustor ferramentas relogio placa_saida", 1, "gancho fluorescente"),
  room("armazem", "Armazém / depósito", "Trabalho e serviços", "abrigo", "armazem deposito estoque warehouse", "industrial madeira", "engradados caixas engradados", "prateleira tambores barris caixas", "placa_saida exaustor cartaz", 1, "gancho fluorescente"),
  room("prisao", "Prisão / cela", "Trabalho e serviços", "abrigo", "prisao cela preso cadeia prison jail", "industrial pedra sombrio", "beliche grades", "privada lavatorio colchao", "cartaz teia", 0, "lampada"),
  room("delegacia", "Delegacia / interrogatório", "Trabalho e serviços", "abrigo", "delegacia policial interrogatorio detetive investigacao police", "industrial antigo moderno", "mesa_trabalho arquivo", "arquivo porta planta bebedouro mesa", "mapa_parede cartaz cartaz quadro relogio", 1, "lampada fluorescente"),
  room("tribunal", "Tribunal", "Trabalho e serviços", "escola", "tribunal juiz julgamento advogado court", "luxo antigo", "tribuna", "coluna pews coluna", "estandarte relogio quadro", 0, "lustre"),
  room("igreja", "Igreja", "Trabalho e serviços", "escola", "igreja padre missa altar rezar church", "pedra aconchego antigo", "altar pews", "coluna pews coluna", "vitral vitral vitral", 0, "lustre lampiao"),
  room("museu", "Museu", "Trabalho e serviços", "escola", "museu exposicao quadro obra museum galeria", "moderno luxo antigo", "vitrine_museu estatua", "vitrine_museu coluna vasos armadura cavalete", "quadro quadro quadro mapa_parede", 0, "fluorescente lustre"),
  room("teatro", "Teatro / palco", "Trabalho e serviços", "escola", "teatro palco plateia show theater stage", "luxo sombrio", "cortina palco cortina", "refletor piano", "estandarte", 0, "lustre"),
  room("cinema", "Cinema", "Trabalho e serviços", "escola", "cinema filme pipoca movie", "sombrio luxo", "poltronas_cinema poltronas_cinema", "", "telao telao placa_saida", 0, "lampada"),
  room("estudio_tv", "Estúdio de TV", "Trabalho e serviços", "escola", "estudio televisao jornal reporter programa studio", "moderno sombrio colorido", "camera_tv refletor mesa_trabalho", "camera_tv refletor sofa planta", "telas telas neon_noar", 0, "fluorescente"),
  room("hotel", "Hotel / recepção", "Trabalho e serviços", "casa", "hotel recepcao hospede lobby", "luxo antigo moderno", "balcao sofa", "planta coluna poltrona escada", "relogio quadro quadro mapa_parede", 1, "lustre"),
  room("servidores", "Sala de servidores", "Trabalho e serviços", "abrigo", "servidor servidores hacker dados internet datacenter computador", "nave industrial", "racks racks", "console racks", "telas exaustor", 0, "fluorescente"),
  room("sala_controle", "Sala de controle", "Trabalho e serviços", "abrigo", "controle monitoramento nasa usina comando", "nave industrial moderno", "console", "racks arquivo console", "telas telas mapa_parede relogio", 0, "fluorescente"),
  room("trem", "Vagão de trem / metrô", "Cidade", "casa", "trem vagao metro passageiro train subway onibus", "moderno industrial antigo", "bancos_trem bancos_trem bancos_trem", "porta", "cartaz mapa_parede", 2, "fluorescente"),
  // cidade
  out("rua", "Rua", "Cidade", "rua", "rua calcada vizinho street", "bairro comercio colonial"),
  out("cidade", "Cidade grande", "Cidade", "cidade", "cidade avenida transito metropole city", "centro arranha_ceus comercio"),
  out("periferia", "Periferia / favela", "Cidade", "rua", "favela periferia comunidade barraco morro slum", "periferia"),
  out("vila_antiga", "Cidade antiga / colonial", "Cidade", "rua", "colonial historica imperio seculo", "colonial"),
  out("vila_medieval", "Vila medieval", "Cidade", "rua", "medieval aldeia vila campones village", "medieval"),
  out("feira", "Feira de rua", "Cidade", "rua", "feira barraca vendedor ambulante", "feira"),
  out("beco", "Beco", "Cidade", "rua", "beco alley escondido", "beco"),
  out("praca", "Praça / parque", "Cidade", "rua", "praca parque banco park", "parque bosque"),
  out("parque_diversoes", "Parque de diversões", "Cidade", "rua", "diversoes circo roda-gigante carnival", "parque_diversoes"),
  out("telhado", "Telhado / terraço", "Cidade", "telhado", "telhado terraco rooftop", "telhado_predio telhado_noite"),
  out("posto_gasolina", "Posto de gasolina", "Cidade", "estrada", "posto gasolina combustivel gas", "posto"),
  out("porto", "Porto / docas", "Cidade", "rua", "porto navio docas cais harbor carga", "porto"),
  out("obra", "Canteiro de obras", "Cidade", "cidade", "obra construcao pedreiro guindaste construction", "obra"),
  out("industria", "Zona industrial", "Cidade", "cidade", "industria chamine usina poluicao", "industrial"),
  out("estacao", "Estação de trem", "Cidade", "rua", "estacao plataforma trilho station", "estacao"),
  out("estadio", "Estádio / campo de futebol", "Cidade", "rua", "estadio futebol torcida gol jogador stadium", "estadio"),
  out("aeroporto", "Aeroporto / pista", "Cidade", "estrada", "aeroporto aviao pista voo airport", "aeroporto"),
  out("ponte", "Ponte", "Cidade", "estrada", "ponte bridge viaduto", "ponte"),
  out("cidade_destruida", "Cidade destruída", "Cidade", "cidade", "apocalipse destruida guerra bombardeio escombros", "apocalipse"),
  out("estrada", "Estrada", "Cidade", "estrada", "estrada rodovia viagem carro road highway", "asfalto_serra asfalto_deserto"),
  // natureza
  out("floresta", "Floresta", "Natureza", "floresta", "floresta mata arvore forest woods", "pinhal gigantes bosque outono mata_seca"),
  out("floresta_sombria", "Floresta sombria", "Natureza", "floresta", "assombrada sombria amaldicoada", "assombrada mata_seca gigantes"),
  out("selva", "Selva", "Natureza", "floresta", "selva amazonia jungle tropical indigena", "selva"),
  out("campo", "Campo / colinas", "Natureza", "floresta", "campo colina gramado meadow pasto", "campo_flores campo_panorama colinas"),
  out("savana", "Savana", "Natureza", "floresta", "savana africa leao safari", "savana"),
  out("montanha", "Montanha", "Natureza", "floresta", "montanha pico escalada mountain penhasco", "picos penhasco"),
  out("neve", "Neve / gelo", "Natureza", "floresta", "neve gelo inverno polo snow nevasca", "neve_pinheiros neve_panorama geleira"),
  out("deserto", "Deserto", "Natureza", "praia", "deserto areia duna cacto desert", "dunas canion oasis"),
  out("praia", "Praia", "Natureza", "praia", "praia mar areia beach oceano", "praia_palmeiras praia_rochas"),
  out("ilha", "Ilha", "Natureza", "praia", "ilha naufrago island", "ilha"),
  out("lago", "Lago / rio", "Natureza", "floresta", "lago rio pescar lagoa margem river lake", "lago rio"),
  out("pantano", "Pântano", "Natureza", "floresta", "pantano brejo mangue swamp", "pantano"),
  // aventura e outros mundos
  out("caverna", "Caverna / mina", "Aventura e outros mundos", "abrigo", "caverna mina tunel gruta cave", "caverna_azul caverna_terra caverna_cristal"),
  out("vulcao", "Vulcão", "Aventura e outros mundos", "estrada", "vulcao lava erupcao", "vulcao"),
  out("egito", "Egito antigo", "Aventura e outros mundos", "praia", "egito piramide farao", "piramides"),
  room("tumba", "Tumba / dentro da pirâmide", "Aventura e outros mundos", "abrigo", "tumba mumia sarcofago tomb", "areia", "sarcofago vasos", "coluna bau estatua sarcofago vasos", "hieroglifos hieroglifos tocha hieroglifos", 0, "lampiao"),
  out("ruinas", "Ruínas antigas", "Aventura e outros mundos", "floresta", "ruinas templo ancient civilizacao maia", "ruinas_pedra ruinas_maias"),
  out("castelo", "Castelo (fora)", "Aventura e outros mundos", "floresta", "castelo reino cavaleiro castle", "castelo"),
  room("sala_trono", "Castelo (sala do trono)", "Aventura e outros mundos", "abrigo", "trono rei rainha corte throne king", "pedra luxo", "trono", "coluna armadura bau coluna armadura", "estandarte tocha estandarte vitral", 0, "lustre lampiao"),
  room("masmorra", "Masmorra", "Aventura e outros mundos", "abrigo", "masmorra calabouco tortura dungeon", "pedra", "grades", "barris bau colchao coluna", "tocha teia tocha", 0, "lampiao"),
  out("cemiterio", "Cemitério", "Aventura e outros mundos", "floresta", "cemiterio tumulo enterro lapide graveyard", "cemiterio"),
  room("nave", "Nave espacial", "Aventura e outros mundos", "abrigo", "nave espacial astronauta foguete spaceship", "nave", "console capsula", "racks capsula console", "escotilha telas escotilha", 0, "fluorescente"),
  out("lua", "Lua", "Aventura e outros mundos", "praia", "lua moon", "lua"),
  out("outro_planeta", "Outro planeta", "Aventura e outros mundos", "praia", "planeta marte alienigena alien mars", "planeta_roxo marte"),
  out("fundo_do_mar", "Fundo do mar", "Aventura e outros mundos", "praia", "submarino mergulho underwater atlantida", "fundo_do_mar"),
  out("nuvens", "Nas nuvens", "Aventura e outros mundos", "praia", "nuvens paraiso heaven", "nas_nuvens"),
  out("mundo_magico", "Mundo mágico", "Aventura e outros mundos", "floresta", "magico encantado fada fantasia sonho", "magico_azul magico_doce vila_torta"),
  room("abrigo", "Abrigo / bunker", "Aventura e outros mundos", "abrigo", "abrigo bunker esconderijo shelter", "industrial sombrio", "beliche prateleira", "tambores caixas console bancada", "mapa_parede cartaz ferramentas exaustor", 0, "lampada"),
  // campo
  { id: "fazenda", label: "Fazenda", group: "Campo", base: "fazenda", words: ["fazenda", "sitio", "farm", "trator"], farm: "fazenda", nature: ["campo_panorama", "colinas", "campo_flores", "outono"] },
  { id: "milharal", label: "Milharal", group: "Campo", base: "milharal", words: ["milharal", "milho", "corn", "espantalho"], farm: "milharal", nature: ["colinas", "campo_panorama", "mata_seca", "outono"] },
  room("celeiro", "Celeiro", "Campo", "celeiro", "celeiro feno barn cavalo", "madeira", "feno feno", "engradados barris bancada escada feno", "ferramentas teia", 1, "lampiao"),
];

export const PLACE_IDS = PLACES.map((p) => p.id) as [string, ...string[]];
const BY_ID = new Map(PLACES.map((p) => [p.id, p]));
export const placeById = (id: string | undefined): Place | null => (id ? (BY_ID.get(id) ?? null) : null);
/** Temas (variações) de um lugar. */
export const themesOf = (p: Place): string[] => [...(p.nature ?? []), ...(p.urban ?? []), ...(p.room?.looks ?? [])];
export const isRoomPlace = (p: Place) => !!p.room;
/** Caverna não tem céu nem chuva, mas tem parallax: para a animação conta como lugar aberto. */
export const themeIsDark = (theme: string) => !!(NATURE[theme]?.dark || URBAN[theme]?.dark || LOOKS[theme]?.dark);

/** O que o render recebe: o lugar, a variação sorteada e a semente. Tudo que aparece sai daqui, sempre igual. */
export type Backdrop = {
  place: string;
  theme: string;
  /** o lugar desta história (cores, construções): igual sempre que a história volta a ele */
  seed: string;
  /** o ângulo dentro do lugar: muda a arrumação sem mudar o lugar */
  view: number;
  weather?: Weather;
  /** história de antes de 1975: sem computador, televisão nem semáforo */
  old?: boolean;
};
