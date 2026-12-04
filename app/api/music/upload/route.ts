// Envia arquivos de música pela tela (Fase 21): vão para a _entrada da pasta de músicas, para classificar.
import { saveToInbox } from "@/lib/musicImport";

const MAX_BYTES = 200 * 1024 * 1024;

export async function POST(req: Request) {
  const form = await req.formData().catch(() => null);
  if (!form) return Response.json({ error: "Envie os arquivos." }, { status: 400 });
  const saved: string[] = [];
  const errors: string[] = [];
  for (const v of form.getAll("files")) {
    if (typeof v === "string") continue;
    if (v.size > MAX_BYTES) {
      errors.push(`${v.name}: maior que 200 MB`);
      continue;
    }
    try {
      saved.push(saveToInbox(v.name, new Uint8Array(await v.arrayBuffer())));
    } catch (e) {
      errors.push(e instanceof Error ? e.message : String(e));
    }
  }
  return Response.json({ saved, errors }, { status: saved.length || !errors.length ? 200 : 400 });
}
