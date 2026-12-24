// "Olhos" do Claude: junta várias imagens numa GRADE numerada (contact sheet) com o FFmpeg, para o Claude ver
// muitas fotos numa chamada só gastando pouco do limite (cada grade ~1500x650 px ≈ 1,3 mil tokens).
// O número de cada célula é o que o Claude usa para responder.
import fs from "node:fs";
import path from "node:path";
import { runProc } from "./proc";

export type SheetItem = { file: string; label: string };

export const SHEET_COLS = 4;
export const SHEET_ROWS = 3;
export const SHEET_SIZE = SHEET_COLS * SHEET_ROWS; // 12 imagens por grade
const CELL_W = 376;
const CELL_H = 212;
const GAP = 8;

/** Uma fonte em negrito do Windows (ou do Linux, para testes) para escrever os números. */
export function labelFont(): { dir: string; file: string } | null {
  const winFonts = path.join(process.env.WINDIR ?? "C:\\Windows", "Fonts");
  const candidates = [
    [winFonts, "arialbd.ttf"],
    [winFonts, "segoeuib.ttf"],
    [winFonts, "verdanab.ttf"],
    ["/usr/share/fonts/truetype/dejavu", "DejaVuSans-Bold.ttf"],
  ];
  for (const [dir, file] of candidates) if (fs.existsSync(/*turbopackIgnore: true*/ path.join(/*turbopackIgnore: true*/ dir, file))) return { dir, file };
  return null;
}

/** Só letras/números/hífen no rótulo (vai dentro do filtro do FFmpeg). */
const safeLabel = (s: string) => s.replace(/[^0-9A-Za-z-]/g, "").slice(0, 8) || "?";

/**
 * Monta uma grade JPG com até 12 imagens (4x3), cada uma com o rótulo no canto superior esquerdo.
 * Imagens são encaixadas sem cortar (barras escuras quando a proporção é diferente).
 */
export type SheetLayout = { cols: number; cellW: number; cellH: number; max: number };
const DEFAULT_LAYOUT: SheetLayout = { cols: SHEET_COLS, cellW: CELL_W, cellH: CELL_H, max: SHEET_SIZE };
/** Grade com células grandes (2 colunas de 760x428) para quando o detalhe importa (ex.: prints de estilo). */
export const BIG_LAYOUT: SheetLayout = { cols: 2, cellW: 760, cellH: 428, max: 6 };

export async function makeContactSheet(items: SheetItem[], out: string, signal?: AbortSignal, layout: SheetLayout = DEFAULT_LAYOUT): Promise<void> {
  const { cols: COLS, cellW: CELL_W, cellH: CELL_H } = layout;
  const SHEET_COLS = COLS;
  if (!items.length) throw new Error("Grade sem imagens.");
  if (items.length > layout.max) throw new Error(`No máximo ${layout.max} imagens por grade.`);
  const font = labelFont();
  const cols = Math.min(SHEET_COLS, items.length);
  const rows = Math.ceil(items.length / SHEET_COLS);
  const W = cols * CELL_W + (cols - 1) * GAP;
  const H = rows * CELL_H + (rows - 1) * GAP;
  const args: string[] = ["-hide_banner", "-loglevel", "error", "-y"];
  for (const it of items) args.push("-i", path.resolve(it.file));
  const cells = items.map((it, i) => {
    const text = font
      ? `,drawtext=fontfile=${font.file}:text=${safeLabel(it.label)}:x=8:y=8:fontsize=34:fontcolor=white:box=1:boxcolor=black@0.8:boxborderw=7`
      : "";
    return `[${i}:v]scale=${CELL_W}:${CELL_H}:force_original_aspect_ratio=decrease,pad=${CELL_W}:${CELL_H}:(ow-iw)/2:(oh-ih)/2:color=0x1a1a1a,setsar=1,format=rgb24${text}[c${i}]`;
  });
  let filter: string;
  if (items.length === 1) {
    filter = `${cells[0]};[c0]format=yuvj420p[out]`;
  } else {
    const layout = items.map((_, i) => `${(i % SHEET_COLS) * (CELL_W + GAP)}_${Math.floor(i / SHEET_COLS) * (CELL_H + GAP)}`).join("|");
    filter = `${cells.join(";")};${items.map((_, i) => `[c${i}]`).join("")}xstack=inputs=${items.length}:layout=${layout}:fill=0x000000,crop=${W}:${H}:0:0,format=yuvj420p[out]`;
  }
  fs.mkdirSync(path.dirname(out), { recursive: true });
  // cwd = pasta da fonte: o caminho da fonte vai sem "C:" (que o filtro do FFmpeg entenderia como separador)
  const r = await runProc("ffmpeg", [...args, "-filter_complex", filter, "-map", "[out]", "-frames:v", "1", "-q:v", "4", path.resolve(out)], {
    timeoutMs: 120_000,
    signal,
    cwd: font?.dir,
  });
  if (r.code !== 0) throw new Error(`ffmpeg (grade de imagens) falhou: ${(r.error ?? r.stderr).trim().slice(-500)}`);
}

/** Divide uma lista em grades de 12 e grava em `dir/<prefix>-N.jpg`. Devolve os arquivos e o item de cada célula. */
export async function makeSheets<T extends SheetItem>(
  items: T[],
  dir: string,
  prefix: string,
  signal?: AbortSignal,
  layout: SheetLayout = DEFAULT_LAYOUT,
): Promise<{ file: string; items: T[] }[]> {
  const out: { file: string; items: T[] }[] = [];
  for (let i = 0; i < items.length; i += layout.max) {
    const chunk = items.slice(i, i + layout.max);
    const file = path.join(dir, `${prefix}-${out.length + 1}.jpg`);
    await makeContactSheet(chunk, file, signal, layout);
    out.push({ file, items: chunk });
  }
  return out;
}
