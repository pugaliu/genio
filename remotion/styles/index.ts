// Registro dos estilos visuais. Para criar um estilo novo: copie um arquivo desta pasta,
// mude o visual e adicione aqui (e em VISUAL_STYLES, em lib/templateSchema.ts).
import type React from "react";
import type { Caption, RenderScene, StyleId, VideoProps } from "../types";
import type { ParticleKind } from "../motion";
import { aprendido } from "./aprendido";
import { aurora } from "./aurora";
import { cartoon30 } from "./cartoon30";
import { colagem } from "./colagem";
import { documentario } from "./documentario";
import { keynote } from "./keynote";
import { mundo3d } from "./mundo3d";
import { noir } from "./noir";
import { palitinho } from "./palitinho";
import { pixel } from "./pixel";
import { popup } from "./popup";
import { quadro } from "./quadro";
import { sticker } from "./sticker";
import { terminal } from "./terminal";

export type StyleDef = {
  background: string;
  /** Desenha uma cena (recebe frames locais: 0 = início da cena). */
  Scene: React.FC<{ scene: RenderScene; video: VideoProps }>;
  /** Legendas queimadas (opcional no molde). `video` = as props (o estilo aprendido lê a receita dali). */
  Captions: React.FC<{ captions: Caption[]; video?: VideoProps }>;
  /** Deslocamento lateral na transição (0 = só fade). */
  slide?: number;
  /** Desenha direto na tela vertical (Shorts). Se não, a cena 16:9 é encaixada no meio com fundo desfocado. */
  nativeVertical?: boolean;
  /** Fonte e cor de destaque das legendas grandes dos Shorts. */
  shortFont?: string;
  accent?: string;
  /** Altura (0–1) das legendas grandes nos Shorts (padrão 0,66). */
  shortCaptionY?: number;
  /** Movimento (Fase 24): partículas do estilo e cor; ownCamera = o estilo já mexe a própria câmera. */
  particles?: ParticleKind;
  particleColor?: string;
  ownCamera?: boolean;
};

export const STYLES: Record<StyleId, StyleDef> = { documentario, keynote, terminal, colagem, pixel, popup, palitinho, sticker, quadro, cartoon30, aurora, mundo3d, noir, aprendido };
