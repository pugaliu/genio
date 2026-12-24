// "Na palavra exata": acha em que segundo cada coisa da tela é DITA, pelos tempos reais da voz (subtitles.json).
// Vale para os desenhos do palitinho/3D (o roteiro marca a palavra), itens de lista e números (achados sozinhos).
import type { Caption, CaptionWord, RenderScene, SceneVisual } from "../remotion/types";
import { speechText } from "./speechText";

export const normWord = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[^\p{L}\p{N}]/gu, "");

const STOP = new Set("a o e as os um uma uns umas de do da dos das em no na nos nas para pra por pelo pela com sem que se ao aos the of and to in on for with el la los las y del con".split(" "));

/** Palavras faladas entre dois instantes. */
export const wordsIn = (captions: Caption[], from: number, to: number): CaptionWord[] => captions.flatMap((c) => c.words ?? []).filter((w) => w.s >= from - 0.05 && w.s <= to + 0.2);

/** Uma palavra (ou a 1ª palavra forte de uma expressão) dentro do trecho: igual, ou com o mesmo começo ("chaves" ~ "chave"). */
export function findWord(words: CaptionWord[], target: string, after = -1): CaptionWord | null {
  const parts = target.split(/\s+/).map(normWord).filter(Boolean);
  const strong = parts.filter((p) => !STOP.has(p));
  for (const t of strong.length ? strong : parts) {
    const pool = words.filter((w) => w.s > after);
    const stem = t.slice(0, Math.max(4, t.length - 2));
    const hit = pool.find((w) => normWord(w.t) === t) ?? (t.length >= 4 ? pool.find((w) => normWord(w.t).startsWith(stem)) : undefined);
    if (hit) return hit;
  }
  return null;
}

/** Quando cada item da lista é dito (s desde o início da cena). null = a narração não segue a lista. */
export function itemTimes(items: string[], words: CaptionWord[], start: number): number[] | null {
  if (!items.length || !words.length) return null;
  let last = -1;
  const found = items.map((it) => {
    const w = findWord(words, it, last);
    if (w) last = w.s;
    return w ? w.s - start : null;
  });
  if (found.filter((x) => x !== null).length < Math.ceil(items.length * 0.6)) return null;
  // item sem palavra: entre os vizinhos
  return found.map((x, i) => {
    if (x !== null) return x;
    const before = found.slice(0, i).filter((v): v is number => v !== null).pop() ?? 0;
    const next = found.slice(i + 1).find((v): v is number => v !== null) ?? before + 1.2;
    return (before + next) / 2;
  });
}

/** Quando o número em destaque é dito ("97%" → "noventa e sete por cento"). */
export function statTime(value: string, words: CaptionWord[], start: number, language: string): number | null {
  const digits = value.replace(/[^\d]/g, "");
  if (!digits) return null;
  const direct = words.find((w) => w.t.replace(/[^\d]/g, "") === digits);
  if (direct) return direct.s - start;
  const first = speechText(value, language).split(/\s+/)[0];
  const spoken = first ? findWord(words, first) : null;
  return spoken ? spoken.s - start : null;
}

/** Tempos da cena para o Remotion (segundos desde que a cena aparece). */
export function sceneCues(visual: SceneVisual, words: CaptionWord[], start: number, language: string): RenderScene["on"] {
  const items = itemTimes(visual.type === "list" ? (visual.items ?? []) : visual.type === "compare" ? (visual.compare ?? []).map((c) => c.name) : visual.type === "section" ? (visual.layers ?? []).map((l) => l.name) : [], words, start);
  const hit = visual.punchWord ? findWord(words, visual.punchWord) : null;
  const stat = visual.type === "stat" ? statTime(visual.statValue ?? "", words, start, language) : null;
  const r = (x: number) => Math.round(x * 1000) / 1000;
  if (!items && stat === null && !hit) return undefined;
  return { ...(items ? { items: items.map(r) } : {}), ...(stat !== null ? { stat: r(stat) } : {}), ...(hit ? { punch: r(Math.max(0, hit.s - start)) } : {}) };
}
