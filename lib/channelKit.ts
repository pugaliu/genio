// Kit do canal (Fase 15): o Claude monta (1 chamada) o banner, a foto de perfil, a marca d'água, o texto do
// "Sobre" e 3 playlists a partir do molde; o Gênio desenha as imagens com o Remotion (renderStill, num processo
// separado: scripts/render-kit.ts); o dono ajusta/aprova na tela e manda aplicar no Studio pelo Chrome do canal
// (lib/studio/kit.ts). Arquivos em data/channel-kits/<moldeId>/: bg.jpg (foto de fundo), banner.jpg, avatar.png,
// watermark.png.
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { getChannel } from "./channels";
import {
  ABOUT_MAX,
  AVATAR,
  AVATAR_LAYOUTS,
  BANNER,
  BANNER_LAYOUTS,
  ChannelKitSpecSchema,
  defaultKitSpec,
  repairKitSpec,
  WATERMARK,
  WATERMARK_LAYOUTS,
  type ChannelKitSpec,
  type ChannelKitView,
  type KitApplyResult,
  type KitApplyStatus,
  type KitRenderProps,
  type KitStatus,
} from "./channelKitSchema";
import { runClaude } from "./claude";
import { productLink, retagProductLinks } from "./productLinks";
import { getDb } from "./db";
import { jobDir } from "./jobs";
import { DATA_DIR, ROOT_DIR } from "./paths";
import { ffmpeg, mediaSize, runProc } from "./proc";
import { getTemplate, LANGUAGES, type Template } from "./templates";

export * from "./channelKitSchema";

export const KIT_ROOT = path.join(DATA_DIR, "channel-kits");
export const kitDir = (templateId: number) => path.join(KIT_ROOT, String(templateId));
export const KIT_FILES = { banner: "banner.jpg", avatar: "avatar.png", watermark: "watermark.png", photo: "bg.jpg" } as const;

// ───────────────────────── banco ─────────────────────────

type Row = {
  id: number;
  template_id: number;
  spec: string;
  notes: string | null;
  status: KitStatus;
  approved_at: string | null;
  render_error: string | null;
  apply_status: KitApplyStatus;
  apply_message: string | null;
  apply_result: string | null;
  applied_at: string | null;
  screenshot_dir: string | null;
  updated_at: string;
};

function getRow(templateId: number): Row | null {
  return (getDb().prepare("SELECT * FROM channel_kits WHERE template_id = ?").get(templateId) as Row | undefined) ?? null;
}

function fallbackSpec(t: Template): ChannelKitSpec {
  return defaultKitSpec(t.name, t.language);
}

function parseResult(s: string | null): KitApplyResult {
  try {
    return s ? (JSON.parse(s) as KitApplyResult) : {};
  } catch {
    return {};
  }
}

const stamp = (file: string): string | null => {
  try {
    return String(Math.round(fs.statSync(file).mtimeMs));
  } catch {
    return null;
  }
};

export function getKit(templateId: number): ChannelKitView | null {
  const r = getRow(templateId);
  const t = getTemplate(templateId);
  if (!r || !t) return null;
  let spec: ChannelKitSpec;
  try {
    spec = repairKitSpec(JSON.parse(r.spec), fallbackSpec(t));
  } catch {
    spec = fallbackSpec(t);
  }
  const dir = kitDir(templateId);
  return {
    templateId,
    status: r.status,
    spec,
    notes: r.notes ?? "",
    hasPhoto: fs.existsSync(path.join(dir, KIT_FILES.photo)),
    files: {
      banner: stamp(path.join(dir, KIT_FILES.banner)),
      avatar: stamp(path.join(dir, KIT_FILES.avatar)),
      watermark: stamp(path.join(dir, KIT_FILES.watermark)),
    },
    renderError: r.render_error,
    apply: { status: r.apply_status, message: r.apply_message, result: parseResult(r.apply_result), at: r.applied_at, screenshotDir: r.screenshot_dir },
    approvedAt: r.approved_at,
    updatedAt: r.updated_at,
  };
}

