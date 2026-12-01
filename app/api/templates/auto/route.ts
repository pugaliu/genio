// Molde automático: descrição + links → Claude (com web) → rascunho para o dono revisar (não salva).
import { ClaudeError, ClaudeLimitError } from "@/lib/claude";
import { AutoRequestSchema, generateTemplateDraft } from "@/lib/templateAuto";

export const maxDuration = 600;

export async function POST(request: Request) {
  const body = AutoRequestSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ error: body.error.issues[0]?.message ?? "Pedido inválido." }, { status: 400 });
  try {
    const r = await generateTemplateDraft(body.data);
    return Response.json(r);
  } catch (e) {
    if (e instanceof ClaudeLimitError)
      return Response.json({ error: e.message, limited: true, pausedUntil: e.pausedUntil.toISOString() }, { status: 429 });
    if (e instanceof ClaudeError) return Response.json({ error: e.message }, { status: 502 });
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
