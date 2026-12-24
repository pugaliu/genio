// Direção de cinema das animações 2D (Stickerman Noir, Mundo Torto, Espantalho): paletas, roupas e tipos. Só dados: o app também lê.
// Pesquisa e medidas em docs/PESQUISA-NOIR.md. O vídeo guarda a sua em cine-look.json (lib/cineLook.ts); sem o arquivo, desenho antigo.
import type { Time } from "../core";

export const CINE_IDS = ["noir", "torto", "lampiao"] as const;
export type CineId = (typeof CINE_IDS)[number];

export type CinePalette = {
  id: CineId;
  label: string;
  /** fundo escuro (borda) e o centro iluminado dele */
  base: string;
  mid: string;
  ink: string; // cabeça e mãos
  paper: string; // olhos, papel e texto
  light: string; // luz do ambiente (lâmpada, lampião)
  rim: string; // contorno de luz na cabeça e nas costas
  accent: string; // cor única de destaque (objeto da palavra, números)
  bokeh: readonly string[];
  /** correção de cor do cenário: saturação, tinta (r, g, b), força da sombra de dia e de noite [expoente, ganho] */
  sat: number;
  tint: readonly [number, number, number];
  day: readonly [number, number];
  night: readonly [number, number];
  /** escuro nas bordas, 0 a 1 */
  vignette: number;
  /** o contador (DIA X) fica o tempo todo na tela, ou some depois de 3 s */
  hudStays: boolean;
};

export const CINE: Record<CineId, CinePalette> = {
  noir: {
    id: "noir", label: "Noir", base: "#0d0b14", mid: "#2f2a3a", ink: "#121019", paper: "#f3e9d2", light: "#f0b45a", rim: "#c9862f", accent: "#ff2f3f",
    bokeh: ["#c98a3a", "#8d3f45", "#46587e", "#6a5a80", "#b9a27a"], sat: 0.62, tint: [0.98, 0.88, 1.06], day: [1.75, 0.66], night: [1.12, 0.98], vignette: 0.82, hudStays: false,
  },
  torto: {
    id: "torto", label: "Mundo torto", base: "#1c1236", mid: "#56398a", ink: "#17122a", paper: "#fff4d8", light: "#ffcf5c", rim: "#43d9c4", accent: "#ffb52e",
    bokeh: ["#43d9c4", "#ff7a59", "#ffcf5c", "#9a6bff", "#ff5d9e"], sat: 1.05, tint: [1.0, 0.9, 1.08], day: [1.22, 0.9], night: [1.0, 1.05], vignette: 0.5, hudStays: true,
  },
  lampiao: {
    id: "lampiao", label: "Lampião", base: "#120c0a", mid: "#4a2f1c", ink: "#16100f", paper: "#f6e3bd", light: "#ffa53d", rim: "#ff9a35", accent: "#ffb347",
    bokeh: ["#ff9a35", "#a9522a", "#d8b06a", "#5b6a4a", "#7a3b2e"], sat: 0.74, tint: [1.12, 0.92, 0.76], day: [1.6, 0.74], night: [1.08, 1.02], vignette: 0.8, hudStays: false,
  },
};
/** Qual direção um molde usa quando está em "automática" (null = desenho clássico). */
export const autoCine = (style: string, preset: string): CineId | null =>
  style === "noir" ? "noir" : style === "palitinho" ? (({ "historia-animada": "torto", "espantalho-narrador": "lampiao" } as Record<string, CineId>)[preset] ?? null) : null;

export const isNightish = (t: Time) => t === "noite" || t === "amanhecer";

// ───────────────────────── roupas ─────────────────────────
export const OUTFITS = ["camisa", "terno", "jaleco", "uniforme", "avental", "vestido", "moletom", "casaco", "xadrez"] as const;
export type Outfit = (typeof OUTFITS)[number];
export const WEAR_COLORS = ["azul", "vermelho", "amarelo", "verde", "laranja", "roxo", "cinza", "marrom", "branco", "preto", "rosa", "turquesa"] as const;
export type WearColor = (typeof WEAR_COLORS)[number];
export type Wear = { outfit: Outfit; color: WearColor };

export const WEAR_HEX: Record<WearColor, string> = {
  azul: "#3b5f9e", vermelho: "#b8403c", amarelo: "#d8a530", verde: "#4b7d5a", laranja: "#c8702f", roxo: "#70529a",
  cinza: "#7f828e", marrom: "#80573a", branco: "#e8e1d0", preto: "#33303d", rosa: "#c56c8c", turquesa: "#3f9095",
};
/** Cor da roupa na paleta: no noir o vermelho é só do objeto que importa, então roupa vermelha vira vinho. */
export const wearHex = (c: WearColor, p: CinePalette) => (p.id === "noir" && c === "vermelho" ? "#6f3444" : WEAR_HEX[c]);

type Looks = "homem" | "mulher" | "bone" | "chapeu" | "menina" | "idoso";
const DEFAULTS: Record<Looks, Wear> = {
  homem: { outfit: "camisa", color: "azul" },
  mulher: { outfit: "casaco", color: "turquesa" },
  bone: { outfit: "moletom", color: "verde" },
  chapeu: { outfit: "casaco", color: "marrom" },
  menina: { outfit: "vestido", color: "amarelo" },
  idoso: { outfit: "xadrez", color: "marrom" },
};
const FARM: Partial<Record<Looks, Wear>> = { homem: { outfit: "xadrez", color: "azul" }, chapeu: { outfit: "xadrez", color: "vermelho" }, mulher: { outfit: "vestido", color: "verde" } };
export const defaultWear = (look: string, p: CinePalette): Wear => (p.id === "lampiao" ? FARM[look as Looks] : undefined) ?? DEFAULTS[look as Looks] ?? DEFAULTS.homem;

// ───────────────────────── o que o roteiro pode pedir ─────────────────────────
/** Plano de detalhe: um objeto ou papel na tela inteira. */
export const INSERT_KINDS = ["objeto", "relogio", "celular", "caderno", "cartao", "placa", "tela", "rota", "calendario"] as const;
export type InsertKind = (typeof INSERT_KINDS)[number];
export type Insert = { kind: InsertKind; title?: string; lines?: string[]; word?: string; /** s: posto pelo render, na palavra dita */ at?: number };

/** Mistura duas cores #rrggbb (k = quanto da segunda). */
export function mix(a: string, b: string, k: number): string {
  const n = (h: string, i: number) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
  return "#" + [0, 1, 2].map((i) => Math.round(n(a, i) * (1 - k) + n(b, i) * k).toString(16).padStart(2, "0")).join("");
}
