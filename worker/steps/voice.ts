// Etapa 3 — voice: edge-tts por cena → MP3 + tempos das palavras → duração de cada cena, narração única
// (narration.wav, já com as pausas entre cenas) e legendas (subtitles.json / .srt).
import fs from "node:fs";
import path from "node:path";
import { ffmpeg, mediaDuration, runProc } from "../../lib/proc";
import { localVoiceReady, MODELS_DIR, parseVoiceId } from "../../lib/localVoices";
import { ROOT_DIR } from "../../lib/paths";
import { REVEAL_EVERY, REVEAL_PAUSE, revealCut, type Reveal } from "../../lib/reveal";
import { speechTokens, speechText } from "../../lib/speechText";
import { readDocLook } from "../../lib/docLook";
import { STUDIO_PYTHON, studioTask } from "../../lib/studioVoices";
import { masterFilter } from "../../lib/voiceMaster";
import type { Caption, ScenesFile } from "../../remotion/types";
import { applyRate, paceProfile, pitchString, scenePace, volumeString, type PaceProfile } from "../../remotion/pace";
import { exists, readJson, writeJson, type StepContext } from "../context";

/** Documentário: segundos em que só a pergunta está na tela, antes de a voz entrar. */
export const HOOK_LEAD = 0.9;

export const DEFAULT_FPS = 30;
const wavName = (id: string, fps: number) => (fps === DEFAULT_FPS ? `${id}.wav` : `${id}-${fps}qps.wav`);
/** Quadros por segundo do vídeo (Fase 24: escolhido no molde — 12, 24, 30 ou 60). */
export const videoFps = (ctx: Pick<StepContext, "template">) => ctx.template.editStyle.fps ?? DEFAULT_FPS;
const GAP_SEC = 0.45; // respiro depois de cada cena
const TAIL_SEC = 1.5; // final do vídeo
const SAMPLE_RATE = 48000;

type Word = { text: string; start: number; end: number };

export type TimelineScene = {
  id: string;
  startFrame: number;
  durationInFrames: number;
  audioSec: number;
  audioFile: string; // relativo à pasta do job
};
export type Timeline = { fps: number; totalFrames: number; durationSec: number; scenes: TimelineScene[]; reveals?: Reveal[] };

// ───────────────────────── legendas ─────────────────────────

/** Recupera a pontuação: casa as palavras do edge-tts com os pedaços do texto original. */
function alignTokens(narration: string, words: Word[]): Word[] {
  const tokens = narration.split(/\s+/).filter(Boolean);
  const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[^\p{L}\p{N}]/gu, "");
  const out: Word[] = [];
  let ti = 0;
  for (const w of words) {
    const target = norm(w.text);
    // procura o token que contém essa palavra, a partir do cursor (no máximo 4 à frente)
    let found = -1;
    for (let k = ti; k < Math.min(tokens.length, ti + 4); k++) {
      if (norm(tokens[k]).includes(target) || target.includes(norm(tokens[k]))) {
        found = k;
        break;
      }
    }
    const prev = out[out.length - 1];
    if (found < 0) {
      // palavra falada que não está escrita assim (ex.: "1.200" → "mil duzentos"): estende a anterior
      if (prev) prev.end = w.end;
      else out.push({ ...w });
      continue;
    }
    // tokens pulados (ex.: símbolos sem fala) entram junto
    out.push({ text: tokens.slice(ti, found + 1).join(" "), start: w.start, end: w.end });
    ti = found + 1;
  }
  if (ti < tokens.length && out.length) out[out.length - 1].text += " " + tokens.slice(ti).join(" ");
  return out;
}

const MAX_WORDS = 7;
const MAX_CHARS = 42;

