// Serve um arquivo do job de um vídeo: thumbnails/*.jpg, images/sNNN.jpg ou o áudio de uma cena (só esses, nada fora da pasta).
import fs from "node:fs";
import path from "node:path";
import { connection, type NextRequest } from "next/server";
import { jobDir } from "@/lib/jobs";
import { routeId } from "@/lib/routeId";
import { getVideo } from "@/lib/videos";

const ALLOWED = /^(thumbnails\/[\w.-]+\.jpg|images\/s\d{3,4}(-blur)?\.jpg|audio\/s\d{3,4}\.(mp3|wav))$/;
const TYPES: Record<string, string> = { ".jpg": "image/jpeg", ".mp3": "audio/mpeg", ".wav": "audio/wav" };

export async function GET(req: NextRequest, ctx: RouteContext<"/api/videos/[id]/asset">) {
  await connection();
  const id = await routeId(ctx.params);
  const video = id ? getVideo(id) : null;
  const f = req.nextUrl.searchParams.get("f") ?? "";
  if (!video?.jobId || !ALLOWED.test(f)) return new Response("Inválido", { status: 400 });
  const file = path.join(jobDir(video.jobId), ...f.split("/"));
  if (!fs.existsSync(file)) return new Response("Não encontrado", { status: 404 });
  return new Response(fs.readFileSync(file), { headers: { "Content-Type": TYPES[path.extname(file)] ?? "application/octet-stream", "Cache-Control": "no-store" } });
}
