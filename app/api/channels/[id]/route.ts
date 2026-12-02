// Um canal: renomear, ligar/desligar "Revisar antes de agendar", apagar (com o perfil do Chrome).
import type { NextRequest } from "next/server";
import { z } from "zod";
import { deleteChannel, getChannel, updateChannel } from "@/lib/channels";
import { getStudioTask } from "@/lib/studio/runner";

const Body = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  reviewBeforeSchedule: z.boolean().optional(),
  uploadTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Horário inválido (HH:MM).").optional(),
  uploadEveryDays: z.number().int().min(1).max(30).optional(),
});

async function idOf(ctx: RouteContext<"/api/channels/[id]">) {
  const n = Number((await ctx.params).id);
  return Number.isInteger(n) && n > 0 ? n : null;
}

export async function PATCH(req: NextRequest, ctx: RouteContext<"/api/channels/[id]">) {
  const id = await idOf(ctx);
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!id || !body.success) return Response.json({ error: "Pedido inválido." }, { status: 400 });
  if (!getChannel(id)) return Response.json({ error: "Canal não encontrado." }, { status: 404 });
  try {
    updateChannel(id, body.data);
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 400 });
  }
  return Response.json({ channel: getChannel(id) });
}

export async function DELETE(_req: NextRequest, ctx: RouteContext<"/api/channels/[id]">) {
  const id = await idOf(ctx);
  if (!id) return Response.json({ error: "Pedido inválido." }, { status: 400 });
  const task = getStudioTask();
  if (task && task.kind === "connect" && task.targetId === id)
    return Response.json({ error: "Feche a janela do Chrome deste canal antes de apagar." }, { status: 409 });
  return Response.json({ ok: deleteChannel(id) });
}
