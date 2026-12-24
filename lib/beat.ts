// Cortes no ritmo da música: acha a batida mais próxima de cada troca de cena e puxa SÓ A IMAGEM para ela.
// A narração, as legendas e a música ficam no lugar (é o corte em L/J dos editores: a imagem troca um tico antes ou depois da voz).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { ffmpeg } from "./proc";

export const MAX_SHIFT = 0.3; // s: além disso a imagem descola da frase
const SR = 11025;
const HOP = 110; // ≈ 100 quadros por segundo
const FPS = SR / HOP;

/** Um trecho de música na linha do tempo do vídeo. */
export type MusicSpan = {
  file: string;
  from: number; // s no vídeo em que a faixa começa (pode ser negativo por causa da transição)
  to: number;
  /** trilha gerada em código: andamento exato, a 1ª batida é o começo do loop */
  bpm?: number;
};

/** Ataques do som (subida de energia), 100 por segundo. */
export function onsets(x: Float32Array): Float64Array {
  const n = Math.floor(x.length / HOP);
  const out = new Float64Array(n);
  let prev = Math.log(1e-6);
  for (let f = 0; f < n; f++) {
    let e = 0;
    for (let i = f * HOP; i < (f + 1) * HOP; i++) e += x[i] * x[i];
    const l = Math.log(e / HOP + 1e-6);
    out[f] = Math.max(0, l - prev);
    prev = l;
  }
  return out;
}

/** Pulso ao redor de `at` (s na faixa): período e batida mais próxima. null = sem batida marcada ali. */
export function beatNear(on: Float64Array, at: number): { period: number; beat: number } | null {
  const a = Math.max(0, Math.floor((at - 7) * FPS));
  const b = Math.min(on.length, Math.ceil((at + 7) * FPS));
  if (b - a < 5 * FPS) return null;
  const w = on.subarray(a, b);
  const mean = w.reduce((s, v) => s + v, 0) / w.length;
  if (mean < 1e-4) return null;
  let best = { score: 0, period: 0, phase: 0 };
  for (let bpm = 70; bpm <= 170; bpm += 0.5) {
    const p = (60 / bpm) * FPS;
    const slots = Math.floor((w.length - 2) / p);
    for (let ph = 0; ph < p; ph += 1.5) {
      let s = 0;
      for (let k = 0; k < slots; k++) {
        const i = Math.round(ph + k * p);
        s += Math.max(w[i] ?? 0, w[i + 1] ?? 0);
      }
      s /= slots * mean;
      if (s > best.score) best = { score: s, period: p, phase: ph };
    }
  }
  // som contínuo tem ondulação em todo lugar: só vale se a batida se destaca bem da média
  if (best.score < 4) return null;
  const k = Math.round((at * FPS - a - best.phase) / best.period);
  return { period: best.period / FPS, beat: (a + best.phase + k * best.period) / FPS };
}

async function loadOnsets(file: string): Promise<Float64Array> {
  const tmp = path.join(os.tmpdir(), `genio-beat-${process.pid}-${Math.random().toString(36).slice(2)}.f32`);
  try {
    await ffmpeg(["-i", file, "-ac", "1", "-ar", String(SR), "-f", "f32le", tmp], { timeoutMs: 120_000 });
    const buf = fs.readFileSync(tmp);
    return onsets(new Float32Array(buf.buffer, buf.byteOffset, Math.floor(buf.length / 4)));
  } finally {
    fs.rmSync(tmp, { force: true });
  }
}

/** Quanto adiantar (−) ou atrasar (+) cada corte para cair na batida. `cuts` = instantes no vídeo (s). */
export async function beatShifts(cuts: number[], spans: MusicSpan[]): Promise<number[]> {
  const cache = new Map<string, Float64Array | null>();
  const out: number[] = [];
  for (const c of cuts) {
    // na transição entre duas faixas vale a que está entrando
    const span = [...spans].reverse().find((s) => c >= s.from && c < s.to);
    let shift = 0;
    if (span) {
      const at = c - span.from;
      let beat: number | null = null;
      let period = 0;
      if (span.bpm) {
        period = 60 / span.bpm;
        beat = Math.round(at / period) * period;
      } else {
        if (!cache.has(span.file)) cache.set(span.file, await loadOnsets(span.file).catch(() => null));
        const on = cache.get(span.file);
        const b = on ? beatNear(on, at) : null;
        if (b) [beat, period] = [b.beat, b.period];
      }
      if (beat !== null) {
        let d = beat - at;
        // música lenta: a meia batida também vale
        if (Math.abs(d) > MAX_SHIFT) d += d > 0 ? -period / 2 : period / 2;
        if (Math.abs(d) <= MAX_SHIFT) shift = d;
      }
    }
    out.push(Math.round(shift * 1000) / 1000);
  }
  return out;
}
