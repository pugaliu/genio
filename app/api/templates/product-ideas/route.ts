// "💡 Sugerir produto": ideias de produto que combinam com o molde (nicho/público).
import { ClaudeError, ClaudeLimitError } from "@/lib/claude";
import { ProductIdeasRequestSchema, suggestProducts } from "@/lib/productAuto";

export const maxDuration = 300;

export async function POST(request: Request) {
  const body = ProductIdeasRequestSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ error: "Pedido inválido." }, { status: 400 });
  if (!body.data.niche && !body.data.name) return Response.json({ error: "Preencha pelo menos o nicho do molde." }, { status: 400 });
  try {
    return Response.json({ ideas: await suggestProducts(body.data) });
  } catch (e) {
    if (e instanceof ClaudeLimitError) return Response.json({ error: e.message, limited: true }, { status: 429 });
    if (e instanceof ClaudeError) return Response.json({ error: e.message }, { status: 502 });
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
