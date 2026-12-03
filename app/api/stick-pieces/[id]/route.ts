// Uma peça da biblioteca do palitinho: GET serve a imagem de conferência (PNG); DELETE apaga da biblioteca
// (vídeos já feitos guardam a própria cópia em stick-pieces.json e não mudam).
import fs from "node:fs";
import path from "node:path";
import { deletePiece, getPiece, LIBRARY_DIR, PIECE_ID_RE } from "@/lib/stickLibrary";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Ctx) {
  const { id } = await params;
  if (!PIECE_ID_RE.test(id)) return new Response("Peça inválida.", { status: 400 });
  const file = path.join(LIBRARY_DIR, `${id}.png`);
  if (!fs.existsSync(file)) return new Response("Sem imagem.", { status: 404 });
  const data = fs.readFileSync(file);
  return new Response(new Uint8Array(data), { headers: { "Content-Type": "image/png", "Cache-Control": "no-store", "Content-Length": String(data.length) } });
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const { id } = await params;
  if (!PIECE_ID_RE.test(id) || !getPiece(id)) return Response.json({ error: "Peça não encontrada." }, { status: 404 });
  deletePiece(id);
  return Response.json({ ok: true });
}
