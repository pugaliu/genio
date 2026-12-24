// Efeitos sonoros: os do ritmo (V2 Fase 23: "whoosh" nas trocas de cena e "impacto" quando o trecho acelera,
// sintetizados pelo FFmpeg) e, desde a Fase 25, os que o ROTEIRO marca em cada cena (catálogo por clima em
// lib/soundCatalog.ts + sons criados pelo Claude, lib/soundLibrary.ts), na palavra exata da narração.
// Tudo gerado por código uma vez em data/cache/sfx/ — nada baixado, nada pago.
import fs from "node:fs";
import path from "node:path";
import { DATA_DIR } from "./paths";
import { ffmpeg } from "./proc";
import { planSfx, scenePace, paceProfile } from "../remotion/pace";
import { catalogSound } from "./soundCatalog";
import { getSound, libraryWav, readJobSounds, writeRecipeWav, type JobSoundsFile } from "./soundLibrary";
import type { Caption, SceneSfx } from "../remotion/types";
import type { Reveal } from "./reveal";

export const SFX_DIR = path.join(DATA_DIR, "cache", "sfx");
export const CATALOG_VERSION = 1; // mudar uma receita do catálogo → subir (gera arquivos novos)
export type SfxKind = "whoosh" | "impact";
/** kind = id do som (whoosh, impact, um do catálogo ou da biblioteca) */
export type SfxCue = { kind: string; atSec: number; auto?: boolean };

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
  scenes: { startSec: number; cutSec?: number; pace?: number; chapterIndex: number }[],
  basePace: number,
): SfxCue[] {
  const plan = planSfx(
    scenes.map((s, i) => ({
      startSec: s.cutSec ?? s.startSec,
      pace: scenePace(s, basePace),
      chapterStart: i > 0 && scenes[i - 1].chapterIndex !== s.chapterIndex,
    })),
  );
  return plan.slice(0, MAX_CUES).map((p) => ({
    kind: p.kind,
    atSec: Math.max(0, (scenes[p.index].cutSec ?? scenes[p.index].startSec) - RECIPES[p.kind].lead),
  }));
}

/** Arquivo WAV de um som pelo id (gera na 1ª vez). null = som desconhecido (a marca é ignorada). */
export async function soundFile(id: string, jobSounds?: JobSoundsFile | null): Promise<string | null> {
  if (id === "whoosh" || id === "impact") return ensureSfx(id);
  const cat = catalogSound(id);
  if (cat?.ffmpeg) return ensureSfx(cat.ffmpeg);
  if (cat?.recipe) return writeRecipeWav(cat.recipe, path.join(SFX_DIR, `${id}-v${CATALOG_VERSION}.wav`));
  const custom = jobSounds?.custom.find((s) => s.id === id);
  if (custom) return writeRecipeWav(custom.recipe, path.join(SFX_DIR, "custom", `${id}-${hashRecipe(custom.recipe)}.wav`));
  const fb = jobSounds?.fallback[id];
  if (fb && fb !== id && catalogSound(fb)) return soundFile(fb, null);
  const lib = getSound(id);
  if (lib) return libraryWav(lib);
  return null;
}

function hashRecipe(r: unknown): string {
  const t = JSON.stringify(r);
  let h = 2166136261;
  for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
}

/** Volume de cada som na mixagem (catálogo tem o seu; sons criados = 0,9). */
export function soundVolume(id: string, jobSounds?: JobSoundsFile | null): number {
  const cat = catalogSound(id) ?? catalogSound(jobSounds?.fallback[id] ?? "");
  return cat ? cat.volume : 0.9;
}

/** Antecedência do som (riser/whoosh chegam antes da palavra). */
const soundLead = (id: string, jobSounds?: JobSoundsFile | null) => (catalogSound(id) ?? catalogSound(jobSounds?.fallback[id] ?? ""))?.lead ?? 0;

const normWord = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[^\p{L}\p{N}]/gu, "");

/**
 * Momentos dos efeitos MARCADOS pelo roteiro: na palavra indicada (tempo real da voz, pelas legendas) ou no início
 * da cena. Respeita um espaço mínimo entre efeitos e um máximo por minuto (pelo ritmo do molde) para não poluir.
 */
