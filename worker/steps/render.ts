// Etapa 5 — render: Remotion desenha o vídeo (sem som) em pedaços de 2 min (retomável, não trava em vídeos longos),
// o FFmpeg junta os pedaços e mistura narração + música de fundo com ducking (a música abaixa quando a voz fala).
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import type { AddressInfo } from "node:net";
import { getDb } from "../../lib/db";
import { ROOT_DIR } from "../../lib/paths";
import { listMusic } from "../../lib/music";
import { ffmpeg, mediaDuration } from "../../lib/proc";
import { getSetting, SETTING_KEYS } from "../../lib/settings";
import { updateJob } from "../../lib/jobs";
import type { Caption, RenderScene, ScenesFile, VideoProps } from "../../remotion/types";
import { exists, readJson, writeJson, type StepContext } from "../context";
import type { Timeline } from "./voice";
import type { VisualsFile } from "./visuals";

const CHUNK_FRAMES = 30 * 120; // 2 min por pedaço

// ───────────────────────── servidor local de arquivos (imagens do job → Remotion) ─────────────────────────

const MIME: Record<string, string> = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".mp3": "audio/mpeg" };

function serveDir(root: string): Promise<{ url: string; close: () => void }> {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const rel = decodeURIComponent((req.url ?? "/").split("?")[0]).replace(/^\/+/, "");
      const full = path.resolve(root, rel);
      if (!full.startsWith(path.resolve(root) + path.sep) || !fs.existsSync(full) || !fs.statSync(full).isFile()) {
        res.writeHead(404).end();
        return;
      }
      res.writeHead(200, {
        "Content-Type": MIME[path.extname(full).toLowerCase()] ?? "application/octet-stream",
        "Access-Control-Allow-Origin": "*",
        "Cache-Control": "max-age=3600",
      });
      fs.createReadStream(full).pipe(res);
    });
    server.listen(0, "127.0.0.1", () => {
      const port = (server.address() as AddressInfo).port;
      resolve({ url: `http://127.0.0.1:${port}`, close: () => server.close() });
    });
  });
}

// ───────────────────────── bundle do Remotion (uma vez por processo) ─────────────────────────

let bundlePromise: Promise<string> | null = null;
let bundleStamp = 0;

/** Data da última alteração em remotion/ (para refazer o bundle se um estilo mudar com o worker ligado). */
function remotionStamp(): number {
  let max = 0;
  const walk = (dir: string) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else max = Math.max(max, fs.statSync(p).mtimeMs);
    }
  };
  try {
    walk(path.join(ROOT_DIR, "remotion"));
  } catch {}
  return max;
}

export function getBundle(log: (m: string) => void): Promise<string> {
  const stamp = remotionStamp();
  if (bundlePromise && stamp !== bundleStamp) {
    log("Os estilos do Remotion mudaram: refazendo o bundle…");
    bundlePromise = null;
  }
  if (!bundlePromise) {
    bundleStamp = stamp;
    log("Preparando o Remotion (bundle, só na primeira vez)…");
    bundlePromise = import("@remotion/bundler")
      .then(({ bundle }) =>
        bundle({
          entryPoint: path.join(ROOT_DIR, "remotion", "index.ts"),
          outDir: path.join(os.tmpdir(), `genio-remotion-${process.pid}-${Math.round(stamp)}`),
        }),
      )
      .catch((e) => {
        bundlePromise = null;
        throw e;
      });
  }
  return bundlePromise;
}

// ───────────────────────── props ─────────────────────────

