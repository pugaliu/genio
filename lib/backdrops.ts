// Cenários inteligentes das animações 2D (palitinho e noir), sem gastar Claude:
//  1. ENTENDER — que lugar a cena pede: o que o roteiro escolheu (place) ou, em roteiros que só deram o cenário simples,
//     as palavras da narração; o tempo (chuva, neve, neblina) também sai do texto.
//  2. VARIAR — cada lugar tem vários temas e sementes. O mesmo lugar da história repete igual (é a mesma casa), mas a
//     câmera muda de ângulo; vídeos seguintes pegam os temas usados há mais tempo (lembrados em settings).
//  3. GUARDAR — a escolha fica em data/jobs/<id>/backdrops.json: renderizar de novo não muda nada; trocar o lugar de uma
//     cena no editor refaz só ela. Vídeos antigos não têm esse arquivo e continuam como eram.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { Scene, StickScene } from "../remotion/types";
import { LOOKS, MODERN_THEMES, NATURE, PLACES, placeById, themesOf, URBAN, type Backdrop, type Place, type Weather } from "../remotion/stick/places/catalog";
import { getSetting, SETTING_KEYS, setSetting } from "./settings";

const RECENT_KEY = SETTING_KEYS.backdropsRecent; // ["floresta:pinhal", …] do mais novo para o mais antigo
const RECENT_MAX = 240;
/** Cenas seguidas no mesmo lugar antes de a câmera mudar de ângulo. */
export const VIEW_EVERY = 2;

type Choice = { key: string; backdrop: Backdrop };
export type BackdropsFile = { version: 1; scenes: Record<string, Choice> };

// ───────────────────────── entender ─────────────────────────

export const plain = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
const tokens = (s: string) => plain(s).split(/[^a-z0-9-]+/).filter((w) => w.length > 1);
/** Palavra igual, aceitando plural ("ruinas" ~ "ruina"). */
const same = (a: string, b: string) => a === b || a.replace(/s$/, "") === b.replace(/s$/, "");
const hits = (words: string[], text: string[]) => words.filter((w) => (w.includes(" ") ? text.join(" ").includes(w) : text.some((t) => same(t, w)))).length;

/**
 * O lugar da cena. Com `place` do roteiro, é ele. Sem ele, só troca por um lugar mais exato da MESMA família do cenário
 * simples (casa → cozinha) quando a narração fala dele: metáfora ("mar de gente") não leva a cena para a praia.
 */
export function placeFor(stick: Pick<StickScene, "setting" | "place" | "spot" | "label">, narration: string): Place {
  const asked = placeById(stick.place);
  if (asked) return asked;
  const simple = placeById(stick.setting) ?? PLACES[0];
  const spot = tokens(`${stick.spot ?? ""}`);
  const said = tokens(`${narration} ${stick.label ?? ""}`);
  let best = simple;
  let score = 0;
  for (const p of PLACES) {
    if (p.base !== stick.setting) continue;
    // a 1ª palavra é o nome do lugar; o cenário pedido ganha no empate
    const s = hits(p.words, spot) * 3 + hits(p.words, said) + hits(p.words.slice(0, 1), said) + (p.id === simple.id ? 0.5 : 0);
    if (s > score && (p.id === simple.id || s >= 2)) {
      best = p;
      score = s;
    }
  }
  return best;
}

const WEATHER_WORDS: [Weather, RegExp][] = [
  ["tempestade", /\b(tempestade|temporal|trovoada|trovao|relampagos?|raios|storm|thunder)\b/],
  ["neve", /\b(nevando|nevava|nevasca|nevou|blizzard|snowing)\b/],
  ["chuva", /\b(chuva|chovia|chovendo|choveu|garoa|rain|raining)\b/],
  ["neblina", /\b(neblina|nevoeiro|nevoa|cerracao|fog|mist)\b/],
  ["nublado", /\b(nublado|ceu cinza|overcast|cloudy)\b/],
];
/** O tempo: o do roteiro; senão, o que a narração diz. Não chove na lua nem debaixo d'água. */
export function weatherFor(stick: Pick<StickScene, "weather">, narration: string, place: Place): Weather | undefined {
  if (["lua", "outro_planeta", "fundo_do_mar", "nuvens", "caverna"].includes(place.id)) return undefined;
  const w = stick.weather ?? WEATHER_WORDS.find(([, re]) => re.test(plain(narration)))?.[0];
  if (w === "limpo") return undefined;
  // neve só onde faz frio ou se o roteiro pediu
  if (w === "neve" && !stick.weather && ["praia", "ilha", "deserto", "savana", "egito", "selva"].includes(place.id)) return undefined;
  return w;
}

// ───────────────────────── variar ─────────────────────────

const themeWords = (t: string) => NATURE[t]?.words ?? URBAN[t]?.words ?? LOOKS[t]?.words ?? [];
const hash = (s: string) => crypto.createHash("sha1").update(s).digest("hex");
const GLOOMY = new Set(["sombrio", "assombrada", "mata_seca", "apocalipse"]);

