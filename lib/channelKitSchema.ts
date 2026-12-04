// Kit do canal (Fase 15): banner 2560x1440, foto de perfil, marca d'água, texto do "Sobre" e 3 playlists.
// Tipos, opções e validação (zod). Sem Node: pode ser importado pela interface (client) e pelo Remotion.
import { z } from "zod";

// Tamanhos do YouTube (Ajuda do YouTube → "Gerenciar a identidade visual do canal")
export const BANNER = { w: 2560, h: 1440, maxBytes: 6 * 1024 * 1024 } as const;
/** Área segura do banner: o que aparece em TODOS os aparelhos (celular, PC, TV). Texto e logo ficam aqui dentro. */
export const BANNER_SAFE = { w: 1235, h: 338 } as const;
/** Faixa que aparece no computador (largura toda da janela grande). */
export const BANNER_DESKTOP = { w: 2560, h: 423 } as const;
export const AVATAR = { size: 800, maxBytes: 4 * 1024 * 1024 } as const;
export const WATERMARK = { size: 150, maxBytes: 1024 * 1024 } as const;
export const ABOUT_MAX = 1000; // limite da descrição do canal no Studio
export const PLAYLIST_TITLE_MAX = 150;
export const PLAYLIST_DESC_MAX = 5000;

export const BANNER_LAYOUTS = [
  { id: "foto", label: "Foto de fundo", hint: "Uma imagem dos seus vídeos escurecida, com o nome grande no meio." },
  { id: "gradiente", label: "Gradiente", hint: "Cores do canal em degradê com formas geométricas; limpo e moderno." },
  { id: "faixa", label: "Faixa", hint: "Fundo escuro com uma faixa na cor de destaque atravessando o banner." },
] as const;
export type BannerLayout = (typeof BANNER_LAYOUTS)[number]["id"];

export const AVATAR_LAYOUTS = [
  { id: "monograma", label: "Monograma", hint: "Iniciais grandes num círculo com anel na cor de destaque." },
  { id: "foto", label: "Foto + inicial", hint: "A mesma imagem do banner, com a inicial num selo." },
] as const;
export type AvatarLayout = (typeof AVATAR_LAYOUTS)[number]["id"];

export const WATERMARK_LAYOUTS = [
  { id: "botao", label: "Botão inscrever", hint: "Botão redondo escrito “Inscreva-se” (no idioma do canal)." },
  { id: "monograma", label: "Monograma", hint: "As iniciais do canal num círculo, discreto." },
] as const;
export type WatermarkLayout = (typeof WATERMARK_LAYOUTS)[number]["id"];