export function buildProps(ctx: StepContext, baseUrl: string): VideoProps {
  const scenesFile = readJson<ScenesFile>(path.join(ctx.dir, "scenes.json"));
  const timeline = readJson<Timeline>(path.join(ctx.dir, "timeline.json"));
  const visuals = readJson<VisualsFile>(path.join(ctx.dir, "visuals.json"));
  const captions = readJson<Caption[]>(path.join(ctx.dir, "subtitles.json"));
  const byId = new Map(timeline.scenes.map((t) => [t.id, t]));
  const url = (rel: string | undefined) => (rel ? `${baseUrl}/${rel.split(path.sep).join("/")}` : null);
  const scenes: RenderScene[] = scenesFile.scenes.map((s, i) => {
    const t = byId.get(s.id);
    if (!t) throw new Error(`Cena ${s.id} sem áudio (refaça a etapa Voz).`);
    const v = visuals[s.id];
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
      visual: s.visual,
      imageUrl: url(v?.image),
      blurUrl: url(v?.blur),
    };
  });
  return {
    style: ctx.style,
    fps: timeline.fps,
    width: 1920,
    height: 1080,
    totalFrames: timeline.totalFrames,
    title: scenesFile.title,
    burnSubtitles: ctx.template.burnSubtitles,
    scenes,
    captions,
  };
}

// ───────────────────────── música ─────────────────────────

/** Escolhe faixas (ordem embaralhada pelo id do job) até cobrir a duração do vídeo. */
async function pickMusic(jobId: number, durationSec: number): Promise<string[]> {
  const all = listMusic();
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

async function mixAudio(ctx: StepContext, silent: string, out: string, durationSec: number) {
  const narration = path.join(ctx.dir, "narration.wav");
  const tracks = await pickMusic(ctx.job.id, durationSec);
  const vol = Number(getSetting(SETTING_KEYS.musicVolume) ?? "0.18") || 0.18;
  const fmt = "aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo";
  const D = durationSec.toFixed(3);
  const args = ["-i", silent, "-i", narration];
  let filter: string;
  if (tracks.length) {
    for (const t of tracks) args.push("-i", t);
    const ins = tracks.map((_, i) => `[${i + 2}:a]${fmt}[m${i}]`).join(";");
    const cat = tracks.map((_, i) => `[m${i}]`).join("");
    filter = [
      `[1:a]${fmt},asplit=2[voice][sc]`,
      ins,
      `${cat}concat=n=${tracks.length}:v=0:a=1,volume=${vol},atrim=0:${D},afade=t=in:d=2,afade=t=out:st=${Math.max(0, durationSec - 4).toFixed(3)}:d=4[mus]`,
      `[mus][sc]sidechaincompress=threshold=0.02:ratio=8:attack=20:release=450[ducked]`,
      `[voice][ducked]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.95[aout]`,
    ].join(";");
    ctx.log(`Música: ${tracks.map((t) => path.basename(t)).join(", ")} (volume ${vol}, com ducking).`);
  } else {
    filter = `[1:a]${fmt},alimiter=limit=0.95[aout]`;
    ctx.log("Sem música de fundo: a pasta assets/music está vazia (veja docs/PENDENTE.md).", "warn");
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
    for (let a = 0; a < total; a += CHUNK_FRAMES) chunks.push([a, Math.min(total, a + CHUNK_FRAMES) - 1]);
    const concurrency = Math.max(1, Math.min(6, Math.floor(os.cpus().length / 2)));
    ctx.log(`Renderizando ${total} frames (${(total / 30 / 60).toFixed(1)} min, estilo ${ctx.style}) em ${chunks.length} pedaço(s), ${concurrency} abas em paralelo…`);

    const files: string[] = [];
    const t0 = Date.now();
    for (let c = 0; c < chunks.length; c++) {
      ctx.checkCancelled();
      const [a, b] = chunks[c];
      const file = path.join(partsDir, `part-${String(c + 1).padStart(3, "0")}.mp4`);
      files.push(file);
      if (exists(file)) continue;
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
      const secs = (Date.now() - c0) / 1000;
      ctx.log(`Pedaço ${c + 1}/${chunks.length} pronto em ${Math.round(secs)} s (${((b - a + 1) / secs).toFixed(1)} frames/s).`);
    }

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
       ON CONFLICT(job_id) DO UPDATE SET title = excluded.title, video_path = excluded.video_path,
         duration_sec = excluded.duration_sec, updated_at = datetime('now')`,
    )
    .run(ctx.job.id, ctx.template.channelId, title, file, dur);
  ctx.log(`Vídeo pronto: ${Math.floor(dur / 60)} min ${Math.round(dur % 60)} s, ${sizeMb.toFixed(0)} MB.`);
}
