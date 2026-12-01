// Liga/desliga a fila ("Produzir tudo" / "Pausar a fila").
import { z } from "zod";
import { getWorkerInfo, setQueueRunning } from "@/lib/jobs";

const Body = z.object({ running: z.boolean() });

export async function POST(request: Request) {
  const body = Body.safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ error: "Pedido inválido." }, { status: 400 });
  setQueueRunning(body.data.running);
  return Response.json({ worker: getWorkerInfo() });
}
