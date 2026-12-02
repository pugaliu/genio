// Fila automática de upload: pôr na fila (um vídeo ou todos os prontos), tirar da fila, pausar/retomar.
// Depois de cada mudança o app já tenta começar o próximo (se o navegador estiver livre).
import type { NextRequest } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { dequeueVideo, enqueueVideo, listQueue, setQueuePaused, startNextQueuedUpload } from "@/lib/studio/queue";
import { reconcileStudio } from "@/lib/studio/state";
import { listVideos } from "@/lib/videos";

const Vis = z.enum(["scheduled", "private", "unlisted", "public"]);
const Body = z.union([
  z.object({ videoId: z.number().int().positive(), channelId: z.number().int().positive(), visibility: Vis, scheduledAt: z.string().datetime({ offset: true }).nullable().optional(), autoSlot: z.boolean().optional() }),
  // "Enfileirar todos os prontos": cada um no canal do seu molde, agendado no próximo horário livre
  z.object({ allReady: z.literal(true), visibility: Vis.optional() }),
]);

function kick() {
  reconcileStudio();
  return startNextQueuedUpload();
}

export async function POST(req: Request) {
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return Response.json({ error: "Pedido inválido." }, { status: 400 });
  try {
    if ("allReady" in body.data) {
      const visibility = body.data.visibility ?? "scheduled";
      const added: number[] = [];
      const skipped: string[] = [];
      for (const v of listVideos().filter((x) => x.status === "ready")) {
        const ch = v.channelId ?? (getDb().prepare("SELECT channel_id FROM templates WHERE id = ?").get(v.templateId) as { channel_id: number | null } | undefined)?.channel_id;
        if (!ch) {
          skipped.push(`“${v.title}” (molde sem canal)`);
          continue;
        }
        try {
          enqueueVideo(v.id, { channelId: ch, visibility, autoSlot: true });
          added.push(v.id);
        } catch (e) {
          skipped.push(`“${v.title}” (${e instanceof Error ? e.message : e})`);
        }
      }
      return Response.json({ added, skipped, queue: listQueue(), kick: kick() });
    }
    const { videoId, ...p } = body.data;
    enqueueVideo(videoId, p);
    return Response.json({ queue: listQueue(), kick: kick() }, { status: 201 });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 400 });
  }
}

export async function DELETE(req: NextRequest) {
  const id = Number(req.nextUrl.searchParams.get("videoId"));
  if (!Number.isInteger(id) || id <= 0) return Response.json({ error: "Pedido inválido." }, { status: 400 });
  if (!dequeueVideo(id)) return Response.json({ error: "Esse vídeo não está esperando na fila (pode já estar sendo enviado)." }, { status: 409 });
  return Response.json({ queue: listQueue() });
}

export async function PATCH(req: Request) {
  const body = z.object({ paused: z.boolean() }).safeParse(await req.json().catch(() => null));
  if (!body.success) return Response.json({ error: "Pedido inválido." }, { status: 400 });
  setQueuePaused(body.data.paused);
  return Response.json({ paused: body.data.paused, queue: listQueue(), kick: body.data.paused ? null : kick() });
}
