// Tipos compartilhados entre o worker (Node) e o Remotion (navegador). Sem imports de Node aqui.

export const VISUAL_TYPES = ["stock_image", "text_card", "quote", "list", "stat", "map"] as const;
export type VisualType = (typeof VISUAL_TYPES)[number];

/** O que a cena mostra (vem do roteiro). Campos de texto já no idioma do vídeo. */
export type SceneVisual = {
  type: VisualType;
  searchTerms: string[]; // termos (em inglês) para buscar imagem
  heading?: string; // título curto (text_card, list, stat, map)
  items?: string[]; // list
  quoteText?: string; // quote
  quoteAuthor?: string; // quote
  statValue?: string; // stat: "97%", "1.200 km"
  statLabel?: string; // stat: o que o número significa
  place?: string; // map: nome do lugar
};

/** Uma cena do scenes.json */
export type Scene = {
  id: string; // "s001"
  chapterIndex: number;
  chapterTitle: string;
  narration: string;
  visual: SceneVisual;
};

export type ScenesFile = {
  title: string;
  language: string;
  chapters: { title: string }[];
  scenes: Scene[];
};

export type Caption = { start: number; end: number; text: string }; // segundos, absolutos

export type StyleId = "documentario" | "keynote" | "terminal";

/** Cena pronta para render (tempos em frames, imagem já baixada). */
export type RenderScene = {
  index: number;
  id: string;
  chapterIndex: number;
  chapterTitle: string;
  isChapterStart: boolean;
  startFrame: number;
  durationInFrames: number;
  speechFrames: number; // quanto da cena é fala (o resto é respiro)
  narration: string;
  visual: SceneVisual;
  imageUrl: string | null;
  blurUrl: string | null;
};

export type VideoProps = {
  style: StyleId;
  fps: number;
  width: number;
  height: number;
  totalFrames: number;
  title: string;
  burnSubtitles: boolean;
  scenes: RenderScene[];
  captions: Caption[];
};

/** Frames de sobreposição entre cenas (transição). */
export const FADE_FRAMES = 12;
