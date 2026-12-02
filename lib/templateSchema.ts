// Moldes: tipos, opções fixas e validação (zod). Sem banco: pode ser importado pela interface (client).
// O formulário da aba Moldes, a API e (na Fase 5) o worker usam o mesmo formato `Template`.
import { z } from "zod";

// ───────────────────────── opções fixas ─────────────────────────

export const LANGUAGES = [
  { code: "pt-BR", label: "Português (Brasil)" },
  { code: "pt-PT", label: "Português (Portugal)" },
  { code: "en-US", label: "Inglês (EUA)" },
  { code: "en-GB", label: "Inglês (Reino Unido)" },
  { code: "es-ES", label: "Espanhol (Espanha)" },
  { code: "es-MX", label: "Espanhol (México)" },
  { code: "fr-FR", label: "Francês" },
  { code: "de-DE", label: "Alemão" },
  { code: "it-IT", label: "Italiano" },
] as const;

export const VISUAL_STYLES = [
  { id: "documentario", label: "Documentário", hint: "Imagens com zoom/pan lento (Ken Burns), transições suaves, legenda embaixo." },
  { id: "keynote", label: "Keynote", hint: "Slides limpos animados: títulos, listas, números grandes, ícones." },
  { id: "terminal", label: "Terminal", hint: "Texto sendo digitado estilo terminal/ASCII." },
  { id: "colagem", label: "Colagem", hint: "Scrapbook: fotos polaroide com fita, títulos em recortes de revista, post-its." },
  { id: "pixel", label: "Pixel art", hint: "Videogame 8-bit: fotos pixeladas, HUD, caixas de diálogo de RPG." },
  { id: "popup", label: "Livro pop-up", hint: "Livro aberto: a página vira e a ilustração levanta como recorte de papel." },
  { id: "palitinho", label: "Animação de palitinho", hint: "Histórias animadas com boneco de palito desenhado em código (cenários, ações, zumbis…). Sem imagens de banco." },
] as const;
export type VisualStyleId = (typeof VISUAL_STYLES)[number]["id"];

export const THUMBNAIL_PRESETS = [
  { id: "impacto", label: "Impacto", hint: "Imagem forte de fundo + 2–4 palavras enormes com contorno." },
  { id: "minimalista", label: "Minimalista", hint: "Fundo liso, um objeto central e texto curto limpo." },
  { id: "comparacao", label: "Comparação", hint: "Tela dividida (antes/depois, A vs B) com seta ou ‘VS’." },
  { id: "numero", label: "Número grande", hint: "Número/estatística gigante como destaque (ex.: ‘97%’)." },
] as const;
export type ThumbnailPresetId = (typeof THUMBNAIL_PRESETS)[number]["id"];

// Sugestões para os campos de "momento" (o dono pode escrever outro).
export const MOMENT_SUGGESTIONS = [
  "logo após o gancho (primeiros 60 s)",
  "após o 1º capítulo",
  "após o 2º capítulo",
  "no meio do vídeo",
  "antes da conclusão",
  "no final do vídeo",
];

// ───────────────────────── esquema ─────────────────────────

const text = (max: number) => z.string().trim().max(max);
const rate = z
  .string()
  .trim()
  .regex(/^[+-]\d{1,2}%$/, "Velocidade no formato +0%, -10%, +15%…")
  .refine((v) => Math.abs(parseInt(v, 10)) <= 50, "Velocidade entre -50% e +50%.");

export const ScriptRulesSchema = z.object({
  hook: text(1500), // como abrir o vídeo (gancho)
  structure: text(3000), // estrutura (capítulos, ritmo…)
  subscribeCta: text(500), // frase do CTA de inscrição
  subscribeCtaMoment: text(200), // quando falar o CTA
});
export type ScriptRules = z.infer<typeof ScriptRulesSchema>;

export const ThumbnailStyleSchema = z.object({
  preset: z.enum(THUMBNAIL_PRESETS.map((p) => p.id) as [ThumbnailPresetId, ...ThumbnailPresetId[]]),
  notes: text(1000), // cores, fonte, elementos, o que evitar
});
export type ThumbnailStyle = z.infer<typeof ThumbnailStyleSchema>;

export const TemplateInputSchema = z.object({
  channelId: z.number().int().positive().nullable(),
  name: z.string().trim().min(2, "Dê um nome ao molde.").max(100),
  niche: text(200),
  language: z.string().trim().regex(/^[a-z]{2}-[A-Z]{2}$/, "Idioma no formato pt-BR, en-US…"),
  goal: text(1000),
  audience: text(1000),
  targetMinutes: z.number().int().min(8, "Vídeos longos: mínimo 8 min.").max(60, "Máximo 60 min."),
  voiceId: z.string().trim().min(3, "Escolha uma voz.").max(100),
  voiceRate: rate,
  visualStyle: z.enum(VISUAL_STYLES.map((s) => s.id) as [VisualStyleId, ...VisualStyleId[]]),
  scriptRules: ScriptRulesSchema,
  thumbnailStyle: ThumbnailStyleSchema,
  productName: text(200),
  productUrl: z.union([z.literal(""), z.url("Link do produto inválido (comece com https://).").max(500)]),
  productPitch: text(1000),
  productMoment: text(200),
  syntheticContent: z.boolean(),
  burnSubtitles: z.boolean(),
  notes: text(5000),
  referenceLinks: z.array(z.url("Link de referência inválido.").max(500)).max(20),
  mode: z.enum(["manual", "auto"]),
});
export type TemplateInput = z.infer<typeof TemplateInputSchema>;
export type Template = TemplateInput & { id: number; createdAt: string; updatedAt: string };

export function emptyTemplate(): TemplateInput {
  return {
    channelId: null,
    name: "",
    niche: "",
    language: "pt-BR",
    goal: "",
    audience: "",
    targetMinutes: 10,
    voiceId: "pt-BR-AntonioNeural",
    voiceRate: "+0%",
    visualStyle: "documentario",
    scriptRules: {
      hook: "",
      structure: "",
      subscribeCta: "",
      subscribeCtaMoment: "após o 1º capítulo",
    },
    thumbnailStyle: { preset: "impacto", notes: "" },
    productName: "",
    productUrl: "",
    productPitch: "",
    productMoment: "no final do vídeo",
    syntheticContent: false,
    burnSubtitles: false,
    notes: "",
    referenceLinks: [],
    mode: "manual",
  };
}

export type ChannelOption = { id: number; name: string; ytChannelName: string | null; templateId: number | null };
