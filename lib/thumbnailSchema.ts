// Opções de thumbnail: tipos e validação. Sem Node: pode ser importado pela interface (client).
import { z } from "zod";
import { THUMB_PRESETS } from "../remotion/types";

export const ACCENTS = ["#ffd400", "#ff3b30", "#00e5ff", "#7cfc00", "#ff8a00", "#ff2d95", "#ffffff"] as const;
export const MAX_THUMB_BYTES = 2 * 1024 * 1024; // limite do YouTube

const short = (max: number) => z.string().trim().max(max);

/** Campos que o dono (ou o Claude) define em cada opção. */
export const ThumbOptionInputSchema = z.object({
  preset: z.enum(THUMB_PRESETS),
  text: z.string().trim().min(1).max(60),
  highlight: short(40),
  subText: short(30),
  bigNumber: short(12),
  leftLabel: short(24),
  rightLabel: short(24),
  accent: z.string().trim().regex(/^#[0-9a-fA-F]{6}$/),
  imageScene: z.string().trim().max(10).nullable(), // id da cena cuja imagem vai no fundo
  image2Scene: z.string().trim().max(10).nullable(), // segunda imagem (comparação)
});
export type ThumbOptionInput = z.infer<typeof ThumbOptionInputSchema>;

export type ThumbOption = ThumbOptionInput & {
  file: string; // relativo à pasta do job, ex.: thumbnails/thumb-1.jpg
  custom?: boolean; // imagem enviada pelo dono (não renderizada)
  renderedAt?: string;
};
export type ThumbnailsFile = { options: ThumbOption[] };
