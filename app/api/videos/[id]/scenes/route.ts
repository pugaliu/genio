// Editor de cenas de um vídeo pronto: linha do tempo (GET) e edições (POST).
// Ações: frase, tirar cena, palitinho (cenário/ação/humor), imagem da busca, imagem enviada (multipart) e renderizar de novo.
import { connection, type NextRequest } from "next/server";
import { z } from "zod";
import { getWorkerInfo, setQueueRunning } from "@/lib/jobs";
import { routeId } from "@/lib/routeId";
import {
  deleteScene,
  editNarration,
  editStick,
  rerollScene,
  getSceneEditor,
  requestRerender,
  SceneEditError,
  setSceneImageFromSearch,
  setSceneImageFromUpload,
  type StickPatch,
} from "@/lib/sceneEdit";
import { ensureWorker } from "@/lib/workerProcess";
import { getVideo, isEditable, type Video } from "@/lib/videos";

const err = (error: string, status = 400) => Response.json({ error }, { status });

async function loadVideo(params: Promise<{ id: string }>): Promise<Video | Response> {
  const id = await routeId(params);
  const video = id ? getVideo(id) : null;
  if (!video?.jobId) return err("Vídeo não encontrado.", 404);
  return video;
}

function fail(e: unknown) {
  if (e instanceof SceneEditError) return err(e.message, e.status);
  return err(e instanceof Error ? e.message : String(e), 500);
}

export async function GET(_req: NextRequest, ctx: RouteContext<"/api/videos/[id]/scenes">) {
  await connection();
  const video = await loadVideo(ctx.params);
  if (video instanceof Response) return video;
  try {
    return Response.json({ ...getSceneEditor(video.jobId!), editable: isEditable(video) });
  } catch (e) {
    return fail(e);
  }
}

const SceneId = z.string().regex(/^s\d{3,4}$/);
const Action = z.discriminatedUnion("action", [
  z.object({ action: z.literal("narration"), scene: SceneId, text: z.string().max(5000) }),
  z.object({ action: z.literal("delete"), scene: SceneId }),
  z.object({ action: z.literal("backdrop"), scene: SceneId }),
  z.object({
    action: z.literal("stick"),
    scene: SceneId,
    setting: z.string().max(40).optional(),
    stickAction: z.string().max(40).optional(),
    mood: z.string().max(40).optional(),
    odd: z.string().max(40).optional(),
    shot: z.string().max(40).optional(),
  }),
  z.object({ action: z.literal("image"), scene: SceneId, query: z.string().max(200), provider: z.string().max(20), imageId: z.string().max(200) }),
  z.object({ action: z.literal("rerender") }),
]);

export async function POST(req: NextRequest, ctx: RouteContext<"/api/videos/[id]/scenes">) {
  const video = await loadVideo(ctx.params);
  if (video instanceof Response) return video;
  if (!isEditable(video)) return err("Este vídeo já foi para o YouTube; não dá mais para mudar as cenas.", 409);
  const jobId = video.jobId!;
  try {
    if ((req.headers.get("content-type") ?? "").startsWith("multipart/form-data")) {
      const form = await req.formData();
      const file = form.get("file");
      const scene = SceneId.safeParse(form.get("scene"));
      if (!scene.success) return err("Cena inválida.");
      if (!(file instanceof File) || !file.size) return err("Escolha um arquivo de imagem.");
      await setSceneImageFromUpload(jobId, scene.data, Buffer.from(await file.arrayBuffer()), file.name);
      return Response.json(getSceneEditor(jobId));
    }
    const body = Action.safeParse(await req.json().catch(() => null));
    if (!body.success) return err("Pedido inválido.");
    const a = body.data;
    switch (a.action) {
      case "narration":
        editNarration(jobId, a.scene, a.text);
        break;
      case "delete":
        deleteScene(jobId, a.scene);
        break;
      case "stick":
        // valores conferidos contra as listas do palitinho dentro de editStick
        editStick(jobId, a.scene, {
          setting: a.setting,
          action: a.stickAction as StickPatch["action"],
          mood: a.mood as StickPatch["mood"],
          odd: a.odd as StickPatch["odd"],
          shot: a.shot as StickPatch["shot"],
        });
        break;
      case "backdrop":
        rerollScene(jobId, a.scene);
        break;
      case "image":
        await setSceneImageFromSearch(jobId, a.scene, a.query, a.provider, a.imageId);
        break;
      case "rerender": {
        const job = requestRerender(jobId);
        setQueueRunning(true);
        ensureWorker(getWorkerInfo().alive);
        return Response.json({ job });
      }
    }
    return Response.json(getSceneEditor(jobId));
  } catch (e) {
    return fail(e);
  }
}