const hex = z.string().trim().regex(/^#[0-9a-fA-F]{6}$/, "Cor inválida (use #rrggbb).");
const text = (max: number) => z.string().trim().max(max);

export const KitColorsSchema = z.object({
  bg: hex, // fundo principal
  bg2: hex, // segunda cor do degradê
  accent: hex, // destaque (palavras, faixa, anel)
  text: hex, // texto principal
});
export type KitColors = z.infer<typeof KitColorsSchema>;

export const KitPlaylistSchema = z.object({
  title: z.string().trim().min(2, "Dê um título à playlist.").max(PLAYLIST_TITLE_MAX),
  description: text(PLAYLIST_DESC_MAX),
});
export type KitPlaylist = z.infer<typeof KitPlaylistSchema>;

export const ChannelKitSpecSchema = z.object({
  channelName: z.string().trim().min(1, "Dê o nome que vai no banner.").max(40),
  banner: z.object({
    layout: z.enum(BANNER_LAYOUTS.map((l) => l.id) as [BannerLayout, ...BannerLayout[]]),
    headline: z.string().trim().min(1).max(40), // nome do canal ou frase-marca (vai grande)
    highlight: text(40), // palavra(s) do headline na cor de destaque
    tagline: text(80), // promessa do canal (linha de baixo)
    badge: text(36), // etiqueta: "Vídeo novo toda terça" ("" = nenhuma)
    photo: z.boolean(), // usa a imagem de fundo (bg.jpg) quando existir
  }),
  avatar: z.object({
    layout: z.enum(AVATAR_LAYOUTS.map((l) => l.id) as [AvatarLayout, ...AvatarLayout[]]),
    monogram: z.string().trim().min(1).max(3),
  }),
  watermark: z.object({
    layout: z.enum(WATERMARK_LAYOUTS.map((l) => l.id) as [WatermarkLayout, ...WatermarkLayout[]]),
    text: text(14), // "INSCREVA-SE" / "SUBSCRIBE"
  }),
  colors: KitColorsSchema,
  about: z.string().trim().min(20, "Escreva o “Sobre” (pelo menos uma frase).").max(ABOUT_MAX),
  keywords: z.array(z.string().trim().min(1).max(40)).max(15),
  playlists: z.array(KitPlaylistSchema).length(3, "O kit tem 3 playlists."),
});
export type ChannelKitSpec = z.infer<typeof ChannelKitSpecSchema>;

/** Props das composições do Remotion (remotion/kit/ChannelKit.tsx). */
export type KitRenderProps = { spec: ChannelKitSpec; imageUrl: string | null };

export type KitStatus = "draft" | "approved";
export type KitItemResult = { ok: boolean; message: string };
export type KitApplyResult = {
  banner?: KitItemResult;
  avatar?: KitItemResult;
  watermark?: KitItemResult;
  about?: KitItemResult;
  playlists?: (KitItemResult & { title: string })[];
};
export type KitApplyStatus = "idle" | "running" | "success" | "partial" | "error";

/** Resposta de GET /api/templates/[id]/kit (a tela usa este formato). */
export type ChannelKitView = {
  templateId: number;
  status: KitStatus;
  spec: ChannelKitSpec;
  notes: string;
  hasPhoto: boolean;
  files: { banner: string | null; avatar: string | null; watermark: string | null }; // carimbo (para recarregar a imagem) ou null
  renderError: string | null;
  apply: { status: KitApplyStatus; message: string | null; result: KitApplyResult; at: string | null; screenshotDir: string | null };
  approvedAt: string | null;
  updatedAt: string;
};

// ───────────────────────── conserto do que o Claude devolver ─────────────────────────

const clip = (s: unknown, max: number) => (typeof s === "string" ? s.trim().replace(/\s+/g, " ").slice(0, max).trim() : "");
const clipBlock = (s: unknown, max: number) =>
  typeof s === "string"
    ? s
        .replace(/\r\n/g, "\n")
        .replace(/\n{3,}/g, "\n\n")
        .trim()
        .slice(0, max)
        .trim()
    : "";
const isHex = (s: unknown): s is string => typeof s === "string" && /^#[0-9a-fA-F]{6}$/.test(s.trim());

/** Iniciais do nome ("Mistérios da História" → "MH"). */
export function initials(name: string): string {
  const stop = new Set(["da", "de", "do", "das", "dos", "e", "the", "of", "and", "a", "o", "la", "el", "le"]);
  const words = name
    .normalize("NFC")
    .split(/[\s\-_]+/)
    .filter((w) => w && !stop.has(w.toLowerCase()));
  const letters = words.map((w) => [...w].find((c) => /\p{L}|\p{N}/u.test(c)) ?? "").join("");
  return (letters.slice(0, 2) || name.slice(0, 1) || "G").toUpperCase();
}

/** "Inscreva-se" no idioma do canal. */
export function subscribeWord(language: string): string {
  const l = language.toLowerCase();
  if (l.startsWith("pt")) return "INSCREVA-SE";
  if (l.startsWith("es")) return "SUSCRÍBETE";
  if (l.startsWith("fr")) return "ABONNE-TOI";
  if (l.startsWith("de")) return "ABONNIEREN";
  if (l.startsWith("it")) return "ISCRIVITI";
  return "SUBSCRIBE";
}

export function defaultKitSpec(name: string, language: string): ChannelKitSpec {
  return {
    channelName: name.slice(0, 40) || "Meu canal",
    banner: { layout: "foto", headline: name.slice(0, 40) || "Meu canal", highlight: "", tagline: "", badge: "", photo: true },
    avatar: { layout: "monograma", monogram: initials(name) },
    watermark: { layout: "botao", text: subscribeWord(language) },
    colors: { bg: "#101216", bg2: "#2a2f3a", accent: "#ffd400", text: "#ffffff" },
    about: "",
    keywords: [],
    playlists: [
      { title: "Comece por aqui", description: "" },
      { title: "Os mais vistos", description: "" },
      { title: "Novidades", description: "" },
    ],
  };
}

/**
 * Deixa um kit (do Claude ou salvo) válido: corta textos longos, troca cores ruins pelas padrão, completa as 3
 * playlists e o monograma. Nunca lança.
 */
export function repairKitSpec(raw: unknown, fallback: ChannelKitSpec): ChannelKitSpec {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const obj = (v: unknown) => (v && typeof v === "object" ? (v as Record<string, unknown>) : {});
  const b = obj(r.banner);
  const a = obj(r.avatar);
  const w = obj(r.watermark);
  const c = obj(r.colors);
  const pick = <T extends string>(v: unknown, list: readonly { id: T }[], def: T): T => (list.some((x) => x.id === v) ? (v as T) : def);
  const channelName = clip(r.channelName, 40) || fallback.channelName;
  const headline = clip(b.headline, 40) || channelName;
  const words = new Set(headline.toUpperCase().split(/\s+/));
  const highlight = clip(b.highlight, 40)
    .split(/\s+/)
    .filter((x) => words.has(x.toUpperCase()))
    .join(" ");
  const playlistsRaw = Array.isArray(r.playlists) ? r.playlists : [];
  const seen = new Set<string>();
  const playlists: KitPlaylist[] = [];
  for (const p of [...playlistsRaw, ...fallback.playlists]) {
    const po = obj(p);
    const title = clip(po.title, PLAYLIST_TITLE_MAX);
    if (title.length < 2 || seen.has(title.toLowerCase())) continue;
    seen.add(title.toLowerCase());
    playlists.push({ title, description: clipBlock(po.description, PLAYLIST_DESC_MAX) });
    if (playlists.length === 3) break;
  }
  const kw = (Array.isArray(r.keywords) ? r.keywords : [])
    .map((k) => clip(k, 40).replace(/[",]/g, ""))
    .filter((k, i, all) => k && all.findIndex((x) => x.toLowerCase() === k.toLowerCase()) === i)
    .slice(0, 15);
  const about = clipBlock(r.about, ABOUT_MAX);
  const monogram = clip(a.monogram, 3).toUpperCase() || initials(channelName);
  return {
    channelName,
    banner: {
      layout: pick(b.layout, BANNER_LAYOUTS, fallback.banner.layout),
      headline,
      highlight,
      tagline: clip(b.tagline, 80),
      badge: clip(b.badge, 36),
      photo: typeof b.photo === "boolean" ? b.photo : fallback.banner.photo,
    },
    avatar: { layout: pick(a.layout, AVATAR_LAYOUTS, fallback.avatar.layout), monogram },
    watermark: { layout: pick(w.layout, WATERMARK_LAYOUTS, fallback.watermark.layout), text: clip(w.text, 14).toUpperCase() || fallback.watermark.text },
    colors: {
      bg: isHex(c.bg) ? c.bg.trim() : fallback.colors.bg,
      bg2: isHex(c.bg2) ? c.bg2.trim() : fallback.colors.bg2,
      accent: isHex(c.accent) ? c.accent.trim() : fallback.colors.accent,
      text: isHex(c.text) ? c.text.trim() : fallback.colors.text,
    },
    about: about.length >= 20 ? about : fallback.about,
    keywords: kw.length ? kw : fallback.keywords,
    playlists,
  };
}

/** Contraste simples (0–21) entre duas cores, para avisar texto ilegível. */
export function contrastRatio(a: string, b: string): number {
  const lum = (h: string) => {
    const [r, g, bb] = [1, 3, 5].map((i) => {
      const v = parseInt(h.slice(i, i + 2), 16) / 255;
      return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bb;
  };
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}
