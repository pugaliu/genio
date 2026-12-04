// Músicas por clima (Fase 21): GET = cria as subpastas que faltarem e mostra a pasta (faixas por clima, soltas, entrada);
// POST = cria as subpastas dos climas (+ _entrada e LEIA-ME).
import { connection } from "next/server";
import { downloadsDir, ensureMoodFolders, INBOX_NAME, musicLibrary } from "@/lib/musicImport";

export async function GET() {
  await connection();
  try {
    ensureMoodFolders(); // a pasta já fica organizada por clima na primeira visita
  } catch {
    /* pasta sem permissão: a tela mostra o botão */
  }
  return Response.json({ ...musicLibrary(), downloadsDir: downloadsDir(), inboxName: INBOX_NAME });
}

export async function POST() {
  try {
    const created = ensureMoodFolders();
    return Response.json({ created, ...musicLibrary(), downloadsDir: downloadsDir(), inboxName: INBOX_NAME });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
