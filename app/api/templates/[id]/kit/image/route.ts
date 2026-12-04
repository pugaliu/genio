// Imagens do kit do canal: ?file=banner | avatar | watermark | photo
import fs from "node:fs";
import path from "node:path";
import { KIT_FILES, kitDir } from "@/lib/channelKit";
import { routeId } from "@/lib/routeId";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(req: Request, { params }: Ctx) {
  const id = await routeId(params);
  if (!id) return new Response("Molde inválido.", { status: 400 });
  const which = new URL(req.url).searchParams.get("file") ?? "banner";
  const name = (KIT_FILES as Record<string, string>)[which];
  if (!name) return new Response("Arquivo inválido.", { status: 400 });
  const file = path.join(kitDir(id), name);
  if (!fs.existsSync(file)) return new Response("Arquivo não encontrado.", { status: 404 });
  const data = fs.readFileSync(file);
  const download = new URL(req.url).searchParams.get("download") === "1";
  return new Response(new Uint8Array(data), {
    headers: {
      "Content-Type": name.endsWith(".png") ? "image/png" : "image/jpeg",
      "Cache-Control": "no-store",
      "Content-Length": String(data.length),
      ...(download ? { "Content-Disposition": `attachment; filename="${which}-${id}${path.extname(name)}"` } : {}),
    },
  });
}
