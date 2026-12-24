// Desenhos prontos do palitinho: mais de 8 mil, dos pacotes npm @iconify-json/tabler (MIT) e @iconify-json/game-icons (CC BY 3.0).
// O roteiro pede em palavras ("tractor"); aqui o Gênio acha o desenho pelo nome, sem Claude e sem internet.
// Cada job guarda os que usou (stick-drawings.json) e o crédito dos Game-icons vai para a descrição do vídeo.
import fs from "node:fs";
import path from "node:path";
import { ROOT_DIR } from "./paths";
import type { Scene, StickDrawing, StickItem } from "../remotion/types";

type Entry = { id: string; set: "tabler" | "game-icons"; tokens: string[]; body: string; box: number; line: boolean };
type IconSet = { icons: Record<string, { body: string }>; width?: number; height?: number };

let index: Entry[] | null = null;

const singular = (w: string) => (w.length > 3 && w.endsWith("ies") ? `${w.slice(0, -3)}y` : w.length > 3 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w);
const words = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w && !["a", "an", "the", "of", "with", "de", "da", "do"].includes(w))
    .map(singular);

// desenhos de programa (marcas, letras, botões) não servem para história
const UI = /^(brand|letter|number|square|circle|hexagon|arrow|arrows|layout|align|border|box-|chart|file|folder|math|brackets|code|device-|user|table-|row|column|caret|chevron|badge|input|zodiac|hours|time-duration|blur|wave-|test-|x$|abc|api|css|html|sql)/;

function load(): Entry[] {
  if (index) return index;
  const read = (set: Entry["set"]): Entry[] => {
    const file = path.join(ROOT_DIR, "node_modules", "@iconify-json", set, "icons.json");
    if (!fs.existsSync(file)) return [];
    const j = JSON.parse(fs.readFileSync(file, "utf8")) as IconSet;
    const box = j.width ?? j.height ?? (set === "tabler" ? 24 : 512);
    return Object.entries(j.icons)
      .filter(([n]) => set === "game-icons" || (!UI.test(n) && !/-off(-|$)/.test(n)))
      .map(([n, v]) => ({ id: `${set}:${n}`, set, tokens: words(n.replace(/-filled$/, "")), body: v.body, box, line: /stroke="currentColor"/.test(v.body) }));
  };
  index = [...read("game-icons"), ...read("tabler")];
  return index;
}
export const drawingCount = () => load().length;

// palavras em português (busca na tela da biblioteca e deslizes do roteiro)
const PT: Record<string, string> = {
  trator: "tractor", lampiao: "lantern", lanterna: "flashlight", celeiro: "barn", vaca: "cow", boi: "bull", cavalo: "horse", porco: "pig", galinha: "chicken", ovelha: "sheep",
  cachorro: "dog", cao: "dog", gato: "cat", lobo: "wolf", corvo: "raven", coruja: "owl", cobra: "snake", rato: "rat", aranha: "spider", urso: "bear", peixe: "fish", passaro: "bird",
  arvore: "tree", casa: "house", poco: "well", moinho: "windmill", cerca: "fence", ponte: "bridge", castelo: "castle", igreja: "church", barco: "boat", navio: "ship", carro: "car",
  caminhao: "truck", trem: "train", aviao: "airplane", bicicleta: "bike", chave: "key", porta: "door", janela: "window", cama: "bed", cadeira: "chair", mesa: "table", livro: "book",
  carta: "letter", mapa: "map", relogio: "clock", sino: "bell", vela: "candle", fogo: "fire", fogueira: "campfire", lua: "moon", sol: "sun", estrela: "star", nuvem: "cloud", raio: "lightning",
  faca: "knife", espada: "sword", machado: "axe", martelo: "hammer", pa: "shovel", corda: "rope", escada: "ladder", balde: "bucket", garrafa: "bottle", pao: "bread", maca: "apple",
  milho: "corn", pepino: "cucumber", agua: "water", dinheiro: "money", moeda: "coin", tesouro: "treasure", bau: "chest", coroa: "crown", caveira: "skull", fantasma: "ghost", tumulo: "tombstone",
  telefone: "phone", radio: "radio", camera: "camera", guitarra: "guitar", violao: "guitar", presente: "gift", bandeira: "flag", guarda: "umbrella", chuva: "umbrella", bomba: "bomb",
};
// sinônimos em inglês que os pacotes chamam por outro nome
const SAME: Record<string, string> = {
  boat: "fishing-boat", television: "tv", rope: "rope-coil", crow: "raven", rooster: "chicken", hen: "chicken", ox: "bull", torch: "flashlight", grave: "tombstone", gravestone: "tombstone", coffin: "coffin", rifle: "rifle", gun: "revolver", cash: "money",
  mug: "beer-stein", cup: "coffee-mug", smartphone: "smartphone", cellphone: "smartphone", bicycle: "bike", plane: "airplane", scarecrow: "scarecrow", letter: "envelope", mail: "envelope", photo: "photo-camera",
};