/** Salva o kit (do Claude ou editado pelo dono). Qualquer mudança volta para "esperando aprovação". */
export function saveKitSpec(templateId: number, spec: ChannelKitSpec, notes?: string): void {
  const valid = ChannelKitSpecSchema.parse(spec);
  const db = getDb();
  if (getRow(templateId)) {
    db.prepare(
      `UPDATE channel_kits SET spec = ?, notes = COALESCE(?, notes), status = 'draft', approved_at = NULL, updated_at = datetime('now') WHERE template_id = ?`,
    ).run(JSON.stringify(valid), notes ?? null, templateId);
  } else {
    db.prepare("INSERT INTO channel_kits (template_id, spec, notes) VALUES (?, ?, ?)").run(templateId, JSON.stringify(valid), notes ?? "");
  }
}

export function approveKit(templateId: number): void {
  const k = getKit(templateId);
  if (!k) throw new Error("Monte o kit primeiro.");
  if (!k.files.banner || !k.files.avatar || !k.files.watermark) throw new Error("As imagens do kit ainda não foram desenhadas. Clique em “Salvar e redesenhar”.");
  getDb().prepare("UPDATE channel_kits SET status = 'approved', approved_at = datetime('now'), updated_at = datetime('now') WHERE template_id = ?").run(templateId);
}

export function setRenderError(templateId: number, error: string | null) {
  getDb().prepare("UPDATE channel_kits SET render_error = ? WHERE template_id = ?").run(error, templateId);
}

export function setKitApply(
  templateId: number,
  p: Partial<{ status: KitApplyStatus; message: string | null; result: KitApplyResult; screenshotDir: string | null; finished: boolean }>,
) {
  const sets: string[] = [];
  const vals: unknown[] = [];
  const put = (col: string, val: unknown) => {
    sets.push(`${col} = ?`);
    vals.push(val);
  };
  if (p.status !== undefined) put("apply_status", p.status);
  if (p.message !== undefined) put("apply_message", p.message);
  if (p.result !== undefined) put("apply_result", JSON.stringify(p.result));
  if (p.screenshotDir !== undefined) put("screenshot_dir", p.screenshotDir);
  if (p.finished) sets.push("applied_at = datetime('now')");
  if (!sets.length) return;
  getDb().prepare(`UPDATE channel_kits SET ${sets.join(", ")} WHERE template_id = ?`).run(...vals, templateId);
}

/** Processo do navegador morreu no meio: o kit não pode ficar "aplicando" para sempre. */
export function failOrphanKits(message: string) {
  getDb().prepare("UPDATE channel_kits SET apply_status = 'error', apply_message = ? WHERE apply_status = 'running'").run(message);
}

// ───────────────────────── foto de fundo ─────────────────────────

/**
 * Fotos que podem ir no banner/avatar, das melhores para as piores: a imagem que o Claude escolheu para a
 * thumbnail de cada vídeo do molde (mais novos primeiro), outras imagens dos vídeos e, sem vídeos, a prévia do estilo.
 */
