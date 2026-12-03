// "Aprender estilo" (Fase 12): listar os estilos aprendidos e aprender um novo a partir de prints (pasta ou envio).
import fs from "node:fs";
import path from "node:path";
import { connection } from "next/server";
import { z } from "zod";
import { ClaudeError, ClaudeLimitError } from "@/lib/claude";
import { learnStyle, listLearnedStyles, STYLE_INBOX, MAX_PRINTS } from "@/lib/learnedStyles";

export const maxDuration = 300;

/** Subpastas de data/aprender-estilo com quantas imagens cada uma tem (atalho na tela). */
function inboxFolders() {
  fs.mkdirSync(STYLE_INBOX, { recursive: true });
  return fs
    .readdirSync(STYLE_INBOX, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => ({
      name: e.name,
      prints: fs.readdirSync(path.join(STYLE_INBOX, e.name)).filter((f) => /\.(jpe?g|png|webp|bmp)$/i.test(f)).length,
    }));
}

export async function GET(req: Request) {
  await connection();
  const approvedOnly = new URL(req.url).searchParams.get("approved") === "1";
  return Response.json({ styles: listLearnedStyles({ approvedOnly }), inbox: STYLE_INBOX, folders: approvedOnly ? [] : inboxFolders() });
}

const LearnSchema = z
  .object({
    name: z.string().trim().max(60).default(""),
    hint: z.string().trim().max(1500).default(""),
    dir: z.string().trim().max(500).default(""),
    /** prints enviados pela tela (data URL), salvos numa subpasta nova de data/aprender-estilo */
    images: z
      .array(z.string().regex(/^data:image\/(png|jpe?g|webp);base64,/, "Envie prints PNG ou JPG.").max(12_000_000, "Print grande demais (máx. ~8 MB)."))
      .max(20)
      .default([]),
  })
  .refine((r) => r.dir || r.images.length, { message: "Escolha a pasta com os prints ou envie as imagens." });

const slug = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase()
    .slice(0, 40) || "estilo";

export async function POST(req: Request) {
  const body = LearnSchema.safeParse(await req.json().catch(() => null));
  if (!body.success) return Response.json({ error: body.error.issues[0]?.message ?? "Pedido inválido." }, { status: 400 });
  let dir = body.data.dir;
  if (body.data.images.length) {
    const folder = path.join(STYLE_INBOX, `${slug(body.data.name || "estilo")}-${Date.now()}`);
    fs.mkdirSync(folder, { recursive: true });
    body.data.images.slice(0, MAX_PRINTS * 2).forEach((img, i) => {
      const m = /^data:image\/(png|jpe?g|webp);base64,([\s\S]+)$/.exec(img)!;
      const ext = m[1] === "png" ? "png" : m[1] === "webp" ? "webp" : "jpg";
      fs.writeFileSync(path.join(folder, `print-${String(i + 1).padStart(2, "0")}.${ext}`), Buffer.from(m[2], "base64"));
    });
    dir = folder;
  }
  try {
    return Response.json(await learnStyle({ dir, name: body.data.name, hint: body.data.hint }));
  } catch (e) {
    if (e instanceof ClaudeLimitError) return Response.json({ error: e.message, limited: true, pausedUntil: e.pausedUntil.toISOString() }, { status: 429 });
    if (e instanceof ClaudeError) return Response.json({ error: e.message }, { status: 502 });
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 400 });
  }
}
