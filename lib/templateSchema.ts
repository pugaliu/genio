// Moldes: tipos, opções fixas e validação (zod). Sem banco: pode ser importado pela interface (client).
// O formulário da aba Moldes, a API e (na Fase 5) o worker usam o mesmo formato `Template`.
import { z } from "zod";
import {
  CAPTION_ANIMATIONS,
  CAPTION_BACKGROUNDS,
  CAPTION_FONTS,
  CAPTION_HIGHLIGHTS,
  CAPTION_POSITIONS,
  DEFAULT_CAPTION_STYLE,
  type CaptionStyle,
} from "../remotion/captions/style";
import { DOC_FONT_IDS, DOC_LINE_IDS, DOC_PALETTE_IDS } from "../remotion/doc/look";
import { migratePace, PACE_LEVELS, PACE_PROFILES, type PaceLevel } from "../remotion/pace";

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
  { id: "documentario", label: "Documentário", hint: "Fotos em movimento, globo iluminado, texto curto e grosso, comparações na mesma escala. Cada canal ganha cor, letra e linha próprias." },
  { id: "keynote", label: "Keynote", hint: "Slides limpos animados: títulos, listas, números grandes, ícones." },
  { id: "terminal", label: "Terminal", hint: "Texto sendo digitado estilo terminal/ASCII." },
  { id: "colagem", label: "Colagem", hint: "Scrapbook: fotos polaroide com fita, títulos em recortes de revista, post-its." },
  { id: "pixel", label: "Pixel art", hint: "Videogame 8-bit: fotos pixeladas, HUD, caixas de diálogo de RPG." },
  { id: "popup", label: "Livro pop-up", hint: "Livro aberto: a página vira e a ilustração levanta como recorte de papel." },
  { id: "palitinho", label: "Animação de palitinho", hint: "Histórias animadas com boneco de palito desenhado em código (cenários, ações, zumbis…). Sem imagens de banco." },
  { id: "mundo3d", label: "Animação 3D", hint: "Bonecos e cenários 3D de brinquedo, com luz, sombra e câmera de cinema, feitos em código. Ideal para Shorts." },
  { id: "noir", label: "Stickerman Noir", hint: "Animação 2D universal com cara de filme: noite escura, luz âmbar, personagens de tinta com roupa, closes, objetos em tela cheia e um vermelho só. Serve para qualquer assunto, sem fotos." },
  { id: "sticker", label: "Sticker", hint: "Tudo vira adesivo: fotos com borda branca recortada, letras gordas, pílulas e estrelas coladas com ‘tapa’." },
  { id: "quadro", label: "Quadro a quadro", hint: "Animação feita à mão a 10 quadros/s: fotos viram desenho a lápis, contornos tremem, texto escrito à mão." },
  { id: "cartoon30", label: "Cartoon anos 30", hint: "Desenho antigo em preto e branco: película com grão e riscos, abertura em íris, cartelas art déco, tudo balançando." },
  { id: "aurora", label: "Aurora glass", hint: "Luzes de aurora em movimento e cartões de vidro fosco; moderno e limpo (tecnologia, finanças, ciência)." },
  { id: "aprendido", label: "Estilo aprendido", hint: "Estilo criado pelo Gênio a partir de prints de um vídeo de referência (Moldes → Aprender estilo)." },
] as const;
export type VisualStyleId = (typeof VISUAL_STYLES)[number]["id"];
/** Estilos prontos (sem o "aprendido", que depende de um estilo criado pelo dono). */
export const BUILTIN_STYLES = VISUAL_STYLES.filter((s) => s.id !== "aprendido");