export function photoCandidates(t: Template, max = 8): string[] {
  const out: string[] = [];
  const add = (f: string | null | undefined) => {
    if (f && !out.includes(f) && fs.existsSync(f)) out.push(f);
  };
  const jobs = getDb().prepare("SELECT id FROM jobs WHERE template_id = ? ORDER BY id DESC LIMIT 12").all(t.id) as { id: number }[];
  const extras: string[] = [];
  for (const j of jobs) {
    const dir = jobDir(j.id);
    try {
      const th = JSON.parse(fs.readFileSync(path.join(dir, "thumbnails.json"), "utf8")) as { options?: { imageScene?: string | null }[] };
      for (const o of th.options ?? []) if (o.imageScene && /^s\d{3,4}$/.test(o.imageScene)) add(path.join(dir, "images", `${o.imageScene}.jpg`));
    } catch {
      /* job sem thumbnails */
    }
    try {
      for (const f of fs.readdirSync(path.join(dir, "images")).filter((n) => /^s\d+\.jpg$/.test(n)).sort().slice(0, 3)) extras.push(path.join(dir, "images", f));
    } catch {
      /* job sem imagens (palitinho) */
    }
  }
  extras.forEach(add);
  if (t.visualStyle === "aprendido" && t.learnedStyleId) add(path.join(DATA_DIR, "learned-styles", String(t.learnedStyleId), "preview.jpg"));
  add(path.join(ROOT_DIR, "public", "style-previews", `${t.editStyle.preset === "espantalho-narrador" ? "espantalho" : t.visualStyle}.jpg`));
  return out.slice(0, max);
}

/** Converte uma imagem em bg.jpg (2560x1440, corte central). */
async function writePhoto(templateId: number, src: string): Promise<void> {
  const dir = kitDir(templateId);
  fs.mkdirSync(dir, { recursive: true });
  if (!(await mediaSize(src))) throw new Error("Não consegui ler esta imagem (use JPG, PNG ou WEBP).");
  const tmp = path.join(dir, `bg.tmp-${process.pid}.jpg`);
  await ffmpeg(["-i", src, "-frames:v", "1", "-vf", "scale=2560:1440:force_original_aspect_ratio=increase:flags=lanczos,crop=2560:1440,format=yuvj420p", "-q:v", "3", tmp], {
    timeoutMs: 60_000,
  });
  fs.renameSync(tmp, path.join(dir, KIT_FILES.photo));
}

/** Escolhe a foto de fundo: índice da lista de candidatas (ou a próxima depois da atual, com index = -1). */
export async function pickPhoto(templateId: number, index: number): Promise<{ index: number; total: number }> {
  const t = getTemplate(templateId);
  if (!t) throw new Error("Molde não encontrado.");
  const list = photoCandidates(t);
  if (!list.length) throw new Error("Ainda não tenho imagens deste molde. Envie uma imagem sua.");
  const i = ((index % list.length) + list.length) % list.length;
  await writePhoto(templateId, list[i]);
  return { index: i, total: list.length };
}

export async function setCustomPhoto(templateId: number, bytes: Buffer, name: string): Promise<void> {
  if (bytes.length > 25 * 1024 * 1024) throw new Error("Imagem grande demais (máx. 25 MB).");
  const dir = kitDir(templateId);
  fs.mkdirSync(dir, { recursive: true });
  const ext = path.extname(name).toLowerCase().match(/^\.(jpe?g|png|webp|bmp)$/)?.[0] ?? ".img";
  const src = path.join(dir, `upload-${Date.now().toString(36)}${ext}`);
  fs.writeFileSync(src, bytes);
  try {
    await writePhoto(templateId, src);
  } finally {
    fs.rmSync(src, { force: true });
  }
}

export function removePhoto(templateId: number) {
  fs.rmSync(path.join(kitDir(templateId), KIT_FILES.photo), { force: true });
}

// ───────────────────────── Claude: montar o kit (1 chamada) ─────────────────────────

const ClaudeKitSchema = z.object({
  channelName: z.string(),
  banner: z.object({
    layout: z.enum(BANNER_LAYOUTS.map((l) => l.id) as [string, ...string[]]),
    headline: z.string(),
    highlight: z.string(),
    tagline: z.string(),
    badge: z.string(),
  }),
  avatar: z.object({ layout: z.enum(AVATAR_LAYOUTS.map((l) => l.id) as [string, ...string[]]), monogram: z.string() }),
  watermark: z.object({ layout: z.enum(WATERMARK_LAYOUTS.map((l) => l.id) as [string, ...string[]]), text: z.string() }),
  colors: z.object({ bg: z.string(), bg2: z.string(), accent: z.string(), text: z.string() }),
  about: z.string(),
  keywords: z.array(z.string()),
  playlists: z.array(z.object({ title: z.string(), description: z.string() })),
  notes: z.string(),
});
type ClaudeKit = z.infer<typeof ClaudeKitSchema>;