export function buildCaptions(narration: string, words: Word[], offsetSec: number, audioSec: number): Caption[] {
  let ws = words.length ? alignTokens(narration, words) : [];
  if (!ws.length) {
    // sem tempos de palavra: distribui pelo tamanho do texto
    const tokens = narration.split(/\s+/).filter(Boolean);
    const total = tokens.reduce((a, t) => a + t.length + 1, 0);
    let t = 0;
    ws = tokens.map((tok) => {
      const d = ((tok.length + 1) / total) * audioSec;
      const w = { text: tok, start: t, end: t + d };
      t += d;
      return w;
    });
  }
  const chunks: Caption[] = [];
  let cur: Word[] = [];
  const flush = () => {
    if (!cur.length) return;
    // tempo de cada palavra (karaokê, palavra destacada e reagrupamento dos estilos de legenda)
    const r3 = (x: number) => Math.round(x * 1000) / 1000;
    chunks.push({
      start: offsetSec + cur[0].start,
      end: offsetSec + cur[cur.length - 1].end,
      text: cur.map((w) => w.text).join(" "),
      words: cur.map((w) => ({ t: w.text, s: r3(offsetSec + w.start), e: r3(offsetSec + w.end) })),
    });
    cur = [];
  };
  for (const w of ws) {
    const len = cur.reduce((a, x) => a + x.text.length + 1, 0) + w.text.length;
    // pausa de revelação no meio da fala: a legenda de depois não aparece antes da hora
    if (cur.length && w.start - cur[cur.length - 1].end > 0.4) flush();
    if (cur.length >= MAX_WORDS || (cur.length && len > MAX_CHARS)) flush();
    cur.push(w);
    if (/[.!?;:…]["”»)]?$/.test(w.text) && cur.length >= 2) flush();
  }
  flush();
  // sem buracos curtos entre legendas (evita piscar)
  for (let i = 0; i < chunks.length - 1; i++) {
    if (chunks[i + 1].start - chunks[i].end < 0.4) chunks[i].end = chunks[i + 1].start;
  }
  return chunks;
}

function srtTime(sec: number) {
  const ms = Math.round(sec * 1000);
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  const pad = (n: number, l = 2) => String(n).padStart(l, "0");
  return `${pad(h)}:${pad(m)}:${pad(s)},${pad(ms % 1000, 3)}`;
}

export function toSrt(caps: Caption[]) {
  return caps.map((c, i) => `${i + 1}\n${srtTime(c.start)} --> ${srtTime(c.end)}\n${c.text}\n`).join("\n");
}

// ───────────────────────── ritmo (Fase 23) ─────────────────────────

/** Velocidade, tom e volume da voz de uma cena conforme o ritmo (vozes locais só usam a velocidade). */
export function voiceTuning(templateRate: string, p: PaceProfile): { rate: string; pitch: string; volume: string } {
  return { rate: applyRate(templateRate, p.rateDelta), pitch: pitchString(p.pitchHz), volume: volumeString(p.volumePct) };
}

/** Respiro depois da cena: o do ritmo (o nível 3 mantém o respiro de antes). */
export function sceneGap(scene: { pace?: number }, basePace: number): number {
  const p = paceProfile(scenePace(scene, basePace));
  return p.level === 3 ? GAP_SEC : p.gapSec;
}

// ───────────────────────── etapa ─────────────────────────

export async function voice(ctx: StepContext) {
  const timelineFile = path.join(ctx.dir, "timeline.json");
  if (exists(timelineFile) && exists(path.join(ctx.dir, "narration.wav"))) {
    ctx.log("Narração já pronta (retomando).");
    return;
  }
  const scenes = readJson<ScenesFile>(path.join(ctx.dir, "scenes.json")).scenes;
  const audioDir = path.join(ctx.dir, "audio");
  fs.mkdirSync(audioDir, { recursive: true });

  // 1) voz por cena: edge-tts (MP3, online, com tempo de cada palavra) ou local Kokoro/Piper (WAV, sem internet).
  //    Pula o que já existe (retomada; o Short recortado de um vídeo longo já chega com o áudio das cenas).
  const { engine, voice: engineVoice } = parseVoiceId(ctx.template.voiceId);
  const ext = engine === "edge" ? "mp3" : "wav";
  const existing = (id: string) => ["mp3", "wav"].map((e) => path.join(audioDir, `${id}.${e}`)).find((f) => exists(f) && fs.existsSync(path.join(audioDir, `${id}.words.json`)));
  // ritmo (Fase 23): cada cena fala na velocidade/tom/volume do seu ritmo (marcado no roteiro ou o base do molde)
  const basePace = ctx.template.editStyle.pace;
  const FPS = videoFps(ctx);
  const items = scenes.map((s) => {
    const p = paceProfile(scenePace(s, basePace));
    return {
      id: s.id,
      text: s.narration,
      audio: existing(s.id) ?? path.join(audioDir, `${s.id}.${ext}`),
      words: path.join(audioDir, `${s.id}.words.json`),
      ...voiceTuning(ctx.template.voiceRate, p),
    };
  });
  const missing = items.filter((it) => !exists(it.audio) || !fs.existsSync(it.words));
  if (missing.length) {
    if (engine !== "edge" && !localVoiceReady(ctx.template.voiceId))
      throw new Error(engine === "studio" ? "As vozes do Estúdio não estão instaladas neste PC. Dê dois cliques em Instalar-Vozes.bat na pasta do Gênio — ou troque a voz no molde." : `Os arquivos da voz local ${ctx.template.voiceId} não estão em data/models (veja docs/PENDENTE.md) — ou troque a voz no molde.`);
    const tasksFile = path.join(audioDir, "tasks.json");
    const engineLabel = engine === "edge" ? "edge-tts" : engine === "studio" ? "a voz do Estúdio" : engine === "kokoro" ? "Kokoro (local)" : "Piper (local)";
    if (engine === "edge") writeJson(tasksFile, { voice: engineVoice, rate: ctx.template.voiceRate, items: missing.map((it) => ({ ...it, mp3: it.audio })) });
    else if (engine === "studio")
      writeJson(tasksFile, {
        ...studioTask(engineVoice, ctx.template.voiceRate, ctx.template.language, ctx.job.id),
        items: missing.map((it) => ({ ...it, text: speechText(it.text, ctx.template.language), tokens: speechTokens(it.text, ctx.template.language) })),
      });
    else writeJson(tasksFile, { engine, voice: engineVoice, rate: ctx.template.voiceRate, models: MODELS_DIR, items: missing });
    const rates = [...new Set(missing.map((it) => it.rate))].join(" / ");
    ctx.log(`Gerando a voz com ${engineLabel} (${engineVoice}, velocidade ${rates} conforme o ritmo) de ${missing.length} cena(s)…`);
    let done = 0;
    const fails: string[] = [];
    const script = path.join(ROOT_DIR, "worker", engine === "edge" ? "tts.py" : engine === "studio" ? "tts_studio.py" : "tts_local.py");
    const r = await runProc(engine === "studio" ? STUDIO_PYTHON : "python", [script, tasksFile], {
      timeoutMs: (engine === "studio" ? 240 : 90) * 60_000,
      signal: ctx.signal,
      onStdoutLine: (line) => {
        if (line.startsWith("OK ")) ctx.progress((++done / missing.length) * 0.7);
        else if (line.startsWith("FAIL ")) fails.push(line.slice(5));
      },
    });
    ctx.checkCancelled();
    if (r.code !== 0) {
      if (r.error) throw new Error(`Python não encontrado (${r.error}).`);
      if (/No module named .?edge_tts/.test(r.stderr)) throw new Error("edge-tts não instalado. No PowerShell: pip install edge-tts");
      if (/No module named .?(kokoro_onnx|piper|soundfile)/.test(r.stderr)) throw new Error("Voz local não instalada. No PowerShell: pip install kokoro-onnx soundfile piper-tts");
      throw new Error(`${engineLabel} falhou em ${fails.length || "algumas"} cena(s): ${(fails[0] ?? r.stderr.trim().slice(-400)) || `código ${r.code}`}`);
    }
  } else ctx.log("Áudio de todas as cenas já existe (reaproveitado).");

  // 2) tempos: cada cena dura a fala + respiro, em frames inteiros
  const timeline: TimelineScene[] = [];
  const captions: Caption[] = [];
  const wavDir = path.join(audioDir, "wav");
  fs.mkdirSync(wavDir, { recursive: true });
  // silêncio antes da revelação (marcado pelo roteiro): onde a fala de cada cena é cortada
  const pause = ctx.format === "short" ? REVEAL_PAUSE.short : REVEAL_PAUSE.long;
  const cuts = scenes.map((s, i) => (s.reveal ? revealCut(readJson<Word[]>(items[i].words), s.reveal) : null));
  const reveals: Reveal[] = [];
  const allowed = (at: number) => (ctx.format === "short" ? !reveals.length : !reveals.length || at - reveals[reveals.length - 1].end >= REVEAL_EVERY);
  const hookLead = ctx.format !== "short" && scenes[0]?.visual.punch && readDocLook(ctx.dir) ? HOOK_LEAD : 0;
  let frame = 0;
  for (let i = 0; i < scenes.length; i++) {
    ctx.checkCancelled();
    const s = scenes[i];
    const mp3 = items[i].audio;
    const rawSec = await mediaDuration(mp3);
    const at0 = frame / FPS;
    // pausa no meio da fala desta cena
    const cut = cuts[i] && allowed(at0) ? cuts[i]! : 0;
    // documentário: a pergunta da 1ª cena já está na tela antes de a voz começar
    const lead = i === 0 && hookLead ? hookLead : 0;
    const audioSec = lead + rawSec + (cut ? pause : 0);
    if (cut) reveals.push({ start: at0 + lead + cut, end: at0 + lead + cut + pause, scene: s.id });
    // a cena seguinte começa pela revelação: a pausa fica no fim desta, com a imagem parada
    const hold = i + 1 < scenes.length && cuts[i + 1] === 0 && allowed(at0 + audioSec);
    // respiro conforme o ritmo da cena; Shorts têm ritmo rápido: quase sem pausa entre as cenas
    const gap = ctx.format === "short" ? 0.12 : sceneGap(scenes[i], basePace);
    const extra = i === scenes.length - 1 ? (ctx.format === "short" ? 0.8 : TAIL_SEC) : gap + (hold ? pause : 0);
    const durationInFrames = Math.ceil((audioSec + extra) * FPS);
    const D = durationInFrames / FPS;
    if (hold) reveals.push({ start: at0 + audioSec + 0.05, end: at0 + D, scene: scenes[i + 1].id });
    // WAV com a duração exata da cena (fala + silêncio) — juntando todos, o áudio bate com o vídeo frame a frame
    const wav = path.join(wavDir, wavName(s.id, FPS)); // a duração exata depende do fps (Fase 24)
    if (!exists(wav)) {
      // acabamento de estúdio (lib/voiceMaster.ts); no ritmo rápido a voz fica um pouco mais presente
      const master = await masterFilter(mp3, (parseInt(items[i].volume, 10) || 0) / 8, ctx.signal);
      const fit = `${lead ? `adelay=${Math.round(lead * 1000)}:all=1,` : ""}apad=whole_dur=${D.toFixed(6)},atrim=0:${D.toFixed(6)}`;
      const c = cut.toFixed(3);
      const chain = cut
        ? `[0:a]aresample=${SAMPLE_RATE},aformat=channel_layouts=mono,${master},asplit[x][y];[x]atrim=0:${c},afade=t=out:st=${Math.max(0, cut - 0.03).toFixed(3)}:d=0.03,apad=pad_dur=${pause}[a];[y]atrim=${c},asetpts=PTS-STARTPTS,afade=t=in:d=0.02[b];[a][b]concat=n=2:v=0:a=1,${fit}[o]`
        : `[0:a]${master},${fit}[o]`;
      await ffmpeg(["-i", mp3, "-filter_complex", chain, "-map", "[o]", "-ar", String(SAMPLE_RATE), "-ac", "1", "-c:a", "pcm_s16le", wav], { signal: ctx.signal });
    }
    const words = readJson<Word[]>(items[i].words).map((w) => (cut && w.start >= cut - 0.02 ? { ...w, start: w.start + pause, end: w.end + pause } : w)).map((w) => (lead ? { ...w, start: w.start + lead, end: w.end + lead } : w));
    captions.push(...buildCaptions(s.narration, words, frame / FPS, audioSec));
    timeline.push({ id: s.id, startFrame: frame, durationInFrames, audioSec, audioFile: path.relative(ctx.dir, mp3) });
    frame += durationInFrames;
    ctx.progress(0.7 + ((i + 1) / scenes.length) * 0.2);
  }

  // 3) narração única
  const listFile = path.join(wavDir, "list.txt");
  fs.writeFileSync(listFile, timeline.map((t) => `file '${path.join(wavDir, wavName(t.id, FPS)).replace(/\\/g, "/").replace(/'/g, "'\\''")}'`).join("\n"), "utf8");
  const narration = path.join(ctx.dir, "narration.wav");
  await ffmpeg(["-f", "concat", "-safe", "0", "-i", listFile, "-c", "copy", narration], { signal: ctx.signal });

  const durationSec = frame / FPS;
  writeJson(path.join(ctx.dir, "subtitles.json"), captions);
  fs.writeFileSync(path.join(ctx.dir, "subtitles.srt"), toSrt(captions), "utf8");
  writeJson(timelineFile, { fps: FPS, totalFrames: frame, durationSec, scenes: timeline, ...(reveals.length ? { reveals } : {}) } satisfies Timeline);
  const mm = Math.floor(durationSec / 60);
  const ss = Math.round(durationSec % 60);
  ctx.log(`Narração pronta: ${mm} min ${ss} s, ${captions.length} legendas${reveals.length ? `, ${reveals.length} silêncio(s) antes de revelação` : ""}.`);
}
