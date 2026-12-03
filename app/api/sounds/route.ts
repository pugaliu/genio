// Biblioteca de sons (Fase 25): GET lista o catálogo pronto (por clima), as trilhas geradas por clima e os sons
// criados pelo Claude; POST cria um som novo a partir de uma descrição (1 chamada ao Claude + conferência).
import { connection } from "next/server";
import { z } from "zod";
import { CATALOG_IDS, SOUND_CATALOG, SOUND_MOOD_IDS, SOUND_MOODS } from "@/lib/soundCatalog";
import { MUSIC_MOODS } from "@/lib/musicSynth";
import { createSounds, getSound, listSounds, slugifySound, SOUND_ID_RE } from "@/lib/soundLibrary";
import { ClaudeLimitError } from "@/lib/claude";

export async function GET() {
  await connection();
  return Response.json({
    moods: SOUND_MOODS,
    catalog: SOUND_CATALOG.map((s) => ({ id: s.id, label: s.label, moods: s.moods, use: s.use, duration: s.recipe?.duration ?? (s.ffmpeg === "whoosh" ? 0.6 : 1) })),
    music: MUSIC_MOODS,
    library: listSounds().map((s) => ({ id: s.id, name: s.name, mood: s.mood, description: s.description, duration: s.recipe.duration, layers: s.recipe.layers.length, uses: s.uses, sourceJob: s.sourceJob, createdAt: s.createdAt })),
  });
}

const Body = z.object({
  name: z.string().trim().min(2).max(60),
  mood: z.enum(SOUND_MOOD_IDS),
  description: z.string().trim().min(5).max(300),
});

export async function POST(req: Request) {
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return Response.json({ error: "Diga um nome, o clima e como o som é (5 a 300 caracteres)." }, { status: 400 });
  const id = slugifySound(body.data.name);
  if (!SOUND_ID_RE.test(id)) return Response.json({ error: "Nome inválido (use letras e números)." }, { status: 400 });
  if (CATALOG_IDS.has(id) || getSound(id)) return Response.json({ error: `Já existe um som "${id}".` }, { status: 409 });
  const logs: string[] = [];
  try {
    const r = await createSounds([{ id, mood: body.data.mood, description: `${body.data.name}: ${body.data.description}` }], { log: (m) => logs.push(m) });
    if (!r.created.length) return Response.json({ error: `O som não passou na conferência: ${r.failed[0]?.reason ?? "falhou"}.`, logs }, { status: 422 });
    return Response.json({ sound: getSound(id), logs });
  } catch (e) {
    const limit = e instanceof ClaudeLimitError;
    return Response.json({ error: e instanceof Error ? e.message : String(e), logs }, { status: limit ? 429 : 500 });
  }
}
