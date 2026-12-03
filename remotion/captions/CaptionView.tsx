// Desenha UMA legenda num instante t, conforme o estilo. Componente puro (sem hooks do Remotion): o vídeo usa pelo
// StyledCaptions (frame atual) e a tela dos Moldes usa direto, animando com requestAnimationFrame (prévia ao vivo).
import React from "react";
import type { Caption } from "../types";
import { captionWords, fontOf, keywordIndexes, positionY, rgba, type CaptionStyle } from "./style";

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
/** Interpolação linear por partes (como o interpolate do Remotion, com clamp). */
function lerp(x: number, xs: number[], ys: number[]): number {
  if (x <= xs[0]) return ys[0];
  for (let i = 1; i < xs.length; i++) {
    if (x <= xs[i]) return ys[i - 1] + ((x - xs[i - 1]) / (xs[i] - xs[i - 1])) * (ys[i] - ys[i - 1]);
  }
  return ys[ys.length - 1];
}

export const CaptionView: React.FC<{ caption: Caption | null; t: number; width: number; height: number; style: CaptionStyle }> = ({ caption, t, width, height, style: st }) => {
  if (!caption) return null;
  const vertical = height > width;
  const k = vertical ? (width / 1080) * 1.25 : height / 1080;
  const font = fontOf(st.font);
  const words = captionWords(caption);
  const since = t - caption.start;

  // animação do bloco
  let opacity = 1;
  let scale = 1;
  let dy = 0;
  if (st.animation === "fade") opacity = clamp01(since / 0.2);
  else if (st.animation === "pop") {
    scale = lerp(since, [0, 0.15, 0.3], [0.8, 1.07, 1]);
    opacity = clamp01(since / 0.08);
  } else if (st.animation === "subir") {
    dy = lerp(since, [0, 0.25], [34, 0]) * k;
    opacity = clamp01(since / 0.2);
  }

  // palavra da vez = a última que já começou
  let cur = -1;
  for (let i = 0; i < words.length; i++) if (words[i].s <= t) cur = i;
  const keys = st.highlight === "chave" ? keywordIndexes(words.map((w) => w.t)) : null;

  const fontSize = st.size * k;
  const stroke = st.outlineWidth > 0 ? `${st.outlineWidth * 2 * k}px ${st.outlineColor}` : undefined;
  const shadows: string[] = [];
  if (st.shadow) shadows.push(`0 ${4 * k}px ${14 * k}px rgba(0,0,0,0.65)`);
  if (st.glow) shadows.push(`0 0 ${10 * k}px ${st.highlightColor}`, `0 0 ${26 * k}px ${st.highlightColor}`);

  const y = vertical && st.position === "baixo" ? 0.74 : positionY(st.position);
  const band = st.background === "faixa";
  const box = st.background === "caixa";
  const bg = rgba(st.backgroundColor, st.backgroundOpacity);

  const renderWord = (i: number) => {
    const w = words[i];
    const text = st.uppercase ? w.t.toLocaleUpperCase() : w.t;
    const spoken = w.s <= t;
    const isCur = i === cur;
    const s: React.CSSProperties = { display: "inline-block", whiteSpace: "pre" };
    let color = st.textColor;
    if (st.highlight === "karaoke" && spoken) color = st.highlightColor;
    if (st.highlight === "palavra" && isCur) {
      color = st.highlightColor;
      s.transform = `scale(${lerp(t - w.s, [0, 0.08, 0.2], [1, 1.14, 1.08])})`;
    }
    if (st.highlight === "caixa" && isCur) {
      s.background = st.highlightColor;
      s.borderRadius = 12 * k;
      s.padding = `0 ${10 * k}px`;
      s.margin = `0 ${-10 * k}px`;
      s.transform = `scale(${lerp(t - w.s, [0, 0.08], [0.92, 1.04])})`;
    }
    if (keys?.has(i)) {
      color = st.highlightColor;
      s.fontSize = "1.18em";
    }
    let content: React.ReactNode = text;
    if (st.animation === "palavra") s.opacity = clamp01((t - w.s) / 0.08);
    if (st.animation === "maquina") {
      const n = text.length;
      const shown = t >= w.e ? n : t < w.s ? 0 : Math.ceil(((t - w.s) / Math.max(0.05, w.e - w.s)) * n);
      content =
        shown >= n ? (
          text
        ) : (
          <>
            {text.slice(0, shown)}
            <span style={{ opacity: 0 }}>{text.slice(shown)}</span>
          </>
        );
    }
    s.color = color;
    return (
      <React.Fragment key={i}>
        <span style={s}>{content}</span>
        {i < words.length - 1 ? " " : ""}
      </React.Fragment>
    );
  };

  const text = (
    <div
      style={{
        display: "inline-block",
        maxWidth: band ? width * 0.86 : width * (vertical ? 0.86 : 0.72),
        textAlign: "center",
        fontFamily: font.css,
        fontWeight: font.weight,
        fontStyle: st.italic ? "italic" : "normal",
        fontSize,
        lineHeight: 1.18,
        letterSpacing: st.uppercase ? 0.5 * k : 0,
        color: st.textColor,
        WebkitTextStroke: stroke,
        paintOrder: "stroke fill",
        textShadow: shadows.length ? shadows.join(", ") : undefined,
        background: box ? bg : undefined,
        padding: box ? `${10 * k}px ${22 * k}px` : undefined,
        borderRadius: box ? 16 * k : undefined,
        boxShadow: box && st.shadow ? `0 ${6 * k}px ${20 * k}px rgba(0,0,0,0.35)` : undefined,
      }}
    >
      {words.map((_, i) => renderWord(i))}
    </div>
  );

  return (
    <div style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: y * height,
          display: "flex",
          justifyContent: "center",
          opacity,
          transform: `translateY(calc(-50% + ${dy}px)) scale(${scale})`,
          background: band ? bg : undefined,
          padding: band ? `${14 * k}px 0` : undefined,
        }}
      >
        {text}
      </div>
    </div>
  );
};
