// Nota de qualidade (Fase 27) de um vídeo pronto: ver a avaliação do Claude e pedir para avaliar de novo.
import { connection, type NextRequest } from "next/server";
import { addJobLog, getJob, jobDir, setQueueRunning, STEPS, updateJob } from "@/lib/jobs";
import { QUALITY_CRITERIA, readQuality, requestReevaluation } from "@/lib/quality";
import { routeId } from "@/lib/routeId";
import { getTemplate } from "@/lib/templates";
import { getVideo } from "@/lib/videos";

const notFound = () => Response.json({ error: "Vídeo não encontrado." }, { status: 404 });

export async function GET(_req: NextRequest, ctx: RouteContext<"/api/videos/[id]/quality">) {
  await connection();
  const id = await routeId(ctx.params);
  const video = id ? getVideo(id) : null;
  if (!video?.jobId) return notFound();
  const job = getJob(video.jobId);
  const template = video.templateId ? getTemplate(video.templateId) : null;
  return Response.json({
    quality: readQuality(jobDir(video.jobId)),
    criteria: QUALITY_CRITERIA,
    gate: template?.qualityGate ?? null,
    jobStatus: job?.status ?? null,
    currentStep: job?.currentStep ?? null,
  });
}

/** "Avaliar de novo": a etapa Nota de qualidade roda de novo só avaliando (1 chamada; não refaz nada sozinha). */
export async function POST(_req: NextRequest, ctx: RouteContext<"/api/videos/[id]/quality">) {
  const id = await routeId(ctx.params);
  const video = id ? getVideo(id) : null;
  if (!video?.jobId) return notFound();
  const job = getJob(video.jobId);
  if (!job) return notFound();
  if (job.status === "running" || job.status === "queued") return Response.json({ error: "O vídeo está na fila/produzindo agora; espere terminar." }, { status: 409 });
  if (job.status !== "ready") return Response.json({ error: "Só dá para avaliar um vídeo pronto." }, { status: 409 });
  requestReevaluation(jobDir(job.id));
  updateJob(job.id, { status: "queued", error: null, steps_done: STEPS.filter((s) => job.stepsDone.includes(s) && s !== "quality"), current_step: null, step_progress: null });
  addJobLog(job.id, null, "info", "Avaliar de novo: a nota de qualidade roda outra vez (só avalia, não muda o vídeo).");
  setQueueRunning(true);
  return Response.json({ ok: true });
}
