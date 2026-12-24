// Estilo "mundo3d": animação 3D de brinquedo (massinha) para HISTÓRIAS, pensada para Shorts. Usa as mesmas cenas "stick" do
// palitinho (cenário, ação, humor, desenhos) com personagens de cabeça de objeto. As peças ficam em remotion/toy/.
import React from "react";
import { AbsoluteFill } from "remotion";
import { Captions } from "../common";
import { BANG } from "../stick/core";
import { Scene } from "../toy/world";
import type { StyleDef } from "./index";

const CaptionBox: React.FC<{ text: string }> = ({ text }) => (
  <AbsoluteFill style={{ justifyContent: "flex-end", alignItems: "center", paddingBottom: 56 }}>
    <div style={{ fontFamily: BANG, fontSize: 58, letterSpacing: 1.5, color: "white", WebkitTextStroke: "10px #1b1a22", paintOrder: "stroke fill", maxWidth: 1500, textAlign: "center", lineHeight: 1.15 }}>{text}</div>
  </AbsoluteFill>
);

export const mundo3d: StyleDef = {
  particles: "nenhuma",
  ownCamera: true, // câmera e partículas ficam no próprio mundo (toy/world.tsx)
  background: "#26304f",
  nativeVertical: true,
  shortCaptionY: 0.17,
  shortFont: BANG,
  accent: "#ffd23f",
  Scene,
  Captions: ({ captions }) => <Captions captions={captions} render={(t) => <CaptionBox text={t} />} />,
};
