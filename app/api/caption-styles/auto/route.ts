// "Criar estilo de legenda": descrição e/ou print → Claude → opções do estilo (não salva; o dono confere na prévia).
import { ClaudeError, ClaudeLimitError } from "@/lib/claude";
import { CaptionAutoRequestSchema, generateCaptionStyle } from "@/lib/captionStyles";

export const maxDuration = 300;

export async function POST(request: Request) {
  const body = CaptionAutoRequestSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ error: body.error.issues[0]?.message ?? "Pedido inválido." }, { status: 400 });
  try {
    return Response.json(await generateCaptionStyle(body.data));
  } catch (e) {
    if (e instanceof ClaudeLimitError)
      return Response.json({ error: e.message, limited: true, pausedUntil: e.pausedUntil.toISOString() }, { status: 429 });
    if (e instanceof ClaudeError) return Response.json({ error: e.message }, { status: 502 });
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
