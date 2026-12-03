// Efeitos sonoros do ritmo (V2 Fase 23): "whoosh" nas trocas de cena e "impacto" quando o trecho acelera (clímax).
// Sintetizados pelo FFmpeg (ruído filtrado / seno com queda) — nada baixado, nada pago. Ficam em data/cache/sfx/.
// Quantos entram vem do ritmo de cada cena (PACE_PROFILES.sfxPerMinute); a Fase 25 amplia a biblioteca.
import fs from "node:fs";
import path from "node:path";
import { DATA_DIR } from "./paths";
import { ffmpeg } from "./proc";
import { planSfx, scenePace } from "../remotion/pace";

export const SFX_DIR = path.join(DATA_DIR, "cache", "sfx");
export type SfxKind = "whoosh" | "impact";
export type SfxCue = { kind: SfxKind; atSec: number };

const MAX_CUES = 300;
const FMT = "aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo";

/** Receita FFmpeg de cada som (versão no nome: mudar a receita gera um arquivo novo). */
const RECIPES: Record<SfxKind, { file: string; lead: number; args: string[] }> = {
  // ruído rosa filtrado que cresce e some (~0,6 s); começa um pouco antes do corte
  whoosh: {
    file: "whoosh-v1.wav",
    lead: 0.3,
    args: [
      "-f", "lavfi", "-i", "anoisesrc=d=0.6:c=pink:a=0.6:r=48000",
      "-af", "highpass=f=350,lowpass=f=4200,afade=t=in:d=0.32:curve=exp,afade=t=out:st=0.32:d=0.28,volume=0.55",
    ],
  },
  // batida grave com queda de frequência (~1 s)
  impact: {
    file: "impact-v1.wav",
    lead: 0.02,
    args: [
      "-f", "lavfi", "-i", "aevalsrc='0.9*sin(2*PI*(42+70*exp(-9*t))*t)*exp(-4.5*t)':d=1.0:s=48000",
      "-af", "lowpass=f=900,volume=0.9",
    ],
  },
};

/** Garante o arquivo do som (gera uma vez). */
export async function ensureSfx(kind: SfxKind): Promise<string> {
  const r = RECIPES[kind];
  const out = path.join(SFX_DIR, r.file);
  if (fs.existsSync(out) && fs.statSync(out).size > 1000) return out;
  fs.mkdirSync(SFX_DIR, { recursive: true });
  const tmp = out.replace(/\.wav$/, ".tmp.wav");
  await ffmpeg(["-y", ...r.args, "-ac", "2", "-ar", "48000", "-c:a", "pcm_s16le", tmp]);
  fs.renameSync(tmp, out);
  return out;
}

/** Momentos dos efeitos a partir das cenas (início em segundos) e do ritmo de cada uma. */
export function sfxCues(
  scenes: { startSec: number; pace?: number; chapterIndex: number }[],
  basePace: number,
): SfxCue[] {
  const plan = planSfx(
    scenes.map((s, i) => ({
      startSec: s.startSec,
      pace: scenePace(s, basePace),
      chapterStart: i > 0 && scenes[i - 1].chapterIndex !== s.chapterIndex,
    })),
  );
  return plan.slice(0, MAX_CUES).map((p) => ({
    kind: p.kind,
    atSec: Math.max(0, scenes[p.index].startSec - RECIPES[p.kind].lead),
  }));
}

/**
 * Monta a trilha de efeitos (WAV estéreo 48 kHz com a duração do vídeo). Sem efeitos → null.
 * O grafo vai num arquivo (-/filter_complex) para não estourar o limite de linha de comando do Windows.
 */
export async function buildSfxTrack(cues: SfxCue[], durationSec: number, out: string, signal?: AbortSignal): Promise<string | null> {
  const used = cues.filter((c) => c.atSec < durationSec - 0.2).slice(0, MAX_CUES);
  if (!used.length) return null;
  const kinds = [...new Set(used.map((c) => c.kind))];
  const files = await Promise.all(kinds.map((k) => ensureSfx(k)));
  const args: string[] = ["-y"];
  for (const f of files) args.push("-i", f);
  const lines: string[] = [];
  const labels: string[] = [];
  kinds.forEach((k, ki) => {
    const mine = used.filter((c) => c.kind === k);
    lines.push(`[${ki}:a]${FMT},asplit=${mine.length}${mine.map((_, j) => `[${k}${j}]`).join("")}`);
    mine.forEach((c, j) => {
      const ms = Math.round(c.atSec * 1000);
      lines.push(`[${k}${j}]adelay=${ms}|${ms}[d${k}${j}]`);
      labels.push(`[d${k}${j}]`);
    });
  });
  const D = durationSec.toFixed(3);
  lines.push(`${labels.join("")}amix=inputs=${labels.length}:duration=longest:normalize=0,apad=whole_dur=${D},atrim=0:${D}[sfx]`);
  const script = out.replace(/\.wav$/, ".filter.txt");
  fs.writeFileSync(script, lines.join(";\n"), "utf8");
  const tmp = out.replace(/\.wav$/, ".tmp.wav");
  await ffmpeg([...args, "-/filter_complex", script, "-map", "[sfx]", "-c:a", "pcm_s16le", tmp], { signal, timeoutMs: 20 * 60_000 });
  fs.renameSync(tmp, out);
  fs.rmSync(script, { force: true });
  return out;
}
