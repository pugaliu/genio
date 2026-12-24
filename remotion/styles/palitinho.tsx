// Estilo "palitinho": animação 2D de boneco de palito desenhada em código (SVG), para HISTÓRIAS.
// Cada cena do tipo "stick" descreve: cenário, ação do boneco, horário, zumbis, objetos, clima e uma fala curta.
// O mundo tem 1920x1080; nos Shorts (vertical) ele é ampliado e cortado nas laterais, mantendo o boneco no centro.
// As peças (ações, boneco, objetos, cenários, personagens, efeitos e as peças novas criadas pelo Claude) ficam na
// biblioteca em remotion/stick/ — um arquivo por tipo de peça.
import React from "react";
import { AbsoluteFill } from "remotion";
import { Captions } from "../common";
import { HAND, INK } from "../stick/core";
import { BANG } from "../stick/core";
import { CineScene } from "../stick/cine/scene";
import { Scene } from "../stick/world";
import type { StyleDef } from "./index";

const CaptionBox: React.FC<{ text: string }> = ({ text }) => (
  <AbsoluteFill style={{ justifyContent: "flex-end", alignItems: "center", paddingBottom: 44 }}>
    <div style={{ fontFamily: HAND, fontSize: 52, color: INK, background: "rgba(255,255,255,0.94)", border: `5px solid ${INK}`, padding: "6px 30px", borderRadius: 22, maxWidth: 1600, textAlign: "center", lineHeight: 1.2 }}>
      {text}
    </div>
  </AbsoluteFill>
);

export const palitinho: StyleDef = {
  particles: "nenhuma",
  ownCamera: true, // a câmera e as partículas do palitinho ficam no próprio mundo (stick/world.tsx)
  background: "#9fd3ff",
  nativeVertical: true,
  shortCaptionY: 0.17,
  shortFont: BANG,
  accent: "#ffd23f",
  Scene: (p) => (p.video.cine ? <CineScene {...p} /> : <Scene {...p} />),
  Captions: ({ captions }) => <Captions captions={captions} render={(t) => <CaptionBox text={t} />} />,
};