/** Imagem de prévia do visual de um molde (estilo aprendido → a prévia dele). */
export function stylePreviewImage(t: { visualStyle: string; learnedStyleId?: number | null; editStyle?: { preset: string } }): string {
  if (t.visualStyle === "aprendido" && t.learnedStyleId) return `/api/learned-styles/${t.learnedStyleId}/preview?file=jpg`;
  if (t.editStyle?.preset === "espantalho-narrador") return "/style-previews/espantalho.jpg";
  if (t.editStyle?.preset === "mundo-estranho" || t.editStyle?.preset === "documentario-dark") return `/style-previews/${t.editStyle.preset}.jpg`;
  return `/style-previews/${t.visualStyle === "aprendido" ? "documentario" : t.visualStyle}.jpg`;
}

export const THUMBNAIL_PRESETS = [
  { id: "impacto", label: "Impacto", hint: "Imagem forte de fundo + 2–4 palavras enormes com contorno." },
  { id: "minimalista", label: "Minimalista", hint: "Fundo liso, um objeto central e texto curto limpo." },
  { id: "comparacao", label: "Comparação", hint: "Tela dividida (antes/depois, A vs B) com seta ou ‘VS’." },
  { id: "numero", label: "Número grande", hint: "Número/estatística gigante como destaque (ex.: ‘97%’)." },
] as const;
export type ThumbnailPresetId = (typeof THUMBNAIL_PRESETS)[number]["id"];

// ───────────────────────── estilo de edição ─────────────────────────
// O "jeito de editar" do molde: ritmo dos cortes, transição, zoom, quanto texto na tela, volume da música,
// regras escritas pelo dono e regras APRENDIDAS com as avaliações de cada vídeo (👍/👎 + comentário).

// Ritmo (Fase 23): escala de 1 a 5, perfis em remotion/pace.ts. Moldes antigos (calmo/médio/rápido) viram 2/3/4.
export const PACES = PACE_LEVELS.map((l) => ({ id: l, label: String(l), hint: PACE_PROFILES[l].hint, name: PACE_PROFILES[l].label }));
export const TRANSITIONS = [
  { id: "fade", label: "Dissolver" },
  { id: "corte", label: "Corte seco" },
  { id: "slide", label: "Deslizar" },
] as const;
export const ZOOMS = [
  { id: "nenhum", label: "Sem zoom" },
  { id: "suave", label: "Zoom suave" },
  { id: "forte", label: "Zoom forte" },
] as const;
export const TEXT_MIX = [
  { id: "pouco", label: "Pouco texto", hint: "Quase só imagens; textos só em momentos-chave." },
  { id: "medio", label: "Equilibrado", hint: "Imagens com títulos, listas e números de vez em quando." },
  { id: "muito", label: "Muito texto", hint: "Títulos, listas e números em boa parte das cenas (estilo aula)." },
] as const;

// Fase 24: quadros por segundo do vídeo e quanto movimento extra (câmera, partículas, textos entrando/saindo).
export const FPS_OPTIONS = [
  { id: 12, label: "12", hint: "Animação quadro a quadro (cara de desenho feito à mão). Render mais rápido." },
  { id: 24, label: "24", hint: "Cinema. Movimento um pouco mais \"filme\"." },
  { id: 30, label: "30", hint: "Padrão do YouTube. Fluido e leve de renderizar." },
  { id: 60, label: "60", hint: "Bem fluido (jogos, esportes). O render demora cerca de 2x e o arquivo fica maior." },
] as const;
export type FpsOption = (typeof FPS_OPTIONS)[number]["id"];
export const MUSIC_SOURCES = [
  { id: "auto", label: "Automático", hint: "Usa a pasta de músicas se ela tiver faixas; senão, gera uma trilha no clima do vídeo." },
  { id: "pasta", label: "Minha pasta", hint: "Faixas da pasta de músicas (Config). Subpastas com o nome do clima (ex.: terror/) são preferidas." },
  { id: "gerada", label: "Gerada", hint: "Trilha simples criada em código no clima escolhido (sem direitos autorais)." },
  { id: "nenhuma", label: "Sem música", hint: "Só voz e efeitos." },
] as const;
export type MusicSource = (typeof MUSIC_SOURCES)[number]["id"];

