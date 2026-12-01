// Gerar de novo thumbnails ou metadados com o Claude: recoloca o job na fila a partir da etapa (o worker faz).
import { type NextRequest } from "next/server";
import { z } from "zod";
import { getJob, jobDir, redoFromStep, retryJob, setQueueRunning } from "@/lib/jobs";
import { routeId } from "@/lib/routeId";
import { getVideo, isEditable, updateVideo } from "@/lib/videos";
import { composeDescription } from "@/lib/metadataCompose";
import { getTemplate } from "@/lib/templates";
import fs from "node:fs";
import path from "node:path";

const Body = z.object({ what: z.enum(["thumbnail", "metadata", "missing", "description"]) });

export async function POST(req: NextRequest, ctx: RouteContext<"/api/videos/[id]/regenerate">) {
  const id = await routeId(ctx.params);
  const video = id ? getVideo(id) : null;
  if (!video?.jobId) return Response.json({ error: "Vídeo não encontrado." }, { status: 404 });
  if (!isEditable(video)) return Response.json({ error: "Este vídeo já foi para o YouTube." }, { status: 409 });
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return Response.json({ error: "Pedido inválido." }, { status: 400 });
  // "description": remonta na hora, sem Claude (intro salva + capítulos + produto atual do molde + créditos)
  if (body.data.what === "description") {
    const dir = jobDir(video.jobId);
    const metaFile = path.join(dir, "metadata.json");
    const template = video.templateId ? getTemplate(video.templateId) : null;
    if (!fs.existsSync(metaFile) || !template) return Response.json({ error: "Gere os metadados primeiro." }, { status: 409 });
    const meta = JSON.parse(fs.readFileSync(metaFile, "utf8")) as { intro: string; hashtags: string[] };
    const { description, chapters } = composeDescription(dir, template, meta.intro, meta.hashtags);
    fs.writeFileSync(metaFile, JSON.stringify({ ...meta, description, chapters }, null, 2), "utf8");
    updateVideo(video.id, { description });
    return Response.json({ video: getVideo(video.id) });
  }
  const job = getJob(video.jobId);
  if (!job || job.status === "running") return Response.json({ error: "O job está rodando agora." }, { status: 409 });
  // "missing": completa as etapas que faltam (vídeos feitos antes da Fase 6); senão refaz a etapa pedida.
  // Refazer a thumbnail também refaz os metadados (vêm depois e usam os textos da thumbnail).
  const updated = body.data.what === "missing" ? retryJob(job.id) : redoFromStep(job.id, body.data.what);
  setQueueRunning(true);
  return Response.json({ job: updated });
}
