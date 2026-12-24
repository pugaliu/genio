// Identidade de um canal de documentário: cor de fundo, UMA cor de destaque, letra e uma linha-assinatura que aparece em toda
// cena. Quem vê um quadro solto reconhece o canal. Cada molde tem a sua (lib/docLook.ts escolhe); o vídeo guarda uma cópia.
// Ideia estudada em docs/PESQUISA-DOCUMENTARIO.md. Arquivo sem imports de Node nem de React (o app também lê).
export const DOC_PALETTES = [
  { id: "campanha", label: "Campanha", base: "#14170f", accent: "#e5c54b", hint: "guerra, história militar" },
  { id: "pergaminho", label: "Pergaminho", base: "#1d140c", accent: "#f0a94e", hint: "história antiga, religião" },
  { id: "dossie", label: "Dossiê", base: "#111317", accent: "#ff4b3e", hint: "crime, investigação" },
  { id: "abismo", label: "Abismo", base: "#061c26", accent: "#58e1c9", hint: "mar, natureza, geografia" },
  { id: "cosmos", label: "Cosmos", base: "#0e0c26", accent: "#b9a2ff", hint: "espaço, ciência" },
  { id: "floresta", label: "Floresta", base: "#0b1a12", accent: "#a5e35f", hint: "animais, meio ambiente" },
  { id: "gelo", label: "Gelo", base: "#0c1a27", accent: "#8fd6ff", hint: "tecnologia, aviação, engenharia" },
  { id: "brasa", label: "Brasa", base: "#1b0f0b", accent: "#ff7a45", hint: "desastres, vulcões, fogo" },
  { id: "atelie", label: "Ateliê", base: "#1b1120", accent: "#ff9ec0", hint: "arte, pessoas, cultura" },
  { id: "sinal", label: "Sinal", base: "#10151c", accent: "#ffe14a", hint: "curiosidades, economia" },
] as const;
export type DocPaletteId = (typeof DOC_PALETTES)[number]["id"];

export const DOC_FONTS = [
  { id: "placa", label: "Placa de estrada", css: '"Barlow Condensed", "Arial Narrow", sans-serif', weight: 800, k: 1.12 },
  { id: "cartaz", label: "Cartaz", css: '"Anton", Impact, sans-serif', weight: 400, k: 1 },
  { id: "arquivo", label: "Arquivo", css: '"Oswald", "Arial Narrow", sans-serif', weight: 700, k: 0.96 },
  { id: "tecnica", label: "Técnica", css: '"Rajdhani", "Segoe UI", sans-serif', weight: 700, k: 1.08 },
  { id: "pesada", label: "Pesada", css: '"Archivo Black", "Segoe UI Black", sans-serif', weight: 400, k: 0.78 },
  { id: "jornal", label: "Jornal", css: '"Playfair Display", Georgia, serif', weight: 800, k: 0.9 },
] as const;
export type DocFontId = (typeof DOC_FONTS)[number]["id"];

export const DOC_LINES = [
  { id: "rota", label: "Rota pontilhada" },
  { id: "regua", label: "Régua" },
  { id: "relevo", label: "Curva de relevo" },
  { id: "fita", label: "Fita de aviso" },
  { id: "pulso", label: "Pulso" },
  { id: "morse", label: "Código Morse" },
] as const;
export type DocLineId = (typeof DOC_LINES)[number]["id"];

export type DocLook = { palette: DocPaletteId; font: DocFontId; line: DocLineId };
export const DOC_PALETTE_IDS = DOC_PALETTES.map((p) => p.id) as [DocPaletteId, ...DocPaletteId[]];
export const DOC_FONT_IDS = DOC_FONTS.map((p) => p.id) as [DocFontId, ...DocFontId[]];
export const DOC_LINE_IDS = DOC_LINES.map((p) => p.id) as [DocLineId, ...DocLineId[]];

const mix = (a: string, b: string, k: number) =>
  "#" + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, "0")).join("");
export const rgba = (hex: string, a: number) => `rgba(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(",")},${a})`;

/** Tudo que os desenhos precisam, a partir da identidade. */
export function docTheme(look: DocLook) {
  const p = DOC_PALETTES.find((x) => x.id === look.palette) ?? DOC_PALETTES[0];
  const f = DOC_FONTS.find((x) => x.id === look.font) ?? DOC_FONTS[0];
  return {
    base: p.base,
    accent: p.accent,
    deep: mix(p.base, "#000000", 0.45),
    lift: mix(p.base, "#ffffff", 0.1),
    land: mix(mix(p.base, "#ffffff", 0.26), p.accent, 0.1),
    edge: mix(p.base, "#ffffff", 0.42),
    soft: mix(p.base, "#ffffff", 0.72),
    hot: mix(p.accent, p.base, 0.28),
    font: f.css,
    weight: f.weight,
    k: f.k, // compensa a largura de cada letra
    line: look.line,
  };
}
export type DocTheme = ReturnType<typeof docTheme>;
