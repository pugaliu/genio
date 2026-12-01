// Um vídeo pronto: detalhes para edição (thumbnails, imagens do vídeo, capítulos) e salvar edições.
import fs from "node:fs";
import path from "node:path";
import { connection, type NextRequest } from "next/server";
import { z } from "zod";
import { jobDir } from "@/lib/jobs";
import { routeId } from "@/lib/routeId";
import { LIMITS } from "@/lib/metadata";
import { readThumbs } from "@/lib/thumbnailStore";
import { getVideo, isEditable, updateVideo } from "@/lib/videos";

const notFound = () => Response.json({ error: "Vídeo não encontrado." }, { status: 404 });

function readJsonSafe<T>(file: string): T | null {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8")) as T;
  } catch {
    return null;
  }
}

export async function GET(_req: NextRequest, ctx: RouteContext<"/api/videos/[id]">) {
  await connection();
  const id = await routeId(ctx.params);
  const video = id ? getVideo(id) : null;
  if (!video || !video.jobId) return notFound();
  const dir = jobDir(video.jobId);
  const thumbs = readThumbs(dir)?.options ?? [];
  const meta = readJsonSafe<{ chapters: { start: number; title: string }[] }>(path.join(dir, "metadata.json"));
  const credits = readJsonSafe<{ scenes: string[]; title: string }[]>(path.join(dir, "credits.json")) ?? [];
  // imagens do vídeo (para trocar o fundo da thumbnail)
  const images = credits.flatMap((c) => c.scenes.map((s) => ({ scene: s, title: c.title }))).filter((i) => fs.existsSync(path.join(dir, "images", `${i.scene}.jpg`)));
  images.sort((a, b) => a.scene.localeCompare(b.scene));
  return Response.json({
    video,
    thumbnails: thumbs.map((o, index) => ({
      ...o,
      index,
      selected: video.thumbnailPath === path.join(dir, o.file),
      url: `/api/videos/${video.id}/asset?f=${encodeURIComponent(o.file)}&v=${encodeURIComponent(o.renderedAt ?? "")}`,
    })),
    images,
    chapters: meta?.chapters ?? [],
    limits: LIMITS,
  });
}

const Patch = z.object({
  title: z.string().max(500).optional(),
  titleOptions: z.array(z.string().max(500)).max(10).optional(),
  description: z.string().max(20_000).optional(),
  tags: z.array(z.string().max(200)).max(200).optional(),
});

export async function PATCH(req: NextRequest, ctx: RouteContext<"/api/videos/[id]">) {
  const id = await routeId(ctx.params);
  const video = id ? getVideo(id) : null;
  if (!video) return notFound();
  if (!isEditable(video)) return Response.json({ error: "Este vídeo já foi para o YouTube; edite lá no Studio." }, { status: 409 });
  const body = Patch.safeParse(await req.json().catch(() => null));
  if (!body.success) return Response.json({ error: "Pedido inválido." }, { status: 400 });
  if (body.data.title !== undefined && !body.data.title.trim()) return Response.json({ error: "O título não pode ficar vazio." }, { status: 400 });
  updateVideo(video.id, body.data);
  return Response.json({ video: getVideo(video.id) });
}
