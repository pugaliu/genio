// Catálogo da biblioteca do palitinho: o que já existe pronto (desenhado em código), com uma descrição curta de cada
// peça. Usado pela tela "Biblioteca do palitinho" e pelo prompt que cria peças novas (para não recriar o que existe).
// Sem imports de Node/React aqui.
import { STICK_ACTIONS, STICK_LOOKS, STICK_PROPS, STICK_SETTINGS, STICK_THREATS } from "../types";
import type { PieceKind } from "./pieces";

export type CatalogItem = { id: string; label: string; file: string };

const SETTING_LABEL: Record<(typeof STICK_SETTINGS)[number], string> = {
  quarto: "quarto com cama e criado-mudo",
  casa: "sala com porta e quadro",
  rua: "rua com casas, poste e prédios ao longe",
  cidade: "avenida com prédios e fumaça",
  mercado: "mercado com prateleiras",
  telhado: "telhado com caixa d'água e antena",
  floresta: "floresta com árvores",
  estrada: "estrada com montanhas",
  abrigo: "abrigo com prateleira de mantimentos e lâmpada",
  hospital: "quarto de hospital com maca",
  escola: "sala de aula com lousa",
  praia: "praia com mar e coqueiro",
  fazenda: "fazenda com celeiro vermelho, casa, moinho e cerca",
  celeiro: "dentro do celeiro: fardos de feno e lampião",
  milharal: "milharal balançando",
};

const ACTION_LABEL: Record<(typeof STICK_ACTIONS)[number], string> = {
  parado: "parado, respirando",
  andar: "andando pela cena",
  correr: "correndo (o cenário desliza)",
  fugir: "fugindo e olhando para trás",
  esconder: "agachado atrás de algo",
  espiar: "espiando por trás de algo",
  lutar: "golpeando com o taco",
  pular: "pulando",
  comer: "comendo",
  dormir: "dormindo deitado (Z Z Z)",
  acordar: "levantando da cama",
  assustado: "levando um susto, braços para cima",
  comemorar: "comemorando aos pulos",
  pensar: "pensando, mão no queixo",
  falar: "falando e gesticulando",
  procurar: "procurando, olhando em volta",
  barricar: "pregando tábuas",
  cair: "caindo no chão",
  dirigir: "dirigindo um carro",
  acenar: "acenando",
  sentar: "sentado num banquinho",
  chorar: "chorando, curvado",
  rir: "rindo muito",
  dancar: "dançando",
  frio: "tremendo de frio",
  andar_triste: "andando triste, cabisbaixo",
  bebado: "andando tonto/bêbado",
  mancar: "mancando, machucado",
  esgueirar: "andando na ponta dos pés, escondido",
  engatinhar: "engatinhando",
  marchar: "marchando",
  cavar: "cavando com a pá",
  rastelar: "passando o rastelo",
  varrer: "varrendo",
  cortar_lenha: "cortando lenha com o machado",
  plantar: "plantando uma muda",
  pescar: "pescando",
  remar: "remando",
  cozinhar: "mexendo a panela",
  beber: "bebendo",
  telefonar: "falando ao telefone",
  digitar: "digitando no notebook",
  escrever: "escrevendo na lousa",
  investigar: "agachado, examinando o chão",
  pendurar: "pendurando um quadro",
  carregar: "levantando uma caixa",
  empurrar: "empurrando algo muito pesado",
  escalar: "subindo uma escada de mão",
  arremessar: "arremessando algo",
  chutar: "dando um chute",
  arco_flecha: "atirando com arco e flecha",
  tocar_violino: "tocando violino",
  tocar_bateria: "tocando bateria",
  estrelinha: "dando uma estrelinha",
};

const PROP_LABEL: Record<(typeof STICK_PROPS)[number], string> = {
  taco: "taco de beisebol na mão",
  mochila: "mochila nas costas",
  lanterna: "lanterna com feixe de luz",
  comida: "lata de comida",
  carro: "carro (no cenário ou dirigindo)",
  radio: "rádio comunicador",
  tabuas: "tábuas para barricar",
  mapa: "mapa de papel",
  garrafa: "garrafa d'água",
  chave: "chave",
};

const THREAT_LABEL: Record<(typeof STICK_THREATS)[number], string> = {
  zumbi: "zumbi verde andando arrastado",
  vulto: "vulto escuro com olhos brilhando",
  fantasma: "fantasma de lençol flutuando",
  lobo: "lobo cinza",
  corvo: "corvos voando",
};

const LOOK_LABEL: Record<(typeof STICK_LOOKS)[number], string> = {
  homem: "homem de cabelo curto",
  mulher: "mulher de cabelo comprido",
  bone: "jovem de boné azul",
  chapeu: "pessoa com chapéu de palha",
  menina: "menina com maria-chiquinha e laço",
  idoso: "idoso de chapéu cinza e bigode",
};

/** Peças prontas, por tipo (os personagens incluem as ameaças, os looks e o Espantalho narrador). */
export const BUILTIN_CATALOG: Record<PieceKind, CatalogItem[]> = {
  cenario: STICK_SETTINGS.map((id) => ({ id, label: SETTING_LABEL[id], file: ["quarto", "casa", "mercado", "abrigo", "hospital", "escola"].includes(id) ? "settings/indoor.tsx" : ["fazenda", "celeiro", "milharal"].includes(id) ? "settings/farm.tsx" : "settings/outdoor.tsx" })),
  acao: STICK_ACTIONS.map((id) => ({ id, label: ACTION_LABEL[id], file: "actions.ts" })),
  objeto: STICK_PROPS.map((id) => ({ id, label: PROP_LABEL[id], file: "objects.tsx" })),
  personagem: [
    ...STICK_THREATS.map((id) => ({ id, label: THREAT_LABEL[id], file: id === "zumbi" ? "actions.ts" : "characters.tsx" })),
    ...STICK_LOOKS.map((id) => ({ id: `look:${id}`, label: LOOK_LABEL[id], file: "characters.tsx" })),
    { id: "espantalho", label: "o Espantalho narrador no milharal", file: "characters.tsx" },
  ],
};

/** Texto curto com tudo que já existe pronto (para prompts). */
export function builtinSummary(): string {
  const line = (k: PieceKind, title: string) => `${title}: ${BUILTIN_CATALOG[k].map((i) => `${i.id} (${i.label})`).join("; ")}`;
  return [line("cenario", "Cenários"), line("acao", "Ações"), line("objeto", "Objetos"), line("personagem", "Personagens")].join("\n");
}
