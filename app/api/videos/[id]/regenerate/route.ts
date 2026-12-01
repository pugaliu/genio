// Gerar de novo thumbnails ou metadados com o Claude: recoloca o job na fila a partir da etapa (o worker faz).
import { type NextRequest } from "next/server";
import { z } from "zod";
import { getJob, redoFromStep, retryJob, setQueueRunning } from "@/lib/jobs";
import { routeId } from "@/lib/routeId";
import { getVideo, isEditable } from "@/lib/videos";

const Body = z.object({ what: z.enum(["thumbnail", "metadata", "missing"]) });

export async function POST(req: NextRequest, ctx: RouteContext<"/api/videos/[id]/regenerate">) {
  const id = await routeId(ctx.params);
  const video = id ? getVideo(id) : null;
  if (!video?.jobId) return Response.json({ error: "Vídeo não encontrado." }, { status: 404 });
  if (!isEditable(video)) return Response.json({ error: "Este vídeo já foi para o YouTube." }, { status: 409 });
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return Response.json({ error: "Pedido inválido." }, { status: 400 });
  const job = getJob(video.jobId);
  if (!job || job.status === "running") return Response.json({ error: "O job está rodando agora." }, { status: 409 });
  // "missing": completa as etapas que faltam (vídeos feitos antes da Fase 6); senão refaz a etapa pedida.
  // Refazer a thumbnail também refaz os metadados (vêm depois e usam os textos da thumbnail).
  const updated = body.data.what === "missing" ? retryJob(job.id) : redoFromStep(job.id, body.data.what);
  setQueueRunning(true);
  return Response.json({ job: updated });
}