/** Os desenhos que melhor batem com o nome pedido, do melhor para o pior. */
export function searchDrawings(query: string, limit = 24): { id: string; score: number; entry: Entry }[] {
  const base = words(query).slice(0, 4);
  if (!base.length) return [];
  const variants = [base, base.map((w) => PT[w] ?? w), base.map((w) => PT[w] ?? w).flatMap((w) => words(SAME[w] ?? w))];
  const best = new Map<string, { id: string; score: number; entry: Entry }>();
  variants.forEach((q, vi) => {
    if (vi && q.join() === variants[vi - 1].join()) return;
    const head = q[q.length - 1];
    for (const e of load()) {
      const hit = q.filter((w) => e.tokens.includes(w)).length;
      if (!hit) continue;
      const extra = e.tokens.length - hit;
      let score: number;
      if (hit === q.length) score = 100 - extra * 14 - (extra && !e.tokens.slice(-1).includes(head) ? 10 : 0);
      else if (e.tokens.includes(head)) score = 62 - extra * 14 - (q.length - hit) * 4;
      else continue;
      if (e.set === "game-icons") score += 6; // silhuetas cheias: ganham cor e combinam com o traço grosso
      else if (e.line) score -= 3;
      score -= vi * 2;
      const old = best.get(e.id);
      if (!old || old.score < score) best.set(e.id, { id: e.id, score, entry: e });
    }
  });
  return [...best.values()].sort((a, b) => b.score - a.score || a.id.length - b.id.length || a.id.localeCompare(b.id)).slice(0, limit);
}

/** O melhor desenho para o nome, ou null se nada combina de verdade. */
export function findDrawing(name: string): Entry | null {
  const r = searchDrawings(name, 1)[0];
  return r && r.score >= 44 ? r.entry : null;
}

// ───────────────────────── desenhos do job ─────────────────────────

export type JobDrawing = { id: string; body: string; box: number; line: boolean };
type JobDrawingsFile = Record<string, JobDrawing | null>; // nome pedido → desenho (null = não existe)
const file = (dir: string) => path.join(dir, "stick-drawings.json");
const keyOf = (name: string) => words(name).join(" ");

export function readJobDrawings(dir: string): JobDrawingsFile {
  try {
    return JSON.parse(fs.readFileSync(file(dir), "utf8")) as JobDrawingsFile;
  } catch {
    return {};
  }
}

/** Acha os desenhos que o roteiro pediu (só os que ainda faltam) e guarda a cópia do job. */
export function resolveJobDrawings(dir: string, scenes: Scene[]): { found: string[]; missing: string[]; gameIcons: { ids: string[]; scenes: string[] } } {
  const map = readJobDrawings(dir);
  const found = new Set<string>();
  const missing = new Set<string>();
  const game = { ids: new Set<string>(), scenes: new Set<string>() };
  for (const s of scenes) {
    for (const it of s.visual.stick?.items ?? []) {
      const k = keyOf(it.name);
      if (!(k in map)) {
        const e = findDrawing(it.name);
        map[k] = e ? { id: e.id, body: e.body, box: e.box, line: e.line } : null;
      }
      const d = map[k];
      if (!d) missing.add(it.name);
      else {
        found.add(it.name);
        if (d.id.startsWith("game-icons:")) {
          game.ids.add(d.id);
          game.scenes.add(s.id);
        }
      }
    }
  }
  if (Object.keys(map).length) fs.writeFileSync(file(dir), JSON.stringify(map));
  return { found: [...found], missing: [...missing], gameIcons: { ids: [...game.ids], scenes: [...game.scenes] } };
}

/** Os desenhos de uma cena, prontos para o Remotion. */
export function drawingsFor(items: StickItem[] | undefined, map: JobDrawingsFile): StickDrawing[] {
  return (items ?? []).flatMap((it) => {
    const d = map[keyOf(it.name)];
    return d ? [{ ...it, ...d }] : [];
  });
}

/** Crédito que a licença CC BY 3.0 dos Game-icons pede (entra em credits.json → descrição do vídeo). */
export const GAME_ICONS_CREDIT = {
  file: "",
  title: "Ícones / Icons",
  author: "Lorc, Delapouite & contributors (game-icons.net)",
  license: "CC BY 3.0",
  licenseUrl: "https://creativecommons.org/licenses/by/3.0/",
  sourceUrl: "https://game-icons.net",
  provider: "game-icons",
};
