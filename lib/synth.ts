// Sintetizador em código (V2 Fase 25): transforma uma RECEITA de som (JSON, nunca código) em áudio.
// Usado pelos efeitos sonoros do catálogo (lib/soundCatalog.ts), pelos sons que o Claude cria (lib/soundLibrary.ts)
// e pelas trilhas geradas (lib/musicSynth.ts). Nada baixado, nada pago: osciladores, ruído, envelope, filtros
// (biquad), eco e reverb simples, tudo em TypeScript. Saída: WAV estéreo 48 kHz 16 bits.
import { z } from "zod";

export const SAMPLE_RATE = 48000;
export const MAX_SOUND_SEC = 10;

export const WAVES = ["sine", "triangle", "square", "saw", "noise", "pink", "brown"] as const;
export type Wave = (typeof WAVES)[number];
export const FILTERS = ["lowpass", "highpass", "bandpass"] as const;

export type SoundLayer = {
  wave: Wave;
  /** frequência inicial (Hz) — ignorada no ruído */
  freq?: number;
  /** frequência final (Hz): desliza do freq até aqui durante o dur */
  freqEnd?: number;
  /** início dentro do som (s) */
  start: number;
  /** duração da camada (s) */
  dur: number;
  /** subida do volume (s) */
  attack: number;
  /** queda exponencial: segundos para cair a ~37% (0 = volume constante) */
  decay: number;
  /** saída suave no fim da camada (s) */
  release: number;
  /** volume 0–1 */
  gain: number;
  /** -1 (esquerda) a 1 (direita) */
  pan?: number;
  filter?: { type: (typeof FILTERS)[number]; freq: number; freqEnd?: number; q: number };
  /** volume tremendo (Hz, profundidade 0–1) */
  tremolo?: { rate: number; depth: number };
  /** afinação tremendo (Hz, profundidade em semitons) */
  vibrato?: { rate: number; depth: number };
  /** repete a camada N vezes a cada X s, cada vez multiplicando o volume por fade */
  repeat?: { count: number; every: number; fade: number };
  /** saturação 0–1 */
  drive?: number;
};

export type SoundRecipe = {
  /** duração total (s) */
  duration: number;
  layers: SoundLayer[];
  echo?: { delay: number; feedback: number; mix: number };
  /** reverb 0–1 */
  reverb?: number;
};

// ───────────────────────── validação / conserto ─────────────────────────

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const n = (v: unknown, a: number, b: number, d: number): number => (typeof v === "number" && Number.isFinite(v) ? clamp(v, a, b) : d);
const opt = (v: unknown, a: number, b: number): number | undefined => (typeof v === "number" && Number.isFinite(v) ? clamp(v, a, b) : undefined);

/** Esquema "frouxo" que vai para o Claude (os limites de verdade são aplicados por sanitizeRecipe). */
export const RecipeOutSchema = z.object({
  duration: z.number(),
  layers: z
    .array(
      z.object({
        wave: z.string(),
        freq: z.number().optional(),
        freqEnd: z.number().optional(),
        start: z.number().optional(),
        dur: z.number(),
        attack: z.number().optional(),
        decay: z.number().optional(),
        release: z.number().optional(),
        gain: z.number().optional(),
        pan: z.number().optional(),
        filter: z.object({ type: z.string(), freq: z.number(), freqEnd: z.number().optional(), q: z.number().optional() }).optional(),
        tremolo: z.object({ rate: z.number(), depth: z.number() }).optional(),
        vibrato: z.object({ rate: z.number(), depth: z.number() }).optional(),
        repeat: z.object({ count: z.number(), every: z.number(), fade: z.number().optional() }).optional(),
        drive: z.number().optional(),
      }),
    )
    .max(12),
  echo: z.object({ delay: z.number(), feedback: z.number(), mix: z.number() }).optional(),
  reverb: z.number().optional(),
});

