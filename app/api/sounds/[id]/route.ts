// Um som (Fase 25): GET devolve o WAV (catálogo ou biblioteca; sintetizado na 1ª vez); DELETE apaga um som criado
// pelo Claude (vídeos já feitos guardam a própria cópia em sounds.json e não mudam).
import fs from "node:fs";
import { soundFile } from "@/lib/sfx";
import { deleteSound, getSound, SOUND_ID_RE } from "@/lib/soundLibrary";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Ctx) {
  const { id } = await params;
  if (!SOUND_ID_RE.test(id)) return new Response("Som inválido.", { status: 400 });
  const file = await soundFile(id).catch(() => null);
  if (!file || !fs.existsSync(file)) return new Response("Som não encontrado.", { status: 404 });
  const data = fs.readFileSync(file);
  return new Response(new Uint8Array(data), { headers: { "Content-Type": "audio/wav", "Cache-Control": "no-store", "Content-Length": String(data.length) } });
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const { id } = await params;
  if (!SOUND_ID_RE.test(id) || !getSound(id)) return Response.json({ error: "Som não encontrado (os do catálogo não podem ser apagados)." }, { status: 404 });
  deleteSound(id);
  return Response.json({ ok: true });
}