export type KitAsk = (o: { prompt: string; schema: typeof ClaudeKitSchema }) => Promise<ClaudeKit>;
const realAsk: KitAsk = async (o) => (await runClaude({ prompt: o.prompt, schema: o.schema, purpose: "channel-kit", timeoutMs: 5 * 60_000 })).data;

function frequencyText(everyDays: number | null, language: string): string {
  if (!everyDays) return "(sem frequência definida)";
  const pt = everyDays === 1 ? "1 vídeo por dia" : everyDays === 7 ? "1 vídeo por semana" : `1 vídeo a cada ${everyDays} dias`;
  return `${pt} (idioma do canal: ${language})`;
}

export function buildKitPrompt(t: Template, opts: { hint?: string; current?: ChannelKitSpec | null; everyDays?: number | null; channelName?: string | null }): string {
  const lang = LANGUAGES.find((l) => l.code === t.language)?.label ?? t.language;
  return [
    "Monte o KIT DE IDENTIDADE de um canal do YouTube (o Gênio desenha as imagens com o que você definir).",
    "",
    "## Canal",
    `Nome do molde: ${t.name}${opts.channelName ? ` · nome do canal no YouTube: ${opts.channelName}` : ""}`,
    `Nicho: ${t.niche || "-"} · idioma: ${lang} (${t.language})`,
    `Objetivo: ${t.goal || "-"}`,
    `Público: ${t.audience || "-"}`,
    `Estilo visual dos vídeos: ${t.visualStyle} · preset de edição: ${t.editStyle.preset} · thumbnail: ${t.thumbnailStyle.preset}${t.thumbnailStyle.notes ? ` (${t.thumbnailStyle.notes})` : ""}`,
    `Frequência de postagem: ${frequencyText(opts.everyDays ?? null, t.language)}`,
    t.productName ? `Produto que o canal vende: ${t.productName}${t.productPitch ? ` — ${t.productPitch}` : ""}` : "",
    t.notes ? `Observações do dono: ${t.notes.slice(0, 800)}` : "",
    opts.current ? `\nKit atual (melhore a partir dele): ${JSON.stringify({ ...opts.current, about: opts.current.about.slice(0, 400) })}` : "",
    opts.hint ? `\n## Pedido do dono\n${opts.hint}` : "",
    "",
    "## O que devolver",
    `- TODOS os textos que o público vê (headline, tagline, badge, watermark.text, about, keywords, playlists) em ${lang}. Só "notes" em português do Brasil.`,
    "- channelName: o nome do canal como vai no banner (curto; use o nome do canal/molde, sem inventar outro).",
    `- banner.layout: ${BANNER_LAYOUTS.map((l) => `${l.id} = ${l.hint}`).join(" | ")}.`,
    "- banner.headline: o nome do canal (ou nome + 1 palavra), até 40 caracteres. banner.highlight: 1 palavra do headline para pintar na cor de destaque (ou vazio).",
    "- banner.tagline: a promessa do canal numa frase curta e concreta (até 60 caracteres), sem clichê. banner.badge: frequência ou chamada curta (ex.: 'Vídeo novo toda terça'), até 30 caracteres, ou vazio.",
    "- O banner aparece cortado no celular: tudo cabe numa faixa estreita; textos curtos ganham.",
    `- avatar.layout: ${AVATAR_LAYOUTS.map((l) => `${l.id} = ${l.hint}`).join(" | ")}. avatar.monogram: 1–2 letras (iniciais).`,
    `- watermark.layout: ${WATERMARK_LAYOUTS.map((l) => `${l.id} = ${l.hint}`).join(" | ")}. watermark.text: "inscreva-se" no idioma do canal, em maiúsculas, até 12 caracteres.`,
    "- colors: #rrggbb. bg e bg2 = fundo (escuros ou claros, combinando com o nicho e o estilo visual), accent = destaque vibrante que contraste com bg, text = texto legível sobre bg.",
    `- about: a descrição do canal (aba Sobre), até ${ABOUT_MAX - 150} caracteres: 1ª frase = o que o canal entrega e para quem (é o que aparece na busca); depois 2–4 frases sobre os temas, a frequência e um convite para se inscrever. Natural, sem promessas falsas, sem emojis em excesso, sem links (o Gênio põe o link do produto).`,
    "- keywords: 8–15 palavras-chave do canal (termos que o público busca).",
    "- playlists: exatamente 3, para organizar os vídeos do canal (ex.: por tema, por série, 'comece por aqui'). title até 60 caracteres, description de 1–3 frases com palavras que o público busca.",
    "- notes: 2–4 linhas explicando as escolhas (cores, layout, posicionamento).",
  ]
    .filter((l) => l !== "")
    .join("\n");
}

