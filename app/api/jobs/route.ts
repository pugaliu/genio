// Fila de produção: listar (com estado do worker) e adicionar.
import { connection } from "next/server";
import { z } from "zod";
import { createJob, getWorkerInfo, listJobs } from "@/lib/jobs";
import { ensureWorker } from "@/lib/workerProcess";
import { listTemplates, VISUAL_STYLES } from "@/lib/templates";
import { listMusic } from "@/lib/music";

export async function GET() {
  await connection();
  ensureWorker(getWorkerInfo().alive);
  return Response.json({
    jobs: listJobs(),
    worker: getWorkerInfo(),
    templates: listTemplates().map((t) => ({ id: t.id, name: t.name, targetMinutes: t.targetMinutes, format: t.format, shortSeconds: t.shortSeconds, visualStyle: t.visualStyle, aiModel: t.aiModel })),
    musicCount: listMusic().length,
  });
}

const Body = z.object({
  templateId: z.number().int().positive().nullable().optional(), // sem molde: escolhido depois na Produção
  topic: z.string().trim().max(500).optional(),
  ideaId: z.number().int().positive().optional(),
  targetMinutes: z.number().min(0.25).max(60).nullable().optional(),
  visualStyle: z.enum(VISUAL_STYLES.map((s) => s.id) as [string, ...string[]]).nullable().optional(),
  format: z.enum(["long", "short"]).optional(),
});

export async function POST(request: Request) {
  const body = Body.safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ error: "Pedido inválido." }, { status: 400 });
  try {
    const job = createJob({
      templateId: body.data.templateId,
      topic: body.data.topic,
      ideaId: body.data.ideaId,
      targetMinutes: body.data.targetMinutes ?? null,
      visualStyle: (body.data.visualStyle ?? null) as never,
      format: body.data.format,
    });
    return Response.json({ job }, { status: 201 });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 400 });
  }
}
