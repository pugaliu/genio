// Pede ao Claude o clima das faixas (Fase 21): 1 chamada para até 60 faixas, só com nomes, etiquetas e medidas.
import { z } from "zod";
import { ClaudeLimitError } from "@/lib/claude";
import { classifyWithClaude, MAX_CLASSIFY } from "@/lib/musicImport";

const Features = z.object({ durationSec: z.number(), bpm: z.number().nullable(), pulse: z.number(), loudnessDb: z.number(), dynamicsDb: z.number(), brightness: z.number() });
const Body = z.object({
  items: z
    .array(
      z.object({
        name: z.string().max(300),
        tags: z.object({ title: z.string().max(200).optional(), artist: z.string().max(200).optional(), genre: z.string().max(200).optional(), comment: z.string().max(200).optional() }).optional(),
        features: Features.nullable().optional(),
      }),
    )
    .min(1)
    .max(MAX_CLASSIFY),
});

export async function POST(req: Request) {
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return Response.json({ error: `Mande de 1 a ${MAX_CLASSIFY} faixas.` }, { status: 400 });
  try {
    return Response.json({ guesses: await classifyWithClaude(body.data.items) });
  } catch (e) {
    const limit = e instanceof ClaudeLimitError;
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: limit ? 429 : 500 });
  }
}
