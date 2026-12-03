// Estilos de legenda criados pelo dono (Fase 29): guardados no banco (tabela caption_styles) e mostrados na
// galeria dos Moldes junto com os prontos. "Criar estilo de legenda": o Claude transforma uma descrição e/ou um
// print de outro vídeo nas opções do estilo (1 chamada, sem web; com print ele VÊ a imagem).
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { runClaude } from "./claude";
import { getDb } from "./db";
import { DATA_DIR } from "./paths";
import { CaptionStyleSchema, parseCaptionStyle } from "./templateSchema";
import {
  CAPTION_ANIMATIONS,
  CAPTION_BACKGROUNDS,
  CAPTION_FONTS,
  CAPTION_HIGHLIGHTS,
  CAPTION_POSITIONS,
  CAPTION_PRESETS,
  type CaptionStyle,
} from "../remotion/captions/style";

export type SavedCaptionStyle = { id: number; name: string; description: string | null; style: CaptionStyle; createdAt: string };

type Row = { id: number; name: string; description: string | null; style: string; created_at: string };

const fromRow = (r: Row): SavedCaptionStyle => {
  let raw: unknown = null;
  try {
    raw = JSON.parse(r.style);
  } catch {
    /* estilo corrompido vira o padrão */
  }
  return { id: r.id, name: r.name, description: r.description, style: { ...parseCaptionStyle(raw), preset: `meu:${r.id}` }, createdAt: r.created_at };
};

export function listCaptionStyles(): SavedCaptionStyle[] {
  return (getDb().prepare("SELECT * FROM caption_styles ORDER BY id DESC").all() as Row[]).map(fromRow);
}

export function getCaptionStyle(id: number): SavedCaptionStyle | null {
  const r = getDb().prepare("SELECT * FROM caption_styles WHERE id = ?").get(id) as Row | undefined;
  return r ? fromRow(r) : null;
}

export function saveCaptionStyle(name: string, style: CaptionStyle, description: string | null = null): SavedCaptionStyle {
  const clean = CaptionStyleSchema.parse(style);
  const r = getDb()
    .prepare("INSERT INTO caption_styles (name, description, style) VALUES (?, ?, ?)")
    .run(name.trim().slice(0, 60) || "Meu estilo", description?.trim().slice(0, 2000) || null, JSON.stringify(clean));
  const id = Number(r.lastInsertRowid);
  // o preset aponta para o próprio registro (a galeria marca o escolhido)
  getDb().prepare("UPDATE caption_styles SET style = ? WHERE id = ?").run(JSON.stringify({ ...clean, preset: `meu:${id}` }), id);
  return getCaptionStyle(id)!;
}

export function deleteCaptionStyle(id: number): boolean {
  return getDb().prepare("DELETE FROM caption_styles WHERE id = ?").run(id).changes > 0;
}

// ───────────────────────── criar com o Claude ─────────────────────────

export const CaptionAutoRequestSchema = z
  .object({
    description: z.string().trim().max(2000).default(""),
    /** print de outro vídeo (data URL PNG/JPG), opcional */
    image: z
      .string()
      .regex(/^data:image\/(png|jpe?g|webp);base64,/, "Envie um print PNG ou JPG.")
      .max(12_000_000, "Print grande demais (máx. ~8 MB).")
      .nullable()
      .default(null),
  })
  .refine((r) => r.description.length >= 3 || r.image, { message: "Descreva o estilo ou envie um print." });
export type CaptionAutoRequest = z.infer<typeof CaptionAutoRequestSchema>;

const AutoResultSchema = z.object({
  name: z.string().trim().min(2).max(60),
  style: CaptionStyleSchema.omit({ preset: true }),
  notes: z.string().trim().max(400), // o que não deu para reproduzir exatamente
});
export type CaptionAutoResult = { name: string; style: CaptionStyle; notes: string };

const list = (arr: readonly { id: string; label: string }[]) => arr.map((x) => `"${x.id}" (${x.label})`).join(", ");

export function captionAutoPrompt(description: string, withImage: boolean): string {
  return [
    "Crie um ESTILO DE LEGENDA queimada para vídeos do YouTube (o Gênio desenha a legenda em código, frase a frase, com o tempo de cada palavra).",
    withImage
      ? "Junto vai um PRINT de um vídeo com a legenda que o dono quer imitar. Olhe a legenda do print: fonte, tamanho relativo, cores, contorno, fundo, posição, maiúsculas, destaque de palavra. Reproduza o mais parecido possível com as opções abaixo."
      : "",
    description ? `Pedido do dono: """${description}"""` : "",
    "",
    "Opções (use exatamente estes ids):",
    `- font: ${list(CAPTION_FONTS)}`,
    "- size: tamanho da letra em px para um vídeo de 1080 de altura (28 a 140; legenda comum ≈ 48–60; estilo Shorts ≈ 75–100; uma palavra gigante ≈ 110–130).",
    "- uppercase: true/false. italic: true/false. shadow: sombra suave. glow: brilho neon na cor de destaque.",
    "- textColor, highlightColor, outlineColor, backgroundColor: cores #rrggbb.",
    "- outlineWidth: contorno das letras em px (0 = sem; 6–12 = contorno grosso estilo Shorts).",
    `- background: ${list(CAPTION_BACKGROUNDS)}; backgroundOpacity 0 a 1.`,
    `- position: ${list(CAPTION_POSITIONS)}.`,
    "- wordsPerLine: quantas palavras aparecem por vez (1 a 12).",
    `- animation: ${list(CAPTION_ANIMATIONS)}.`,
    `- highlight: ${list(CAPTION_HIGHLIGHTS)}.`,
    "",
    `Para referência, alguns estilos prontos: ${CAPTION_PRESETS.filter((p) => p.id !== "estilo")
      .map((p) => `${p.label} = ${JSON.stringify(p.style)}`)
      .join("; ")}.`,
    "",
    "Responda com: name (nome curto em português para o estilo), style (todas as opções) e notes (1 frase em português simples: o que ficou diferente do pedido/print, ou \"\").",
  ]
    .filter((l) => l !== "")
    .join("\n");
}

/** 1 chamada ao Claude (sonnet, sem web). Com print, a imagem vai na própria mensagem. */
export async function generateCaptionStyle(req: CaptionAutoRequest): Promise<CaptionAutoResult> {
  let imagePath: string | null = null;
  if (req.image) {
    const m = /^data:image\/(png|jpe?g|webp);base64,([\s\S]+)$/.exec(req.image)!;
    const dir = path.join(DATA_DIR, "cache", "caption-prints");
    fs.mkdirSync(dir, { recursive: true });
    imagePath = path.join(dir, `print-${Date.now()}.${m[1] === "png" ? "png" : m[1] === "webp" ? "webp" : "jpg"}`);
    fs.writeFileSync(imagePath, Buffer.from(m[2], "base64"));
  }
  const { data } = await runClaude({
    prompt: captionAutoPrompt(req.description, !!imagePath),
    schema: AutoResultSchema,
    purpose: "caption-style",
    images: imagePath ? [imagePath] : undefined,
    timeoutMs: 5 * 60_000,
  });
  return { name: data.name, style: { ...data.style, preset: "criado" }, notes: data.notes };
}
