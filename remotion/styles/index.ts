// Registro dos estilos visuais. Para criar um estilo novo: copie um arquivo desta pasta,
// mude o visual e adicione aqui (e em VISUAL_STYLES, em lib/templateSchema.ts).
import type React from "react";
import type { Caption, RenderScene, StyleId, VideoProps } from "../types";
import { documentario } from "./documentario";
import { keynote } from "./keynote";
import { terminal } from "./terminal";

export type StyleDef = {
  background: string;
  /** Desenha uma cena (recebe frames locais: 0 = início da cena). */
  Scene: React.FC<{ scene: RenderScene; video: VideoProps }>;
  /** Legendas queimadas (opcional no molde). */
  Captions: React.FC<{ captions: Caption[] }>;
  /** Deslocamento lateral na transição (0 = só fade). */
  slide?: number;
};

export const STYLES: Record<StyleId, StyleDef> = { documentario, keynote, terminal };
