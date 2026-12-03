// Um estilo aprendido: ver, renomear/aprovar/ajustar a receita à mão, apagar.
import { connection } from "next/server";
import { z } from "zod";
import { deleteLearnedStyle, getLearnedStyle, LearnedEditSchema, LearnedSpecSchema, LearnedStyleInUseError, updateLearnedStyle } from "@/lib/learnedStyles";
import { routeId } from "@/lib/routeId";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Ctx) {
  await connection();
  const id = await routeId(params);
  const s = id ? getLearnedStyle(id) : null;
  return s ? Response.json({ style: s }) : Response.json({ error: "Estilo não encontrado." }, { status: 404 });
}

const PatchSchema = z.object({
  name: z.string().trim().min(2, "Dê um nome ao estilo.").max(60).optional(),
  status: z.enum(["draft", "approved"]).optional(),
  spec: LearnedSpecSchema.optional(),
  edit: LearnedEditSchema.optional(),
});

export async function PATCH(req: Request, { params }: Ctx) {
  const id = await routeId(params);
  if (!id) return Response.json({ error: "Estilo inválido." }, { status: 400 });
  const body = PatchSchema.safeParse(await req.json().catch(() => null));
  if (!body.success) return Response.json({ error: body.error.issues[0]?.message ?? "Pedido inválido." }, { status: 400 });
  const s = updateLearnedStyle(id, body.data);
  return s ? Response.json({ style: s }) : Response.json({ error: "Estilo não encontrado." }, { status: 404 });
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const id = await routeId(params);
  if (!id) return Response.json({ error: "Estilo inválido." }, { status: 400 });
  try {
    return deleteLearnedStyle(id) ? Response.json({ ok: true }) : Response.json({ error: "Estilo não encontrado." }, { status: 404 });
  } catch (e) {
    if (e instanceof LearnedStyleInUseError) return Response.json({ error: e.message }, { status: 409 });
    throw e;
  }
}
