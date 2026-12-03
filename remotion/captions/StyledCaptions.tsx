// Legendas com o estilo do molde (Fase 29), no vídeo: lê o frame atual e desenha a legenda daquele instante.
import React, { useMemo } from "react";
import { AbsoluteFill, Img } from "remotion";
import { useCurrentFrame, useVideoConfig } from "../clock";
import type { Caption } from "../types";
import { CaptionView } from "./CaptionView";
import { captionAtTime, regroupCaptions, sampleCaptions, type CaptionStyle } from "./style";

export const StyledCaptions: React.FC<{ captions: Caption[]; style: CaptionStyle }> = ({ captions, style }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const t = frame / fps;
  return <CaptionView caption={captionAtTime(captions, t)} t={t} width={width} height={height} style={style} />;
};

/** Composição de teste/prévia: uma imagem (ou degradê) de fundo + as legendas de exemplo no estilo pedido. */
export type CaptionPreviewProps = { style: CaptionStyle; imageUrl: string | null; vertical?: boolean };

export const CaptionPreview: React.FC<CaptionPreviewProps> = ({ style, imageUrl }) => {
  // mesmas palavras por vez do vídeo de verdade (o worker reagrupa em buildProps)
  const captions = useMemo(() => regroupCaptions(sampleCaptions(), style.wordsPerLine), [style.wordsPerLine]);
  return (
    <AbsoluteFill style={{ background: "radial-gradient(circle at 30% 30%, #4b5563, #111827 70%)" }}>
      {imageUrl ? <Img src={imageUrl} style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : null}
      <StyledCaptions captions={captions} style={style} />
    </AbsoluteFill>
  );
};
