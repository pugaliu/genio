// Canais do YouTube (um perfil de Chrome por canal): listar e criar.
import { connection } from "next/server";
import { z } from "zod";
import { createChannel, listChannels } from "@/lib/channels";
import { reconcileStudio } from "@/lib/studio/state";

export async function GET() {
  await connection();
  const task = reconcileStudio();
  return Response.json({ channels: listChannels(), task });
}

export async function POST(req: Request) {
  const body = z.object({ name: z.string().trim().min(2, "Dê um nome ao canal.").max(80) }).safeParse(await req.json().catch(() => null));
  if (!body.success) return Response.json({ error: body.error.issues[0]?.message ?? "Pedido inválido." }, { status: 400 });
  return Response.json({ channel: createChannel(body.data.name) }, { status: 201 });
}
