// Estilos de legenda queimada (Fase 29). Puro TypeScript, sem Node, sem Remotion e sem zod: usado pelo
// Remotion (render), pelo worker (reagrupar legendas) e pela tela dos Moldes (prévia ao vivo).
import type { Caption, CaptionWord } from "../types";

// ───────────────────────── opções ─────────────────────────

export const CAPTION_FONTS = [
  { id: "baloo", label: "Baloo (arredondada, grossa)", css: '"Baloo 2", "Segoe UI Black", Impact, sans-serif', weight: 800 },
  { id: "impact", label: "Impact (condensada)", css: 'Impact, "Arial Black", sans-serif', weight: 400 },
  { id: "sans-black", label: "Segoe UI Black", css: '"Segoe UI Black", "Arial Black", sans-serif', weight: 900 },
  { id: "sans", label: "Segoe UI (limpa)", css: '"Segoe UI", "Helvetica Neue", Arial, sans-serif', weight: 600 },
  { id: "arial", label: "Arial", css: "Arial, Helvetica, sans-serif", weight: 700 },
  { id: "serif", label: "Georgia (serifada)", css: 'Georgia, "Times New Roman", serif', weight: 400 },
  { id: "mono", label: "Consolas (máquina de escrever)", css: '"Cascadia Mono", Consolas, "Courier New", monospace', weight: 600 },
  { id: "comic", label: "Comic (gibi)", css: '"Comic Sans MS", "Segoe Print", cursive', weight: 700 },
] as const;
export type CaptionFontId = (typeof CAPTION_FONTS)[number]["id"];

export const CAPTION_POSITIONS = [
  { id: "baixo", label: "Embaixo", y: 0.86 },
  { id: "meio", label: "No meio", y: 0.55 },
  { id: "cima", label: "Em cima", y: 0.14 },
] as const;
export type CaptionPosition = (typeof CAPTION_POSITIONS)[number]["id"];

export const CAPTION_ANIMATIONS = [
  { id: "nenhuma", label: "Nenhuma" },
  { id: "fade", label: "Aparecer suave" },
  { id: "pop", label: "Pop (cresce)" },
  { id: "subir", label: "Subir" },
  { id: "palavra", label: "Palavra por palavra" },
  { id: "maquina", label: "Máquina de escrever" },
] as const;
export type CaptionAnimation = (typeof CAPTION_ANIMATIONS)[number]["id"];

export const CAPTION_HIGHLIGHTS = [
  { id: "nenhum", label: "Nenhum" },
  { id: "karaoke", label: "Karaokê (pinta o que já foi dito)" },
  { id: "palavra", label: "Palavra da vez" },
  { id: "caixa", label: "Caixa na palavra da vez" },
  { id: "chave", label: "Palavras-chave" },
] as const;
export type CaptionHighlight = (typeof CAPTION_HIGHLIGHTS)[number]["id"];

export const CAPTION_BACKGROUNDS = [
  { id: "nenhum", label: "Sem fundo" },
  { id: "caixa", label: "Caixa atrás do texto" },
  { id: "faixa", label: "Faixa de lado a lado" },
] as const;
export type CaptionBackground = (typeof CAPTION_BACKGROUNDS)[number]["id"];

/** Visual de uma legenda. Tamanhos em px para 1080 de altura (16:9); nos Shorts tudo cresce. */
export type CaptionStyle = {
  /** "estilo" = a legenda própria do estilo visual (comportamento antigo); senão o id do preset de onde veio. */
  preset: string;
  font: CaptionFontId;
  size: number; // 28–140
  uppercase: boolean;
  textColor: string; // #rrggbb
  highlightColor: string; // #rrggbb (karaokê, palavra da vez, palavras-chave, caixa na palavra)
  outlineColor: string; // #rrggbb
  outlineWidth: number; // 0–16 px
  shadow: boolean;
  background: CaptionBackground;
  backgroundColor: string; // #rrggbb
  backgroundOpacity: number; // 0–1
  position: CaptionPosition;
  wordsPerLine: number; // 1–12 palavras por legenda
  animation: CaptionAnimation;
  highlight: CaptionHighlight;
  italic: boolean;
  glow: boolean; // brilho neon na cor de destaque
};

export const DEFAULT_CAPTION_STYLE: CaptionStyle = {
  preset: "estilo",
  font: "sans",
  size: 54,
  uppercase: false,
  textColor: "#ffffff",
  highlightColor: "#ffd400",
  outlineColor: "#000000",
  outlineWidth: 0,
  shadow: true,
  background: "caixa",
  backgroundColor: "#000000",
  backgroundOpacity: 0.6,
  position: "baixo",
  wordsPerLine: 7,
  animation: "fade",
  highlight: "nenhum",
  italic: false,
  glow: false,
};

export type CaptionPreset = { id: string; label: string; hint: string; style: Partial<CaptionStyle> };

