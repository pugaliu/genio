// Fase 30: o que o Gênio já mediu sobre os títulos de um molde (CTR/views por ângulo e os títulos que mais funcionaram).
import { connection, type NextRequest } from "next/server";
import { getTemplate } from "@/lib/templates";
import { angleStats, ownTopTitles, ownVideoStats, recentChannelTitles } from "@/lib/titles";

export async function GET(_req: NextRequest, ctx: RouteContext<"/api/templates/[id]/titles">) {
  await connection();
  const id = Number((await ctx.params).id);
  const t = Number.isInteger(id) && id > 0 ? getTemplate(id) : null;
  if (!t) return Response.json({ error: "Molde não encontrado." }, { status: 404 });
  const opts = { templateId: t.id, channelId: t.channelId };
  const a = angleStats(opts);
  return Response.json({ ...a, top: ownTopTitles(opts), recent: recentChannelTitles(opts), measured: ownVideoStats(opts).length });
}
