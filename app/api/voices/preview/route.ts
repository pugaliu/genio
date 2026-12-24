// Amostra de voz: POST gera o MP3 (edge-tts) e devolve a URL; GET ?f=<arquivo>.mp3 serve o áudio.
import fs from "node:fs";
import path from "node:path";
import type { NextRequest } from "next/server";
import { z } from "zod";
import { makeVoicePreview, VOICE_PREVIEW_DIR } from "@/lib/voices";

const Body = z.object({ voiceId: z.string().max(100), rate: z.string().max(5), text: z.string().max(300).optional(), language: z.string().max(10).optional() });

export async function POST(request: Request) {
  const body = Body.safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ error: "Pedido inválido." }, { status: 400 });
  try {
    const file = await makeVoicePreview(body.data.voiceId, body.data.rate, body.data.text, body.data.language);
    return Response.json({ url: `/api/voices/preview?f=${file}` });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 502 });
  }
}

export async function GET(request: NextRequest) {
  const f = request.nextUrl.searchParams.get("f") ?? "";
  if (!/^[a-f0-9]{16}\.(mp3|wav)$/.test(f)) return new Response("Arquivo inválido", { status: 400 });
  const full = path.join(VOICE_PREVIEW_DIR, f);
  if (!fs.existsSync(full)) return new Response("Não encontrado", { status: 404 });
  return new Response(fs.readFileSync(full), {
    headers: { "Content-Type": f.endsWith(".wav") ? "audio/wav" : "audio/mpeg", "Cache-Control": "private, max-age=86400" },
  });
}
