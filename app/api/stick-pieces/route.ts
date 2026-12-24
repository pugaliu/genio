// Biblioteca do palitinho (Fase 24): GET lista as peças prontas (catálogo) e as criadas pelo Claude;
// POST cria uma peça nova a partir de uma descrição (1 chamada ao Claude + conferência com renderStill).
import { connection } from "next/server";
import { z } from "zod";
import { BUILTIN_CATALOG } from "@/remotion/stick/catalog";
import { PIECE_KINDS } from "@/remotion/stick/pieces";
import { createPieces, getPiece, listPieces, PIECE_ID_RE, slugify } from "@/lib/stickLibrary";
import { drawingCount, searchDrawings } from "@/lib/stickIcons";
import motionData from "@/remotion/stick/motion-data.json";
import { ClaudeLimitError } from "@/lib/claude";

/** Com ?q= devolve os desenhos prontos que batem com a busca. */
export async function GET(req: Request) {
  await connection();
  const q = new URL(req.url).searchParams.get("q")?.slice(0, 60);
  if (q) return Response.json({ drawings: searchDrawings(q, 36).map(({ id, entry }) => ({ id, body: entry.body, box: entry.box })) });
  return Response.json({ builtin: BUILTIN_CATALOG, pieces: listPieces(), drawingCount: drawingCount(), motionCount: Object.keys(motionData.clips).length });
}

const Body = z.object({
  kind: z.enum(PIECE_KINDS),
  name: z.string().trim().min(2).max(60),
  description: z.string().trim().min(5).max(400),
});

export async function POST(req: Request) {
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return Response.json({ error: "Diga o tipo, um nome e como a peça é (5 a 400 caracteres)." }, { status: 400 });
  const id = slugify(body.data.name);
  if (!PIECE_ID_RE.test(id)) return Response.json({ error: "Nome inválido (use letras e números)." }, { status: 400 });
  if (getPiece(id)) return Response.json({ error: `Já existe uma peça "${id}" na biblioteca.` }, { status: 409 });
  const logs: string[] = [];
  try {
    const r = await createPieces([{ id, kind: body.data.kind, description: `${body.data.name}: ${body.data.description}` }], { log: (m) => logs.push(m) });
    if (!r.created.length) return Response.json({ error: `A peça não passou na conferência: ${r.failed[0]?.reason ?? "falhou"}.`, logs }, { status: 422 });
    return Response.json({ piece: getPiece(id), logs });
  } catch (e) {
    const limit = e instanceof ClaudeLimitError;
    return Response.json({ error: e instanceof Error ? e.message : String(e), logs }, { status: limit ? 429 : 500 });
  }
}
