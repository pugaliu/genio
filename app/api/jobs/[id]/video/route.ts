// Serve o video.mp4 de um job (com suporte a Range, para o player poder avançar/voltar).
import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { connection, type NextRequest } from "next/server";
import { jobDir } from "@/lib/jobs";

export async function GET(req: NextRequest, ctx: RouteContext<"/api/jobs/[id]/video">) {
  await connection();
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id) || id <= 0) return new Response("Inválido", { status: 400 });
  const file = path.join(jobDir(id), "video.mp4");
  if (!fs.existsSync(file)) return new Response("Vídeo ainda não existe", { status: 404 });
  const size = fs.statSync(file).size;
  const range = req.headers.get("range");
  const headers: Record<string, string> = { "Content-Type": "video/mp4", "Accept-Ranges": "bytes", "Cache-Control": "no-store" };
  if (range) {
    const m = range.match(/bytes=(\d*)-(\d*)/);
    let start = m?.[1] ? parseInt(m[1], 10) : 0;
    let end = m?.[2] ? parseInt(m[2], 10) : size - 1;
    if (!m?.[1] && m?.[2]) {
      start = Math.max(0, size - parseInt(m[2], 10));
      end = size - 1;
    }
    end = Math.min(end, size - 1, start + 8 * 1024 * 1024 - 1);
    if (start >= size || start > end) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
    const stream = Readable.toWeb(fs.createReadStream(file, { start, end })) as ReadableStream;
    return new Response(stream, {
      status: 206,
      headers: { ...headers, "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": String(end - start + 1) },
    });
  }
  const stream = Readable.toWeb(fs.createReadStream(file)) as ReadableStream;
  return new Response(stream, { headers: { ...headers, "Content-Length": String(size) } });
}