export function markedCues(
  scenes: { startSec: number; cutSec?: number; audioSec: number; sfx?: SceneSfx[]; narration?: string }[],
  captions: Caption[],
  basePace: number,
  jobSounds?: JobSoundsFile | null,
): SfxCue[] {
  const words = captions.flatMap((c) => c.words ?? []);
  const out: (SfxCue & { scene: number })[] = [];
  for (const [si, s] of scenes.entries()) {
    for (const mark of (s.sfx ?? []).slice(0, 2)) {
      let at = s.cutSec ?? s.startSec;
      const target = mark.word ? normWord(mark.word) : "";
      if (target) {
        const hit = words.find((w) => w.s >= s.startSec - 0.05 && w.s <= s.startSec + s.audioSec + 0.2 && normWord(w.t) === target) ??
          words.find((w) => w.s >= s.startSec - 0.05 && w.s <= s.startSec + s.audioSec + 0.2 && normWord(w.t).startsWith(target.slice(0, Math.max(4, target.length - 2))));
        if (hit) at = hit.s;
        else if (!words.length) {
          // vozes locais não dão tempo de palavra: estima pela posição da palavra no texto
          const toks = s.narration?.split(/\s+/) ?? [];
          const k = toks.findIndex((t) => normWord(t) === target);
          if (k >= 0 && toks.length) at = s.startSec + (k / toks.length) * s.audioSec;
        }
      }
      out.push({ kind: mark.id, atSec: Math.max(0, at - soundLead(mark.id, jobSounds)), scene: si });
    }
  }
  out.sort((a, b) => a.atSec - b.atSec);
  // no máximo (efeitos por minuto do ritmo + 4) em qualquer minuto, espalhados (meio intervalo entre cenas
  // diferentes); dois da MESMA cena (ex.: riser + susto) só precisam de 0,8 s
  const perMin = paceProfile(basePace).sfxPerMinute + 4;
  const sceneGap = 30 / perMin;
  const kept: (SfxCue & { scene: number })[] = [];
  for (const c of out) {
    const prev = kept[kept.length - 1];
    if (prev && c.atSec - prev.atSec < (prev.scene === c.scene ? 0.8 : sceneGap)) continue;
    if (kept.filter((k) => k.atSec > c.atSec - 60).length >= perMin) continue;
    kept.push(c);
  }
  return kept.map(({ scene: _s, ...c }) => (void _s, c));
}

/**
 * Todos os efeitos do vídeo: os marcados pelo roteiro + os automáticos do ritmo (whoosh/impacto) nas cenas que
 * não têm marca no começo (e longe de outro efeito).
 */
export function allCues(
  scenes: { startSec: number; cutSec?: number; audioSec: number; pace?: number; chapterIndex: number; sfx?: SceneSfx[]; narration?: string }[],
  captions: Caption[],
  basePace: number,
  jobSounds?: JobSoundsFile | null,
  reveals: Reveal[] = [],
): SfxCue[] {
  // no vão mudo não toca nada; o som volta na palavra da revelação (com um impacto, se o roteiro não pôs outro ali)
  const hushed = (c: SfxCue) => reveals.some((r) => c.atSec > r.start - 0.15 && c.atSec < r.end - 0.12);
  const marked = markedCues(scenes, captions, basePace, jobSounds).filter((c) => !hushed(c));
  const hits = reveals.filter((r) => !marked.some((m) => Math.abs(m.atSec - r.end) < 0.6)).map((r) => ({ kind: "impact", atSec: Math.max(0, r.end - RECIPES.impact.lead), auto: true }));
  const auto = sfxCues(scenes, basePace)
    .filter((a) => !hushed(a) && ![...marked, ...hits].some((m) => Math.abs(m.atSec - a.atSec) < 1.2))
    .map((a) => ({ ...a, auto: true }));
  return [...marked, ...hits, ...auto].sort((a, b) => a.atSec - b.atSec).slice(0, MAX_CUES);
}

export { readJobSounds };

/**
 * Monta a trilha de efeitos (WAV estéreo 48 kHz com a duração do vídeo). Sem efeitos → null.
 * O grafo vai num arquivo (-/filter_complex) para não estourar o limite de linha de comando do Windows.
 */
export async function buildSfxTrack(
  cues: SfxCue[],
  durationSec: number,
  out: string,
  signal?: AbortSignal,
  jobSounds?: JobSoundsFile | null,
): Promise<string | null> {
  const wanted = cues.filter((c) => c.atSec < durationSec - 0.2).slice(0, MAX_CUES);
  const ids = [...new Set(wanted.map((c) => c.kind))];
  const files = new Map<string, string>();
  for (const id of ids) {
    const f = await soundFile(id, jobSounds).catch(() => null);
    if (f) files.set(id, f);
  }
  const used = wanted.filter((c) => files.has(c.kind));
  if (!used.length) return null;
  const kinds = [...new Set(used.map((c) => c.kind))];
  const args: string[] = ["-y"];
  for (const k of kinds) args.push("-i", files.get(k)!);
  const lines: string[] = [];
  const labels: string[] = [];
  kinds.forEach((k, ki) => {
    const mine = used.filter((c) => c.kind === k);
    const vol = soundVolume(k, jobSounds);
    lines.push(`[${ki}:a]${FMT}${vol !== 1 ? `,volume=${vol}` : ""},asplit=${mine.length}${mine.map((_, j) => `[s${ki}_${j}]`).join("")}`);
    mine.forEach((c, j) => {
      const ms = Math.round(c.atSec * 1000);
      lines.push(`[s${ki}_${j}]adelay=${ms}|${ms}[d${ki}_${j}]`);
      labels.push(`[d${ki}_${j}]`);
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