/** Receita válida (números presos nas faixas, camadas fora do tempo cortadas) + o que foi consertado. */
export function sanitizeRecipe(raw: unknown): { recipe: SoundRecipe | null; problems: string[] } {
  const problems: string[] = [];
  if (!raw || typeof raw !== "object") return { recipe: null, problems: ["receita vazia"] };
  const r = raw as Record<string, unknown>;
  const duration = n(r.duration, 0.05, MAX_SOUND_SEC, 1);
  if (typeof r.duration !== "number" || r.duration > MAX_SOUND_SEC) problems.push(`duração ajustada para ${duration} s`);
  const layersIn = Array.isArray(r.layers) ? r.layers.slice(0, 12) : [];
  const layers: SoundLayer[] = [];
  for (const [i, x] of layersIn.entries()) {
    if (!x || typeof x !== "object") continue;
    const l = x as Record<string, unknown>;
    const wave = (WAVES as readonly string[]).includes(String(l.wave)) ? (l.wave as Wave) : null;
    if (!wave) {
      problems.push(`camada ${i + 1}: onda "${String(l.wave)}" não existe`);
      continue;
    }
    const start = n(l.start, 0, duration, 0);
    const dur = n(l.dur, 0.005, duration - start, Math.max(0.005, duration - start));
    if (dur <= 0.004) {
      problems.push(`camada ${i + 1}: começa depois do fim do som`);
      continue;
    }
    const layer: SoundLayer = {
      wave,
      start,
      dur,
      attack: n(l.attack, 0, dur, 0.005),
      decay: n(l.decay, 0, 30, 0),
      release: n(l.release, 0, dur, Math.min(0.02, dur)),
      gain: n(l.gain, 0, 1, 0.5),
    };
    if (wave !== "noise" && wave !== "pink" && wave !== "brown") {
      layer.freq = n(l.freq, 15, 16000, 220);
      const fe = opt(l.freqEnd, 15, 16000);
      if (fe !== undefined) layer.freqEnd = fe;
    }
    const pan = opt(l.pan, -1, 1);
    if (pan) layer.pan = pan;
    const f = l.filter as Record<string, unknown> | undefined;
    if (f && typeof f === "object" && (FILTERS as readonly string[]).includes(String(f.type))) {
      layer.filter = { type: f.type as (typeof FILTERS)[number], freq: n(f.freq, 20, 18000, 1000), q: n(f.q, 0.2, 25, 0.707) };
      const fe = opt(f.freqEnd, 20, 18000);
      if (fe !== undefined) layer.filter.freqEnd = fe;
    }
    const tr = l.tremolo as Record<string, unknown> | undefined;
    if (tr && typeof tr === "object") layer.tremolo = { rate: n(tr.rate, 0.05, 60, 5), depth: n(tr.depth, 0, 1, 0.5) };
    const vb = l.vibrato as Record<string, unknown> | undefined;
    if (vb && typeof vb === "object") layer.vibrato = { rate: n(vb.rate, 0.05, 40, 5), depth: n(vb.depth, 0, 24, 0.3) };
    const rp = l.repeat as Record<string, unknown> | undefined;
    if (rp && typeof rp === "object") {
      const count = Math.round(n(rp.count, 1, 64, 1));
      if (count > 1) layer.repeat = { count, every: n(rp.every, 0.01, 4, 0.2), fade: n(rp.fade, 0, 1.5, 1) };
    }
    const drive = opt(l.drive, 0, 1);
    if (drive) layer.drive = drive;
    layers.push(layer);
  }
  if (!layers.length) return { recipe: null, problems: [...problems, "nenhuma camada válida"] };
  const recipe: SoundRecipe = { duration, layers };
  const e = r.echo as Record<string, unknown> | undefined;
  if (e && typeof e === "object") recipe.echo = { delay: n(e.delay, 0.02, 1.5, 0.25), feedback: n(e.feedback, 0, 0.85, 0.35), mix: n(e.mix, 0, 1, 0.3) };
  const rv = opt(r.reverb, 0, 1);
  if (rv) recipe.reverb = rv;
  return { recipe, problems };
}

// ───────────────────────── motor ─────────────────────────

