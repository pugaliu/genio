// Thumbnails de um vídeo: escolher, editar e renderizar de novo, apagar, ou enviar uma imagem própria (multipart).
import { type NextRequest } from "next/server";
import { z } from "zod";
import { routeId } from "@/lib/routeId";
import { importCustomThumbnail, removeOption, rerenderOption } from "@/lib/thumbnailEdit";
import { ThumbOptionInputSchema } from "@/lib/thumbnailSchema";
import { readThumbs } from "@/lib/thumbnailStore";
import { jobDir } from "@/lib/jobs";
import { getVideo, isEditable, updateVideo } from "@/lib/videos";
import path from "node:path";

const Action = z.discriminatedUnion("action", [
  z.object({ action: z.literal("select"), index: z.number().int().min(0) }),
  z.object({ action: z.literal("remove"), index: z.number().int().min(0) }),
  // index = -1 → nova opção
  z.object({ action: z.literal("render"), index: z.number().int().min(-1), option: ThumbOptionInputSchema }),
]);

const err = (msg: string, status = 400) => Response.json({ error: msg }, { status });

export async function POST(req: NextRequest, ctx: RouteContext<"/api/videos/[id]/thumbnail">) {
  const id = await routeId(ctx.params);
  const video = id ? getVideo(id) : null;
  if (!video?.jobId) return err("Vídeo não encontrado.", 404);
  if (!isEditable(video)) return err("Este vídeo já foi para o YouTube; troque a thumbnail lá no Studio.", 409);
  try {
    if ((req.headers.get("content-type") ?? "").startsWith("multipart/form-data")) {
      const form = await req.formData();
      const file = form.get("file");
      if (!(file instanceof File) || !file.size) return err("Escolha um arquivo de imagem.");
      const opt = await importCustomThumbnail(video, Buffer.from(await file.arrayBuffer()), file.name);
      return Response.json({ option: opt });
    }
    const body = Action.safeParse(await req.json().catch(() => null));
    if (!body.success) return err("Pedido inválido.");
    const a = body.data;
    if (a.action === "select") {
      const dir = jobDir(video.jobId);
      const o = readThumbs(dir)?.options[a.index];
      if (!o) return err("Opção não encontrada.", 404);
      updateVideo(video.id, { thumbnailPath: path.join(dir, o.file) });
      return Response.json({ ok: true });
    }
    if (a.action === "remove") {
      removeOption(video, a.index);
      return Response.json({ ok: true });
    }
    const opt = await rerenderOption(video, a.index, a.option);
    return Response.json({ option: opt });
  } catch (e) {
    return err(e instanceof Error ? e.message : String(e), 500);
  }
}
