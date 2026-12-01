// Edição de thumbnails pela aba Upload (lado do servidor Next): refazer uma opção com texto/imagem novos
// (num processo separado com o Remotion) e importar uma imagem enviada pelo dono.
import fs from "node:fs";
import path from "node:path";
import { jobDir } from "./jobs";
import { ROOT_DIR } from "./paths";
import { ffmpeg, mediaSize, runProc } from "./proc";
import { MAX_THUMB_BYTES, type ThumbOption, type ThumbOptionInput } from "./thumbnailSchema";
import { readThumbs, writeThumbs } from "./thumbnailStore";
import { getVideo, updateVideo, type Video } from "./videos";

function syncVideoOptions(video: Video, dir: string, selectFile?: string) {
  const data = readThumbs(dir);
  if (!data) return;
  const files = data.options.map((o) => path.join(dir, o.file));
  updateVideo(video.id, {
    thumbnailOptions: files,
    ...(selectFile ? { thumbnailPath: path.join(dir, selectFile) } : {}),
  });
}

/** Salva a opção editada e renderiza de novo (até ~3 min na primeira vez, por causa do bundle). */
export async function rerenderOption(video: Video, index: number, input: ThumbOptionInput): Promise<ThumbOption> {
  if (!video.jobId) throw new Error("Vídeo sem job.");
  const dir = jobDir(video.jobId);
  const data = readThumbs(dir);
  if (!data) throw new Error("Este vídeo ainda não tem thumbnails (gere na etapa Thumbnail).");
  let file: string;
  if (index >= 0 && index < data.options.length && !data.options[index].custom) {
    file = data.options[index].file;
    data.options[index] = { ...data.options[index], ...input };
  } else {
    // nova opção (ou a partir de uma imagem enviada): cria um arquivo novo
    index = data.options.length;
    file = `thumbnails/thumb-${index + 1}-${Date.now().toString(36)}.jpg`;
    data.options.push({ ...input, file });
  }
  writeThumbs(dir, data);
  const tsx = path.join(ROOT_DIR, "node_modules", "tsx", "dist", "cli.mjs");
  const r = await runProc(process.execPath, [tsx, path.join("scripts", "render-thumbnail.ts"), String(video.jobId), String(index)], {
    cwd: ROOT_DIR,
    timeoutMs: 4 * 60_000,
  });
  if (r.code !== 0) throw new Error(`Falha ao renderizar a thumbnail: ${(r.stderr || r.stdout || r.error || "").trim().slice(-500)}`);
  syncVideoOptions(getVideo(video.id)!, dir, file);
  return readThumbs(dir)!.options[index];
}

/** Importa uma imagem do dono: converte para JPG 1280x720 (corta para 16:9) com menos de 2 MB e seleciona. */
export async function importCustomThumbnail(video: Video, bytes: Buffer, originalName: string): Promise<ThumbOption> {
  if (!video.jobId) throw new Error("Vídeo sem job.");
  if (bytes.length > 25 * 1024 * 1024) throw new Error("Imagem grande demais (máx. 25 MB).");
  const dir = jobDir(video.jobId);
  const tdir = path.join(dir, "thumbnails");
  fs.mkdirSync(tdir, { recursive: true });
  const stamp = Date.now().toString(36);
  const ext = (path.extname(originalName).toLowerCase().match(/^\.(jpe?g|png|webp|gif|bmp)$/)?.[0] ?? ".img").slice(0, 6);
  const src = path.join(tdir, `upload-${stamp}${ext}`);
  const rel = `thumbnails/custom-${stamp}.jpg`;
  const out = path.join(dir, rel);
  fs.writeFileSync(src, bytes);
  try {
    if (!(await mediaSize(src))) throw new Error("Não consegui ler esta imagem (use JPG, PNG ou WEBP).");
    for (const q of [2, 4, 7]) {
      await ffmpeg(
        ["-i", src, "-frames:v", "1", "-vf", "scale=1280:720:force_original_aspect_ratio=increase:flags=lanczos,crop=1280:720,format=yuvj420p", "-q:v", String(q), out],
        { timeoutMs: 60_000 },
      );
      if (fs.statSync(out).size <= MAX_THUMB_BYTES) break;
    }
  } finally {
    fs.rmSync(src, { force: true });
  }
  const data = readThumbs(dir) ?? { options: [] };
  const opt: ThumbOption = {
    preset: "impacto",
    text: path.basename(originalName).slice(0, 60) || "imagem própria",
    highlight: "",
    subText: "",
    bigNumber: "",
    leftLabel: "",
    rightLabel: "",
    accent: "#ffd400",
    imageScene: null,
    image2Scene: null,
    file: rel,
    custom: true,
    renderedAt: new Date().toISOString(),
  };
  data.options.push(opt);
  writeThumbs(dir, data);
  syncVideoOptions(video, dir, rel);
  return opt;
}

/** Apaga uma opção (não deixa apagar a última). */
export function removeOption(video: Video, index: number) {
  if (!video.jobId) throw new Error("Vídeo sem job.");
  const dir = jobDir(video.jobId);
  const data = readThumbs(dir);
  if (!data || !data.options[index]) throw new Error("Opção não encontrada.");
  if (data.options.length <= 1) throw new Error("Precisa sobrar pelo menos uma thumbnail.");
  const [gone] = data.options.splice(index, 1);
  writeThumbs(dir, data);
  const goneAbs = path.join(dir, gone.file);
  if (path.dirname(goneAbs) === path.join(dir, "thumbnails")) fs.rmSync(goneAbs, { force: true });
  const selected = video.thumbnailPath === goneAbs ? data.options[0].file : undefined;
  syncVideoOptions(video, dir, selected);
}
