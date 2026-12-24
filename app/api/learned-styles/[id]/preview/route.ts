// Prévia de 20 s de um estilo aprendido: POST começa o render (segundo plano), GET serve os arquivos
// (?file=mp4 | jpg | prints-1 …). O status vem junto do estilo (GET /api/learned-styles/[id]).
import fs from "node:fs";
import path from "node:path";
import { getLearnedStyle, previewPath, startLearnedPreview, styleDir } from "@/lib/learnedStyles";
import { routeId } from "@/lib/routeId";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(req: Request, { params }: Ctx) {
  const id = await routeId(params);
  if (!id || !getLearnedStyle(id)) return Response.json({ error: "Estilo não encontrado." }, { status: 404 });
  const body = (await req.json().catch(() => ({}))) as { vertical?: boolean };
  try {
    return Response.json({ preview: startLearnedPreview(id, !!body.vertical) });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}

export async function GET(req: Request, { params }: Ctx) {
  const id = await routeId(params);
  if (!id) return new Response("Estilo inválido.", { status: 400 });
  const which = new URL(req.url).searchParams.get("file") ?? "mp4";
  let file: string | null = null;
  if (which === "mp4" || which === "jpg") file = previewPath(id, which);
  else if (/^prints-\d{1,2}$/.test(which)) {
    const f = path.join(styleDir(id), `${which}.jpg`);
    file = fs.existsSync(f) ? f : null;
  }
  if (!file) return new Response("Arquivo não encontrado.", { status: 404 });
  const data = fs.readFileSync(/*turbopackIgnore: true*/ file);
  return new Response(new Uint8Array(data), {
    headers: { "Content-Type": file.endsWith(".mp4") ? "video/mp4" : "image/jpeg", "Cache-Control": "no-store", "Content-Length": String(data.length) },
  });
}