export const DYNAMICS = [
  { id: 0, label: "Parado", hint: "Como antes: só o movimento próprio do estilo." },
  { id: 1, label: "Leve", hint: "Câmera respirando devagar e poucas partículas." },
  { id: 2, label: "Médio", hint: "Câmera passeando, partículas, textos entram palavra por palavra e saem no fim da cena." },
  { id: 3, label: "Forte", hint: "Tudo isso mais intenso: entradas com impulso, câmera mais solta, mais partículas." },
] as const;

/** Valor qualquer → o fps permitido mais próximo (ausente = 30). */
export function nearestFps(v: unknown): FpsOption {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : NaN;
  if (!Number.isFinite(n)) return 30;
  return FPS_OPTIONS.map((o) => o.id).reduce((best, f) => (Math.abs(f - n) < Math.abs(best - n) ? f : best), 30 as FpsOption);
}

const enumOf = <T extends readonly { id: string }[]>(arr: T) => z.enum(arr.map((x) => x.id) as [T[number]["id"], ...T[number]["id"][]]);

/** Identidade do canal de documentário (remotion/doc/look.ts). */
export const DocLookSchema = z.object({ palette: z.enum(DOC_PALETTE_IDS), font: z.enum(DOC_FONT_IDS), line: z.enum(DOC_LINE_IDS) });

export const EditStyleSchema = z.object({
  preset: z.string().trim().max(40),
  pace: z.preprocess((v) => migratePace(v), z.number().int().min(1).max(5)) as unknown as z.ZodType<PaceLevel>,
  transition: enumOf(TRANSITIONS),
  zoom: enumOf(ZOOMS),
  textMix: enumOf(TEXT_MIX),
  musicVolume: z.number().min(0).max(0.5).nullable(), // null = usa o da Config
  rules: z.string().trim().max(3000), // regras de edição escritas pelo dono
  learned: z.array(z.string().trim().min(3).max(300)).max(20), // aprendidas com as avaliações
  // Fase 24 (moldes antigos ganham os padrões: 30 qps e movimento médio)
  fps: z.preprocess((v) => nearestFps(v), z.union([z.literal(12), z.literal(24), z.literal(30), z.literal(60)])) as unknown as z.ZodType<FpsOption>,
  dynamics: z.preprocess((v) => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(3, Math.round(v))) : 2), z.number().int().min(0).max(3)) as unknown as z.ZodType<number>,
  // Fase 25 (moldes antigos: "auto" = pasta de música se tiver faixas, senão trilha gerada; clima escolhido pelo roteiro)
  musicSource: z.enum(["auto", "pasta", "gerada", "nenhuma"]).default("auto"),
  musicMood: z.string().trim().max(30).default("auto"), // "auto" ou um clima de SOUND_MOODS
  visualLink: z.boolean().default(true), // emenda visual: o fim de uma cena vira o começo da outra (remotion/link.tsx)
  beatCuts: z.boolean().default(true), // cortes no ritmo da música (lib/beat.ts)
  docLook: DocLookSchema.nullable().default(null).catch(null), // documentário: cor, letra e linha do canal; null = o Gênio escolhe
  cine: z.enum(["auto", "classico", "noir", "torto", "lampiao"]).default("auto").catch("auto"), // direção de cinema das animações 2D (lib/cineLook.ts)
  soundEffects: z.boolean().default(true), // efeitos sonoros (do ritmo + marcados pelo roteiro)
});
export type EditStyle = z.infer<typeof EditStyleSchema>;

/** Presets feitos para Shorts (não entram nos moldes de vídeo longo sugeridos para um produto). */
export const SHORT_PRESETS: readonly string[] = ["mundo-estranho", "mundo-3d"];

