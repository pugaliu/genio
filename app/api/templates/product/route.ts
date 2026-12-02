// "Novo molde de produto": produto → Claude → 3 moldes de canal feitos para vendê-lo (o dono escolhe e revisa).
import { ClaudeError, ClaudeLimitError } from "@/lib/claude";
import { ProductTemplatesRequestSchema, templatesForProduct } from "@/lib/productAuto";

export const maxDuration = 600;

export async function POST(request: Request) {
  const body = ProductTemplatesRequestSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ error: body.error.issues[0]?.message ?? "Pedido inválido." }, { status: 400 });
  try {
    return Response.json(await templatesForProduct(body.data));
  } catch (e) {
    if (e instanceof ClaudeLimitError) return Response.json({ error: e.message, limited: true }, { status: 429 });
    if (e instanceof ClaudeError) return Response.json({ error: e.message }, { status: 502 });
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
