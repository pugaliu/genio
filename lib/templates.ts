// Moldes (um por canal): acesso ao banco. Tipos e validação ficam em templateSchema.ts.
import { getDb } from "./db";
import { autoDocLook, withDocLook } from "./docLook";
import {
  defaultEditStyle,
  defaultTitleStyle,
  DEFAULT_TEMPLATE_MODEL,
  isClaudeModel,
  TitleStyleSchema,
  EditStyleSchema,
  emptyTemplate,
  parseCaptionStyle,
  defaultQualityGate,
  QualityGateSchema,
  defaultProductPromo,
  ProductPromoSchema,
  type EditStyle,
  THUMBNAIL_PRESETS,
  VISUAL_STYLES,
  type ChannelOption,
  type ScriptRules,
  type Template,
  type TemplateInput,
  type ThumbnailPresetId,
  type ThumbnailStyle,
  type VisualStyleId,
} from "./templateSchema";

export * from "./templateSchema";

// ───────────────────────── banco ─────────────────────────

type Row = {
  id: number;
  channel_id: number | null;
  name: string;
  niche: string | null;
  language: string;
  goal: string | null;
  audience: string | null;
  target_minutes: number;
  format: string | null;
  short_seconds: number | null;
  voice_id: string | null;
  voice_rate: string;
  visual_style: string;
  learned_style_id: number | null;
  script_rules: string | null;
  thumbnail_style: string | null;
  edit_style: string | null;
  product_name: string | null;
  product_url: string | null;
  product_pitch: string | null;
  product_moment: string | null;
  product_promo: string | null;
  synthetic_content: number;
  burn_subtitles: number;
  caption_style: string | null;
  quality_gate: string | null;
  title_style: string | null;
  ai_model: string | null;
  notes: string | null;
  reference_links: string | null;
  mode: "manual" | "auto";
  created_at: string;
  updated_at: string;
};

function parseJson<T>(s: string | null, fallback: T): T {
  if (!s) return fallback;
  try {
    return JSON.parse(s) as T;
  } catch {
    return fallback;
  }
}

