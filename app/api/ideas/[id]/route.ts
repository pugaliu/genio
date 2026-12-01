// Uma ideia: descartar / restaurar.
import type { NextRequest } from "next/server";
import { z } from "zod";
import { getIdea, setIdeaStatus } from "@/lib/ideas";

const Body = z.object({ status: z.enum(["new", "discarded"]) });

export async function PATCH(req: NextRequest, ctx: RouteContext<"/api/ideas/[id]">) {
  const id = Number((await ctx.params).id);
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!Number.isInteger(id) || id <= 0 || !body.success) return Response.json({ error: "Pedido inválido." }, { status: 400 });
  const idea = getIdea(id);
  if (!idea) return Response.json({ error: "Ideia não encontrada." }, { status: 404 });
  if (idea.status === "queued") return Response.json({ error: "Essa ideia já está na fila de produção." }, { status: 409 });
  return Response.json({ idea: setIdeaStatus(id, body.data.status) });
}