/** Números pseudoaleatórios com semente (o mesmo som sai igual toda vez). */
export function rng(seed: number): () => number {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Biquad (RBJ). Coeficientes recalculados quando a frequência do filtro desliza. */
class Biquad {
  private b0 = 1;
  private b1 = 0;
  private b2 = 0;
  private a1 = 0;
  private a2 = 0;
  private x1 = 0;
  private x2 = 0;
  private y1 = 0;
  private y2 = 0;
  constructor(private type: (typeof FILTERS)[number]) {}
  set(freq: number, q: number) {
    const w = (2 * Math.PI * clamp(freq, 10, SAMPLE_RATE * 0.45)) / SAMPLE_RATE;
    const cos = Math.cos(w);
    const alpha = Math.sin(w) / (2 * q);
    let b0: number, b1: number, b2: number;
    if (this.type === "lowpass") [b0, b1, b2] = [(1 - cos) / 2, 1 - cos, (1 - cos) / 2];
    else if (this.type === "highpass") [b0, b1, b2] = [(1 + cos) / 2, -(1 + cos), (1 + cos) / 2];
    else [b0, b1, b2] = [alpha, 0, -alpha];
    const a0 = 1 + alpha;
    this.b0 = b0 / a0;
    this.b1 = b1 / a0;
    this.b2 = b2 / a0;
    this.a1 = (-2 * cos) / a0;
    this.a2 = (1 - alpha) / a0;
  }
  step(x: number): number {
    const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
    this.x2 = this.x1;
    this.x1 = x;
    this.y2 = this.y1;
    this.y1 = y;
    return y;
  }
}

/** Áudio estéreo em memória. */
export type Stereo = { left: Float32Array; right: Float32Array };

export function makeStereo(seconds: number): Stereo {
  const len = Math.max(1, Math.round(seconds * SAMPLE_RATE));
  return { left: new Float32Array(len), right: new Float32Array(len) };
}

/**
 * Desenha uma camada no buffer, começando em `offsetSec`. Com wrap=true, o que passa do fim volta para o começo
 * (usado nas trilhas em loop, para a emenda não ter corte).
 */
export function renderLayer(out: Stereo, layer: SoundLayer, offsetSec: number, seed: number, wrap = false) {
  const len = out.left.length;
  const reps = layer.repeat?.count ?? 1;
  for (let rep = 0; rep < reps; rep++) {
    const gainRep = layer.gain * Math.pow(layer.repeat?.fade ?? 1, rep);
    if (gainRep < 1e-4) break;
    const t0 = offsetSec + layer.start + rep * (layer.repeat?.every ?? 0);
    const first = Math.round(t0 * SAMPLE_RATE);
    const count = Math.round(layer.dur * SAMPLE_RATE);
    const rand = rng(seed + rep * 7919);
    const filter = layer.filter ? new Biquad(layer.filter.type) : null;
    if (filter && layer.filter) filter.set(layer.filter.freq, layer.filter.q);
    const pan = layer.pan ?? 0;
    const gl = Math.cos(((pan + 1) * Math.PI) / 4) * Math.SQRT2;
    const gr = Math.sin(((pan + 1) * Math.PI) / 4) * Math.SQRT2;
    let phase = 0;
    let pink = [0, 0, 0, 0, 0, 0, 0];
    let brown = 0;
    const f0 = layer.freq ?? 220;
    const f1 = layer.freqEnd ?? f0;
    const expGlide = f0 > 0 && f1 > 0 && f0 !== f1;
    for (let i = 0; i < count; i++) {
      let idx = first + i;
      if (idx >= len || idx < 0) {
        if (!wrap) {
          if (idx >= len) break;
          continue;
        }
        idx = ((idx % len) + len) % len;
      }
      const t = i / SAMPLE_RATE;
      const p = count > 1 ? i / (count - 1) : 0;
      // oscilador ou ruído
      let s: number;
      if (layer.wave === "noise") s = rand() * 2 - 1;
      else if (layer.wave === "pink") {
        const w = rand() * 2 - 1;
        pink = [
          0.99886 * pink[0] + w * 0.0555179,
          0.99332 * pink[1] + w * 0.0750759,
          0.969 * pink[2] + w * 0.153852,
          0.8665 * pink[3] + w * 0.3104856,
          0.55 * pink[4] + w * 0.5329522,
          -0.7616 * pink[5] - w * 0.016898,
          w * 0.115926,
        ];
        s = (pink[0] + pink[1] + pink[2] + pink[3] + pink[4] + pink[5] + pink[6] + w * 0.5362) * 0.11;
      } else if (layer.wave === "brown") {
        brown = (brown + 0.02 * (rand() * 2 - 1)) / 1.02;
        s = brown * 3.5;
      } else {
        let f = expGlide ? f0 * Math.pow(f1 / f0, p) : f0;
        if (layer.vibrato) f *= Math.pow(2, (layer.vibrato.depth * Math.sin(2 * Math.PI * layer.vibrato.rate * t)) / 12);
        phase += f / SAMPLE_RATE;
        phase -= Math.floor(phase);
        if (layer.wave === "sine") s = Math.sin(2 * Math.PI * phase);
        else if (layer.wave === "triangle") s = 1 - 4 * Math.abs(phase - 0.5);
        else if (layer.wave === "square") s = phase < 0.5 ? 0.8 : -0.8;
        else s = (2 * phase - 1) * 0.8;
      }
      if (filter && layer.filter) {
        if (layer.filter.freqEnd !== undefined && i % 32 === 0) filter.set(layer.filter.freq * Math.pow(layer.filter.freqEnd / layer.filter.freq, p), layer.filter.q);
        s = filter.step(s);
      }
      if (layer.drive) s = Math.tanh(s * (1 + layer.drive * 8)) / Math.tanh(1 + layer.drive * 8);
      // envelope: subida, queda exponencial e saída suave
      let env = layer.attack > 0 && t < layer.attack ? t / layer.attack : 1;
      if (layer.decay > 0) env *= Math.exp(-Math.max(0, t - layer.attack) / layer.decay);
      const left = layer.dur - t;
      if (layer.release > 0 && left < layer.release) env *= Math.max(0, left / layer.release);
      if (layer.tremolo) env *= 1 - layer.tremolo.depth * (0.5 + 0.5 * Math.sin(2 * Math.PI * layer.tremolo.rate * t));
      const v = s * env * gainRep;
      out.left[idx] += v * gl;
      out.right[idx] += v * gr;
    }
  }
}

/** Eco (linha de atraso com realimentação). Com wrap, passa duas vezes para o loop emendar. */
export function applyEcho(buf: Stereo, echo: NonNullable<SoundRecipe["echo"]>, wrap = false) {
  const d = Math.max(1, Math.round(echo.delay * SAMPLE_RATE));
  for (const ch of [buf.left, buf.right]) {
    const dry = Float32Array.from(ch);
    const wet = new Float32Array(ch.length);
    const passes = wrap ? 2 : 1;
    for (let pass = 0; pass < passes; pass++)
      for (let i = 0; i < ch.length; i++) {
        const j = i - d;
        const prev = j >= 0 ? wet[j] : wrap ? wet[j + ch.length] : 0;
        wet[i] = (j >= 0 ? dry[j] : wrap ? dry[j + ch.length] : 0) + prev * echo.feedback;
      }
    for (let i = 0; i < ch.length; i++) ch[i] = dry[i] + wet[i] * echo.mix;
  }
}

/** Reverb simples (Schroeder: 4 pentes + 2 passa-tudo por canal). */
export function applyReverb(buf: Stereo, amount: number, wrap = false) {
  if (amount <= 0) return;
  const combs = [1557, 1617, 1491, 1422].map((x) => Math.round((x * SAMPLE_RATE) / 44100));
  const alls = [225, 556].map((x) => Math.round((x * SAMPLE_RATE) / 44100));
  const feedback = 0.7 + 0.12 * amount;
  [buf.left, buf.right].forEach((ch, side) => {
    const len = ch.length;
    const passes = wrap ? 2 : 1;
    const wet = new Float32Array(len);
    for (const [ci, base] of combs.entries()) {
      const size = base + side * 23 + ci;
      const line = new Float32Array(size);
      let pos = 0;
      let lp = 0;
      for (let pass = 0; pass < passes; pass++)
        for (let i = 0; i < len; i++) {
          const y = line[pos];
          lp = y * 0.8 + lp * 0.2; // abafa os agudos do rabo
          line[pos] = ch[i] + lp * feedback;
          pos = (pos + 1) % size;
          if (pass === passes - 1) wet[i] += y * 0.25;
        }
    }
    for (const base of alls) {
      const size = base + side * 7;
      const line = new Float32Array(size);
      let pos = 0;
      // com wrap, a 1ª passada só aquece a linha (o fim do loop alimenta o começo)
      for (let pass = 0; pass < passes; pass++) {
        const last = pass === passes - 1;
        for (let i = 0; i < len; i++) {
          const b = line[pos];
          const x = wet[i];
          line[pos] = x + b * 0.5;
          if (last) wet[i] = b - x * 0.5;
          pos = (pos + 1) % size;
        }
      }
    }
    for (let i = 0; i < len; i++) ch[i] = ch[i] * (1 - amount * 0.35) + wet[i] * amount * 0.6;
  });
}

export function peak(buf: Stereo): number {
  let p = 0;
  for (const ch of [buf.left, buf.right]) for (let i = 0; i < ch.length; i++) p = Math.max(p, Math.abs(ch[i]));
  return p;
}

export function rms(buf: Stereo): number {
  let s = 0;
  for (const ch of [buf.left, buf.right]) for (let i = 0; i < ch.length; i++) s += ch[i] * ch[i];
  return Math.sqrt(s / (buf.left.length * 2));
}

/** Ajusta o pico para `target` (sons quase mudos ficam como estão). */
export function normalize(buf: Stereo, target = 0.9) {
  const p = peak(buf);
  if (p < 1e-6) return;
  const g = target / p;
  for (const ch of [buf.left, buf.right]) for (let i = 0; i < ch.length; i++) ch[i] *= g;
}

/** Receita → áudio (pico normalizado em 0,9). Devolve também o pico ANTES de normalizar (para conferir se não ficou mudo). */
export function synthesize(recipe: SoundRecipe, seed = 1): { audio: Stereo; rawPeak: number } {
  const audio = makeStereo(recipe.duration);
  recipe.layers.forEach((l, i) => renderLayer(audio, l, 0, seed + i * 101));
  if (recipe.echo) applyEcho(audio, recipe.echo);
  if (recipe.reverb) applyReverb(audio, recipe.reverb);
  // micro fade no começo e no fim: nada de estalo
  const fade = Math.min(240, Math.floor(audio.left.length / 4));
  for (let i = 0; i < fade; i++) {
    const g = i / fade;
    const e = audio.left.length - 1 - i;
    audio.left[i] *= g;
    audio.right[i] *= g;
    audio.left[e] *= g;
    audio.right[e] *= g;
  }
  const rawPeak = peak(audio);
  normalize(audio, 0.9);
  return { audio, rawPeak };
}

/** WAV estéreo 16 bits. */
export function encodeWav(buf: Stereo): Buffer {
  const len = buf.left.length;
  const data = Buffer.alloc(44 + len * 4);
  data.write("RIFF", 0);
  data.writeUInt32LE(36 + len * 4, 4);
  data.write("WAVE", 8);
  data.write("fmt ", 12);
  data.writeUInt32LE(16, 16);
  data.writeUInt16LE(1, 20);
  data.writeUInt16LE(2, 22);
  data.writeUInt32LE(SAMPLE_RATE, 24);
  data.writeUInt32LE(SAMPLE_RATE * 4, 28);
  data.writeUInt16LE(4, 32);
  data.writeUInt16LE(16, 34);
  data.write("data", 36);
  data.writeUInt32LE(len * 4, 40);
  let o = 44;
  for (let i = 0; i < len; i++) {
    data.writeInt16LE(Math.round(clamp(buf.left[i], -1, 1) * 32767), o);
    data.writeInt16LE(Math.round(clamp(buf.right[i], -1, 1) * 32767), o + 2);
    o += 4;
  }
  return data;
}
