// Thumbnails de um job: opções em data/jobs/<id>/thumbnails.json e imagens em thumbnails/*.jpg.
// Renderizadas com renderStill do Remotion (composição "Thumbnail", 1280x720). Usado pelo worker e pelo
// script scripts/render-thumbnail.ts (chamado pela aba Upload quando o dono edita o texto).
import fs from "node:fs";
import path from "node:path";
import type { ThumbnailProps } from "../remotion/types";
import { getBundle, serveDir } from "./remotion";
import { MAX_THUMB_BYTES, type ThumbOptionInput } from "./thumbnailSchema";

export * from "./thumbnailSchema";
export * from "./thumbnailStore";

/** Imagem da cena (se existir no job). */
function sceneImage(dir: string, sceneId: string | null): string | null {
  if (!sceneId || !/^s\d{3,4}$/.test(sceneId)) return null;
  const rel = `images/${sceneId}.jpg`;
  return fs.existsSync(path.join(dir, rel)) ? rel : null;
}

/** Primeira imagem disponível do job (reserva quando a cena escolhida não tem imagem). */
export function firstImageScene(dir: string): string | null {
  try {
    const f = fs
      .readdirSync(path.join(dir, "images"))
      .filter((n) => /^s\d+\.jpg$/.test(n))
      .sort()[0];
    return f ? f.replace(/\.jpg$/, "") : null;
  } catch {
    return null;
  }
}

/** Quadros da animação feitos para a miniatura (a pessoa fica à direita): lista em images/frames.json. */
function posterScenes(dir: string): string[] {
  try {
    const m = JSON.parse(fs.readFileSync(path.join(dir, "images", "frames.json"), "utf8")) as { poster?: string[] };
    return m.poster ?? [];
  } catch {
    return [];
  }
}

export function toProps(dir: string, o: ThumbOptionInput, baseUrl: string): ThumbnailProps {
  const img = sceneImage(dir, o.imageScene) ?? sceneImage(dir, firstImageScene(dir));
  const img2 = sceneImage(dir, o.image2Scene);
  const posters = posterScenes(dir);
  const right = (rel: string | null) => !!rel && posters.includes(path.basename(rel, ".jpg"));
  return {
    preset: o.preset,
    text: o.text,
    highlight: o.highlight,
    subText: o.subText,
    bigNumber: o.bigNumber,
    leftLabel: o.leftLabel,
    rightLabel: o.rightLabel,
    accent: o.accent,
    imageUrl: img ? `${baseUrl}/${img}` : null,
    image2Url: img2 ? `${baseUrl}/${img2}` : null,
    ...(posters.length ? { focus: [right(img), right(img2)] as [boolean, boolean] } : {}),
  };
}

/**
 * Renderiza várias opções (abre o servidor e o bundle uma vez só). Cada uma vira um JPG 1280x720 < 2 MB.
 * `outFiles[i]` é relativo à pasta do job.
 */
export async function renderThumbnails(
  dir: string,
  items: { option: ThumbOptionInput; file: string }[],
  opts: { log?: (m: string) => void; signal?: AbortSignal } = {},
) {
  const log = opts.log ?? (() => {});
  const { renderStill, selectComposition, makeCancelSignal } = await import("@remotion/renderer");
  const serveUrl = await getBundle(log);
  const server = await serveDir(dir);
  const { cancel, cancelSignal } = makeCancelSignal();
  const onAbort = () => cancel();
  opts.signal?.addEventListener("abort", onAbort);
  try {
    for (const { option, file } of items) {
      const out = path.join(dir, file);
      fs.mkdirSync(path.dirname(out), { recursive: true });
      const inputProps = toProps(dir, option, server.url);
      const composition = await selectComposition({ serveUrl, id: "Thumbnail", inputProps, logLevel: "error" });
      for (const quality of [90, 80, 70]) {
        const tmp = out.replace(/\.jpg$/, ".tmp.jpg");
        await renderStill({
          composition,
          serveUrl,
          inputProps,
          output: tmp,
          frame: 0,
          imageFormat: "jpeg",
          jpegQuality: quality,
          overwrite: true,
          cancelSignal,
          logLevel: "error",
          timeoutInMilliseconds: 90_000,
          chromiumOptions: { gl: "angle" },
        });
        const size = fs.statSync(tmp).size;
        fs.renameSync(tmp, out);
        if (size <= MAX_THUMB_BYTES) break;
      }
    }
  } finally {
    opts.signal?.removeEventListener("abort", onAbort);
    server.close();
  }
}
