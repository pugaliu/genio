// Toca uma faixa na tela (Fase 21): só arquivos de áudio da pasta de músicas ou que já apareceram em "Procurar músicas".
import fs from "node:fs";
import path from "node:path";
import { canPreview } from "@/lib/musicImport";

const TYPES: Record<string, string> = { ".mp3": "audio/mpeg", ".wav": "audio/wav", ".m4a": "audio/mp4", ".aac": "audio/aac", ".ogg": "audio/ogg", ".flac": "audio/flac" };

export async function GET(req: Request) {
  const file = new URL(req.url).searchParams.get("f") ?? "";
  if (!canPreview(file)) return new Response("Arquivo não encontrado.", { status: 404 });
  const data = fs.readFileSync(/*turbopackIgnore: true*/ file);
  return new Response(new Uint8Array(data), {
    headers: { "Content-Type": TYPES[path.extname(file).toLowerCase()] ?? "application/octet-stream", "Content-Length": String(data.length), "Cache-Control": "no-store" },
  });
}
