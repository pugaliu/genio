// "Conectar canal": abre o Chrome do perfil deste canal no YouTube Studio para o dono fazer login.
import type { NextRequest } from "next/server";
import { getChannel, setConnectState } from "@/lib/channels";
import { startStudioTask } from "@/lib/studio/runner";
import { reconcileStudio } from "@/lib/studio/state";

export async function POST(_req: NextRequest, ctx: RouteContext<"/api/channels/[id]/connect">) {
  const id = Number((await ctx.params).id);
  const ch = Number.isInteger(id) && id > 0 ? getChannel(id) : null;
  if (!ch) return Response.json({ error: "Canal não encontrado." }, { status: 404 });
  reconcileStudio();
  const r = startStudioTask("connect", ch.id);
  if (!r.ok) return Response.json({ error: r.error }, { status: 409 });
  setConnectState(ch.id, "waiting_login", "Abrindo o Chrome…");
  return Response.json({ channel: getChannel(ch.id) });
}
