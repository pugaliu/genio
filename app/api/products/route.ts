// Infoprodutos (Fase 13): lista, ideias do molde e criar a partir de uma ideia.
// GET ?templateId=  → { products, templates, ideas (as últimas sugeridas para o molde), worker }
// POST { action: "suggest", templateId, hint? } (1 chamada ao Claude) | { action: "create", templateId, idea }
import { connection } from "next/server";
import { z } from "zod";
import { ClaudeError, ClaudeLimitError } from "@/lib/claude";
import { createInfoproduct, InfoIdeaSchema, listInfoproducts, savedIdeas, suggestIdeas } from "@/lib/infoproduct";
import { getWorkerInfo } from "@/lib/jobs";
import { listTemplates } from "@/lib/templates";
import { ensureWorker } from "@/lib/workerProcess";

export const maxDuration = 600;

export async function GET(req: Request) {
  await connection();
  const worker = getWorkerInfo();
  const tid = Number(new URL(req.url).searchParams.get("templateId"));
  return Response.json({
    products: listInfoproducts(),
    templates: listTemplates().map((t) => ({ id: t.id, name: t.name, language: t.language, niche: t.niche, productName: t.productName, productUrl: t.productUrl, infoproductId: t.productPromo.infoproductId })),
    ideas: Number.isInteger(tid) && tid > 0 ? savedIdeas(tid) : [],
    worker: { alive: worker.alive, pausedUntil: worker.pausedUntil },
  });
}

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("suggest"), templateId: z.number().int().positive(), hint: z.string().trim().max(1000).default("") }),
  z.object({ action: z.literal("create"), templateId: z.number().int().positive().nullable(), idea: InfoIdeaSchema }),
]);

export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    const i = parsed.error.issues[0];
    return Response.json({ error: i ? `${i.message}${i.path.length ? ` (${i.path.join(".")})` : ""}` : "Pedido inválido." }, { status: 400 });
  }
  const b = parsed.data;
  try {
    if (b.action === "suggest") return Response.json({ ideas: await suggestIdeas(b.templateId, b.hint || undefined) });
    const p = createInfoproduct(b.templateId, b.idea);
    ensureWorker(getWorkerInfo().alive);
    return Response.json({ product: p });
  } catch (e) {
    if (e instanceof ClaudeLimitError) return Response.json({ error: e.message }, { status: 429 });
    const msg = e instanceof Error ? e.message : String(e);
    return Response.json({ error: msg }, { status: e instanceof ClaudeError ? 502 : 400 });
  }
}
