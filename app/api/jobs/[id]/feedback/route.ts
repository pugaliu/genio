// Avaliar a edição de um vídeo pronto (👍/👎 + comentário). O molde do vídeo aprende com isso (regras de edição).
import type { NextRequest } from "next/server";
import { z } from "zod";
import { ClaudeLimitError } from "@/lib/claude";
import { addFeedback, learnFromFeedback } from "@/lib/editLearning";

export const maxDuration = 300;

const Body = z.object({ rating: z.union([z.literal(1), z.literal(-1)]), comment: z.string().trim().max(1000).optional() });

export async function POST(req: NextRequest, ctx: RouteContext<"/api/jobs/[id]/feedback">) {
  const id = Number((await ctx.params).id);
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!Number.isInteger(id) || id <= 0 || !body.success) return Response.json({ error: "Pedido inválido." }, { status: 400 });
  let templateId: number;
  try {
    ({ templateId } = addFeedback(id, body.data.rating, body.data.comment ?? null));
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 400 });
  }
  try {
    const learned = await learnFromFeedback(templateId);
    return Response.json({ ok: true, learned });
  } catch (e) {
    // a avaliação fica salva; o aprendizado roda na próxima avaliação
    const msg = e instanceof ClaudeLimitError ? "Limite do Claude Pro atingido: a avaliação foi salva e entra no molde na próxima vez." : `Avaliação salva, mas o molde não aprendeu agora (${e instanceof Error ? e.message : e}).`;
    return Response.json({ ok: true, learned: null, warning: msg });
  }
}
