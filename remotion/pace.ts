// Ritmo da história (V2 Fase 23): escala de 1 (bem calmo) a 5 (frenético).
// Um nível só controla tudo que muda com o ritmo: tamanho das cenas, respiro entre elas, velocidade e entonação da voz,
// duração das transições, intensidade das animações (zoom/câmera) e quantos efeitos sonoros entram.
// O molde tem o nível base; o roteiro marca o ritmo de cada cena (acelera no clímax, desacelera na reflexão).
// Sem imports de Node: usado pelo worker, pela interface e pelo Remotion.

export type PaceLevel = 1 | 2 | 3 | 4 | 5;
export const PACE_LEVELS: readonly PaceLevel[] = [1, 2, 3, 4, 5];
export const DEFAULT_PACE: PaceLevel = 3;

export type PaceProfile = {
  level: PaceLevel;
  label: string;
  hint: string;
  /** palavras por cena (vídeo informativo) */
  words: [number, number];
  /** palavras por cena (história animada) */
  storyWords: [number, number];
  /** respiro depois da cena (s) */
  gapSec: number;
  /** soma à velocidade da voz do molde (pontos percentuais, ex.: +6 → "+6%") */
  rateDelta: number;
  /** tom da voz (Hz, edge-tts): mais grave no calmo, mais agudo/animado no rápido */
  pitchHz: number;
  /** volume da voz (%, edge-tts): ênfase no clímax */
  volumePct: number;
  /** quadros da transição entre cenas (quando o molde não usa corte seco) */
  fadeFrames: number;
  /** multiplica a intensidade das animações (zoom/pan, entrada de elementos) */
  motion: number;
  /** "punch-in" de câmera no início da cena (escala extra, 0 = nenhum) */
  punch: number;
  /** efeitos sonoros (whoosh/impacto) por minuto, no máximo */
  sfxPerMinute: number;
};

export const PACE_PROFILES: Record<PaceLevel, PaceProfile> = {
  1: {
    level: 1,
    label: "1 · Bem calmo",
    hint: "Cenas longas (35–55 palavras), voz mais lenta e grave, transições longas, quase sem efeitos. Contemplativo, relaxante.",
    words: [35, 55],
    storyWords: [25, 40],
    gapSec: 0.9,
    rateDelta: -8,
    pitchHz: -3,
    volumePct: 0,
    fadeFrames: 24,
    motion: 0.6,
    punch: 0,
    sfxPerMinute: 0,
  },
  2: {
    level: 2,
    label: "2 · Calmo",
    hint: "Cenas de 25–45 palavras, respiros entre elas, voz um pouco mais lenta, dissolve suave. Documentário.",
    words: [25, 45],
    storyWords: [18, 34],
    gapSec: 0.7,
    rateDelta: -4,
    pitchHz: -1,
    volumePct: 0,
    fadeFrames: 18,
    motion: 0.8,
    punch: 0,
    sfxPerMinute: 1,
  },
  3: {
    level: 3,
    label: "3 · Médio",
    hint: "Cenas de 15–35 palavras, ritmo padrão do YouTube, alguns efeitos nas viradas.",
    words: [15, 35],
    storyWords: [10, 30],
    gapSec: 0.45,
    rateDelta: 0,
    pitchHz: 0,
    volumePct: 0,
    fadeFrames: 12,
    motion: 1,
    punch: 0,
    sfxPerMinute: 2,
  },
  4: {
    level: 4,
    label: "4 · Rápido",
    hint: "Cortes a cada 3–7 s (10–22 palavras), voz mais rápida e animada, câmera dando zoom, mais efeitos. Retenção alta.",
    words: [10, 22],
    storyWords: [8, 20],
    gapSec: 0.22,
    rateDelta: 5,
    pitchHz: 2,
    volumePct: 5,
    fadeFrames: 8,
    motion: 1.3,
    punch: 0.035,
    sfxPerMinute: 4,
  },
  5: {
    level: 5,
    label: "5 · Frenético",
    hint: "Cortes a cada 2–4 s (6–14 palavras), voz acelerada e intensa, transições curtíssimas, efeitos em quase toda cena.",
    words: [6, 14],
    storyWords: [6, 14],
    gapSec: 0.12,
    rateDelta: 10,
    pitchHz: 4,
    volumePct: 10,
    fadeFrames: 5,
    motion: 1.6,
    punch: 0.06,
    sfxPerMinute: 7,
  },
};

/** Garante um nível válido (números fora da faixa são presos em 1–5; nada → padrão). */
export function clampPace(v: unknown, fallback: PaceLevel = DEFAULT_PACE): PaceLevel {
  const n = typeof v === "number" ? v : typeof v === "string" && /^\d+$/.test(v.trim()) ? Number(v) : NaN;
  if (!Number.isFinite(n)) return fallback;
  return Math.min(5, Math.max(1, Math.round(n))) as PaceLevel;
}

/** Moldes antigos guardavam o ritmo como texto: calmo/médio/rápido viram 2/3/4. */
export function migratePace(v: unknown): PaceLevel {
  if (typeof v === "string") {
    const s = v
      .trim()
      .toLowerCase()
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "");
    if (s === "calmo" || s === "lento" || s === "calm" || s === "slow") return 2;
    if (s === "medio" || s === "medium" || s === "normal") return 3;
    if (s === "rapido" || s === "fast" || s === "dinamico") return 4;
  }
  return clampPace(v);
}

export const paceProfile = (level: number | undefined | null): PaceProfile => PACE_PROFILES[clampPace(level ?? DEFAULT_PACE)];

/** Ritmo efetivo de uma cena: o marcado no roteiro ou o base do molde. */
export const scenePace = (scene: { pace?: number }, base: number): PaceLevel => clampPace(scene.pace ?? base);

/** Soma o ajuste do ritmo à velocidade do molde ("+10%" + 5 → "+15%"), dentro de -50%…+100%. */
export function applyRate(rate: string, delta: number): string {
  const pct = Math.max(-50, Math.min(100, (parseInt(rate, 10) || 0) + delta));
  return `${pct >= 0 ? "+" : ""}${pct}%`;
}

export const pitchString = (hz: number) => `${hz >= 0 ? "+" : ""}${hz}Hz`;
export const volumeString = (pct: number) => `${pct >= 0 ? "+" : ""}${pct}%`;

/**
 * Onde entram os efeitos sonoros: no início das cenas, priorizando começo de capítulo e cenas aceleradas, respeitando
 * o máximo por minuto do ritmo de cada trecho e um espaço mínimo entre eles. Devolve o índice da cena e o tipo do som.
 */
export function planSfx(
  scenes: { startSec: number; pace: PaceLevel; chapterStart: boolean }[],
): { index: number; kind: "whoosh" | "impact" }[] {
  const out: { index: number; kind: "whoosh" | "impact" }[] = [];
  let lastSec = -Infinity;
  for (let i = 1; i < scenes.length; i++) {
    const s = scenes[i];
    const p = PACE_PROFILES[s.pace];
    if (p.sfxPerMinute <= 0) continue;
    const minGap = 60 / p.sfxPerMinute; // no máximo N por minuto neste ritmo
    const accel = s.pace > scenes[i - 1].pace && s.pace >= 4; // o trecho acelerou (clímax)
    if (s.startSec - lastSec < (s.chapterStart || accel ? minGap * 0.5 : minGap)) continue;
    out.push({ index: i, kind: accel || (s.pace >= 5 && s.chapterStart) ? "impact" : "whoosh" });
    lastSec = s.startSec;
  }
  return out;
}