/** Estilos de edição prontos (cada um define o visual + o jeito de editar). */
export const EDIT_PRESETS = [
  {
    id: "documentario-classico",
    label: "Documentário clássico",
    hint: "Fotos, globo 3D, mapas, comparações e cortes do chão, com cor e letra próprias do canal. Para história, ciência, mistérios.",
    visualStyle: "documentario",
    burnSubtitles: false,
    edit: { pace: 2, transition: "fade", zoom: "suave", textMix: "pouco", musicVolume: 0.15 },
  },
  {
    id: "youtube-dinamico",
    label: "YouTube dinâmico",
    hint: "Cortes rápidos, zoom forte, legenda na tela. Para curiosidades e listas que prendem.",
    visualStyle: "documentario",
    burnSubtitles: true,
    edit: { pace: 4, transition: "corte", zoom: "forte", textMix: "medio", musicVolume: 0.2 },
  },
  {
    id: "aula-slides",
    label: "Aula em slides",
    hint: "Slides limpos com títulos, listas e números. Para finanças, tutoriais, explicações.",
    visualStyle: "keynote",
    burnSubtitles: false,
    edit: { pace: 3, transition: "slide", zoom: "nenhum", textMix: "muito", musicVolume: 0.12 },
  },
  {
    id: "hacker",
    label: "Terminal hacker",
    hint: "Texto sendo digitado, cortes secos. Para tecnologia, IA, segurança, programação.",
    visualStyle: "terminal",
    burnSubtitles: false,
    edit: { pace: 3, transition: "corte", zoom: "nenhum", textMix: "muito", musicVolume: 0.15 },
  },
  {
    id: "scrapbook",
    label: "Scrapbook / colagem",
    hint: "Polaroides, recortes e post-its. Para arte, lifestyle, histórias de pessoas.",
    visualStyle: "colagem",
    burnSubtitles: true,
    edit: { pace: 3, transition: "slide", zoom: "suave", textMix: "medio", musicVolume: 0.18 },
  },
  {
    id: "retro-gamer",
    label: "Retrô 8-bit",
    hint: "Pixel art, HUD de jogo, caixas de diálogo. Para games, nostalgia, tecnologia.",
    visualStyle: "pixel",
    burnSubtitles: true,
    edit: { pace: 4, transition: "corte", zoom: "suave", textMix: "medio", musicVolume: 0.2 },
  },
  {
    id: "livro-infantil",
    label: "Livro de histórias",
    hint: "Livro pop-up, página virando, letra de livro infantil. Para contos, lendas, histórias para crianças.",
    visualStyle: "popup",
    burnSubtitles: true,
    edit: { pace: 2, transition: "fade", zoom: "suave", textMix: "pouco", musicVolume: 0.15 },
  },
  {
    id: "espantalho-narrador",
    label: "Espantalho narrador",
    hint: "Um espantalho conta a história no milharal; as cenas aparecem como flashback animado. Para suspense e lendas da roça.",
    visualStyle: "palitinho",
    preview: "espantalho",
    burnSubtitles: true,
    edit: { pace: 3, transition: "fade", zoom: "suave", textMix: "pouco", musicVolume: 0.12 },
  },
  {
    id: "historia-animada",
    label: "História animada (palitinho)",
    hint: "Boneco de palito animado em código, com cenários e ações. Para histórias de ficção e humor.",
    visualStyle: "palitinho",
    burnSubtitles: true,
    edit: { pace: 3, transition: "fade", zoom: "suave", textMix: "pouco", musicVolume: 0.15 },
  },
  {
    id: "stickerman-noir",
    label: "Stickerman Noir (2D universal)",
    hint: "Animação 2D filmada como cinema: noite, luz âmbar, closes, detalhes em tela cheia e um vermelho só no que importa. Para história, mistério, psicologia, finanças, curiosidades.",
    visualStyle: "noir",
    burnSubtitles: true,
    edit: { pace: 3, transition: "corte", zoom: "suave", textMix: "pouco", musicVolume: 0.14 },
  },
  {
    id: "documentario-dark",
    label: "Documentário dark",
    hint: "Começa no momento de tensão, mapas animados, selo de data e lugar, corte para o detalhe da foto. Para guerra, crimes históricos, mistérios.",
    visualStyle: "documentario",
    preview: "documentario-dark",
    burnSubtitles: true,
    edit: { pace: 3, transition: "corte", zoom: "suave", textMix: "pouco", musicVolume: 0.13 },
  },
  {
    id: "mundo-estranho",
    label: "Mundo estranho (Short)",
    hint: "Situações absurdas de um mundo fictício contadas a sério, em palitinho. Feito para Shorts de 30 a 50 s.",
    visualStyle: "palitinho",
    preview: "mundo-estranho",
    burnSubtitles: true,
    edit: { pace: 4, transition: "corte", zoom: "suave", textMix: "pouco", musicVolume: 0.14 },
  },
  {
    id: "mundo-3d",
    label: "Mundo 3D (Short)",
    hint: "Personagens 3D com cabeça de objeto em cenários de brinquedo, com câmera de cinema. Feito para Shorts.",
    visualStyle: "mundo3d",
    burnSubtitles: true,
    edit: { pace: 4, transition: "corte", zoom: "suave", textMix: "pouco", musicVolume: 0.14 },
  },
  {
    id: "adesivos",
    label: "Adesivos coloridos",
    hint: "Fotos e títulos como adesivos colados com ‘tapa’, fundo colorido. Para curiosidades, listas, público jovem.",
    visualStyle: "sticker",
    burnSubtitles: true,
    edit: { pace: 4, transition: "corte", zoom: "suave", textMix: "medio", musicVolume: 0.2 },
  },
  {
    id: "desenho-a-mao",
    label: "Desenho à mão",
    hint: "Animação quadro a quadro em papel: lápis, rabiscos e letra de mão. Para explicações, histórias e reflexões.",
    visualStyle: "quadro",
    burnSubtitles: false,
    edit: { pace: 3, transition: "corte", zoom: "nenhum", textMix: "medio", musicVolume: 0.14 },
  },
  {
    id: "cartoon-antigo",
    label: "Cartoon anos 30",
    hint: "Preto e branco, película antiga, íris e cartelas de cinema mudo. Para história, curiosidades antigas e humor.",
    visualStyle: "cartoon30",
    burnSubtitles: true,
    edit: { pace: 3, transition: "corte", zoom: "suave", textMix: "medio", musicVolume: 0.18 },
  },
  {
    id: "aurora-vidro",
    label: "Aurora glass",
    hint: "Vidro fosco sobre luzes de aurora, números em anéis. Para tecnologia, IA, finanças e ciência.",
    visualStyle: "aurora",
    burnSubtitles: false,
    edit: { pace: 3, transition: "fade", zoom: "suave", textMix: "muito", musicVolume: 0.14 },
  },
] as const;
export type EditPresetId = (typeof EDIT_PRESETS)[number]["id"];