/** Junta o link do produto no fim do "Sobre" (o Claude não escreve links; o Gênio não inventa). */
export function composeAbout(about: string, t: Template): string {
  let text = about.trim();
  if (t.productUrl) {
    // link com utm do canal (Fase 13: utm_medium=sobre); um link antigo (com ou sem utm) é trocado, não duplicado
    const ch = t.channelId ? getChannel(t.channelId) : null;
    const link = productLink(t, { campaign: ch?.slug ?? t.name, medium: "sobre" });
    text = retagProductLinks(text, t.productUrl, link);
    if (!text.includes(link)) {
      const line = `

${t.productName ? `${t.productName}: ` : ""}${link}`;
      text = (text.slice(0, ABOUT_MAX - line.length).trim() + line).trim();
    }
  }
  return text.slice(0, ABOUT_MAX);
}

/** Monta o kit com o Claude (1 chamada) e salva como rascunho. Não desenha as imagens (ver renderKitFiles). */
export async function generateKit(templateId: number, opts: { hint?: string } = {}, ask: KitAsk = realAsk): Promise<ChannelKitView> {
  const t = getTemplate(templateId);
  if (!t) throw new Error("Molde não encontrado.");
  const ch = t.channelId ? getChannel(t.channelId) : null;
  const current = getKit(templateId)?.spec ?? null;
  const prompt = buildKitPrompt(t, { hint: opts.hint, current, everyDays: ch?.uploadEveryDays ?? null, channelName: ch?.ytChannelName ?? null });
  const data = await ask({ prompt, schema: ClaudeKitSchema });
  const base = current ?? fallbackSpec(t);
  const spec = repairKitSpec({ ...data, banner: { ...data.banner, photo: current?.banner.photo ?? true } }, base);
  if (spec.about.length < 20) spec.about = `${t.name}: ${t.goal || t.niche || "vídeos novos toda semana"}. Inscreva-se para não perder os próximos vídeos.`;
  spec.about = composeAbout(spec.about, t);
  saveKitSpec(templateId, spec, data.notes.trim().slice(0, 1000));
  // foto de fundo: na primeira vez, a melhor imagem do molde
  if (!fs.existsSync(path.join(kitDir(templateId), KIT_FILES.photo))) {
    try {
      await pickPhoto(templateId, 0);
    } catch {
      /* sem imagens: o banner fica só com as cores */
    }
  }
  return getKit(templateId)!;
}

// ───────────────────────── desenhar as imagens (Remotion) ─────────────────────────

