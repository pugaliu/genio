// Ajuste de um estilo aprendido pedido por escrito ("mais escuro", "fotos sem moldura"…): 1 chamada ao Claude.
import { z } from "zod";
import { ClaudeError, ClaudeLimitError } from "@/lib/claude";
import { refineStyle } from "@/lib/learnedStyles";
import { routeId } from "@/lib/routeId";

export const maxDuration = 300;

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = await routeId(params);
  if (!id) return Response.json({ error: "Estilo inválido." }, { status: 400 });
  const body = z.object({ feedback: z.string().trim().min(3, "Escreva o que quer mudar.").max(1500) }).safeParse(await req.json().catch(() => null));
  if (!body.success) return Response.json({ error: body.error.issues[0]?.message ?? "Pedido inválido." }, { status: 400 });
  try {
    return Response.json({ style: await refineStyle(id, body.data.feedback) });
  } catch (e) {
    if (e instanceof ClaudeLimitError) return Response.json({ error: e.message, limited: true, pausedUntil: e.pausedUntil.toISOString() }, { status: 429 });
    if (e instanceof ClaudeError) return Response.json({ error: e.message }, { status: 502 });
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 400 });
  }
}
