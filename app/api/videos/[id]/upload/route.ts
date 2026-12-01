// Enviar um vídeo pronto para o YouTube pelo Chrome do canal (agendar, privado, não listado ou público).
import { connection, type NextRequest } from "next/server";
import { z } from "zod";
import { getChannel, isDailyBlocked } from "@/lib/channels";
import { startStudioTask } from "@/lib/studio/runner";
import { reconcileStudio } from "@/lib/studio/state";
import { createUpload, latestUploadFor, setVideoUploadState, updateUpload } from "@/lib/studio/uploads";
import { getVideo } from "@/lib/videos";

async function idOf(ctx: RouteContext<"/api/videos/[id]/upload">) {
  const n = Number((await ctx.params).id);
  return Number.isInteger(n) && n > 0 ? n : null;
}

export async function GET(_req: NextRequest, ctx: RouteContext<"/api/videos/[id]/upload">) {
  await connection();
  const id = await idOf(ctx);
  if (!id) return Response.json({ error: "Pedido inválido." }, { status: 400 });
  const task = reconcileStudio();
  return Response.json({ upload: latestUploadFor(id), task });
}

const Body = z.object({
  channelId: z.number().int().positive(),
  visibility: z.enum(["scheduled", "private", "unlisted", "public"]),
  scheduledAt: z.string().datetime({ offset: true }).nullable().optional(),
});

export async function POST(req: NextRequest, ctx: RouteContext<"/api/videos/[id]/upload">) {
  const id = await idOf(ctx);
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!id || !body.success) return Response.json({ error: "Pedido inválido." }, { status: 400 });
  const video = getVideo(id);
  if (!video) return Response.json({ error: "Vídeo não encontrado." }, { status: 404 });
  if (!["ready", "needs_attention"].includes(video.status)) return Response.json({ error: "Este vídeo já está sendo enviado ou já foi para o YouTube." }, { status: 409 });
  const ch = getChannel(body.data.channelId);
  if (!ch) return Response.json({ error: "Canal não encontrado." }, { status: 404 });
  if (!ch.ytChannelId) return Response.json({ error: `Conecte o canal “${ch.name}” primeiro (Config → Canais → Conectar canal).` }, { status: 400 });
  if (isDailyBlocked(ch))
    return Response.json({ error: `O YouTube avisou limite diário neste canal. Tente depois de ${new Date(ch.dailyUploadBlockedUntil!).toLocaleString("pt-BR")}.` }, { status: 409 });
  let scheduledAt: string | null = null;
  if (body.data.visibility === "scheduled") {
    const t = body.data.scheduledAt ? new Date(body.data.scheduledAt) : null;
    if (!t || t.getTime() < Date.now() + 15 * 60_000) return Response.json({ error: "Escolha data e hora pelo menos 15 minutos no futuro." }, { status: 400 });
    scheduledAt = t.toISOString();
  }
  if (reconcileStudio()) return Response.json({ error: "Já tem uma tarefa do navegador rodando (um upload ou um “Conectar canal”). Espere terminar." }, { status: 409 });

  const up = createUpload({ videoId: id, channelId: ch.id, review: ch.reviewBeforeSchedule, visibility: body.data.visibility, scheduledAt });
  const r = startStudioTask("upload", up.id);
  if (!r.ok) {
    updateUpload(up.id, { status: "aborted", error: r.error, message: r.error });
    setVideoUploadState(id, video.status, { error: r.error });
    return Response.json({ error: r.error }, { status: 409 });
  }
  return Response.json({ upload: up }, { status: 201 });
}
