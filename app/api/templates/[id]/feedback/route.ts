// Avaliações recebidas por um molde (mostradas no formulário do molde, seção Estilo de edição).
import { connection, type NextRequest } from "next/server";
import { listFeedback } from "@/lib/editLearning";

export async function GET(_req: NextRequest, ctx: RouteContext<"/api/templates/[id]/feedback">) {
  await connection();
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id) || id <= 0) return Response.json({ error: "Pedido inválido." }, { status: 400 });
  return Response.json({ feedback: listFeedback(id) });
}