/** Galeria de estilos prontos (o primeiro, "estilo", usa a legenda do próprio estilo visual). */
export const CAPTION_PRESETS: CaptionPreset[] = [
  { id: "estilo", label: "Do estilo visual", hint: "A legenda que já vem com o estilo visual do molde (fita, pílula, terminal…).", style: {} },
  {
    id: "karaoke",
    label: "Karaokê",
    hint: "As palavras vão sendo pintadas no ritmo da fala.",
    style: { font: "sans-black", size: 64, outlineWidth: 6, background: "nenhum", highlight: "karaoke", animation: "fade", wordsPerLine: 6, highlightColor: "#3ee26b" },
  },
  {
    id: "palavra-destacada",
    label: "Palavra destacada",
    hint: "A palavra que está sendo dita fica amarela e um pouco maior.",
    style: { font: "baloo", size: 70, outlineWidth: 8, background: "nenhum", highlight: "palavra", animation: "pop", wordsPerLine: 5, uppercase: true },
  },
  {
    id: "caixa",
    label: "Caixa com fundo",
    hint: "Texto branco numa caixa escura arredondada. Lê bem em qualquer imagem.",
    style: { font: "sans", size: 52, outlineWidth: 0, background: "caixa", backgroundOpacity: 0.72, highlight: "nenhum", animation: "fade", wordsPerLine: 8 },
  },
  {
    id: "contorno-shorts",
    label: "Contorno estilo Shorts",
    hint: "Maiúsculas grossas com contorno preto, no meio da tela, entrando com pop.",
    style: { font: "baloo", size: 84, uppercase: true, outlineWidth: 12, background: "nenhum", position: "meio", highlight: "palavra", animation: "pop", wordsPerLine: 3 },
  },
  {
    id: "minimalista",
    label: "Minimalista",
    hint: "Pequena, limpa, só uma sombra leve. Não rouba a cena.",
    style: { font: "sans", size: 42, outlineWidth: 0, shadow: true, background: "nenhum", highlight: "nenhum", animation: "fade", wordsPerLine: 9 },
  },
  {
    id: "cinema",
    label: "Cinema",
    hint: "Serifada em itálico, amarelo-claro, sobre uma faixa escura como nos filmes.",
    style: { font: "serif", size: 50, italic: true, textColor: "#fff3b0", outlineWidth: 0, background: "faixa", backgroundOpacity: 0.55, highlight: "nenhum", animation: "fade", wordsPerLine: 9 },
  },
  {
    id: "maquina",
    label: "Máquina de escrever",
    hint: "Letra de máquina aparecendo letra por letra, numa tarja de papel.",
    style: { font: "mono", size: 46, textColor: "#1d1b16", backgroundColor: "#f4ecd8", backgroundOpacity: 0.95, background: "caixa", outlineWidth: 0, shadow: false, animation: "maquina", highlight: "nenhum", wordsPerLine: 7 },
  },
  {
    id: "enfase",
    label: "Ênfase em palavras-chave",
    hint: "Números e palavras importantes saltam em cor e tamanho maior.",
    style: { font: "sans-black", size: 60, outlineWidth: 6, background: "nenhum", highlight: "chave", highlightColor: "#ff5a36", animation: "subir", wordsPerLine: 6, uppercase: true },
  },
  {
    id: "caixa-palavra",
    label: "Caixa na palavra",
    hint: "Uma caixa colorida pula de palavra em palavra junto com a fala.",
    style: { font: "sans-black", size: 66, uppercase: true, outlineWidth: 0, shadow: true, background: "nenhum", highlight: "caixa", highlightColor: "#7c3aed", position: "meio", animation: "pop", wordsPerLine: 4 },
  },
  {
    id: "uma-palavra",
    label: "Uma palavra por vez",
    hint: "Uma palavra gigante de cada vez, no centro. Muito usada em Shorts.",
    style: { font: "impact", size: 120, uppercase: true, outlineWidth: 10, background: "nenhum", position: "meio", highlight: "nenhum", animation: "pop", wordsPerLine: 1 },
  },
  {
    id: "neon",
    label: "Neon",
    hint: "Texto com brilho colorido, bom para fundos escuros e temas de tecnologia.",
    style: { font: "sans-black", size: 60, textColor: "#e9fbff", highlightColor: "#22d3ee", outlineWidth: 0, glow: true, shadow: false, background: "nenhum", highlight: "palavra", animation: "fade", wordsPerLine: 6 },
  },
  {
    id: "gibi",
    label: "Gibi",
    hint: "Letra de história em quadrinhos num balão branco com borda.",
    style: { font: "comic", size: 52, textColor: "#111111", backgroundColor: "#ffffff", backgroundOpacity: 1, background: "caixa", outlineWidth: 0, shadow: true, highlight: "palavra", highlightColor: "#e11d48", animation: "pop", wordsPerLine: 7 },
  },
];

export function presetStyle(id: string): CaptionStyle {
  const p = CAPTION_PRESETS.find((x) => x.id === id);
  return { ...DEFAULT_CAPTION_STYLE, ...(p?.style ?? {}), preset: p ? p.id : "estilo" };
}

