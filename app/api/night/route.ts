// Modo noturno: estado/resumo (GET) e ações (POST start | stop | seen).
import { connection } from "next/server";
import { z } from "zod";
import { getWorkerInfo } from "@/lib/jobs";
import { getNightInfo, markNightSeen, startNight, stopNight } from "@/lib/night";
import { ensureWorker, startWorkerDetached } from "@/lib/workerProcess";

export async function GET() {
  await connection();
  const worker = getWorkerInfo();
  ensureWorker(worker.alive); // app aberto = worker ligado (sem precisar de PowerShell)
  return Response.json({ ...getNightInfo(), worker });
}

const Body = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("start"),
    endsBy: z
      .string()
      .regex(/^\d{1,2}:\d{2}$/)
      .nullable()
      .optional(),
  }),
  z.object({ action: z.literal("stop") }),
  z.object({ action: z.literal("seen"), id: z.number().int().positive() }),
]);

export async function POST(request: Request) {
  const body = Body.safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ error: "Pedido inválido." }, { status: 400 });
  try {
    const b = body.data;
    let note: string | null = null;
    if (b.action === "start") {
      startNight({ endsBy: b.endsBy ?? null });
      if (!getWorkerInfo().alive) {
        const r = startWorkerDetached();
        note = r.ok
          ? "O worker estava desligado: liguei ele em segundo plano (log em data/logs/worker.log)."
          : `Não consegui ligar o worker sozinho (${r.error}). Abra um PowerShell nesta pasta e rode: npm run worker`;
      }
    } else if (b.action === "stop") {
      stopNight();
    } else {
      markNightSeen(b.id);
    }
    return Response.json({ ...getNightInfo(), worker: getWorkerInfo(), note });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 400 });
  }
}
