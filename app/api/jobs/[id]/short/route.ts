// "Fazer Short": cria um job de Short vertical a partir de um vídeo longo pronto
// (o Claude escolhe o trecho; voz e imagens são reaproveitadas).
import type { NextRequest } from "next/server";
import { createJob, getJob } from "@/lib/jobs";

export async function POST(_req: NextRequest, ctx: RouteContext<"/api/jobs/[id]/short">) {
  const id = Number((await ctx.params).id);
  const src = Number.isInteger(id) && id > 0 ? getJob(id) : null;
  if (!src || !src.templateId) return Response.json({ error: "Vídeo não encontrado." }, { status: 404 });
  try {
    const job = createJob({ templateId: src.templateId, sourceJobId: src.id, format: "short", topic: src.title ?? src.topic, visualStyle: src.visualStyle, aiModel: src.aiModel });
    return Response.json({ job }, { status: 201 });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 400 });
  }
}
