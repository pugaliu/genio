// Moldes: listar e criar.
import { connection } from "next/server";
import { createTemplate, listChannelOptions, listTemplates, TemplateConflictError, TemplateInputSchema } from "@/lib/templates";

export async function GET() {
  await connection();
  return Response.json({ templates: listTemplates(), channels: listChannelOptions() });
}

export async function POST(request: Request) {
  const body = TemplateInputSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ error: firstIssue(body.error) }, { status: 400 });
  try {
    return Response.json({ template: createTemplate(body.data) }, { status: 201 });
  } catch (e) {
    if (e instanceof TemplateConflictError) return Response.json({ error: e.message }, { status: 409 });
    throw e;
  }
}

function firstIssue(e: import("zod").ZodError) {
  const i = e.issues[0];
  return i ? `${i.message}${i.path.length ? ` (${i.path.join(".")})` : ""}` : "Pedido inválido.";
}
