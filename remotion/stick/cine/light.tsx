// Direção de cinema — luz e textura: correção de cor do cenário (as luzes continuam acesas), lâmpada que recorta o personagem,
// bolas de luz desfocadas do close, escuro nas bordas, grão de papel e o contador de dia/hora.
import React from "react";
import { AbsoluteFill, interpolate, random } from "remotion";
import { loadFont as loadOswald } from "@remotion/google-fonts/Oswald";
import { loadFont as loadBaloo } from "@remotion/google-fonts/Baloo2";
import { loadFont as loadType } from "@remotion/google-fonts/SpecialElite";
import { loadFont as loadBitter } from "@remotion/google-fonts/Bitter";
import { useCurrentFrame, useVideoConfig } from "../../clock";
import { useLayout } from "../../common";
import { GROUND, H, W, sin, type Time } from "../core";
import { isNightish, type CineId, type CinePalette } from "./look";

const { fontFamily: OSWALD } = loadOswald("normal", { weights: ["600"], subsets: ["latin", "latin-ext"] });
const { fontFamily: BALOO } = loadBaloo("normal", { weights: ["700"], subsets: ["latin", "latin-ext"] });
const { fontFamily: BITTER } = loadBitter("normal", { weights: ["700"], subsets: ["latin", "latin-ext"] });
const { fontFamily: ELITE } = loadType("normal", { weights: ["400"], subsets: ["latin"] });
export const CINE_FONT: Record<CineId, { head: string; weight: number; text: string }> = {
  noir: { head: OSWALD, weight: 600, text: ELITE },
  torto: { head: BALOO, weight: 700, text: BALOO },
  lampiao: { head: BITTER, weight: 700, text: BITTER },
};

/** Filtros: cine-back = cenário na paleta (sombra funda, luz viva). cine-cut = objetos e bichos, mais suave. */
export const CineDefs: React.FC<{ pal: CinePalette; time: Time }> = ({ pal, time }) => {
  const area = { filterUnits: "userSpaceOnUse" as const, x: -160, y: -960, width: W + 320, height: H + 1120, colorInterpolationFilters: "sRGB" as const };
  const [exp, gain] = isNightish(time) ? pal.night : pal.day;
  const grade = (sat: number, e: number, g: number) => {
    const L = [0.3, 0.59, 0.11];
    const m = [0, 1, 2].map((r) => [0, 1, 2].map((c) => ((L[c] * (1 - sat) + (r === c ? sat : 0)) * pal.tint[r]).toFixed(4)).join(" ") + " 0 0").join("  ");
    return (
      <>
        <feColorMatrix type="matrix" values={`${m}  0 0 0 1 0`} />
        <feComponentTransfer>
          <feFuncR type="gamma" exponent={e} amplitude={g} offset={0} />
          <feFuncG type="gamma" exponent={e} amplitude={g} offset={0} />
          <feFuncB type="gamma" exponent={e} amplitude={g} offset={0} />
        </feComponentTransfer>
      </>
    );
  };
  return (
    <defs>
      <filter id="cine-back" {...area}>{grade(pal.id === "noir" && (time === "entardecer" || time === "amanhecer") ? 0.36 : pal.sat, exp, gain)}</filter>
      <filter id="cine-cut" {...area}>{grade(Math.min(1.05, pal.sat + 0.25), 1 + (exp - 1) * 0.4, 0.95)}</filter>
      <linearGradient id="cine-cone" x1="0" y1={-900} x2="0" y2={GROUND} gradientUnits="userSpaceOnUse">
        <stop offset="0" stopColor={pal.light} stopOpacity={0.24} />
        <stop offset="1" stopColor={pal.light} stopOpacity={0.05} />
      </linearGradient>
      <radialGradient id="cine-pool">
        <stop offset="0" stopColor={pal.light} stopOpacity={0.42} />
        <stop offset="1" stopColor={pal.light} stopOpacity={0} />
      </radialGradient>
    </defs>
  );
};

/** Luz atrás do personagem: cone da lâmpada (dentro ou à noite) e poça no chão. */
export const CineLight: React.FC<{ x: number; cone: boolean; t: number }> = ({ x, cone, t }) => {
  const flick = 1 - 0.12 * Math.max(0, sin(t * 7.3) * sin(t * 1.9));
  return (
    <g opacity={flick}>
      {cone && <path d={`M${x - 26} -1500 L ${x + 26} -1500 L ${x + 400} ${GROUND + 24} L ${x - 400} ${GROUND + 24} Z`} fill="url(#cine-cone)" />}
      <ellipse cx={x} cy={GROUND - 170} rx={520} ry={430} fill="url(#cine-pool)" opacity={0.55} />
      <ellipse cx={x} cy={GROUND + 18} rx={430} ry={58} fill="url(#cine-pool)" />
    </g>
  );
};