/** Desenha banner.jpg, avatar.png e watermark.png na pasta (só Node; usado por scripts/render-kit.ts e pelo teste). */
export async function renderKit(dir: string, spec: ChannelKitSpec, log: (m: string) => void = () => {}): Promise<void> {
  const { renderStill, selectComposition } = await import("@remotion/renderer");
  const { getBundle, serveDir } = await import("./remotion");
  const serveUrl = await getBundle(log);
  fs.mkdirSync(dir, { recursive: true });
  const server = await serveDir(dir);
  try {
    const photo = fs.existsSync(/*turbopackIgnore: true*/ path.join(/*turbopackIgnore: true*/ dir, KIT_FILES.photo)) ? `${server.url}/${KIT_FILES.photo}?v=${stamp(path.join(/*turbopackIgnore: true*/ dir, KIT_FILES.photo))}` : null;
    const inputProps: KitRenderProps = { spec, imageUrl: photo };
    const jobs: { id: string; file: string; format: "jpeg" | "png"; maxBytes: number }[] = [
      { id: "ChannelBanner", file: KIT_FILES.banner, format: "jpeg", maxBytes: BANNER.maxBytes },
      { id: "ChannelAvatar", file: KIT_FILES.avatar, format: "png", maxBytes: AVATAR.maxBytes },
      { id: "ChannelWatermark", file: KIT_FILES.watermark, format: "png", maxBytes: WATERMARK.maxBytes },
    ];
    for (const j of jobs) {
      const composition = await selectComposition({ serveUrl, id: j.id, inputProps, logLevel: "error" });
      const out = path.join(/*turbopackIgnore: true*/ dir, j.file);
      const tmp = out.replace(/(\.\w+)$/, `.tmp$1`);
      for (const quality of [92, 85, 75]) {
        await renderStill({
          composition,
          serveUrl,
          inputProps,
          output: tmp,
          frame: 0,
          imageFormat: j.format,
          ...(j.format === "jpeg" ? { jpegQuality: quality } : {}),
          overwrite: true,
          logLevel: "error",
          timeoutInMilliseconds: 90_000,
          chromiumOptions: { gl: "angle" },
        });
        if (fs.statSync(tmp).size <= j.maxBytes || j.format === "png") break;
      }
      if (fs.statSync(tmp).size > j.maxBytes) throw new Error(`${j.file} ficou maior que o limite do YouTube.`);
      fs.renameSync(tmp, out);
      log(`  ${j.file} ✓`);
    }
  } finally {
    server.close();
  }
}

/** Desenha as imagens num processo separado (o Next não carrega o Remotion). Grava o erro no kit se falhar. */
export async function renderKitFiles(templateId: number): Promise<void> {
  const tsx = path.join(ROOT_DIR, "node_modules", "tsx", "dist", "cli.mjs");
  const r = await runProc(process.execPath, [tsx, path.join("scripts", "render-kit.ts"), String(templateId)], { cwd: ROOT_DIR, timeoutMs: 5 * 60_000 });
  if (r.code !== 0) {
    const msg = `Falha ao desenhar o kit: ${(r.stderr || r.stdout || r.error || "").trim().split("\n").slice(-3).join(" ").slice(-400)}`;
    setRenderError(templateId, msg);
    throw new Error(msg);
  }
  setRenderError(templateId, null);
}

/** O que falta para aplicar no Studio (null = pode aplicar). */
export function applyBlocker(templateId: number): string | null {
  const t = getTemplate(templateId);
  if (!t) return "Molde não encontrado.";
  const k = getKit(templateId);
  if (!k) return "Monte o kit primeiro.";
  if (k.status !== "approved") return "Aprove o kit antes de aplicar.";
  if (!t.channelId) return "Este molde não tem canal. Escolha o canal do YouTube no molde.";
  const ch = getChannel(t.channelId);
  if (!ch?.ytChannelId) return `O canal “${ch?.name ?? "?"}” ainda não foi conectado. Clique em “Conectar canal” na Config.`;
  for (const f of [KIT_FILES.banner, KIT_FILES.avatar, KIT_FILES.watermark]) if (!fs.existsSync(path.join(kitDir(templateId), f))) return `Falta a imagem ${f}. Clique em “Salvar e redesenhar”.`;
  return null;
}
