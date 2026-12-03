// Nova busca de imagens para uma cena (Pexels/Pixabay se houver chave, Wikimedia Commons, Openverse).
import { connection, type NextRequest } from "next/server";
import { routeId } from "@/lib/routeId";
import { SceneEditError, searchSceneImages } from "@/lib/sceneEdit";
import { getVideo } from "@/lib/videos";

export async function GET(req: NextRequest, ctx: RouteContext<"/api/videos/[id]/scenes/search">) {
  await connection();
  const id = await routeId(ctx.params);
  const video = id ? getVideo(id) : null;
  if (!video?.jobId) return Response.json({ error: "Vídeo não encontrado." }, { status: 404 });
  const scene = req.nextUrl.searchParams.get("scene") ?? "";
  const q = req.nextUrl.searchParams.get("q") ?? "";
  try {
    return Response.json({ results: await searchSceneImages(video.jobId, scene, q) });
  } catch (e) {
    const status = e instanceof SceneEditError ? e.status : 500;
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status });
  }
}
