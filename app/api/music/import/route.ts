// Importa/move faixas para a subpasta do clima (Fase 21): copia as de fora, move as que já estão na pasta de músicas.
// Também serve para trocar o clima de uma faixa já classificada (move entre subpastas).
import { z } from "zod";
import { importTracks, musicLibrary } from "@/lib/musicImport";
import { SOUND_MOOD_IDS } from "@/lib/soundCatalog";

const Body = z.object({ items: z.array(z.object({ file: z.string().min(3).max(1000), mood: z.enum(SOUND_MOOD_IDS) })).min(1).max(300) });

export async function POST(req: Request) {
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return Response.json({ error: "Escolha as faixas e o clima de cada uma." }, { status: 400 });
  const results = importTracks(body.data.items);
  return Response.json({ results, library: musicLibrary() });
}
