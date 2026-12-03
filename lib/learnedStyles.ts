// "Aprender estilo" (Fase 12): o dono põe 5 a 10 prints de um vídeo de referência numa pasta; o Claude OLHA os prints
// (em grades grandes, 1 chamada) e devolve uma RECEITA de estilo (LearnedStyleSpec, remotion/learned.ts) que o estilo
// "aprendido" do Remotion sabe desenhar. O Gênio renderiza uma prévia de 20 s; o dono aprova (o estilo aparece nos
// moldes), pede um ajuste por escrito (1 chamada) ou apaga. Nada de código gerado: só a receita, validada pelo zod.
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { runClaude, type RunClaudeOptions } from "./claude";
import { getDb } from "./db";
import { DATA_DIR } from "./paths";
import { BIG_LAYOUT, makeSheets } from "./vision";
import { PACE_LEVELS } from "../remotion/pace";
import {
  DECORATIONS,
  DEFAULT_LEARNED_SPEC,
  LEARNED_BACKGROUNDS,
  LEARNED_FONTS,
  PHOTO_FILTERS,
  PHOTO_FRAMES,
  PHOTO_MOTIONS,
  TEXT_ANIMATIONS,
  TEXT_BOXES,
  type LearnedStyleSpec,
} from "../remotion/learned";

/** Pasta sugerida para os prints (uma subpasta por estilo). */
export const STYLE_INBOX = path.join(DATA_DIR, "aprender-estilo");
/** Prévias e grades de cada estilo aprendido. */
export const LEARNED_DIR = path.join(DATA_DIR, "learned-styles");
export const MIN_PRINTS = 3; // o pedido é 5–10; com 3 ou 4 funciona, mas avisa
export const MAX_PRINTS = 10;
const PRINT_EXT = new Set([".jpg", ".jpeg", ".png", ".webp", ".bmp"]);

// ───────────────────────── validação da receita ─────────────────────────

