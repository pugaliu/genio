// Molde automático: descrição + links → `claude -p` com web → rascunho de molde para o dono revisar.
// Nada é salvo aqui: a API devolve o rascunho e o dono salva pelo formulário.
import { z } from "zod";
import { runClaude } from "./claude";
import {
  LANGUAGES,
  THUMBNAIL_PRESETS,
  BUILTIN_STYLES,
  emptyTemplate,
  TemplateInputSchema,
  type TemplateInput,
} from "./templateSchema";
import { defaultVoiceFor, listVoices, type Voice } from "./voices";

export const AutoRequestSchema = z.object({
  description: z.string().trim().min(10, "Descreva o canal em pelo menos uma frase.").max(4000),
  links: z.array(z.url("Link inválido (comece com https://).").max(500)).max(10).default([]),
  language: z.string().trim().max(10).optional(), // dica opcional do dono
});
export type AutoRequest = z.infer<typeof AutoRequestSchema>;

// O que pedimos ao Claude (simples e sem limites rígidos; normalizamos depois).
export const DraftSchema = z.object({
  name: z.string(),
  niche: z.string(),
  language: z.string(),
  goal: z.string(),
  audience: z.string(),
  format: z.enum(["long", "short"]).optional(),
  shortSeconds: z.number().optional(),
  targetMinutes: z.number(),
  voiceId: z.string(),
  voiceRate: z.string(),
  visualStyle: z.enum(BUILTIN_STYLES.map((s) => s.id) as [string, ...string[]]),
  scriptRules: z.object({
    hook: z.string(),
    structure: z.string(),
    subscribeCta: z.string(),
    subscribeCtaMoment: z.string(),
  }),
  thumbnailStyle: z.object({
    preset: z.enum(THUMBNAIL_PRESETS.map((p) => p.id) as [string, ...string[]]),
    notes: z.string(),
  }),
  productName: z.string(),
  productUrl: z.string(),
  productPitch: z.string(),
  productMoment: z.string(),
  syntheticContent: z.boolean(),
  notes: z.string(),
  research: z.string(), // resumo do que o Claude viu nos links/na web (vai para as observações)
});
export type Draft = z.infer<typeof DraftSchema>;

const VOICE_LOCALES = new Set<string>(LANGUAGES.map((l) => l.code));

export function voiceMenu(voices: Voice[]): string {
  return voices
    .filter((v) => VOICE_LOCALES.has(v.locale))
    .map((v) => `${v.id} (${v.gender === "Male" ? "masc." : "fem."}; ${v.personalities})`)
    .join("\n");
}

export function buildAutoPrompt(req: AutoRequest, voices: Voice[]): string {
  const links = req.links.length ? req.links.map((l) => `- ${l}`).join("\n") : "(nenhum link)";
  return [
    "Você vai criar o MOLDE de um canal do YouTube (vídeos LONGOS de 8–60 min em 16:9, ou Shorts verticais) que será produzido de forma automatizada:",
    "narração por voz sintética (edge-tts), imagens de bancos gratuitos ou cenas animadas em código, música de fundo.",
    "Não há rosto nem apresentador na câmera.",
    "",
    "DESCRIÇÃO DO DONO:",
    req.description,
    "",
    "LINKS DE REFERÊNCIA (canais/vídeos/produto):",
    links,
    req.language ? `\nIdioma desejado pelo dono: ${req.language}` : "",
    "",
    "O QUE FAZER:",
    "1. Use WebFetch/WebSearch para entender os links (tema, tom, formato, duração típica, público, o que faz os vídeos funcionarem).",
    "   Se um link não abrir, siga com o que tiver. Faça no máximo ~6 buscas/acessos: seja econômico.",
    "2. Defina um molde ORIGINAL inspirado nas referências (não copie roteiros nem nome de canal de ninguém).",
    "",
    "REGRAS DOS CAMPOS:",
    `- language: um destes códigos: ${LANGUAGES.map((l) => l.code).join(", ")}. Todos os textos que vão para o vídeo (gancho, CTA, chamada do produto) no idioma do canal; os demais campos (objetivo, público, estrutura, observações, research) em português do Brasil.`,
    "- name: nome curto do molde/canal (pode sugerir um nome de canal original).",
    "- format: 'short' SÓ se a descrição ou os links pedirem Shorts/vídeos curtos/verticais; senão 'long'. Em 'short', shortSeconds de 25 a 60 (uma história completa costuma render em 30 a 50).",
    "- targetMinutes: inteiro entre 8 e 60 (em 'short', use 8).",
    "- voiceId: escolha UMA voz da lista abaixo, do mesmo idioma do canal, combinando com o tom. Prefira as \"studio:\" (as mais naturais) para canais em português. voiceRate: '+0%', '-5%', '+10%' etc. (entre -20% e +20%).",
    `- visualStyle: ${BUILTIN_STYLES.map((s) => `${s.id} = ${s.hint}`).join(" | ")}`,
    "- scriptRules.hook: como abrir os primeiros 30–60 s (técnica do gancho, com um exemplo).",
    "- scriptRules.structure: estrutura do roteiro (capítulos, ritmo, viradas, como manter retenção, como encerrar).",
    "- scriptRules.subscribeCta: frase do pedido de inscrição; subscribeCtaMoment: quando falar (ex.: 'após o 1º capítulo').",
    `- thumbnailStyle.preset: ${THUMBNAIL_PRESETS.map((p) => `${p.id} = ${p.hint}`).join(" | ")}. thumbnailStyle.notes: cores, fonte, elementos, o que evitar.`,
    "- Produto: se a descrição ou os links mostrarem um produto do dono, preencha productName, productUrl (URL completa com https://), productPitch (frase da chamada, no idioma do canal, natural e sem exagero) e productMoment (ex.: 'no meio do vídeo'). Se não houver produto, deixe os quatro campos como texto vazio. Nunca invente link.",
    "- syntheticContent: true só se o estilo exigir imagens/cenas realistas geradas ou alteradas que possam enganar o espectador; com imagens de banco e animações em código, false.",
    "- notes: observações práticas para quem vai produzir (tom de voz, palavras a evitar, cuidados com direitos autorais, fontes confiáveis).",
    "- research: 3–8 linhas resumindo o que você viu nas referências e por que escolheu cada decisão.",
    "",
    "VOZES DISPONÍVEIS (id (gênero; personalidade)):",
    voiceMenu(voices),
  ].join("\n");
}

