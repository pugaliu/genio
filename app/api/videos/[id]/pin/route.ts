// Comentário fixado com o link do produto (Fase 13), por vídeo.
// GET → { enabled, reason, text, status, message, dueAt }
// POST { action: "save", text } | { action: "now" } (comentar agora / tentar de novo) | { action: "off" } (não comentar)
import { connection, type NextRequest } from "next/server";
import { z } from "zod";
import { getChannel } from "@/lib/channels";
import { getDb } from "@/lib/db";
import { defaultPinComment, pinBlocker, retryPinNow, setPinState, startNextPinComment, templateOfVideo } from "@/lib/pinComment";
import { routeId } from "@/lib/routeId";
import { reconcileStudio } from "@/lib/studio/state";
import { getVideo, updateVideo, type Video } from "@/lib/videos";

function view(v: Video) {
  const t = templateOfVideo(v);
  const ch = v.channelId ? getChannel(v.channelId) : t?.channelId ? getChannel(t.channelId) : null;
  const reason = !t ? "O vídeo não tem molde." : !t.productUrl ? "O molde não tem link de produto." : !t.productPromo.pinComment ? "O comentário fixado está desligado no molde." : null;
  return {
    enabled: !reason,
    reason,
    text: v.pinComment?.trim() || defaultPinComment(v, t, ch?.slug ?? null),
    custom: !!v.pinComment?.trim(),
    status: v.pinStatus,
    message: v.pinMessage,
    dueAt: v.pinDueAt,
    attempts: (getDb().prepare("SELECT pin_attempts FROM videos WHERE id = ?").get(v.id) as { pin_attempts: number } | undefined)?.pin_attempts ?? 0,
  };
}

export async function GET(_req: NextRequest, ctx: RouteContext<"/api/videos/[id]/pin">) {
  await connection();
  reconcileStudio();
  const id = await routeId(ctx.params);
  const v = id ? getVideo(id) : null;
  if (!v) return Response.json({ error: "Vídeo não encontrado." }, { status: 404 });
  return Response.json(view(v));
}

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("save"), text: z.string().max(800) }),
  z.object({ action: z.literal("now") }),
  z.object({ action: z.literal("off") }),
]);

export async function POST(req: NextRequest, ctx: RouteContext<"/api/videos/[id]/pin">) {
  const id = await routeId(ctx.params);
  const v = id ? getVideo(id) : null;
  if (!v) return Response.json({ error: "Vídeo não encontrado." }, { status: 404 });
  const b = Body.safeParse(await req.json().catch(() => null));
  if (!b.success) return Response.json({ error: "Pedido inválido." }, { status: 400 });
  if (v.pinStatus === "running") return Response.json({ error: "O Gênio está comentando agora. Espere terminar." }, { status: 409 });
  if (b.data.action === "save") {
    updateVideo(v.id, { pinComment: b.data.text });
  } else if (b.data.action === "off") {
    setPinState(v.id, { status: "off", message: "Você desligou o comentário deste vídeo.", dueAt: null });
  } else {
    if (v.status !== "scheduled" && v.status !== "published") return Response.json({ error: "O vídeo ainda não foi para o YouTube." }, { status: 409 });
    if (!v.pinComment?.trim()) {
      const t = templateOfVideo(v);
      const ch = v.channelId ? getChannel(v.channelId) : null;
      updateVideo(v.id, { pinComment: defaultPinComment(v, t, ch?.slug ?? null) });
    }
    const blocker = pinBlocker(v.id);
    if (blocker) return Response.json({ error: blocker }, { status: 409 });
    retryPinNow(v.id);
    const r = startNextPinComment();
    if (!r.started && r.reason) setPinState(v.id, { status: "pending", message: `Na fila: começa quando o navegador ficar livre (${r.reason}).` });
  }
  return Response.json(view(getVideo(v.id)!));
}
