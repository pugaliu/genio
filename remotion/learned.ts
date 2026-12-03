// Estilo APRENDIDO (Fase 12): em vez de código novo, um estilo aprendido é uma "receita" (spec) com paleta, fontes,
// fundo, moldura e filtro das fotos, cartões de texto, enfeites e texturas. O estilo "aprendido" do Remotion
// (remotion/styles/aprendido.tsx) desenha qualquer receita; o Claude cria a receita olhando prints de um vídeo.
// Sem imports de Node aqui (usado pelo Remotion, pela tela e pelo worker).

export const LEARNED_FONTS = [
  { id: "sans", label: "Segoe UI (limpa)", css: '"Segoe UI", "Helvetica Neue", Arial, sans-serif' },
  { id: "sans-black", label: "Segoe UI Black (grossa)", css: '"Segoe UI Black", "Arial Black", sans-serif' },
  { id: "impact", label: "Impact (condensada)", css: 'Impact, "Arial Black", sans-serif' },
  { id: "serif", label: "Georgia (serifada)", css: 'Georgia, "Times New Roman", serif' },
  { id: "mono", label: "Consolas (máquina)", css: '"Cascadia Mono", Consolas, "Courier New", monospace' },
  { id: "rounded", label: "Baloo (arredondada)", css: '"Baloo 2", "Segoe UI Black", sans-serif' },
  { id: "hand", label: "Caveat (escrita à mão)", css: 'Caveat, "Segoe Print", cursive' },
  { id: "marker", label: "Permanent Marker (pincel)", css: '"Permanent Marker", "Segoe Print", cursive' },
  { id: "comic", label: "Bangers (gibi)", css: 'Bangers, Impact, sans-serif' },
  { id: "typewriter", label: "Special Elite (datilografada)", css: '"Special Elite", "Courier New", monospace' },
  { id: "pixel", label: "Press Start (8-bit)", css: '"Press Start 2P", monospace' },
] as const;
export type LearnedFont = (typeof LEARNED_FONTS)[number]["id"];

export const LEARNED_BACKGROUNDS = [
  { id: "solid", label: "Cor lisa" },
  { id: "gradient", label: "Degradê" },
  { id: "paper", label: "Papel com textura" },
  { id: "grid", label: "Quadriculado" },
  { id: "dots", label: "Bolinhas (meio-tom)" },
  { id: "aurora", label: "Aurora (manchas de luz)" },
  { id: "photo-blur", label: "Foto desfocada da cena" },
] as const;
export const PHOTO_FRAMES = [
  { id: "full", label: "Tela cheia" },
  { id: "card", label: "Cartão com borda" },
  { id: "polaroid", label: "Polaroide" },
  { id: "circle", label: "Círculo" },
  { id: "torn", label: "Papel rasgado" },
  { id: "tv", label: "TV antiga" },
  { id: "split", label: "Metade da tela (texto ao lado)" },
] as const;
export const PHOTO_FILTERS = [
  { id: "none", label: "Natural" },
  { id: "bw", label: "Preto e branco" },
  { id: "sepia", label: "Sépia" },
  { id: "vivid", label: "Cores vivas" },
  { id: "faded", label: "Desbotado" },
  { id: "duotone", label: "Duas cores (paleta)" },
  { id: "pixel", label: "Pixelado" },
] as const;
export const PHOTO_MOTIONS = [
  { id: "kenburns", label: "Zoom lento" },
  { id: "float", label: "Flutuando" },
  { id: "shake", label: "Tremido (câmera na mão)" },
  { id: "none", label: "Parada" },
] as const;
export const TEXT_BOXES = [
  { id: "none", label: "Só o texto" },
  { id: "solid", label: "Caixa sólida" },
  { id: "outline", label: "Contorno" },
  { id: "glass", label: "Vidro fosco" },
  { id: "tape", label: "Fita/etiqueta" },
  { id: "highlight", label: "Marca-texto" },
  { id: "bubble", label: "Balão de fala" },
] as const;
export const TEXT_ANIMATIONS = [
  { id: "fade", label: "Aparecer" },
  { id: "pop", label: "Pop" },
  { id: "slide", label: "Deslizar" },
  { id: "type", label: "Digitando" },
  { id: "wipe", label: "Revelar" },
  { id: "bounce", label: "Quicar" },
] as const;
export const DECORATIONS = [
  { id: "none", label: "Nenhum" },
  { id: "shapes", label: "Formas geométricas" },
  { id: "stars", label: "Estrelas/brilhos" },
  { id: "lines", label: "Linhas/riscos" },
  { id: "doodles", label: "Rabiscos à mão" },
  { id: "corners", label: "Cantoneiras" },
] as const;

type Ids<T extends readonly { id: string }[]> = T[number]["id"];

export type LearnedStyleSpec = {
  palette: { background: string; surface: string; text: string; accent: string; accent2: string };
  background: Ids<typeof LEARNED_BACKGROUNDS>;
  headingFont: LearnedFont;
  bodyFont: LearnedFont;
  uppercase: boolean;
  photo: {
    frame: Ids<typeof PHOTO_FRAMES>;
    filter: Ids<typeof PHOTO_FILTERS>;
    motion: Ids<typeof PHOTO_MOTIONS>;
    radius: number; // 0–60 px
    border: number; // 0–30 px
    shadow: boolean;
    tilt: number; // 0–8 graus de inclinação aleatória
  };
  text: { box: Ids<typeof TEXT_BOXES>; animation: Ids<typeof TEXT_ANIMATIONS>; align: "center" | "left" };
  decoration: Ids<typeof DECORATIONS>;
  overlays: { grain: boolean; vignette: number; scanlines: boolean; flicker: boolean; lightLeak: boolean };
  /** Quadros por segundo da animação (30 = fluido; 8–12 = "quadro a quadro"). */
  stepFps: number;
  captions: { box: "none" | "box" | "bar"; position: "baixo" | "meio" };
  /** % de cenas com foto (guia do roteiro). */
  photoShare: number;
};

export const DEFAULT_LEARNED_SPEC: LearnedStyleSpec = {
  palette: { background: "#101418", surface: "#1d242c", text: "#f5f7fa", accent: "#ffcc33", accent2: "#4fc3f7" },
  background: "gradient",
  headingFont: "sans-black",
  bodyFont: "sans",
  uppercase: false,
  photo: { frame: "card", filter: "none", motion: "kenburns", radius: 18, border: 0, shadow: true, tilt: 0 },
  text: { box: "solid", animation: "pop", align: "center" },
  decoration: "none",
  overlays: { grain: false, vignette: 0.3, scanlines: false, flicker: false, lightLeak: false },
  stepFps: 30,
  captions: { box: "box", position: "baixo" },
  photoShare: 60,
};

export const learnedFontCss = (id: string) => (LEARNED_FONTS.find((f) => f.id === id) ?? LEARNED_FONTS[0]).css;

/** Frase para o roteiro: como usar os tipos de cena neste estilo. */
export function learnedScriptHint(spec: LearnedStyleSpec, name: string, description: string): string {
  const p = Math.max(0, Math.min(100, Math.round(spec.photoShare)));
  return `Estilo visual aprendido “${name}”: ${description || "estilo próprio do dono"}. Use stock_image em ~${p}% das cenas; text_card, list, quote e stat para dar ritmo${p < 40 ? " (este estilo é mais de texto/grafismo)" : ""}.`;
}
