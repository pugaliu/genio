// Um job: detalhes + log; ações (tentar de novo, cancelar, refazer etapa); apagar.
import fs from "node:fs";
import path from "node:path";
import { connection, type NextRequest } from "next/server";
import { z } from "zod";
import { cancelJob, configureJob, deleteJob, getJob, getJobLogs, jobDir, redoFromStep, retryJob, setJobModel, STEPS } from "@/lib/jobs";

const notFound = () => Response.json({ error: "Job não encontrado." }, { status: 404 });

async function idOf(ctx: RouteContext<"/api/jobs/[id]">) {
  const n = Number((await ctx.params).id);
  return Number.isInteger(n) && n > 0 ? n : null;
}

function readJsonSafe(file: string): unknown {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return null;
  }
}

export async function GET(_req: NextRequest, ctx: RouteContext<"/api/jobs/[id]">) {
  await connection();
  const id = await idOf(ctx);
  const job = id ? getJob(id) : null;
  if (!job) return notFound();
  const dir = jobDir(job.id);
  const research = readJsonSafe(path.join(dir, "research.json")) as { angle?: string } | null;
  const scenes = readJsonSafe(path.join(dir, "scenes.json")) as { scenes?: unknown[] } | null;
  const credits = readJsonSafe(path.join(dir, "credits.json")) as unknown[] | null;
  return Response.json({
    job,
    logs: getJobLogs(job.id),
    summary: {
      angle: research?.angle ?? null,
      sceneCount: scenes?.scenes?.length ?? null,
      imageCount: credits?.length ?? null,
    },
  });
}

const Action = z.discriminatedUnion("action", [
  z.object({ action: z.literal("retry") }),
  z.object({ action: z.literal("cancel") }),
  z.object({ action: z.literal("model"), model: z.string().max(60).nullable() }),
  z.object({ action: z.literal("redo"), step: z.enum(STEPS) }),
  z.object({
    action: z.literal("configure"),
    templateId: z.number().int().positive(),
    format: z.enum(["long", "short"]),
    targetMinutes: z.number().min(0.25).max(60).nullable(),
    visualStyle: z.string().max(40).nullable(),
  }),
]);

export async function POST(req: NextRequest, ctx: RouteContext<"/api/jobs/[id]">) {
  const id = await idOf(ctx);
  if (!id || !getJob(id)) return notFound();
  const body = Action.safeParse(await req.json().catch(() => null));
  if (!body.success) return Response.json({ error: "Ação inválida." }, { status: 400 });
  const a = body.data;
  if (a.action === "configure") {
    try {
      return Response.json({ job: configureJob(id, { templateId: a.templateId, format: a.format, targetMinutes: a.targetMinutes, visualStyle: a.visualStyle as never }) });
    } catch (e) {
      return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 400 });
    }
  }
  if (a.action === "model") {
    try {
      return Response.json({ job: setJobModel(id, a.model) });
    } catch (e) {
      return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 400 });
    }
  }
  const job = a.action === "retry" ? retryJob(id) : a.action === "cancel" ? cancelJob(id) : redoFromStep(id, a.step);
  return Response.json({ job });
}

export async function DELETE(_req: NextRequest, ctx: RouteContext<"/api/jobs/[id]">) {
  const id = await idOf(ctx);
  if (!id) return notFound();
  if (!getJob(id)) return notFound();
  const problem = deleteJob(id);
  return problem ? Response.json({ error: problem }, { status: 409 }) : Response.json({ ok: true });
}