export const FootShadow: React.FC<{ x: number; w?: number }> = ({ x, w = 74 }) => <ellipse cx={x} cy={GROUND + 9} rx={w} ry={11} fill="#000" opacity={0.42} />;

export const CineVignette: React.FC<{ pal: CinePalette; x?: number; y?: number; strong?: boolean; r?: number }> = ({ pal, x = W / 2, y = GROUND - 330, strong, r = 1260 }) => (
  <>
    <defs>
      <radialGradient id="cine-vig" gradientUnits="userSpaceOnUse" cx={x} cy={y} r={r}>
        <stop offset="0.28" stopColor={pal.base} stopOpacity={0} />
        <stop offset="1" stopColor={pal.base} stopOpacity={Math.min(0.96, pal.vignette + (strong ? 0.12 : 0))} />
      </radialGradient>
    </defs>
    <rect x={-W} y={-1400} width={W * 3} height={H + 2000} fill="url(#cine-vig)" />
  </>
);

/** Fundo de close e de cartela: paleta com bolas de luz fora de foco andando devagar. */
export const Bokeh: React.FC<{ pal: CinePalette; seed: string; t: number; dim?: number; vertical: boolean }> = ({ pal, seed, t, dim = 1, vertical }) => {
  const top = vertical ? -420 : 0;
  const h = vertical ? 1570 : H;
  const left = vertical ? 520 : 0;
  const w = vertical ? 880 : W;
  return (
    <g>
      <defs>
        <radialGradient id="cine-bk" cx="0.5" cy="0.45" r="0.75">
          <stop offset="0" stopColor={pal.mid} />
          <stop offset="1" stopColor={pal.base} />
        </radialGradient>
      </defs>
      <rect x={left - 40} y={top - 40} width={w + 80} height={h + 80} fill="url(#cine-bk)" />
      {Array.from({ length: 9 }, (_, i) => {
        const r = 60 + random(`${seed}r${i}`) * 130;
        const x = left + random(`${seed}x${i}`) * w + sin(t * 0.22 + i * 1.7) * 26;
        const y = top + random(`${seed}y${i}`) * h + sin(t * 0.17 + i * 2.3) * 18;
        return <circle key={i} cx={x} cy={y} r={r} fill={pal.bokeh[i % pal.bokeh.length]} opacity={(0.16 + 0.16 * random(`${seed}o${i}`)) * dim} />;
      })}
    </g>
  );
};

/** Textura de papel por cima de tudo: troca devagar para não inchar o arquivo. */
export const CineGrain: React.FC = () => {
  const f = Math.floor(useCurrentFrame() / 6);
  return (
    <AbsoluteFill
      style={{
        pointerEvents: "none",
        backgroundImage: "radial-gradient(rgba(255,255,255,0.16) 0.7px, transparent 1.3px), radial-gradient(rgba(0,0,0,0.5) 0.8px, transparent 1.4px)",
        backgroundSize: "7px 7px, 5px 5px",
        backgroundPosition: `${(f * 13) % 7}px ${(f * 5) % 7}px, ${(f * 3) % 5}px ${(f * 11) % 5}px`,
        opacity: 0.17,
      }}
    />
  );
};

/** Contador discreto no canto: "DIA 12" com o número na cor de destaque e a hora embaixo. */
export const CineHud: React.FC<{ pal: CinePalette; label?: string; clock?: string }> = ({ pal, label, clock }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { vertical } = useLayout();
  if (!label && !clock) return null;
  const out = pal.hudStays ? 1 : interpolate(f, [fps * 3.2, fps * 3.9], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  if (out <= 0) return null;
  const m = label?.trim().match(/^(.*?)(\d[\d.]*)$/);
  const font = CINE_FONT[pal.id];
  return (
    <div style={{ position: "absolute", left: vertical ? 64 : 70, top: vertical ? 190 : 54, opacity: out * interpolate(f, [0, 8], [0, 1], { extrapolateRight: "clamp" }), fontFamily: font.head, fontWeight: font.weight, color: pal.paper, lineHeight: 1.1, textShadow: "0 2px 3px rgba(0,0,0,0.85), 0 0 18px rgba(0,0,0,0.75)" }}>
      {label && (
        <div style={{ fontSize: vertical ? 58 : 52, letterSpacing: 3, textTransform: "uppercase" }}>
          {m ? m[1] : label}
          {m && <span style={{ color: pal.id === "noir" ? pal.light : pal.accent, fontSize: "1.3em" }}>{m[2]}</span>}
        </div>
      )}
      {clock && <div style={{ fontSize: label ? 32 : 50, letterSpacing: 3, opacity: label ? 0.72 : 0.95 }}>{clock.replace(":", "h")}</div>}
    </div>
  );
};