export function defaultEditStyle(): EditStyle {
  return { preset: "documentario-classico", pace: 3, transition: "fade", zoom: "suave", textMix: "medio", musicVolume: null, rules: "", learned: [], docLook: null, cine: "auto", fps: 30, dynamics: 2, musicSource: "auto", musicMood: "auto", visualLink: true, beatCuts: true, soundEffects: true };
}

// ───────────────────────── estilo de legenda (Fase 29) ─────────────────────────
// Opções e presets em remotion/captions/style.ts (o Remotion e a prévia usam os mesmos).

const hex = z
  .string()
  .trim()
  .regex(/^#[0-9a-fA-F]{6}$/, "Cor no formato #rrggbb.");
const idsOf = <T extends readonly { id: string }[]>(arr: T) => z.enum(arr.map((x) => x.id) as [T[number]["id"], ...T[number]["id"][]]);

export const CaptionStyleSchema = z.object({
  preset: z.string().trim().min(1).max(60),
  font: idsOf(CAPTION_FONTS),
  size: z.number().min(28).max(140),
  uppercase: z.boolean(),
  textColor: hex,
  highlightColor: hex,
  outlineColor: hex,
  outlineWidth: z.number().min(0).max(16),
  shadow: z.boolean(),
  background: idsOf(CAPTION_BACKGROUNDS),
  backgroundColor: hex,
  backgroundOpacity: z.number().min(0).max(1),
  position: idsOf(CAPTION_POSITIONS),
  wordsPerLine: z.number().int().min(1).max(12),
  animation: idsOf(CAPTION_ANIMATIONS),
  highlight: idsOf(CAPTION_HIGHLIGHTS),
  italic: z.boolean(),
  glow: z.boolean(),
}) satisfies z.ZodType<CaptionStyle>;

export const defaultCaptionStyle = (): CaptionStyle => ({ ...DEFAULT_CAPTION_STYLE });

/** Lê um estilo salvo (JSON antigo/incompleto vira o padrão, campo a campo). */
export function parseCaptionStyle(raw: unknown): CaptionStyle {
  const base = defaultCaptionStyle();
  if (!raw || typeof raw !== "object") return base;
  const merged = { ...base, ...(raw as object) };
  const r = CaptionStyleSchema.safeParse(merged);
  if (r.success) return r.data;
  // conserta só os campos inválidos
  const out: Record<string, unknown> = { ...merged };
  for (const issue of r.error.issues) {
    const k = issue.path[0] as keyof CaptionStyle;
    if (k) out[k] = base[k];
  }
  const again = CaptionStyleSchema.safeParse(out);
  return again.success ? again.data : base;
}

// ───────────────────────── nota de qualidade (Fase 27) ─────────────────────────

/** Critérios da avaliação automática (nota 0–10 cada). */
export const QUALITY_CRITERIA = [
  { id: "hook", label: "Gancho", hint: "Os primeiros segundos prendem? Promessa clara, curiosidade, começa forte." },
  { id: "pace", label: "Ritmo", hint: "A história anda sem enrolar nem correr demais; acelera nos momentos certos." },
  { id: "imageMatch", label: "Imagem × narração", hint: "O que aparece na tela combina com o que está sendo falado." },
  { id: "dynamism", label: "Dinamismo", hint: "A tela muda o bastante; variedade de imagens/cenas; nada parado tempo demais." },
  { id: "voice", label: "Voz", hint: "Texto natural para ser falado; velocidade e pausas boas (o Claude lê o texto e os tempos, não ouve)." },
  { id: "thumbnail", label: "Thumbnail", hint: "Legível pequena, contraste, curiosidade, combina com o título." },
  { id: "title", label: "Título", hint: "Desperta curiosidade sem enganar, palavra-chave no começo, tamanho bom." },
] as const;
export type QualityCriterion = (typeof QUALITY_CRITERIA)[number]["id"];

export const QualityGateSchema = z.object({
  enabled: z.boolean(), // avaliar cada vídeo pronto
  minScore: z.number().min(0).max(10), // nota de corte (cada critério)
  maxRetries: z.number().int().min(0).max(2), // quantas vezes refaz as partes fracas
});
export type QualityGate = z.infer<typeof QualityGateSchema>;
export const defaultQualityGate = (): QualityGate => ({ enabled: true, minScore: 7, maxRetries: 2 });

// ───────────────────────── títulos (Fase 30) ─────────────────────────
// Ângulos de título que o Claude usa (cada título sai marcado com 1). O Painel mede o CTR de cada vídeo e o
// molde aprende quais ângulos funcionam no canal.
export const TITLE_ANGLES = [
  { id: "curiosidade", label: "Curiosidade", hint: "Abre uma lacuna que só o vídeo fecha." },
  { id: "numero", label: "Número", hint: "Um número concreto (anos, horas, quantidade)." },
  { id: "conflito", label: "Conflito", hint: "Alguém contra algo; tensão explícita." },
  { id: "promessa", label: "Promessa", hint: "O que a pessoa vai ver/saber ao final." },
  { id: "pergunta", label: "Pergunta", hint: "Uma pergunta que a pessoa quer responder." },
  { id: "contraste", label: "Contraste", hint: "Duas coisas opostas lado a lado (antes/depois, todos × um)." },
  { id: "palavra-forte", label: "Palavra forte", hint: "Começa com uma palavra de impacto (proibido, nunca, última…)." },
  { id: "primeira-pessoa", label: "1ª pessoa", hint: "Relato de quem viveu (eu vi, eu fui, nunca contei)." },
] as const;
export type TitleAngle = (typeof TITLE_ANGLES)[number]["id"];

export const TitleStyleSchema = z.object({
  maxLength: z.number().int().min(30).max(100), // tamanho máximo do título (caracteres)
  caps: z.enum(["nenhuma", "uma-palavra", "livre"]), // palavras em MAIÚSCULAS: nenhuma, no máximo uma, livre
  emojis: z.enum(["nao", "um"]), // emoji no título: não, ou no máximo um
});
export type TitleStyle = z.infer<typeof TitleStyleSchema>;
export const defaultTitleStyle = (): TitleStyle => ({ maxLength: 70, caps: "uma-palavra", emojis: "nao" });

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
  // Fase 28: antes de criar, o Claude olha as thumbnails dos outliers do nicho e segue o padrão de sucesso (sem copiar)
  references: z.boolean().default(true),
});
export type ThumbnailStyle = z.infer<typeof ThumbnailStyleSchema>;

