// Apagar uma venda registrada por engano.
import type { NextRequest } from "next/server";
import { deleteSale } from "@/lib/analytics";

export async function DELETE(_req: NextRequest, ctx: RouteContext<"/api/sales/[id]">) {
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id) || id <= 0) return Response.json({ error: "Pedido inválido." }, { status: 400 });
  return Response.json({ ok: deleteSale(id) });
}
