// Leitura/gravação de data/jobs/<id>/thumbnails.json (só fs, sem Remotion: seguro para as rotas do Next).
import fs from "node:fs";
import path from "node:path";
import type { ThumbnailsFile } from "./thumbnailSchema";

export const thumbsFile = (dir: string) => path.join(dir, "thumbnails.json");

export function readThumbs(dir: string): ThumbnailsFile | null {
  try {
    return JSON.parse(fs.readFileSync(thumbsFile(dir), "utf8")) as ThumbnailsFile;
  } catch {
    return null;
  }
}

export function writeThumbs(dir: string, data: ThumbnailsFile) {
  const f = thumbsFile(dir);
  fs.writeFileSync(`${f}.tmp`, JSON.stringify(data, null, 2), "utf8");
  fs.renameSync(`${f}.tmp`, f);
}