export const positionY = (p: CaptionPosition) => CAPTION_POSITIONS.find((x) => x.id === p)?.y ?? 0.86;
export const fontOf = (id: CaptionFontId) => CAPTION_FONTS.find((f) => f.id === id) ?? CAPTION_FONTS[3];

// ───────────────────────── palavras e reagrupamento ─────────────────────────

/** Palavras com tempo de uma legenda (as gravadas pela etapa Voz ou, em jobs antigos, estimadas pelo tamanho). */
export function captionWords(c: Caption): CaptionWord[] {
  if (c.words?.length) return c.words;
  const tokens = c.text.split(/\s+/).filter(Boolean);
  const total = tokens.reduce((a, t) => a + t.length + 1, 0) || 1;
  const span = Math.max(0.05, c.end - c.start);
  let t = c.start;
  return tokens.map((tok) => {
    const d = ((tok.length + 1) / total) * span;
    const w = { t: tok, s: t, e: t + d };
    t += d;
    return w;
  });
}

const SENTENCE_END = /[.!?;:…]["”»)]?$/;

/**
 * Refaz os blocos de legenda com N palavras por bloco, usando o tempo de cada palavra. Quebra também no fim de
 * frase e em pausas (troca de cena). Sem buracos curtos entre blocos (evita piscar).
 */
export function regroupCaptions(captions: Caption[], wordsPerLine: number): Caption[] {
  const max = Math.max(1, Math.min(12, Math.round(wordsPerLine)));
  const maxChars = max === 1 ? 999 : Math.max(14, max * 8);
  const words = captions.flatMap(captionWords);
  const out: Caption[] = [];
  let cur: CaptionWord[] = [];
  const flush = () => {
    if (!cur.length) return;
    out.push({ start: cur[0].s, end: cur[cur.length - 1].e, text: cur.map((w) => w.t).join(" "), words: cur });
    cur = [];
  };
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const prev = cur[cur.length - 1];
    if (prev && w.s - prev.e > 0.35) flush();
    const len = cur.reduce((a, x) => a + x.t.length + 1, 0) + w.t.length;
    if (cur.length >= max || (cur.length && len > maxChars)) flush();
    cur.push(w);
    if (max > 1 && SENTENCE_END.test(w.t) && cur.length >= 2) flush();
  }
  flush();
  for (let i = 0; i < out.length - 1; i++) {
    if (out[i + 1].start - out[i].end < 0.6) out[i].end = out[i + 1].start;
  }
  return out;
}

const STOP = new Set(
  "para pelo pela pelos pelas como quando onde porque porquê então também muito muita muitos muitas mais menos sobre entre depois antes ainda sempre nunca isso isto aquilo esse essa esses essas este esta estes estas aquele aquela tinha tinham estava estavam seria seriam foram sendo havia there their about which would could should these those where while after before because other being every".split(
    " ",
  ),
);

/** Índices das palavras-chave de um bloco: números e as 1–2 palavras mais longas (sem palavras vazias). */
export function keywordIndexes(words: string[]): Set<number> {
  const clean = (w: string) => w.toLowerCase().normalize("NFD").replace(/[^\p{L}\p{N}]/gu, "");
  const picked = new Set<number>();
  words.forEach((w, i) => {
    if (/\d/.test(w)) picked.add(i);
  });
  const want = words.length >= 6 ? 2 : 1;
  const ranked = words
    .map((w, i) => ({ i, w: clean(w) }))
    .filter((x) => x.w.length >= 5 && !STOP.has(x.w) && !picked.has(x.i))
    .sort((a, b) => b.w.length - a.w.length || a.i - b.i);
  for (const r of ranked.slice(0, Math.max(0, want - picked.size))) picked.add(r.i);
  return picked;
}

/** Converte #rrggbb + opacidade em rgba(). */
export function rgba(hex: string, alpha: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return `rgba(0,0,0,${alpha})`;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

/** Legenda que está na tela no tempo t (busca binária). */
export function captionAtTime(captions: Caption[], t: number): Caption | null {
  let lo = 0;
  let hi = captions.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const c = captions[mid];
    if (t < c.start) hi = mid - 1;
    else if (t >= c.end) lo = mid + 1;
    else return c;
  }
  return null;
}

/** Legendas de exemplo (com tempo de palavra) para as prévias. */
export function sampleCaptions(): Caption[] {
  const lines = ["Ninguém sabia o que havia dentro da caixa.", "Até que, em 1987, um pescador abriu a tampa", "e encontrou algo impossível."];
  const out: Caption[] = [];
  let t = 0.3;
  for (const line of lines) {
    const words = line.split(" ").map((w) => {
      const d = 0.16 + w.length * 0.045;
      const x = { t: w, s: t, e: t + d };
      t += d + 0.04;
      return x;
    });
    out.push({ start: words[0].s, end: words[words.length - 1].e, text: line, words });
    t += 0.5;
  }
  return out;
}
export const SAMPLE_DURATION = (() => {
  const c = sampleCaptions();
  return c[c.length - 1].end + 1;
})();
