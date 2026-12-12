// Chamada do produto animada na tela (Fase 13). Aparece na cena da chamada do produto (a que o roteiro marcou ou
// a que cita o produto, no momento do molde): cartão que entra deslizando com mola, ícone de presente que balança,
// brilho que passa, seta pulando para baixo ("link na descrição") e saída suave antes da troca de cena.
// Usa o relógio de 30 qps (remotion/clock.ts), então tem a mesma velocidade em qualquer fps.
import React from "react";
import { interpolate, spring } from "remotion";
import { useCurrentFrame, useVideoConfig } from "./clock";
import type { SceneCta } from "./types";

const FONT = '"Baloo 2", "Segoe UI", system-ui, sans-serif';

/** Contraste simples: texto escuro em cores claras. */
function inkOn(hex: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return "#fff";
  const n = parseInt(m[1], 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  return 0.299 * r + 0.587 * g + 0.114 * b > 160 ? "#15121f" : "#ffffff";
}

function Gift({ color, size }: { color: string; size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="8" width="18" height="4" rx="1" />
      <path d="M12 8v13M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7" />
      <path d="M7.5 8a2.5 2.5 0 0 1 0-5C10 3 12 8 12 8s2-5 4.5-5a2.5 2.5 0 0 1 0 5" />
    </svg>
  );
}

/**
 * `durationInFrames` = duração da cena em quadros de 30 qps. O cartão entra a ~0,6 s, fica até ~0,5 s antes do fim.
 * `raised` = sobe o cartão (legenda queimada embaixo).
 */
export const ProductCta: React.FC<{ cta: SceneCta; durationInFrames: number; raised?: boolean }> = ({ cta, durationInFrames, raised }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const vertical = height > width;
  const scale = vertical ? width / 1080 : width / 1920;
  const enter = 18;
  const exitStart = Math.max(enter + 30, durationInFrames - 16);
  const local = frame - enter;
  if (local < 0 || frame > durationInFrames) return null;
  const pop = spring({ frame: local, fps, config: { damping: 13, stiffness: 140, mass: 0.8 } });
  const out = interpolate(frame, [exitStart, exitStart + 14], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const accent = cta.accent || "#f5b301";
  const ink = inkOn(accent);
  const x = interpolate(pop, [0, 1], [-120, 0]) - out * 60;
  const opacity = Math.min(1, pop * 1.4) * (1 - out);
  // ícone balança na entrada e a cada 2 s
  const wiggle = Math.sin(local / 2.2) * 14 * Math.max(0, 1 - (local % 60) / 22);
  // brilho atravessando o cartão (a cada 3 s)
  const sweep = interpolate(local % 90, [8, 34], [-40, 140], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const arrowY = Math.abs(Math.sin(local / 6)) * 10;
  const cardW = (vertical ? 860 : 720) * scale;
  const pad = 22 * scale;
  const style: React.CSSProperties = vertical
    ? { left: (width - cardW) / 2, top: height * 0.16 }
    : { left: 70 * scale, bottom: (raised ? 190 : 80) * scale };
  return (
    <div
      style={{
        position: "absolute",
        ...style,
        width: cardW,
        transform: `translateX(${vertical ? 0 : x}%) translateY(${vertical ? (1 - pop) * -60 * scale : 0}px) scale(${0.92 + pop * 0.08})`,
        transformOrigin: "left center",
        opacity,
        fontFamily: FONT,
        filter: `drop-shadow(0 ${10 * scale}px ${24 * scale}px rgba(0,0,0,.45))`,
      }}
    >
      <div
        style={{
          position: "relative",
          display: "flex",
          alignItems: "center",
          gap: pad,
          padding: `${pad}px ${pad * 1.3}px`,
          borderRadius: 26 * scale,
          background: "linear-gradient(135deg, rgba(20,18,30,.94), rgba(38,32,56,.94))",
          border: `${3 * scale}px solid ${accent}`,
          overflow: "hidden",
        }}
      >
        <div
          style={{
            flex: "none",
            width: 96 * scale,
            height: 96 * scale,
            borderRadius: 22 * scale,
            background: accent,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            transform: `rotate(${wiggle}deg)`,
          }}
        >
          <Gift color={ink} size={58 * scale} />
        </div>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ color: "#fff", fontWeight: 800, fontSize: 44 * scale, lineHeight: 1.05, overflow: "hidden", textOverflow: "ellipsis", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical" }}>
            {cta.name}
          </div>
          <div style={{ marginTop: 6 * scale, display: "flex", alignItems: "center", gap: 10 * scale, color: accent, fontWeight: 800, fontSize: 30 * scale }}>
            <span>{cta.line}</span>
            <svg width={30 * scale} height={30 * scale} viewBox="0 0 24 24" style={{ transform: `translateY(${arrowY * scale}px)` }} fill="none" stroke={accent} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 4v15M5 12l7 7 7-7" />
            </svg>
          </div>
        </div>
        <div
          style={{
            position: "absolute",
            inset: 0,
            background: `linear-gradient(105deg, transparent ${sweep - 18}%, rgba(255,255,255,.22) ${sweep}%, transparent ${sweep + 18}%)`,
            pointerEvents: "none",
          }}
        />
      </div>
    </div>
  );
};