const hex = z
  .string()
  .trim()
  .regex(/^#[0-9a-fA-F]{6}$/);
const ids = <T extends readonly { id: string }[]>(arr: T) => z.enum(arr.map((x) => x.id) as [T[number]["id"], ...T[number]["id"][]]);

export const LearnedSpecSchema = z.object({
  palette: z.object({ background: hex, surface: hex, text: hex, accent: hex, accent2: hex }),
  background: ids(LEARNED_BACKGROUNDS),
  headingFont: ids(LEARNED_FONTS),
  bodyFont: ids(LEARNED_FONTS),
  uppercase: z.boolean(),
  photo: z.object({
    frame: ids(PHOTO_FRAMES),
    filter: ids(PHOTO_FILTERS),
    motion: ids(PHOTO_MOTIONS),
    radius: z.number().min(0).max(60),
    border: z.number().min(0).max(30),
    shadow: z.boolean(),
    tilt: z.number().min(0).max(8),
  }),
  text: z.object({ box: ids(TEXT_BOXES), animation: ids(TEXT_ANIMATIONS), align: z.enum(["center", "left"]) }),
  decoration: ids(DECORATIONS),
  overlays: z.object({ grain: z.boolean(), vignette: z.number().min(0).max(0.9), scanlines: z.boolean(), flicker: z.boolean(), lightLeak: z.boolean() }),
  stepFps: z.number().int().min(6).max(30),
  captions: z.object({ box: z.enum(["none", "box", "bar"]), position: z.enum(["baixo", "meio"]) }),
  photoShare: z.number().min(0).max(100),
}) satisfies z.ZodType<LearnedStyleSpec>;

export const LearnedEditSchema = z.object({
  pace: z.number().int().min(1).max(5),
  transition: z.enum(["fade", "corte", "slide"]),
  zoom: z.enum(["nenhum", "suave", "forte"]),
  textMix: z.enum(["pouco", "medio", "muito"]),
});
export type LearnedEdit = z.infer<typeof LearnedEditSchema>;
const DEFAULT_EDIT: LearnedEdit = { pace: 3, transition: "fade", zoom: "suave", textMix: "medio" };

/** Lê uma receita salva; campos inválidos/ausentes viram o padrão (um a um). */
export function parseSpec(raw: unknown): LearnedStyleSpec {
  const base = DEFAULT_LEARNED_SPEC;
  if (!raw || typeof raw !== "object") return structuredClone(base);
  const r = raw as Record<string, unknown>;
  const obj = (k: keyof LearnedStyleSpec) => ({ ...(base[k] as object), ...((r[k] && typeof r[k] === "object" ? r[k] : {}) as object) });
  const merged: Record<string, unknown> = { ...base, ...r, palette: obj("palette"), photo: obj("photo"), text: obj("text"), overlays: obj("overlays"), captions: obj("captions") };
  const first = LearnedSpecSchema.safeParse(merged);
  if (first.success) return first.data;
  // conserta só o que está errado (inclusive dentro dos grupos)
  for (const issue of first.error.issues) {
    const [k, sub] = issue.path as [keyof LearnedStyleSpec, string | undefined];
    if (sub && merged[k] && typeof merged[k] === "object") (merged[k] as Record<string, unknown>)[sub] = (base[k] as Record<string, unknown>)[sub];
    else if (k) merged[k] = structuredClone(base[k]);
  }
  const again = LearnedSpecSchema.safeParse(merged);
  return again.success ? again.data : structuredClone(base);
}

// ───────────────────────── banco ─────────────────────────

export type PreviewState = { status: "none" | "rendering" | "ready" | "error"; error?: string; updatedAt?: string; vertical?: boolean };
export type LearnedStyle = {
  id: number;
  name: string;
  description: string;
  spec: LearnedStyleSpec;
  edit: LearnedEdit;
  status: "draft" | "approved";
  sourceDir: string | null;
  notes: string;
  createdAt: string;
  updatedAt: string;
  preview: PreviewState;
  /** moldes que usam este estilo */
  usedBy: { id: number; name: string }[];
};

type Row = { id: number; name: string; description: string | null; spec: string; edit: string | null; status: string; source_dir: string | null; notes: string | null; created_at: string; updated_at: string };

const safeJson = (s: string | null): unknown => {
  try {
    return s ? JSON.parse(s) : null;
  } catch {
    return null;
  }
};

export const styleDir = (id: number) => path.join(LEARNED_DIR, String(id));
const previewFile = (id: number, ext: "mp4" | "jpg") => path.join(styleDir(id), `preview.${ext}`);

function previewState(id: number): PreviewState {
  const running = rendering.get(id);
  if (running) return { status: "rendering", vertical: running.vertical };
  const st = safeJson(fs.existsSync(path.join(styleDir(id), "preview.json")) ? fs.readFileSync(path.join(styleDir(id), "preview.json"), "utf8") : null) as PreviewState | null;
  if (st?.status === "ready" && !fs.existsSync(previewFile(id, "mp4"))) return { status: "none" };
  // "rendering" gravado por um processo que morreu = erro
  if (st?.status === "rendering") return { status: "error", error: "A prévia foi interrompida. Gere de novo." };
  return st ?? { status: "none" };
}

function fromRow(r: Row): LearnedStyle {
  const e = LearnedEditSchema.safeParse({ ...DEFAULT_EDIT, ...((safeJson(r.edit) as object) ?? {}) });
  const usedBy = getDb().prepare("SELECT id, name FROM templates WHERE learned_style_id = ? AND visual_style = 'aprendido' ORDER BY name").all(r.id) as { id: number; name: string }[];
  return {
    id: r.id,
    name: r.name,
    description: r.description ?? "",
    spec: parseSpec(safeJson(r.spec)),
    edit: e.success ? e.data : DEFAULT_EDIT,
    status: r.status === "approved" ? "approved" : "draft",
    sourceDir: r.source_dir,
    notes: r.notes ?? "",
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    preview: previewState(r.id),
    usedBy,
  };
}

export function listLearnedStyles(opts: { approvedOnly?: boolean } = {}): LearnedStyle[] {
  const rows = getDb()
    .prepare(`SELECT * FROM learned_styles ${opts.approvedOnly ? "WHERE status = 'approved'" : ""} ORDER BY id DESC`)
    .all() as Row[];
  return rows.map(fromRow);
}

export function getLearnedStyle(id: number): LearnedStyle | null {
  const r = getDb().prepare("SELECT * FROM learned_styles WHERE id = ?").get(id) as Row | undefined;
  return r ? fromRow(r) : null;
}

export function createLearnedStyle(input: { name: string; description: string; spec: LearnedStyleSpec; edit: LearnedEdit; sourceDir: string | null; notes: string }): LearnedStyle {
  const r = getDb()
    .prepare("INSERT INTO learned_styles (name, description, spec, edit, status, source_dir, notes) VALUES (?, ?, ?, ?, 'draft', ?, ?)")
    .run(
      input.name.trim().slice(0, 60) || "Estilo aprendido",
      input.description.trim().slice(0, 1000),
      JSON.stringify(LearnedSpecSchema.parse(input.spec)),
      JSON.stringify(LearnedEditSchema.parse(input.edit)),
      input.sourceDir,
      input.notes.trim().slice(0, 1000),
    );
  return getLearnedStyle(Number(r.lastInsertRowid))!;
}

export function updateLearnedStyle(id: number, patch: { name?: string; spec?: LearnedStyleSpec; edit?: LearnedEdit; description?: string; notes?: string; status?: "draft" | "approved" }): LearnedStyle | null {
  const cur = getLearnedStyle(id);
  if (!cur) return null;
  const next = {
    name: (patch.name ?? cur.name).trim().slice(0, 60) || cur.name,
    description: (patch.description ?? cur.description).slice(0, 1000),
    spec: JSON.stringify(LearnedSpecSchema.parse(patch.spec ?? cur.spec)),
    edit: JSON.stringify(LearnedEditSchema.parse(patch.edit ?? cur.edit)),
    notes: (patch.notes ?? cur.notes).slice(0, 1000),
    status: patch.status ?? cur.status,
  };
  getDb()
    .prepare("UPDATE learned_styles SET name = @name, description = @description, spec = @spec, edit = @edit, notes = @notes, status = @status, updated_at = datetime('now') WHERE id = @id")
    .run({ ...next, id });
  // receita mudou: a prévia antiga não vale mais
  if (patch.spec && JSON.stringify(patch.spec) !== JSON.stringify(cur.spec)) clearPreview(id);
  return getLearnedStyle(id);
}

export class LearnedStyleInUseError extends Error {}

export function deleteLearnedStyle(id: number): boolean {
  const cur = getLearnedStyle(id);
  if (!cur) return false;
  if (cur.usedBy.length) throw new LearnedStyleInUseError(`Esse estilo está em uso no(s) molde(s) ${cur.usedBy.map((t) => `“${t.name}”`).join(", ")}. Troque o visual desses moldes antes de apagar.`);
  getDb().prepare("DELETE FROM learned_styles WHERE id = ?").run(id);
  fs.rmSync(styleDir(id), { recursive: true, force: true });
  return true;
}

function clearPreview(id: number) {
  for (const f of ["preview.mp4", "preview.jpg", "preview.json"]) fs.rmSync(path.join(styleDir(id), f), { force: true });
}

// ───────────────────────── prints ─────────────────────────

/** Caminho da pasta: absoluto ou relativo a data/aprender-estilo. */
export function resolvePrintsDir(dir: string): string {
  const d = dir.trim().replace(/^["']|["']$/g, "");
  if (!d) throw new Error("Informe a pasta com os prints.");
  return path.isAbsolute(d) ? path.normalize(d) : path.join(STYLE_INBOX, d);
}

/** Prints da pasta (ordem do nome). Erro claro se a pasta não existe ou tem poucas imagens. */
export function listPrints(dir: string): { files: string[]; warning: string | null } {
  const full = resolvePrintsDir(dir);
  if (!fs.existsSync(full) || !fs.statSync(full).isDirectory()) throw new Error(`A pasta “${full}” não existe.`);
  const all = fs
    .readdirSync(full)
    .filter((f) => PRINT_EXT.has(path.extname(f).toLowerCase()))
    .sort((a, b) => a.localeCompare(b, "pt-BR", { numeric: true }))
    .map((f) => path.join(full, f));
  if (all.length < MIN_PRINTS) throw new Error(`Achei ${all.length} imagem(ns) em “${full}”. Coloque de 5 a 10 prints (JPG ou PNG) do vídeo de referência.`);
  // mais de 10: pega 10 espalhados (começo, meio e fim do vídeo)
  const files = all.length <= MAX_PRINTS ? all : Array.from({ length: MAX_PRINTS }, (_, i) => all[Math.round((i * (all.length - 1)) / (MAX_PRINTS - 1))]);
  const warning =
    all.length < 5 ? `Só ${all.length} prints: o estilo pode sair menos fiel (o ideal é 5 a 10).` : all.length > MAX_PRINTS ? `A pasta tem ${all.length} imagens; usei ${MAX_PRINTS} espalhadas.` : null;
  return { files, warning };
}

/** Prints → grades grandes (até 6 por grade, 2 colunas), numeradas. */
export async function printSheets(files: string[], outDir: string): Promise<string[]> {
  fs.mkdirSync(outDir, { recursive: true });
  const sheets = await makeSheets(
    files.map((f, i) => ({ file: f, label: String(i + 1) })),
    outDir,
    "prints",
    undefined,
    BIG_LAYOUT,
  );
  return sheets.map((s) => s.file);
}

// ───────────────────────── Claude ─────────────────────────

const AnswerSchema = z.object({
  name: z.string().trim().min(2).max(60),
  description: z.string().trim().min(5).max(600),
  spec: LearnedSpecSchema,
  edit: LearnedEditSchema,
  notes: z.string().trim().max(500),
});
type Answer = z.infer<typeof AnswerSchema>;

export type Ask = <T>(opts: Pick<RunClaudeOptions<T>, "prompt" | "schema" | "images" | "purpose">) => Promise<T>;
const defaultAsk: Ask = async (o) => (await runClaude({ ...o, timeoutMs: 6 * 60_000 })).data;

const opts = (arr: readonly { id: string; label: string }[]) => arr.map((x) => `"${x.id}" (${x.label})`).join(", ");

function specGuide(): string {
  return [
    "Campos da receita (use exatamente estes ids):",
    "- palette: background (fundo), surface (caixas/cartões), text (texto), accent e accent2 (destaques) — cores #rrggbb tiradas dos prints.",
    `- background: ${opts(LEARNED_BACKGROUNDS)}.`,
    `- headingFont e bodyFont: ${opts(LEARNED_FONTS)}. uppercase: títulos em MAIÚSCULAS?`,
    `- photo.frame: ${opts(PHOTO_FRAMES)}; photo.filter: ${opts(PHOTO_FILTERS)}; photo.motion: ${opts(PHOTO_MOTIONS)};`,
    "  photo.radius (cantos 0–60 px), photo.border (borda 0–30 px na cor surface), photo.shadow (sombra), photo.tilt (inclinação aleatória 0–8 graus).",
    `- text.box: ${opts(TEXT_BOXES)}; text.animation: ${opts(TEXT_ANIMATIONS)}; text.align: "center" ou "left".`,
    `- decoration: ${opts(DECORATIONS)}.`,
    "- overlays: grain (grão de filme), vignette (0–0.9, bordas escuras), scanlines (linhas de TV), flicker (brilho piscando), lightLeak (vazamento de luz laranja).",
    "- stepFps: 30 = animação fluida; 8–12 = animação quadro a quadro/stop-motion (só se o vídeo parecer feito à mão).",
    '- captions: box ("none" texto com sombra, "box" caixa, "bar" faixa de lado a lado) e position ("baixo" ou "meio").',
    "- photoShare: % das cenas com foto (0–100). Vídeo quase só de texto/grafismo = 10–30; vídeo de fotos = 60–80.",
    `- edit (jeito de editar): pace ${PACE_LEVELS.join("/")} (1 bem calmo … 5 frenético), transition "fade"/"corte"/"slide", zoom "nenhum"/"suave"/"forte", textMix "pouco"/"medio"/"muito".`,
  ].join("\n");
}

export function learnPrompt(count: number, sheets: number, hint: string, name: string): string {
  return [
    `Você vai APRENDER UM ESTILO VISUAL de vídeo do YouTube. Junto vão ${sheets} grade(s) com ${count} prints numerados de um vídeo de referência.`,
    "O Gênio desenha os vídeos em código (Remotion) a partir de uma RECEITA de estilo. Olhe os prints com atenção — cores dominantes, fundo, como as fotos aparecem (tela cheia? moldura? filtro?), fontes, caixas de texto, enfeites, texturas (grão, linhas de TV), legenda — e escolha a receita que mais se pareça com o vídeo.",
    "Não copie logotipos, personagens, marcas nem textos do vídeo: só o JEITO visual (cores, molduras, tipografia, texturas, ritmo).",
    hint ? `O dono comentou: """${hint}"""` : "",
    name ? `Nome que o dono quer dar ao estilo: “${name}” (use esse nome).` : "",
    "",
    specGuide(),
    "",
    "Responda com: name (nome curto em português), description (1–2 frases em português simples descrevendo o estilo que você viu), spec (a receita completa), edit (o jeito de editar que combina) e notes (1 frase: o que do vídeo a receita não consegue imitar, ou \"\").",
  ]
    .filter((l) => l !== "")
    .join("\n");
}

export function refinePrompt(cur: LearnedStyle, feedback: string, withPrints: boolean): string {
  return [
    `Ajuste um ESTILO VISUAL aprendido (“${cur.name}”). ${cur.description}`,
    withPrints ? "Junto vão as grades com os prints originais do vídeo de referência, para você comparar." : "",
    `Receita atual: ${JSON.stringify(cur.spec)}`,
    `Jeito de editar atual: ${JSON.stringify(cur.edit)}`,
    `O dono viu a prévia e pediu: """${feedback}"""`,
    "Mude só o necessário para atender o pedido (mantenha o resto).",
    "",
    specGuide(),
    "",
    "Responda com: name (pode manter), description (atualizada), spec (receita completa), edit e notes (1 frase: o que mudou).",
  ]
    .filter((l) => l !== "")
    .join("\n");
}

/** Analisa os prints de uma pasta (1 chamada ao Claude, que VÊ as grades) e cria o estilo como rascunho. */
export async function learnStyle(input: { dir: string; name?: string; hint?: string }, ask: Ask = defaultAsk): Promise<{ style: LearnedStyle; warning: string | null }> {
  const { files, warning } = listPrints(input.dir);
  const work = path.join(LEARNED_DIR, "_tmp", String(Date.now()));
  const sheets = await printSheets(files, work);
  const answer = await ask<Answer>({
    prompt: learnPrompt(files.length, sheets.length, input.hint?.trim() ?? "", input.name?.trim() ?? ""),
    schema: AnswerSchema,
    images: sheets,
    purpose: "learn-style",
  });
  const style = createLearnedStyle({
    name: input.name?.trim() || answer.name,
    description: answer.description,
    spec: parseSpec(answer.spec),
    edit: answer.edit,
    sourceDir: resolvePrintsDir(input.dir),
    notes: [warning, answer.notes].filter(Boolean).join(" "),
  });
  // guarda as grades junto do estilo (o ajuste usa de novo, mesmo se o dono apagar a pasta)
  const dir = styleDir(style.id);
  fs.mkdirSync(dir, { recursive: true });
  sheets.forEach((s, i) => fs.renameSync(s, path.join(dir, `prints-${i + 1}.jpg`)));
  fs.rmSync(work, { recursive: true, force: true });
  return { style, warning };
}

const savedSheets = (id: number) =>
  fs.existsSync(styleDir(id))
    ? fs
        .readdirSync(styleDir(id))
        .filter((f) => /^prints-\d+\.jpg$/.test(f))
        .sort()
        .map((f) => path.join(styleDir(id), f))
    : [];

/** Ajuste pedido por escrito depois de ver a prévia (1 chamada; o Claude revê os prints). Volta a ser rascunho. */
export async function refineStyle(id: number, feedback: string, ask: Ask = defaultAsk): Promise<LearnedStyle> {
  const cur = getLearnedStyle(id);
  if (!cur) throw new Error("Estilo não encontrado.");
  if (feedback.trim().length < 3) throw new Error("Escreva o que quer mudar.");
  const sheets = savedSheets(id);
  const answer = await ask<Answer>({ prompt: refinePrompt(cur, feedback.trim().slice(0, 1500), sheets.length > 0), schema: AnswerSchema, images: sheets.length ? sheets : undefined, purpose: "learn-style" });
  return updateLearnedStyle(id, { name: answer.name || cur.name, description: answer.description, spec: parseSpec(answer.spec), edit: answer.edit, notes: answer.notes, status: "draft" })!;
}

// ───────────────────────── prévia de 20 s ─────────────────────────

// em globalThis: as rotas do Next podem carregar este módulo mais de uma vez
const gr = globalThis as unknown as { __genioLearnedRendering?: Map<number, { vertical: boolean }> };
const rendering = (gr.__genioLearnedRendering ??= new Map());

/** Renderiza a prévia (20 s, metade da resolução, sem som) em data/learned-styles/<id>/preview.mp4 + .jpg. */
export async function renderLearnedPreview(id: number, opts: { vertical?: boolean; log?: (m: string) => void; stillOnly?: boolean } = {}): Promise<void> {
  const style = getLearnedStyle(id);
  if (!style) throw new Error("Estilo não encontrado.");
  const log = opts.log ?? (() => {});
  const { ensurePreviewImages, learnedDemoProps, PREVIEW_SRC } = await import("./stylePreview");
  const { getBundle, serveDir } = await import("./remotion");
  const { renderMedia, renderStill, selectComposition } = await import("@remotion/renderer");
  const dir = styleDir(id);
  fs.mkdirSync(dir, { recursive: true });
  const hasImages = await ensurePreviewImages(log);
  const server = await serveDir(PREVIEW_SRC);
  try {
    const serveUrl = await getBundle(log);
    const props = learnedDemoProps(style.spec, hasImages ? server.url : "", { vertical: opts.vertical });
    props.edit = { transition: style.edit.transition, zoom: style.edit.zoom, ...(style.edit.pace !== 3 ? { pace: style.edit.pace } : {}) };
    const composition = await selectComposition({ serveUrl, id: "Main", inputProps: props, logLevel: "error" });
    const common = { composition, serveUrl, inputProps: props, logLevel: "error" as const, chromiumOptions: { gl: "angle" as const } };
    if (!opts.stillOnly) {
      const tmp = path.join(dir, "preview.tmp.mp4");
      await renderMedia({ ...common, codec: "h264", outputLocation: tmp, muted: true, scale: 0.5, crf: 26, pixelFormat: "yuv420p" });
      fs.renameSync(tmp, previewFile(id, "mp4"));
    }
    await renderStill({ ...common, frame: 40, output: previewFile(id, "jpg"), imageFormat: "jpeg", jpegQuality: 85, scale: 0.5 });
  } finally {
    server.close();
  }
}

/** Começa a prévia em segundo plano (a tela acompanha pelo status). */
export function startLearnedPreview(id: number, vertical = false): PreviewState {
  if (rendering.has(id)) return { status: "rendering", vertical: rendering.get(id)!.vertical };
  if (!getLearnedStyle(id)) throw new Error("Estilo não encontrado.");
  const dir = styleDir(id);
  fs.mkdirSync(dir, { recursive: true });
  const write = (st: PreviewState) => fs.writeFileSync(path.join(dir, "preview.json"), JSON.stringify(st));
  rendering.set(id, { vertical });
  write({ status: "rendering", vertical, updatedAt: new Date().toISOString() });
  renderLearnedPreview(id, { vertical })
    .then(() => write({ status: "ready", vertical, updatedAt: new Date().toISOString() }))
    .catch((e) => write({ status: "error", error: (e as Error).message.slice(0, 500), vertical, updatedAt: new Date().toISOString() }))
    .finally(() => rendering.delete(id));
  return { status: "rendering", vertical };
}

export function previewPath(id: number, ext: "mp4" | "jpg"): string | null {
  const f = previewFile(id, ext);
  return fs.existsSync(f) ? f : null;
}

// ───────────────────────── uso no render ─────────────────────────

/**
 * Receita para um job com estilo "aprendido": na 1ª vez copia a receita do molde para o job (learned-style.json);
 * depois usa sempre a cópia — assim mexer no estilo não muda (nem força re-render de) vídeos já feitos.
 */
export function learnedSpecForJob(jobDirPath: string, learnedStyleId: number | null): LearnedStyleSpec {
  const file = path.join(jobDirPath, "learned-style.json");
  if (fs.existsSync(file)) {
    const saved = safeJson(fs.readFileSync(file, "utf8")) as { spec?: unknown } | null;
    if (saved?.spec) return parseSpec(saved.spec);
  }
  const st = learnedStyleId ? getLearnedStyle(learnedStyleId) : null;
  const spec = st?.spec ?? structuredClone(DEFAULT_LEARNED_SPEC);
  fs.mkdirSync(jobDirPath, { recursive: true });
  fs.writeFileSync(file, JSON.stringify({ id: st?.id ?? null, name: st?.name ?? "padrão", spec }, null, 2));
  return spec;
}

/** Nome/descrição para o roteiro (sem gravar nada). */
export function learnedInfoForJob(jobDirPath: string, learnedStyleId: number | null): { name: string; description: string; spec: LearnedStyleSpec } {
  const file = path.join(jobDirPath, "learned-style.json");
  const saved = fs.existsSync(file) ? (safeJson(fs.readFileSync(file, "utf8")) as { name?: string; spec?: unknown } | null) : null;
  const st = learnedStyleId ? getLearnedStyle(learnedStyleId) : null;
  return { name: saved?.name ?? st?.name ?? "estilo aprendido", description: st?.description ?? "", spec: saved?.spec ? parseSpec(saved.spec) : (st?.spec ?? DEFAULT_LEARNED_SPEC) };
}