/** Nevando num lugar de mato: usa os temas de inverno (árvores e pedras com neve) em vez de folhas verdes. */
const inWeather = (p: Place, w: Weather | undefined): Place => (w === "neve" && ["floresta", "floresta_sombria", "campo", "montanha", "lago"].includes(p.id) ? placeById("neve")! : p);

/** O tema (variação): o que a história pede pelas palavras; no empate, o usado há mais tempo; depois, sorteio. */
export function pickTheme(place: Place, text: string, mood: StickScene["mood"], recent: string[], seed: string, avoid: string[] = [], old = false): string {
  const all = themesOf(place);
  const said = tokens(text);
  const dark = mood === "panico" || mood === "tenso";
  const scored = all.map((t) => {
    const at = recent.indexOf(`${place.id}:${t}`);
    const named = hits(themeWords(t), said);
    let s = named * 100;
    s += at < 0 ? 40 : Math.min(38, at); // nunca usado > usado há muito tempo > usado agora
    if (avoid.includes(t)) s -= 45; // já é outro lugar DESTE vídeo
    // tema sombrio só entra quando o clima pede; lugar que só tem temas assim não muda nada
    if (GLOOMY.has(t) && !named) s += dark ? 12 : -60;
    if (old && MODERN_THEMES.has(t)) s -= 500; // história de época
    return { t, s, k: hash(`${seed}|${place.id}|${t}`) };
  });
  scored.sort((a, b) => b.s - a.s || a.k.localeCompare(b.k));
  return scored[0].t;
}

