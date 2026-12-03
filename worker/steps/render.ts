// Etapa 5 — render: Remotion desenha o vídeo (sem som) em pedaços de 2 min (retomável, não trava em vídeos longos),
// o FFmpeg junta os pedaços e mistura narração + música de fundo com ducking (a música abaixa quando a voz fala).
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { getDb } from "../../lib/db";
import { getBundle, serveDir } from "../../lib/remotion";
import { listMusic } from "../../lib/music";
import { ffmpeg, mediaDuration } from "../../lib/proc";
import { getSetting, SETTING_KEYS } from "../../lib/settings";
import { updateJob } from "../../lib/jobs";
import { composeDescription } from "../../lib/metadataCompose";
import { updateVideo } from "../../lib/videos";
import type { Caption, RenderScene, ScenesFile, VideoProps } from "../../remotion/types";
import { regroupCaptions } from "../../remotion/captions/style";
import { allCues, buildSfxTrack, readJobSounds } from "../../lib/sfx";
import { ensureMusic, guessMood, isMusicMood } from "../../lib/musicSynth";
import { CATALOG_IDS, moodLabel, type SoundMood } from "../../lib/soundCatalog";
import { runJobSounds } from "./visuals";
import type { Research } from "./research";
import { learnedSpecForJob } from "../../lib/learnedStyles";
import { readJobPieces, stickPiecesFor } from "../../lib/stickLibrary";
import { exists, readJson, writeJson, type StepContext } from "../context";
import type { Timeline } from "./voice";
import type { VisualsFile } from "./visuals";

const CHUNK_SECONDS = 120; // 2 min por pedaço (em quadros: depende do fps do molde, Fase 24)

// ───────────────────────── props ─────────────────────────

export function buildProps(ctx: StepContext, baseUrl: string): VideoProps {
  const scenesFile = readJson<ScenesFile>(path.join(ctx.dir, "scenes.json"));
  const timeline = readJson<Timeline>(path.join(ctx.dir, "timeline.json"));
  const visuals = readJson<VisualsFile>(path.join(ctx.dir, "visuals.json"));
  const captions = readJson<Caption[]>(path.join(ctx.dir, "subtitles.json"));
  const cs = ctx.template.captionStyle;
  const styled = cs.preset !== "estilo" && (ctx.format === "short" || ctx.template.burnSubtitles);
  const byId = new Map(timeline.scenes.map((t) => [t.id, t]));
  const jobPieces = readJobPieces(ctx.dir);
  const url = (rel: string | undefined) => (rel ? `${baseUrl}/${rel.split(path.sep).join("/")}` : null);
  const scenes: RenderScene[] = scenesFile.scenes.map((s, i) => {
    const t = byId.get(s.id);
    if (!t) throw new Error(`Cena ${s.id} sem áudio (refaça a etapa Voz).`);
    const v = visuals[s.id];
    // palitinho (Fase 24): as receitas das peças novas da biblioteca que a cena usa vão junto
    const pieces = s.visual.stick ? stickPiecesFor(s.visual.stick, jobPieces) : [];
    return {
      index: i,
      id: s.id,
      chapterIndex: s.chapterIndex,
      chapterTitle: s.chapterTitle,
      isChapterStart: i === 0 || scenesFile.scenes[i - 1].chapterIndex !== s.chapterIndex,
      startFrame: t.startFrame,
      durationInFrames: t.durationInFrames,
      speechFrames: Math.min(t.durationInFrames, Math.ceil(t.audioSec * timeline.fps)),
      narration: s.narration,
      ...(s.pace ? { pace: s.pace } : {}),
      visual: pieces.length ? { ...s.visual, stick: { ...s.visual.stick!, pieces } } : s.visual,
      imageUrl: url(v?.image),
      blurUrl: url(v?.blur),
    };
  });
  return {
    style: ctx.style,
    format: ctx.format,
    edit: {
      transition: ctx.template.editStyle.transition,
      zoom: ctx.template.editStyle.zoom,
      ...(ctx.template.editStyle.pace !== 3 ? { pace: ctx.template.editStyle.pace } : {}),
      // movimento (Fase 24): só entra quando ligado (0 = props iguais às de antes)
      ...(ctx.template.editStyle.dynamics ? { dynamics: ctx.template.editStyle.dynamics } : {}),
    },
    fps: timeline.fps,
    width: ctx.format === "short" ? 1080 : 1920,
    height: ctx.format === "short" ? 1920 : 1080,
    totalFrames: timeline.totalFrames,
    title: scenesFile.title,
    burnSubtitles: ctx.template.burnSubtitles,
    // estilo de legenda do molde (Fase 29): só entra nas props se não for o do estilo visual — assim jobs antigos
    // continuam com o mesmo hash dos pedaços e o mesmo visual
    ...(styled ? { captionStyle: cs } : {}),
    // estilo aprendido (Fase 12): a receita vai junto (cópia guardada no job na 1ª vez)
    ...(ctx.style === "aprendido" ? { custom: learnedSpecForJob(ctx.dir, ctx.template.learnedStyleId) } : {}),
    scenes,
    captions: styled ? regroupCaptions(captions, cs.wordsPerLine) : captions,
  };
}