/** Divulgação do produto (Fase 13): chamada animada na tela, comentário fixado com o link e utm por canal. */
export const ProductPromoSchema = z.object({
  onScreen: z.boolean().default(true), // cartão animado na tela na cena da chamada do produto
  onScreenText: z.string().trim().max(60).default(""), // linha de baixo do cartão ("" = "Link na descrição" no idioma)
  pinComment: z.boolean().default(true), // ao postar, comenta com o link e fixa
  commentText: z.string().trim().max(800).default(""), // "" = a chamada do produto + link
  utm: z.boolean().default(true), // link com utm diferente por canal (descrição, comentário, "Sobre")
  infoproductId: z.number().int().positive().nullable().default(null), // produto da aba Produtos ligado a este molde
});
export type ProductPromo = z.infer<typeof ProductPromoSchema>;
export const defaultProductPromo = (): ProductPromo => ({ onScreen: true, onScreenText: "", pinComment: true, commentText: "", utm: true, infoproductId: null });

/**
 * Versão do Claude que faz os vídeos do molde (roteiro, imagens, thumbnail, títulos, nota).
 * Nome completo do modelo (fixa a versão); o `claude -p --model` aceita direto. Só vale com a IA "claude" (no Codex, vale o modelo da Config).
 */
export const CLAUDE_MODELS = [
  { id: "claude-opus-5-6", label: "Opus 5.6", hint: "O melhor para roteiro e decisões. Gasta mais do limite do Pro." },
  { id: "claude-fable-5-2", label: "Fable 5.2", hint: "Muito bom em narrativa e histórias. Gasto alto do limite." },
  { id: "claude-sonnet-5-6", label: "Sonnet 5.6", hint: "Equilíbrio: bom e rende mais vídeos por dia no Pro." },
  { id: "claude-haiku-5-5", label: "Haiku 5.5", hint: "Rápido e econômico; roteiros mais simples." },
] as const;
export type ClaudeModelId = (typeof CLAUDE_MODELS)[number]["id"];
export const DEFAULT_TEMPLATE_MODEL: ClaudeModelId = "claude-opus-5-6";
export const isClaudeModel = (v: unknown): v is ClaudeModelId => CLAUDE_MODELS.some((m) => m.id === v);
export const claudeModelLabel = (id: string | null | undefined) => CLAUDE_MODELS.find((m) => m.id === id)?.label ?? id ?? "";