const readRecent = (): string[] => {
  try {
    const v = JSON.parse(getSetting(RECENT_KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
};

/** O que importa da cena (roteiro ou prévia). */
type SceneLike = Pick<Scene, "id" | "narration" | "visual"> & Partial<Pick<Scene, "chapterIndex" | "chapterTitle">>;
type StickLike = SceneLike & { visual: { stick: StickScene } };
const isStick = (s: SceneLike): s is StickLike => s.visual.type === "stick" && !!s.visual.stick;
const fileOf = (dir: string) => path.join(dir, "backdrops.json");
/** O que, mudando, faz a cena ganhar outro cenário. */
const keyOf = (s: StickLike) => {
  const st = s.visual.stick;
  return [st.setting, st.place ?? "", st.spot ?? "", st.weather ?? "", st.narrator ? "n" : ""].join("|");
};

/** Em que cenas a história está antes de 1975: vale o ano do letreiro (label); até aparecer um, o 1º ano que a narração diz. */
export function eras(scenes: SceneLike[]): Map<string, boolean> {
  const yearIn = (t: string) => Number(t.match(/\b(1[0-9]\d{2}|20\d{2})\b/)?.[1] ?? 0);
  const out = new Map<string, boolean>();
  let now = 0;
  let labelled = false;
  for (const s of scenes) {
    const tag = yearIn(s.visual.stick?.label ?? "");
    if (tag) [now, labelled] = [tag, true];
    else if (!labelled && !now) now = yearIn(s.narration);
    out.set(s.id, now > 0 && now < 1975);
  }
  return out;
}

/** Planeja o vídeo inteiro (função pura: `recent` entra, `used` sai). `keep` = escolhas já feitas que continuam valendo. */
export function planBackdrops(scenes: SceneLike[], seed: string, recent: string[], keep: Record<string, Choice> = {}): { scenes: Record<string, Choice>; used: string[] } {
  const out: Record<string, Choice> = {};
  const spots = new Map<string, { theme: string; seed: string; seen: number }>(); // lugares desta história
  const used: string[] = [];
  const text = new Map<string, string>(); // tudo que a história diz enquanto está em cada lugar
  const spotOf = (s: StickLike) => {
    const st = s.visual.stick;
    const said = st.narrator ? placeById("milharal")! : placeFor(st, s.narration);
    const place = inWeather(said, weatherFor(st, s.narration, said));
    return { place, spot: `${place.id}|${st.narrator ? "narrador" : plain(st.spot ?? "").trim()}` };
  };
  for (const s of scenes) {
    if (!isStick(s)) continue;
    const { spot } = spotOf(s);
    text.set(spot, `${text.get(spot) ?? ""} ${s.visual.stick.spot ?? ""} ${s.narration}`);
  }
  // o que já estava decidido vale também para as outras cenas do mesmo lugar
  for (const s of scenes) {
    const k = keep[s.id];
    if (!isStick(s) || !k || k.key !== keyOf(s)) continue;
    const { place, spot } = spotOf(s);
    if (k.backdrop.place === place.id && !spots.has(spot)) spots.set(spot, { theme: k.backdrop.theme, seed: k.backdrop.seed, seen: 0 });
  }
  const era = eras(scenes);
  let prev = "";
  for (const s of scenes) {
    if (!isStick(s)) continue;
    const { place, spot } = spotOf(s);
    let at = spots.get(spot);
    if (!at) {
      const others = [...spots.entries()].filter(([k]) => k.startsWith(`${place.id}|`)).map(([, v]) => v.theme);
      const theme = pickTheme(place, text.get(spot) ?? "", s.visual.stick.mood, [...used, ...recent], seed, others, era.get(s.id));
      at = { theme, seed: hash(`${seed}|${spot}`).slice(0, 10), seen: 0 };
      spots.set(spot, at);
      used.unshift(`${place.id}:${theme}`);
    }
    // ângulo: muda a cada 2 cenas seguidas e sempre que a história volta ao lugar
    if (spot !== prev) {
      if (prev && at.seen) at.seen += VIEW_EVERY - ((at.seen % VIEW_EVERY) || VIEW_EVERY);
    }
    prev = spot;
    const kept = keep[s.id];
    const view = Math.floor(at.seen / VIEW_EVERY);
    at.seen++;
    const weather = weatherFor(s.visual.stick, s.narration, place);
    out[s.id] = kept && kept.key === keyOf(s) && kept.backdrop.place === place.id ? kept : { key: keyOf(s), backdrop: { place: place.id, theme: at.theme, seed: at.seed, view, ...(weather ? { weather } : {}), ...(era.get(s.id) ? { old: true } : {}) } };
  }
  return { scenes: out, used };
}

/** Etapa Imagens: decide os cenários do vídeo e lembra os temas para os próximos variarem. Devolve o resumo para o log. */
export function chooseBackdrops(dir: string, scenes: Scene[], seed: string): { places: number; summary: string } {
  if (!scenes.some(isStick)) return { places: 0, summary: "" };
  const before = readBackdrops(dir);
  const recent = readRecent();
  const plan = planBackdrops(scenes, seed, recent, before?.scenes);
  fs.writeFileSync(fileOf(dir), JSON.stringify({ version: 1, scenes: plan.scenes } satisfies BackdropsFile, null, 1), "utf8");
  if (plan.used.length) setSetting(RECENT_KEY, JSON.stringify([...new Set([...plan.used, ...recent])].slice(0, RECENT_MAX)));
  const names = [...new Set(Object.values(plan.scenes).map((c) => `${placeById(c.backdrop.place)?.label} (${c.backdrop.theme.replaceAll("_", " ")})`))];
  return { places: names.length, summary: names.join(", ") };
}

export function readBackdrops(dir: string): BackdropsFile | null {
  try {
    const f = JSON.parse(fs.readFileSync(fileOf(dir), "utf8")) as BackdropsFile;
    return f.version === 1 && f.scenes ? f : null;
  } catch {
    return null;
  }
}

/** Short recortado: as cenas levam os cenários do vídeo longo (com os ids novos). */
export function copyBackdrops(from: string, to: string, ids: Map<string, string>) {
  const src = readBackdrops(from);
  if (!src) return;
  const scenes = Object.fromEntries(Object.entries(src.scenes).flatMap(([id, c]) => (ids.has(id) ? [[ids.get(id)!, c]] : [])));
  fs.writeFileSync(fileOf(to), JSON.stringify({ version: 1, scenes } satisfies BackdropsFile, null, 1), "utf8");
}

/** Render: as escolhas do vídeo; cena editada depois ganha a dela agora. Vídeo antigo (sem o arquivo) = null. */
export function backdropsForRender(dir: string, scenes: Scene[], seed: string): Record<string, Backdrop> | null {
  const file = readBackdrops(dir);
  if (!file) return null;
  const stale = scenes.some((s) => isStick(s) && file.scenes[s.id]?.key !== keyOf(s));
  if (stale) chooseBackdrops(dir, scenes, seed);
  const now = stale ? (readBackdrops(dir) ?? file) : file;
  return Object.fromEntries(Object.entries(now.scenes).map(([id, c]) => [id, c.backdrop]));
}

/** "Outro cenário" no editor: mesmo lugar, outra variação, só nesta cena. */
export function rerollBackdrop(dir: string, scene: Scene): Backdrop | null {
  const file = readBackdrops(dir);
  const c = file?.scenes[scene.id];
  if (!file || !c || !isStick(scene)) return null;
  const place = placeById(c.backdrop.place);
  if (!place) return null;
  const recent = readRecent();
  const seed = hash(`${c.backdrop.seed}|${Date.now()}`).slice(0, 10);
  const theme = pickTheme(place, "", scene.visual.stick.mood, [`${place.id}:${c.backdrop.theme}`, ...recent], seed);
  c.backdrop = { ...c.backdrop, theme, seed, view: 0 };
  fs.writeFileSync(fileOf(dir), JSON.stringify(file, null, 1), "utf8");
  return c.backdrop;
}

// ───────────────────────── roteiro e editor ─────────────────────────

/** `value` = lugar do catálogo: devolve o cenário simples equivalente + o lugar exato (null = não existe). */
export function placePatch(value: string): Pick<StickScene, "setting" | "place"> | null {
  const p = placeById(value);
  return p ? { setting: p.base, place: p.id } : null;
}

/** Lista curta dos lugares para o prompt do roteiro. */
export const placeLines = (): string[] => {
  const groups = [...new Set(PLACES.map((p) => p.group))];
  return groups.map((g) => `  ${g}: ${PLACES.filter((p) => p.group === g).map((p) => p.id).join(", ")}.`);
};
