// Um infoproduto (Fase 13): sumário, aprovar (o worker escreve capítulo por capítulo), editar, reescrever, vendas,
// gerar PDF/capa/mockup, usar no molde e (minicurso) mandar as aulas para a Produção.
// POST { action: "outline", hint? } | { action: "save-outline", outline, design? } | { action: "approve" } | { action: "resume" }
//      | { action: "save-chapter", index, title, text, takeaway } | { action: "rewrite-chapter", index, hint? }
//      | { action: "save-sales", sales } | { action: "build" } | { action: "use-in-template", templateId?, url? } | { action: "lessons" }
// DELETE → apaga o produto e os arquivos.
import { connection } from "next/server";
import { z } from "zod";
import { ClaudeError, ClaudeLimitError } from "@/lib/claude";
import {
  approveOutline,
  buildInfoFiles,
  deleteInfoproduct,
  filesStale,
  getInfoproduct,
  InfoDesignSchema,
  InfoOutlineSchema,
  InfoSalesSchema,
  lessonsToProduction,
  makeOutline,
  resumeInfoproduct,
  rewriteChapter,
  saveChapterText,
  saveOutline,
  saveSales,
  linkToTemplate,
} from "@/lib/infoproduct";
import { getWorkerInfo } from "@/lib/jobs";
import { routeId } from "@/lib/routeId";
import { ensureWorker } from "@/lib/workerProcess";

export const maxDuration = 600;
type Ctx = { params: Promise<{ id: string }> };

function view(id: number) {
  const p = getInfoproduct(id)!;
  const w = getWorkerInfo();
  return { product: p, stale: filesStale(p), worker: { alive: w.alive, pausedUntil: w.pausedUntil, queueRunning: w.queueRunning, busyJob: w.currentJobId } };
}

export async function GET(_req: Request, { params }: Ctx) {
  await connection();
  const id = await routeId(params);
  if (!id || !getInfoproduct(id)) return Response.json({ error: "Produto não encontrado." }, { status: 404 });
  const p = getInfoproduct(id)!;
  if (p.status === "writing") ensureWorker(getWorkerInfo().alive);
  return Response.json(view(id));
}

const idx = z.number().int().min(0).max(20);
const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("outline"), hint: z.string().trim().max(1500).default("") }),
  z.object({ action: z.literal("save-outline"), outline: InfoOutlineSchema, design: InfoDesignSchema.optional() }),
  z.object({ action: z.literal("approve") }),
  z.object({ action: z.literal("resume") }),
  z.object({ action: z.literal("save-chapter"), index: idx, title: z.string().max(120), text: z.string().max(60_000), takeaway: z.string().max(600) }),
  z.object({ action: z.literal("rewrite-chapter"), index: idx, hint: z.string().trim().max(1500).default("") }),
  z.object({ action: z.literal("save-sales"), sales: InfoSalesSchema }),
  z.object({ action: z.literal("build") }),
  z.object({ action: z.literal("use-in-template"), templateId: z.number().int().positive().nullable().optional(), url: z.string().trim().max(500).default("") }),
  z.object({ action: z.literal("lessons") }),
]);

export async function POST(req: Request, { params }: Ctx) {
  const id = await routeId(params);
  if (!id || !getInfoproduct(id)) return Response.json({ error: "Produto não encontrado." }, { status: 404 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    const i = parsed.error.issues[0];
    return Response.json({ error: i ? `${i.message}${i.path.length ? ` (${i.path.join(".")})` : ""}` : "Pedido inválido." }, { status: 400 });
  }
  const b = parsed.data;
  try {
    let extra: Record<string, unknown> = {};
    switch (b.action) {
      case "outline":
        await makeOutline(id, b.hint || undefined);
        break;
      case "save-outline":
        saveOutline(id, b.outline, b.design);
        break;
      case "approve":
        approveOutline(id);
        ensureWorker(getWorkerInfo().alive);
        break;
      case "resume":
        resumeInfoproduct(id);
        ensureWorker(getWorkerInfo().alive);
        break;
      case "save-chapter":
        saveChapterText(id, b.index, b.title, b.text, b.takeaway);
        break;
      case "rewrite-chapter":
        await rewriteChapter(id, b.index, b.hint || undefined);
        break;
      case "save-sales":
        saveSales(id, b.sales);
        break;
      case "build":
        await buildInfoFiles(id);
        break;
      case "use-in-template": {
        const t = linkToTemplate(id, { templateId: b.templateId ?? null, url: b.url });
        extra = { template: { id: t.id, name: t.name, productUrl: t.productUrl } };
        break;
      }
      case "lessons":
        extra = { jobs: lessonsToProduction(id) };
        break;
    }
    return Response.json({ ...view(id), ...extra });
  } catch (e) {
    if (e instanceof ClaudeLimitError) return Response.json({ error: e.message }, { status: 429 });
    const msg = e instanceof Error ? e.message : String(e);
    return Response.json({ error: msg }, { status: e instanceof ClaudeError ? 502 : 400 });
  }
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const id = await routeId(params);
  if (!id || !deleteInfoproduct(id)) return Response.json({ error: "Produto não encontrado." }, { status: 404 });
  return Response.json({ ok: true });
}
