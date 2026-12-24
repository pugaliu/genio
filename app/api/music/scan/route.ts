// Procura faixas para importar (Fase 21): soltas na pasta de músicas, na _entrada e numa pasta de fora (ex.: Downloads),
// com etiquetas, medidas do som (FFmpeg) e o clima sugerido. Nenhuma chamada ao Claude.
import fs from "node:fs";
import { z } from "zod";
import { scanForImport } from "@/lib/musicImport";

const Body = z.object({ dir: z.string().trim().max(500).optional().nullable() });

export async function POST(req: Request) {
  const body = Body.safeParse(await req.json().catch(() => ({})));
  if (!body.success) return Response.json({ error: "Pedido inválido." }, { status: 400 });
  const dir = body.data.dir || null;
  if (dir && !(fs.existsSync(/*turbopackIgnore: true*/ dir) && fs.statSync(/*turbopackIgnore: true*/ dir).isDirectory())) return Response.json({ error: "Essa pasta não existe." }, { status: 400 });
  try {
    return Response.json({ candidates: await scanForImport(dir) });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
