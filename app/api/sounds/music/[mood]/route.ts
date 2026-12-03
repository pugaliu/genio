// Trilha gerada em código de um clima (Fase 25), para ouvir na tela: ?v=0..3 escolhe a variação.
// A primeira vez leva alguns segundos (o loop é sintetizado e guardado em data/cache/music/).
import fs from "node:fs";
import { ensureMusic, isMusicMood, MUSIC_VARIATIONS } from "@/lib/musicSynth";

type Ctx = { params: Promise<{ mood: string }> };

export async function GET(req: Request, { params }: Ctx) {
  const { mood } = await params;
  if (!isMusicMood(mood)) return new Response("Clima inválido.", { status: 400 });
  const v = Math.abs(Number(new URL(req.url).searchParams.get("v") ?? 0) || 0) % MUSIC_VARIATIONS;
  try {
    const file = await ensureMusic(mood, v);
    const data = fs.readFileSync(file);
    return new Response(new Uint8Array(data), { headers: { "Content-Type": "audio/flac", "Cache-Control": "no-store", "Content-Length": String(data.length) } });
  } catch (e) {
    return new Response(`Não consegui gerar a trilha: ${e instanceof Error ? e.message : String(e)}`, { status: 500 });
  }
}