function fromRow(r: Row): Template {
  const base = emptyTemplate();
  const rules = parseJson<Partial<ScriptRules>>(r.script_rules, {});
  // thumbnail_style antigo pode ser texto livre: vira as notas do preset "impacto".
  const thumb = parseJson<Partial<ThumbnailStyle> | null>(r.thumbnail_style, null) ?? {
    preset: "impacto",
    notes: r.thumbnail_style ?? "",
  };
  const preset = THUMBNAIL_PRESETS.some((p) => p.id === thumb.preset) ? (thumb.preset as ThumbnailPresetId) : "impacto";
  return {
    id: r.id,
    channelId: r.channel_id,
    name: r.name,
    niche: r.niche ?? "",
    language: r.language,
    goal: r.goal ?? "",
    audience: r.audience ?? "",
    format: r.format === "short" ? "short" : "long",
    shortSeconds: r.short_seconds ?? base.shortSeconds,
    targetMinutes: r.target_minutes,
    voiceId: r.voice_id ?? base.voiceId,
    voiceRate: r.voice_rate,
    visualStyle: (VISUAL_STYLES.some((s) => s.id === r.visual_style) ? r.visual_style : "documentario") as VisualStyleId,
    learnedStyleId: r.learned_style_id ?? null,
    scriptRules: { ...base.scriptRules, ...rules },
    thumbnailStyle: { preset, notes: thumb.notes ?? "", references: thumb.references !== false },
    editStyle: (() => {
      const e = EditStyleSchema.safeParse({ ...defaultEditStyle(), ...parseJson<Partial<EditStyle>>(r.edit_style, {}) });
      const edit = e.success ? e.data : defaultEditStyle();
      // molde de documentário de antes da identidade por canal: ganha uma (sempre a mesma) sem o dono precisar abrir
      if (r.visual_style === "documentario" && !edit.docLook) edit.docLook = autoDocLook({ name: r.name, niche: r.niche ?? "", goal: r.goal ?? "" });
      return edit;
    })(),
    productName: r.product_name ?? "",
    productUrl: r.product_url ?? "",
    productPitch: r.product_pitch ?? "",
    productMoment: r.product_moment ?? "",
    productPromo: (() => {
      const p = ProductPromoSchema.safeParse({ ...defaultProductPromo(), ...parseJson<object>(r.product_promo, {}) });
      return p.success ? p.data : defaultProductPromo();
    })(),
    syntheticContent: !!r.synthetic_content,
    burnSubtitles: !!r.burn_subtitles,
    ...(() => {
      const c = parseJson<{ style?: unknown; uploadSrt?: boolean }>(r.caption_style, {});
      return { captionStyle: parseCaptionStyle(c.style), uploadSrt: !!c.uploadSrt };
    })(),
    qualityGate: (() => {
      const q = QualityGateSchema.safeParse({ ...defaultQualityGate(), ...parseJson<object>(r.quality_gate, {}) });
      return q.success ? q.data : defaultQualityGate();
    })(),
    titleStyle: (() => {
      const ts = TitleStyleSchema.safeParse({ ...defaultTitleStyle(), ...parseJson<object>(r.title_style, {}) });
      return ts.success ? ts.data : defaultTitleStyle();
    })(),
    aiModel: isClaudeModel(r.ai_model) ? r.ai_model : DEFAULT_TEMPLATE_MODEL,
    notes: r.notes ?? "",
    referenceLinks: parseJson<string[]>(r.reference_links, []),
    mode: r.mode,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

function toParams(t: TemplateInput) {
  return {
    channel_id: t.channelId,
    name: t.name,
    niche: t.niche,
    language: t.language,
    goal: t.goal,
    audience: t.audience,
    format: t.format,
    short_seconds: t.shortSeconds,
    target_minutes: t.targetMinutes,
    voice_id: t.voiceId,
    voice_rate: t.voiceRate,
    visual_style: t.visualStyle,
    learned_style_id: t.visualStyle === "aprendido" ? t.learnedStyleId : null,
    script_rules: JSON.stringify(t.scriptRules),
    thumbnail_style: JSON.stringify(t.thumbnailStyle),
    edit_style: JSON.stringify(t.editStyle),
    product_name: t.productName,
    product_url: t.productUrl,
    product_pitch: t.productPitch,
    product_moment: t.productMoment,
    product_promo: JSON.stringify(t.productPromo),
    synthetic_content: t.syntheticContent ? 1 : 0,
    burn_subtitles: t.burnSubtitles ? 1 : 0,
    caption_style: JSON.stringify({ style: t.captionStyle, uploadSrt: t.uploadSrt }),
    quality_gate: JSON.stringify(t.qualityGate),
    title_style: JSON.stringify(t.titleStyle),
    ai_model: t.aiModel,
    notes: t.notes,
    reference_links: JSON.stringify(t.referenceLinks),
    mode: t.mode,
  };
}

export class TemplateConflictError extends Error {}

// "Um molde por canal": não deixa dois moldes no mesmo canal.
function assertChannelFree(channelId: number | null, exceptId: number | null) {
  if (channelId == null) return;
  const db = getDb();
  const channel = db.prepare("SELECT id FROM channels WHERE id = ?").get(channelId);
  if (!channel) throw new TemplateConflictError("Canal não encontrado.");
  const other = db
    .prepare("SELECT name FROM templates WHERE channel_id = ? AND id IS NOT ?")
    .get(channelId, exceptId) as { name: string } | undefined;
  if (other) throw new TemplateConflictError(`Esse canal já usa o molde “${other.name}”. Cada canal tem um molde só.`);
}

export function listTemplates(): Template[] {
  return (getDb().prepare("SELECT * FROM templates ORDER BY name COLLATE NOCASE, id").all() as Row[]).map(fromRow);
}

export function getTemplate(id: number): Template | null {
  const r = getDb().prepare("SELECT * FROM templates WHERE id = ?").get(id) as Row | undefined;
  return r ? fromRow(r) : null;
}

export function createTemplate(input: TemplateInput): Template {
  assertChannelFree(input.channelId, null);
  const p = toParams(withDocLook(input, listTemplates()));
  const cols = Object.keys(p);
  const r = getDb()
    .prepare(`INSERT INTO templates (${cols.join(", ")}) VALUES (${cols.map((c) => "@" + c).join(", ")})`)
    .run(p);
  return getTemplate(Number(r.lastInsertRowid))!;
}

export function updateTemplate(id: number, input: TemplateInput): Template | null {
  if (!getTemplate(id)) return null;
  assertChannelFree(input.channelId, id);
  const p = toParams(withDocLook(input, listTemplates().filter((t) => t.id !== id)));
  getDb()
    .prepare(
      `UPDATE templates SET ${Object.keys(p)
        .map((c) => `${c} = @${c}`)
        .join(", ")}, updated_at = datetime('now') WHERE id = @id`,
    )
    .run({ ...p, id });
  return getTemplate(id);
}

// Jobs que usam o molde ficam com template_id NULL (ON DELETE SET NULL).
export function deleteTemplate(id: number): boolean {
  return getDb().prepare("DELETE FROM templates WHERE id = ?").run(id).changes > 0;
}

export function listChannelOptions(): ChannelOption[] {
  return getDb()
    .prepare(
      `SELECT c.id, c.name, c.yt_channel_name AS ytChannelName,
              (SELECT t.id FROM templates t WHERE t.channel_id = c.id) AS templateId
         FROM channels c ORDER BY c.name COLLATE NOCASE`,
    )
    .all() as ChannelOption[];
}