const clampInt = (n: number, min: number, max: number) => Math.min(max, Math.max(min, Math.round(Number.isFinite(n) ? n : min)));

function normalizeRate(r: string): string {
  const n = parseInt(String(r).replace(/[^\d+-]/g, ""), 10);
  if (!Number.isFinite(n)) return "+0%";
  const c = clampInt(n, -50, 50);
  return `${c >= 0 ? "+" : ""}${c}%`;
}

const isUrl = (s: string) => z.url().safeParse(s.trim()).success;

// Converte o rascunho do Claude num TemplateInput válido (corrige o que vier fora do padrão).
export function draftToTemplate(d: Draft, req: AutoRequest, voices: Voice[]): TemplateInput {
  const base = emptyTemplate();
  const language = VOICE_LOCALES.has(d.language)
    ? d.language
    : (LANGUAGES.find((l) => l.code.slice(0, 2) === d.language.slice(0, 2).toLowerCase())?.code ?? req.language ?? base.language);
  const voice = voices.find((v) => v.id === d.voiceId && (v.id.startsWith("studio:") || v.locale.slice(0, 2) === language.slice(0, 2)));
  const notes = [d.notes.trim(), d.research.trim() ? `Pesquisa do molde automático:\n${d.research.trim()}` : ""]
    .filter(Boolean)
    .join("\n\n");
  const t: TemplateInput = {
    ...base,
    name: d.name.trim().length >= 2 ? d.name.trim().slice(0, 100) : "Novo molde",
    niche: d.niche.trim().slice(0, 200),
    language,
    goal: d.goal.trim().slice(0, 1000),
    audience: d.audience.trim().slice(0, 1000),
    format: d.format === "short" ? "short" : "long",
    shortSeconds: clampInt(d.shortSeconds ?? base.shortSeconds, 15, 180),
    targetMinutes: clampInt(d.targetMinutes, 8, 60),
    voiceId: voice?.id ?? defaultVoiceFor(language, voices),
    voiceRate: normalizeRate(d.voiceRate),
    visualStyle: d.visualStyle as TemplateInput["visualStyle"],
    scriptRules: {
      hook: d.scriptRules.hook.trim().slice(0, 1500),
      structure: d.scriptRules.structure.trim().slice(0, 3000),
      subscribeCta: d.scriptRules.subscribeCta.trim().slice(0, 500),
      subscribeCtaMoment: d.scriptRules.subscribeCtaMoment.trim().slice(0, 200),
    },
    thumbnailStyle: {
      preset: d.thumbnailStyle.preset as TemplateInput["thumbnailStyle"]["preset"],
      notes: d.thumbnailStyle.notes.trim().slice(0, 1000),
      references: true,
    },
    productName: d.productName.trim().slice(0, 200),
    productUrl: isUrl(d.productUrl) ? d.productUrl.trim() : "",
    productPitch: d.productPitch.trim().slice(0, 1000),
    productMoment: d.productMoment.trim().slice(0, 200),
    syntheticContent: d.syntheticContent,
    notes: notes.slice(0, 5000),
    referenceLinks: req.links,
    mode: "auto",
  };
  return TemplateInputSchema.parse(t);
}

export async function generateTemplateDraft(req: AutoRequest): Promise<{ template: TemplateInput; durationMs: number }> {
  const { voices } = await listVoices();
  const r = await runClaude({
    prompt: buildAutoPrompt(req, voices),
    schema: DraftSchema,
    allowWeb: true,
    purpose: "template-auto",
    timeoutMs: 8 * 60_000,
  });
  return { template: draftToTemplate(r.data, req, voices), durationMs: r.durationMs };
}
