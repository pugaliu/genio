// Produto ↔ molde:
//  - suggestProducts: dado um molde (nicho/público), o Claude sugere produtos que combinam (para vender nos vídeos).
//  - templatesForProduct: dado um produto, o Claude cria 3 moldes de canal diferentes feitos para vendê-lo.
// Nada é salvo aqui: o dono escolhe e revisa no formulário.
import { z } from "zod";
import { runClaude } from "./claude";
import { DraftSchema, draftToTemplate, voiceMenu } from "./templateAuto";
import { BUILTIN_STYLES, EDIT_PRESETS, LANGUAGES, SHORT_PRESETS, THUMBNAIL_PRESETS, type TemplateInput } from "./templateSchema";
import { listVoices } from "./voices";

// ───────────────────────── sugerir produto para um molde ─────────────────────────

export const ProductIdeasRequestSchema = z.object({
  name: z.string().trim().max(100).default(""),
  niche: z.string().trim().max(200).default(""),
  audience: z.string().trim().max(1000).default(""),
  goal: z.string().trim().max(1000).default(""),
  language: z.string().trim().max(10).default("pt-BR"),
});

const ProductIdeas = z.object({
  ideas: z
    .array(
      z.object({
        name: z.string().trim().min(2).max(120),
        type: z.string().trim().max(60), // e-book, curso, mentoria, afiliado, físico…
        price: z.string().trim().max(40),
        pitch: z.string().trim().min(10).max(400), // frase da chamada no vídeo (idioma do canal)
        moment: z.string().trim().max(120),
        why: z.string().trim().max(300),
      }),
    )
    .min(3)
    .max(5),
});
export type ProductIdea = z.infer<typeof ProductIdeas>["ideas"][number];

export async function suggestProducts(req: z.infer<typeof ProductIdeasRequestSchema>): Promise<ProductIdea[]> {
  const prompt = [
    "Sugira 4 PRODUTOS para um canal do YouTube vender nos vídeos (chamada curta no roteiro + link na descrição).",
    `Canal: ${req.name || "(sem nome)"} · nicho: ${req.niche || "(não informado)"} · público: ${req.audience || "(não informado)"} · objetivo: ${req.goal || "-"} · idioma: ${req.language}.`,
    "",
    "Regras:",
    "- Produtos que um criador solo consegue vender: infoproduto próprio (e-book, curso curto, guia, planilha, comunidade), afiliado de produto real e conhecido do nicho, ou produto físico simples (estampa, kit).",
    "- Combine com o assunto dos vídeos (quem assiste precisa querer aquilo naturalmente). Varie os tipos.",
    "- price: faixa de preço realista em reais (ex.: 'R$ 27–47').",
    `- pitch: a frase da chamada como será falada no vídeo, no idioma do canal (${req.language}), natural e sem exagero; mencione que o link está na descrição.`,
    "- moment: onde falar (ex.: 'após o 1º capítulo', 'no final do vídeo').",
    "- why: por que combina com este público (em português).",
  ].join("\n");
  const r = await runClaude({ prompt, schema: ProductIdeas, purpose: "product-ideas", timeoutMs: 4 * 60_000 });
  return r.data.ideas;
}

// ───────────────────────── moldes para um produto ─────────────────────────

export const ProductTemplatesRequestSchema = z.object({
  name: z.string().trim().min(2, "Dê o nome do produto.").max(200),
  url: z.union([z.literal(""), z.url("Link inválido (comece com https://).")]).default(""),
  description: z.string().trim().min(10, "Descreva o produto em pelo menos uma frase.").max(3000),
  language: z.string().trim().max(10).optional(),
});
export type ProductTemplatesRequest = z.infer<typeof ProductTemplatesRequestSchema>;

const PRESET_IDS = EDIT_PRESETS.map((p) => p.id) as [string, ...string[]];
const Options = z.object({
  options: z
    .array(DraftSchema.extend({ angle: z.string(), editPreset: z.enum(PRESET_IDS) }))
    .min(2)
    .max(3),
});

export type ProductTemplateOption = { angle: string; template: TemplateInput };

export async function templatesForProduct(req: ProductTemplatesRequest): Promise<{ options: ProductTemplateOption[]; durationMs: number }> {
  const { voices } = await listVoices();
  const prompt = [
    "Crie 3 MOLDES diferentes de canal do YouTube (vídeos LONGOS, 8–60 min, produzidos automaticamente com voz sintética e cenas animadas/fotos)",
    "cujo objetivo principal é VENDER o produto abaixo de forma natural (conteúdo bom primeiro; o produto aparece como solução no momento certo).",
    "",
    "## Produto",
    `Nome: ${req.name}`,
    req.url ? `Link: ${req.url} (use WebFetch para entender o produto; se não abrir, siga com a descrição)` : "Link: (não informado)",
    `Descrição do dono: ${req.description}`,
    req.language ? `Idioma desejado: ${req.language}` : "",
    "",
    "## Os 3 moldes",
    "- Cada um com um ÂNGULO diferente de canal (ex.: educativo sobre o problema que o produto resolve; histórias/casos; curiosidades do nicho).",
    "- angle: em 1–2 frases, a ideia do canal e por que ela vende o produto.",
    `- editPreset: o estilo de edição que combina com o ângulo: ${EDIT_PRESETS.filter((p) => !SHORT_PRESETS.includes(p.id)).map((p) => `${p.id} = ${p.hint}`).join(" | ")}`,
    `- visualStyle: o mesmo do preset escolhido (${BUILTIN_STYLES.map((s) => s.id).join(", ")}).`,
    "- productName = o nome do produto; productUrl = o link informado (ou vazio; nunca invente); productPitch = a chamada falada no vídeo (idioma do canal, natural, citando o link na descrição); productMoment = quando falar.",
    "",
    "## Regras dos campos",
    `- language: um destes: ${LANGUAGES.map((l) => l.code).join(", ")}. Textos que vão para o vídeo no idioma do canal; os demais em português do Brasil.`,
    "- targetMinutes: inteiro entre 8 e 60. voiceId: uma voz da lista abaixo, do idioma do canal. voiceRate: '+0%', '-5%', '+10%'…",
    "- scriptRules: hook (como abrir), structure (capítulos/ritmo), subscribeCta e subscribeCtaMoment.",
    `- thumbnailStyle.preset: ${THUMBNAIL_PRESETS.map((p) => p.id).join(", ")}; notes: cores, elementos.`,
    "- syntheticContent: false (imagens de banco e animação em código). notes: dicas práticas de produção. research: 2–5 linhas do que você viu do produto.",
    "",
    "VOZES DISPONÍVEIS:",
    voiceMenu(voices),
  ]
    .filter((l) => l !== "")
    .join("\n");

  const r = await runClaude({ prompt, schema: Options, allowWeb: !!req.url, purpose: "template-product", timeoutMs: 8 * 60_000 });
  const options = r.data.options.map((o) => {
    const t = draftToTemplate(o, { description: req.description, links: req.url ? [req.url] : [], language: req.language }, voices);
    const preset = EDIT_PRESETS.find((p) => p.id === o.editPreset) ?? EDIT_PRESETS[0];
    const template: TemplateInput = {
      ...t,
      format: "long",
      visualStyle: preset.visualStyle,
      burnSubtitles: preset.burnSubtitles,
      editStyle: { ...t.editStyle, preset: preset.id, ...preset.edit },
      productName: req.name,
      productUrl: req.url || t.productUrl,
      productMoment: t.productMoment || "no meio do vídeo",
    };
    return { angle: o.angle, template };
  });
  return { options, durationMs: r.durationMs };
}