export const TemplateInputSchema = z.object({
  channelId: z.number().int().positive().nullable(),
  name: z.string().trim().min(2, "Dê um nome ao molde.").max(100),
  niche: text(200),
  language: z.string().trim().regex(/^[a-z]{2}-[A-Z]{2}$/, "Idioma no formato pt-BR, en-US…"),
  goal: text(1000),
  audience: text(1000),
  /** formato padrão dos vídeos deste molde: longo (16:9) ou Short (vertical, duração em shortSeconds) */
  format: z.enum(["long", "short"]).default("long"),
  shortSeconds: z.number().int().min(15, "Shorts: mínimo 15 s.").max(180, "Shorts: máximo 3 min.").default(40),
  targetMinutes: z.number().int().min(8, "Vídeos longos: mínimo 8 min.").max(60, "Máximo 60 min."),
  voiceId: z.string().trim().min(3, "Escolha uma voz.").max(100),
  voiceRate: rate,
  visualStyle: z.enum(VISUAL_STYLES.map((s) => s.id) as [VisualStyleId, ...VisualStyleId[]]),
  /** estilo aprendido usado quando visualStyle = "aprendido" (Fase 12) */
  learnedStyleId: z.number().int().positive().nullable().default(null),
  scriptRules: ScriptRulesSchema,
  thumbnailStyle: ThumbnailStyleSchema,
  editStyle: EditStyleSchema.default(defaultEditStyle),
  productName: text(200),
  productUrl: z.union([z.literal(""), z.url("Link do produto inválido (comece com https://).").max(500)]),
  productPitch: text(1000),
  productMoment: text(200),
  productPromo: ProductPromoSchema.default(defaultProductPromo),
  syntheticContent: z.boolean(),
  burnSubtitles: z.boolean(),
  captionStyle: CaptionStyleSchema.default(defaultCaptionStyle),
  uploadSrt: z.boolean().default(false), // enviar o .srt ao YouTube (legenda que o espectador liga/desliga)
  qualityGate: QualityGateSchema.default(defaultQualityGate),
  titleStyle: TitleStyleSchema.default(defaultTitleStyle), // Fase 30: tamanho, maiúsculas e emojis dos títulos
  aiModel: z.enum(CLAUDE_MODELS.map((m) => m.id) as [ClaudeModelId, ...ClaudeModelId[]]).default(DEFAULT_TEMPLATE_MODEL),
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
    format: "long",
    shortSeconds: 40,
    targetMinutes: 10,
    voiceId: "pt-BR-AntonioNeural",
    voiceRate: "+0%",
    visualStyle: "documentario",
    learnedStyleId: null,
    scriptRules: {
      hook: "",
      structure: "",
      subscribeCta: "",
      subscribeCtaMoment: "após o 1º capítulo",
    },
    thumbnailStyle: { preset: "impacto", notes: "", references: true },
    editStyle: defaultEditStyle(),
    productName: "",
    productUrl: "",
    productPitch: "",
    productMoment: "no final do vídeo",
    productPromo: defaultProductPromo(),
    syntheticContent: false,
    burnSubtitles: false,
    captionStyle: defaultCaptionStyle(),
    uploadSrt: false,
    qualityGate: defaultQualityGate(),
    titleStyle: defaultTitleStyle(),
    aiModel: DEFAULT_TEMPLATE_MODEL,
    notes: "",
    referenceLinks: [],
    mode: "manual",
  };
}

export type ChannelOption = { id: number; name: string; ytChannelName: string | null; templateId: number | null };