// ───────────────────────── pedaços que mudaram ─────────────────────────

const HASH_MARGIN = 60; // frames antes/depois do pedaço (transições olham a cena vizinha)

/**
 * Impressão digital de um pedaço [a, b]: tudo que pode mudar os quadros dele (props globais, cenas e legendas que
 * encostam no trecho, data/tamanho das imagens e versão do bundle). Igual ao do render anterior = reaproveita.
 */
export function chunkHash(props: VideoProps, dir: string, serveUrl: string, a: number, b: number): string {
  const { scenes, captions, totalFrames: _total, ...global } = props;
  void _total; // a duração total só muda o tamanho da composição, não os quadros deste trecho
  const lo = a - HASH_MARGIN;
  const hi = b + HASH_MARGIN;
  const fileSig = (rel: string | null) => {
    if (!rel) return null;
    try {
      const st = fs.statSync(path.join(dir, ...rel.replace(/^\.\//, "").split("/")));
      return `${Math.round(st.mtimeMs)}:${st.size}`;
    } catch {
      return "missing";
    }
  };
  const near = scenes
    .filter((s) => s.startFrame <= hi && s.startFrame + s.durationInFrames - 1 >= lo)
    .map((s) => ({ ...s, imageSig: fileSig(s.imageUrl), blurSig: fileSig(s.blurUrl) }));
  const fps = props.fps;
  const caps = captions.filter((c) => c.end * fps >= lo && c.start * fps <= hi);
  return crypto
    .createHash("sha1")
    .update(JSON.stringify({ serveUrl, a, b, global, near, caps }))
    .digest("hex");
}

// ───────────────────────── música ─────────────────────────

/** Escolhe faixas da pasta (ordem embaralhada pelo id do job) até cobrir a duração do vídeo. */
async function pickMusic(jobId: number, durationSec: number, mood?: string): Promise<string[]> {
  const all = listMusic(mood);
  if (!all.length) return [];
  const start = jobId % all.length;
  const ordered = [...all.slice(start), ...all.slice(0, start)];
  const picked: string[] = [];
  let total = 0;
  for (let i = 0; total < durationSec + 5 && i < 200; i++) {
    const f = ordered[i % ordered.length];
    let d = 0;
    try {
      d = await mediaDuration(f);
    } catch {
      continue;
    }
    if (d < 5) continue;
    picked.push(f);
    total += d;
  }
  return picked;
}

/** Clima da trilha (Fase 25): o do molde; "auto" = o que o roteiro escolheu; senão, adivinhado pelo nicho/título. */
export function musicMoodFor(ctx: StepContext): SoundMood {
  const fixed = ctx.template.editStyle.musicMood;
  if (isMusicMood(fixed)) return fixed;
  let scenesMood: string | undefined;
  let text = `${ctx.template.niche} ${ctx.template.goal}`;
  try {
    const sf = readJson<ScenesFile>(path.join(ctx.dir, "scenes.json"));
    scenesMood = sf.musicMood;
    text += ` ${sf.title}`;
  } catch {
    /* sem roteiro */
  }
  if (isMusicMood(scenesMood)) return scenesMood;
  try {
    const r = readJson<Research>(path.join(ctx.dir, "research.json"));
    text += ` ${r.workingTitle} ${r.summary}`;
  } catch {
    /* sem pesquisa */
  }
  return guessMood(text, ctx.style === "palitinho");
}

/**
 * Música de fundo (Fase 25): pasta do dono (preferindo a subpasta do clima) e/ou trilha gerada em código no clima.
 * loop = a faixa gerada é repetida pelo FFmpeg até cobrir o vídeo (o loop emenda sem corte).
 */
export async function chooseMusic(ctx: StepContext, durationSec: number): Promise<{ tracks: string[]; loop: boolean; mood: SoundMood | null }> {
  const source = ctx.template.editStyle.musicSource ?? "auto";
  if (source === "nenhuma") return { tracks: [], loop: false, mood: null };
  const mood = musicMoodFor(ctx);
  if (source !== "gerada") {
    const tracks = await pickMusic(ctx.job.id, durationSec, mood);
    if (tracks.length || source === "pasta") return { tracks, loop: false, mood };
  }
  try {
    return { tracks: [await ensureMusic(mood, ctx.job.id)], loop: true, mood };
  } catch (e) {
    ctx.log(`Não consegui gerar a trilha (${e instanceof Error ? e.message.slice(0, 200) : String(e)}); seguindo sem música.`, "warn");
    return { tracks: [], loop: false, mood };
  }
}

/**
 * Trilha de efeitos sonoros: os marcados pelo roteiro (Fase 25, na palavra certa) + os do ritmo (Fase 23: whoosh
 * nas trocas e impacto no clímax). Falhar aqui não para o vídeo.
 */
async function sfxTrack(ctx: StepContext, durationSec: number): Promise<string | null> {
  if (ctx.template.editStyle.soundEffects === false) return null;
  try {
    const scenesFile = readJson<ScenesFile>(path.join(ctx.dir, "scenes.json"));
    const timeline = readJson<Timeline>(path.join(ctx.dir, "timeline.json"));
    // sons novos que ficaram pendentes (limite do Pro na etapa Imagens): tenta de novo agora
    const needsCustom = scenesFile.scenes.some((s) => s.sfx?.some((x) => !CATALOG_IDS.has(x.id)));
    if (needsCustom && readJobSounds(ctx.dir)?.status !== "done") await runJobSounds(ctx);
    const jobSounds = readJobSounds(ctx.dir);
    const captions = exists(path.join(ctx.dir, "subtitles.json")) ? readJson<Caption[]>(path.join(ctx.dir, "subtitles.json")) : [];
    const byId = new Map(timeline.scenes.map((t) => [t.id, t]));
    const scenes = scenesFile.scenes
      .filter((s) => byId.has(s.id))
      .map((s) => ({
        startSec: byId.get(s.id)!.startFrame / timeline.fps,
        audioSec: byId.get(s.id)!.audioSec,
        pace: s.pace,
        chapterIndex: s.chapterIndex,
        sfx: s.sfx,
        narration: s.narration,
      }));
    const cues = allCues(scenes, captions, ctx.template.editStyle.pace, jobSounds);
    const out = await buildSfxTrack(cues, durationSec, path.join(ctx.dir, "sfx.wav"), ctx.signal, jobSounds);
    if (out) {
      const auto = cues.filter((c) => c.auto);
      const marked = cues.filter((c) => !c.auto);
      ctx.log(
        `Efeitos sonoros do ritmo: ${auto.filter((c) => c.kind === "whoosh").length} whoosh, ${auto.filter((c) => c.kind === "impact").length} impacto(s)` +
          (marked.length ? `; marcados pelo roteiro: ${marked.length} (${[...new Set(marked.map((c) => c.kind))].join(", ")}).` : "."),
      );
    }
    return out;
  } catch (e) {
    if (ctx.signal.aborted) throw e;
    ctx.log(`Efeitos sonoros não entraram (${e instanceof Error ? e.message.slice(0, 200) : String(e)}); seguindo sem eles.`, "warn");
    return null;
  }
}

const SFX_VOLUME = 0.35;

export async function mixAudio(ctx: StepContext, silent: string, out: string, durationSec: number) {
  const narration = path.join(ctx.dir, "narration.wav");
  const music = await chooseMusic(ctx, durationSec);
  const tracks = music.tracks;
  const sfx = await sfxTrack(ctx, durationSec);
  const vol = ctx.template.editStyle.musicVolume ?? (Number(getSetting(SETTING_KEYS.musicVolume) ?? "0.18") || 0.18);
  const fmt = "aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo";
  const D = durationSec.toFixed(3);
  const args = ["-i", silent, "-i", narration];
  for (const t of tracks) args.push(...(music.loop ? ["-stream_loop", "-1"] : []), "-i", t);
  const sfxIn = sfx ? tracks.length + 2 : -1;
  if (sfx) args.push("-i", sfx);
  const sfxChain = sfx ? `[${sfxIn}:a]${fmt},volume=${SFX_VOLUME}[fx]` : "";
  let filter: string;
  if (tracks.length) {
    const ins = tracks.map((_, i) => `[${i + 2}:a]${fmt}[m${i}]`).join(";");
    const cat = tracks.map((_, i) => `[m${i}]`).join("");
    filter = [
      `[1:a]${fmt},asplit=2[voice][sc]`,
      ins,
      `${cat}concat=n=${tracks.length}:v=0:a=1,volume=${vol},atrim=0:${D},afade=t=in:d=2,afade=t=out:st=${Math.max(0, durationSec - 4).toFixed(3)}:d=4[mus]`,
      `[mus][sc]sidechaincompress=threshold=0.02:ratio=8:attack=20:release=450[ducked]`,
      ...(sfx ? [sfxChain] : []),
      `[voice][ducked]${sfx ? "[fx]" : ""}amix=inputs=${sfx ? 3 : 2}:duration=first:normalize=0,alimiter=limit=0.95[aout]`,
    ].join(";");
    ctx.log(
      music.loop
        ? `Música gerada em código: clima ${moodLabel(music.mood ?? "")} (volume ${vol}, com ducking).`
        : `Música: ${tracks.map((t) => path.basename(t)).join(", ")} (volume ${vol}, com ducking${music.mood ? `, clima ${moodLabel(music.mood)}` : ""}).`,
    );
  } else {
    filter = sfx
      ? [`[1:a]${fmt}[voice]`, sfxChain, `[voice][fx]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.95[aout]`].join(";")
      : `[1:a]${fmt},alimiter=limit=0.95[aout]`;
    if (ctx.template.editStyle.musicSource === "nenhuma") ctx.log("Sem música de fundo (escolha do molde).");
    else ctx.log("Sem música de fundo: a pasta de músicas está vazia (veja docs/PENDENTE.md).", "warn");
  }
  await ffmpeg(
    [...args, "-filter_complex", filter, "-map", "0:v", "-map", "[aout]", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-t", D, "-movflags", "+faststart", out],
    { signal: ctx.signal, timeoutMs: 60 * 60_000 },
  );
}

// ───────────────────────── etapa ─────────────────────────

export async function render(ctx: StepContext) {
  const final = path.join(ctx.dir, "video.mp4");
  const timeline = readJson<Timeline>(path.join(ctx.dir, "timeline.json"));
  if (exists(final)) {
    ctx.log("Vídeo já renderizado (retomando).");
    await finishVideo(ctx, final, timeline.durationSec);
    return;
  }
  const { renderMedia, selectComposition, makeCancelSignal } = await import("@remotion/renderer");
  const server = await serveDir(ctx.dir);
  const { cancel, cancelSignal } = makeCancelSignal();
  const onAbort = () => cancel();
  ctx.signal.addEventListener("abort", onAbort);
  try {
    const serveUrl = await getBundle((m) => ctx.log(m));
    const inputProps = buildProps(ctx, server.url);
    writeJson(path.join(ctx.dir, "props.json"), buildProps(ctx, "."));
    const composition = await selectComposition({ serveUrl, id: "Main", inputProps, logLevel: "error" });
    const total = composition.durationInFrames;
    const partsDir = path.join(ctx.dir, "render");
    fs.mkdirSync(partsDir, { recursive: true });
    const chunks: [number, number][] = [];
    const chunkFrames = Math.round(CHUNK_SECONDS * inputProps.fps);
    for (let a = 0; a < total; a += chunkFrames) chunks.push([a, Math.min(total, a + chunkFrames) - 1]);
    const concurrency = Math.max(1, Math.min(6, Math.floor(os.cpus().length / 2)));
    ctx.log(`Renderizando ${total} frames (${(total / inputProps.fps / 60).toFixed(1)} min a ${inputProps.fps} qps, estilo ${ctx.style}) em ${chunks.length} pedaço(s), ${concurrency} abas em paralelo…`);

    const files: string[] = [];
    const t0 = Date.now();
    // render/parts.json: hash de cada pedaço já feito. Depois de editar cenas, só os pedaços com hash diferente são refeitos.
    const partsFile = path.join(partsDir, "parts.json");
    const hadHashes = exists(partsFile);
    const hashes: Record<string, string> = hadHashes ? readJson<Record<string, string>>(partsFile) : {};
    const hashProps = buildProps(ctx, ".");
    let reused = 0;
    for (let c = 0; c < chunks.length; c++) {
      ctx.checkCancelled();
      const [a, b] = chunks[c];
      const name = `part-${String(c + 1).padStart(3, "0")}.mp4`;
      const file = path.join(partsDir, name);
      files.push(file);
      const hash = chunkHash(hashProps, ctx.dir, serveUrl, a, b);
      if (exists(file) && (hashes[name] === hash || (!hadHashes && !(name in hashes)))) {
        // mesmo hash = nada mudou; sem parts.json = retomada de um render antigo (de antes do editor de cenas)
        hashes[name] = hash;
        reused++;
        continue;
      }
      fs.rmSync(file, { force: true });
      const tmp = file.replace(/\.mp4$/, ".tmp.mp4");
      const c0 = Date.now();
      await renderMedia({
        composition,
        serveUrl,
        codec: "h264",
        inputProps,
        frameRange: [a, b],
        outputLocation: tmp,
        muted: true,
        crf: 20,
        x264Preset: "fast",
        pixelFormat: "yuv420p",
        concurrency,
        timeoutInMilliseconds: 180_000,
        cancelSignal,
        logLevel: "error",
        chromiumOptions: { gl: "angle" },
        onProgress: ({ progress }) => ctx.progress(((a + progress * (b - a + 1)) / total) * 0.95),
      });
      fs.renameSync(tmp, file);
      hashes[name] = hash;
      writeJson(partsFile, hashes);
      const secs = (Date.now() - c0) / 1000;
      ctx.log(`Pedaço ${c + 1}/${chunks.length} pronto em ${Math.round(secs)} s (${((b - a + 1) / secs).toFixed(1)} frames/s).`);
    }

    writeJson(partsFile, hashes);
    if (reused) ctx.log(`${reused} de ${chunks.length} pedaço(s) não mudaram e foram reaproveitados.`);
    // junta os pedaços (sem recodificar) e mistura o áudio
    ctx.checkCancelled();
    const silent = path.join(ctx.dir, "video_silent.mp4");
    const list = path.join(partsDir, "list.txt");
    fs.writeFileSync(list, files.map((f) => `file '${f.replace(/\\/g, "/").replace(/'/g, "'\\''")}'`).join("\n"), "utf8");
    await ffmpeg(["-f", "concat", "-safe", "0", "-i", list, "-c", "copy", silent], { signal: ctx.signal });
    ctx.progress(0.96);
    ctx.log("Mixando narração e música…");
    const tmpFinal = final.replace(/\.mp4$/, ".tmp.mp4");
    await mixAudio(ctx, silent, tmpFinal, timeline.durationSec);
    fs.renameSync(tmpFinal, final);
    fs.rmSync(silent, { force: true });
    ctx.log(`Render total: ${Math.round((Date.now() - t0) / 1000)} s.`);
  } finally {
    ctx.signal.removeEventListener("abort", onAbort);
    server.close();
  }
  await finishVideo(ctx, final, timeline.durationSec);
}

async function finishVideo(ctx: StepContext, file: string, expectedSec: number) {
  const dur = await mediaDuration(file);
  if (Math.abs(dur - expectedSec) > 2) ctx.log(`Duração final ${dur.toFixed(1)} s difere do esperado (${expectedSec.toFixed(1)} s).`, "warn");
  const sizeMb = fs.statSync(file).size / 1024 / 1024;
  const title = readJson<ScenesFile>(path.join(ctx.dir, "scenes.json")).title;
  updateJob(ctx.job.id, { video_path: file, duration_sec: dur, title });
  getDb()
    .prepare(
      `INSERT INTO videos (job_id, channel_id, title, video_path, duration_sec, status)
       VALUES (?, ?, ?, ?, ?, 'ready')
       ON CONFLICT(job_id) DO UPDATE SET title = COALESCE(videos.title, excluded.title), video_path = excluded.video_path,
         duration_sec = excluded.duration_sec, updated_at = datetime('now')`,
    )
    .run(ctx.job.id, ctx.template.channelId, title, file, dur);
  ctx.log(`Vídeo pronto: ${Math.floor(dur / 60)} min ${Math.round(dur % 60)} s, ${sizeMb.toFixed(0)} MB.`);
  // render de novo depois de editar cenas (os metadados já existem): remonta a descrição sem Claude,
  // com os capítulos nos tempos novos e os créditos das imagens trocadas. Título e tags ficam como estão.
  const metaFile = path.join(ctx.dir, "metadata.json");
  if (exists(metaFile)) {
    try {
      const meta = readJson<{ intro: string; hashtags: string[] }>(metaFile);
      const { description, chapters } = composeDescription(ctx.dir, ctx.template, meta.intro, meta.hashtags);
      writeJson(metaFile, { ...meta, description, chapters });
      const row = getDb().prepare("SELECT id FROM videos WHERE job_id = ?").get(ctx.job.id) as { id: number } | undefined;
      if (row) updateVideo(row.id, { description });
      ctx.log("Descrição remontada com os capítulos e créditos novos (título e tags mantidos).");
    } catch (e) {
      ctx.log(`Não consegui remontar a descrição: ${e instanceof Error ? e.message : String(e)}`, "warn");
    }
  }
}
