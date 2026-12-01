// Um molde: ler, salvar, apagar.
import type { NextRequest } from "next/server";
import { deleteTemplate, getTemplate, TemplateConflictError, TemplateInputSchema, updateTemplate } from "@/lib/templates";

const notFound = () => Response.json({ error: "Molde não encontrado." }, { status: 404 });

async function idOf(ctx: RouteContext<"/api/templates/[id]">) {
  const n = Number((await ctx.params).id);
  return Number.isInteger(n) && n > 0 ? n : null;
}

export async function GET(_req: NextRequest, ctx: RouteContext<"/api/templates/[id]">) {
  const id = await idOf(ctx);
  const t = id ? getTemplate(id) : null;
  return t ? Response.json({ template: t }) : notFound();
}

export async function PUT(req: NextRequest, ctx: RouteContext<"/api/templates/[id]">) {
  const id = await idOf(ctx);
  if (!id) return notFound();
  const body = TemplateInputSchema.safeParse(await req.json().catch(() => null));
  if (!body.success) {
    const i = body.error.issues[0];
    return Response.json({ error: i ? `${i.message}${i.path.length ? ` (${i.path.join(".")})` : ""}` : "Pedido inválido." }, { status: 400 });
  }
  try {
    const t = updateTemplate(id, body.data);
    return t ? Response.json({ template: t }) : notFound();
  } catch (e) {
    if (e instanceof TemplateConflictError) return Response.json({ error: e.message }, { status: 409 });
    throw e;
  }
}

export async function DELETE(_req: NextRequest, ctx: RouteContext<"/api/templates/[id]">) {
  const id = await idOf(ctx);
  return id && deleteTemplate(id) ? Response.json({ ok: true }) : notFound();
}
