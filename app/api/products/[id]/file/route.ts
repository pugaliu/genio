// Arquivos do infoproduto (Fase 13): ?file=pdf | cover | mockup | sales  (&download=1 para baixar)
import fs from "node:fs";
import path from "node:path";
import { getInfoproduct, INFO_FILES, infoDir } from "@/lib/infoproduct";
import { utmSlug } from "@/lib/productLinks";
import { routeId } from "@/lib/routeId";

type Ctx = { params: Promise<{ id: string }> };
const TYPES: Record<string, string> = { ".pdf": "application/pdf", ".png": "image/png", ".txt": "text/plain; charset=utf-8" };

export async function GET(req: Request, { params }: Ctx) {
  const id = await routeId(params);
  const p = id ? getInfoproduct(id) : null;
  if (!id || !p) return new Response("Produto não encontrado.", { status: 404 });
  const which = new URL(req.url).searchParams.get("file") ?? "pdf";
  const name = (INFO_FILES as Record<string, string>)[which];
  if (!name) return new Response("Arquivo inválido.", { status: 400 });
  const file = path.join(infoDir(id), name);
  if (!fs.existsSync(file)) return new Response("Arquivo não encontrado. Clique em “Gerar arquivos”.", { status: 404 });
  const data = fs.readFileSync(file);
  const ext = path.extname(name);
  const download = new URL(req.url).searchParams.get("download") === "1";
  const nice = `${utmSlug(p.outline?.title ?? p.title)}${which === "pdf" ? "" : `-${which}`}${ext}`;
  return new Response(new Uint8Array(data), {
    headers: {
      "Content-Type": TYPES[ext] ?? "application/octet-stream",
      "Cache-Control": "no-store",
      "Content-Length": String(data.length),
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${nice}"`,
    },
  });
}
