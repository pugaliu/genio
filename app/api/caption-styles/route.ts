// Estilos de legenda do dono (Fase 29): listar, salvar e apagar. Os prontos ficam em remotion/captions/style.ts.
import { z } from "zod";
import { deleteCaptionStyle, listCaptionStyles, saveCaptionStyle } from "@/lib/captionStyles";
import { CaptionStyleSchema } from "@/lib/templateSchema";

export async function GET() {
  return Response.json({ styles: listCaptionStyles() });
}

const SaveSchema = z.object({
  name: z.string().trim().min(2, "Dê um nome ao estilo.").max(60),
  description: z.string().trim().max(2000).nullable().default(null),
  style: CaptionStyleSchema,
});

export async function POST(req: Request) {
  const body = SaveSchema.safeParse(await req.json().catch(() => null));
  if (!body.success) return Response.json({ error: body.error.issues[0]?.message ?? "Pedido inválido." }, { status: 400 });
  return Response.json({ style: saveCaptionStyle(body.data.name, body.data.style, body.data.description) });
}

export async function DELETE(req: Request) {
  const id = Number(new URL(req.url).searchParams.get("id"));
  if (!Number.isInteger(id) || id <= 0) return Response.json({ error: "Estilo inválido." }, { status: 400 });
  return deleteCaptionStyle(id) ? Response.json({ ok: true }) : Response.json({ error: "Estilo não encontrado." }, { status: 404 });
}
