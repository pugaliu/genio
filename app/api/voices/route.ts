// Lista de vozes do edge-tts (com cache de 7 dias em data/cache/).
import { connection } from "next/server";
import { listVoices } from "@/lib/voices";

export async function GET() {
  await connection();
  return Response.json(await listVoices());
}
