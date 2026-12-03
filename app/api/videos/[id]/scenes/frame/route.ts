// Quadro do vídeo no meio de uma cena (miniatura da linha do tempo para cenas sem foto, como o palitinho).
import fs from "node:fs";
import { connection, type NextRequest } from "next/server";
import { routeId } from "@/lib/routeId";
import { sceneFrame } from "@/lib/sceneEdit";
import { getVideo } from "@/lib/videos";

export async function GET(req: NextRequest, ctx: RouteContext<"/api/videos/[id]/scenes/frame">) {
  await connection();
  const id = await routeId(ctx.params);
  const video = id ? getVideo(id) : null;
  if (!video?.jobId) return new Response("Não encontrado", { status: 404 });
  try {
    const file = await sceneFrame(video.jobId, req.nextUrl.searchParams.get("scene") ?? "");
    if (!file) return new Response("Sem quadro", { status: 404 });
    return new Response(fs.readFileSync(file), { headers: { "Content-Type": "image/jpeg", "Cache-Control": "no-store" } });
  } catch {
    return new Response("Falhou", { status: 500 });
  }
}
