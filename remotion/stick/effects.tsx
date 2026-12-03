// Biblioteca do palitinho — efeitos: balão de fala, estouro de quadrinho, chuva, confete e flashback.
import React from "react";
import { AbsoluteFill, interpolate, random } from "remotion";
import { useCurrentFrame } from "../clock";
import { BANG, H, HAND, INK, W, sin } from "./core";
import { Scarecrow } from "./characters";

export const Bubble: React.FC<{ x: number; y: number; text: string; appear: number; minX?: number; maxX?: number }> = ({ x, y, text, appear, minX = 40, maxX = W - 40 }) => {
  if (!text || appear <= 0) return null;
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    if ((cur + " " + w).trim().length > 18 && cur) {
      lines.push(cur);
      cur = w;
    } else cur = (cur + " " + w).trim();
  }
  if (cur) lines.push(cur);
  const fs = 46;
  const bw = Math.min(560, Math.max(...lines.map((l) => l.length)) * fs * 0.5 + 70);
  const bh = lines.length * fs * 1.1 + 44;
  const bx = Math.min(maxX - bw, Math.max(minX, x - bw / 2 + 40));
  const by = y - bh - 70;
  const s = interpolate(appear, [0, 1], [0.6, 1]);
  return (
    <g transform={`translate(${x} ${y}) scale(${s}) translate(${-x} ${-y})`} opacity={appear}>
      <path d={`M${x + 10} ${by + bh - 4} L ${x - 10} ${y - 40} L ${x + 50} ${by + bh - 4}`} fill="#fff" stroke={INK} strokeWidth={6} strokeLinejoin="round" />
      <rect x={bx} y={by} width={bw} height={bh} rx={34} fill="#fff" stroke={INK} strokeWidth={6} />
      <rect x={x + 4} y={by + bh - 9} width={50} height={14} fill="#fff" />
      {lines.map((l, i) => (
        <text key={i} x={bx + bw / 2} y={by + 30 + fs * 0.85 + i * fs * 1.1} textAnchor="middle" fontFamily={HAND} fontSize={fs} fill={INK}>
          {l}
        </text>
      ))}
    </g>
  );
};

export const Burst: React.FC<{ x: number; y: number; text: string; k: number; color?: string }> = ({ x, y, text, k, color = "#ffd23f" }) => {
  if (k <= 0) return null;
  const pts = Array.from({ length: 16 }, (_, i) => {
    const r = i % 2 ? 60 : 105;
    const a = (i / 16) * Math.PI * 2;
    return `${x + Math.cos(a) * r * k},${y + Math.sin(a) * r * k}`;
  }).join(" ");
  return (
    <g opacity={Math.min(1, k * 1.5)}>
      <polygon points={pts} fill={color} stroke={INK} strokeWidth={6} />
      <text x={x} y={y + 18 * k} textAnchor="middle" fontFamily={BANG} fontSize={54 * k} fill={INK}>
        {text}
      </text>
    </g>
  );
};

export const Rain: React.FC<{ f: number }> = ({ f }) => (
  <g stroke="rgba(180,200,255,0.55)" strokeWidth={3}>
    {Array.from({ length: 90 }, (_, i) => {
      const x = (random(`rx${i}`) * W + f * 4) % W;
      const y = (random(`ry${i}`) * H + f * 38) % H;
      return <line key={i} x1={x} y1={y} x2={x - 10} y2={y + 34} />;
    })}
  </g>
);

export const Confetti: React.FC<{ f: number }> = ({ f }) => (
  <g>
    {Array.from({ length: 60 }, (_, i) => {
      const x = random(`cx${i}`) * W + sin(f / 10 + i) * 30;
      const y = ((random(`cy${i}`) * H + f * (6 + random(`cv${i}`) * 6)) % (H + 40)) - 40;
      return <rect key={i} x={x} y={y} width={16} height={9} fill={["#ff595e", "#ffca3a", "#8ac926", "#1982c4", "#6a4c93"][i % 5]} transform={`rotate(${f * 6 + i * 40} ${x} ${y})`} />;
    })}
  </g>
);

// ───────────────────────── flashback ─────────────────────────

/** Por cima da cena de lembrança: granulado de filme, riscos, tremulação, bordas escuras e o narrador no canto. */
export const FlashbackOverlay: React.FC<{ narratorTalking: boolean; vertical: boolean }> = ({ narratorTalking, vertical }) => {
  const frame = useCurrentFrame();
  const t = frame / 30;
  const flicker = 0.06 + 0.06 * Math.abs(sin(frame * 1.7)) * (random(`fl${frame}`) > 0.7 ? 1 : 0.3);
  const scratchX = random(`sc${Math.floor(frame / 3)}`) * 100;
  const appear = interpolate(frame, [0, 10], [0, 1], { extrapolateRight: "clamp" });
  const size = vertical ? 300 : 260;
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <AbsoluteFill style={{ background: `rgba(40,25,10,${flicker})` }} />
      <AbsoluteFill
        style={{
          backgroundImage: `radial-gradient(rgba(0,0,0,0.35) 1px, transparent 1.5px)`,
          backgroundSize: "5px 5px",
          backgroundPosition: `${(frame * 7) % 5}px ${(frame * 3) % 5}px`,
          opacity: 0.35,
        }}
      />
      <div style={{ position: "absolute", top: 0, bottom: 0, left: `${scratchX}%`, width: 2, background: "rgba(255,240,210,0.35)" }} />
      <AbsoluteFill style={{ background: "radial-gradient(ellipse at center, transparent 50%, rgba(20,10,0,0.75) 100%)" }} />
      {/* o espantalho no canto, contando */}
      <div
        style={{
          position: "absolute",
          right: vertical ? 30 : 40,
          bottom: vertical ? 360 : 130,
          width: size,
          height: size,
          borderRadius: "50%",
          overflow: "hidden",
          border: "8px solid #e8d8b0",
          boxShadow: "0 12px 30px rgba(0,0,0,0.6)",
          background: "radial-gradient(circle at 50% 30%, #3b4a7a, #141a33)",
          opacity: appear,
          transform: `scale(${0.8 + appear * 0.2})`,
        }}
      >
        <svg viewBox="-260 -760 520 520" width="100%" height="100%">
          <Scarecrow x={0} ground={0} t={t} talking={narratorTalking} crows={1} />
        </svg>
      </div>
    </AbsoluteFill>
  );
};

// ───────────────────────── movimento do ambiente (Fase 24) ─────────────────────────

const GREEN = ["floresta", "fazenda", "milharal", "praia"];
const URBAN = ["rua", "cidade", "estrada", "telhado"];

/**
 * Partículas e vida no cenário, conforme o lugar e a hora: vaga-lumes à noite, folhas caindo no mato, poeira e vento
 * na cidade, pássaros no céu de dia e poeira na luz dos lugares fechados. `amount` 0–1 = quanto movimento.
 * layer "back" = atrás dos personagens (céu/luz); "front" = na frente de tudo.
 */
export const Ambient: React.FC<{ setting: string; outdoor: boolean; night: boolean; f: number; amount: number; layer: "back" | "front" }> = ({ setting, outdoor, night, f, amount, layer }) => {
  if (amount <= 0) return null;
  const t = f / 30;
  const count = (n: number) => Math.max(1, Math.round(n * amount));
  if (layer === "back") {
    if (!outdoor)
      return (
        <g fill="rgba(255,250,230,0.7)">
          {Array.from({ length: count(26) }, (_, i) => {
            const x = 200 + random(`dm${i}`) * 1500 + sin(t * 0.4 + i) * 30;
            const y = ((((random(`dy${i}`) * 700 - t * (6 + random(`dv${i}`) * 10)) % 700) + 700) % 700) + 120;
            return <circle key={i} cx={x} cy={y} r={2 + random(`dr${i}`) * 3} opacity={0.3 + 0.5 * Math.abs(sin(t + i))} />;
          })}
        </g>
      );
    if (night) return null;
    return (
      <g stroke="#2a2a33" strokeWidth={4} fill="none" strokeLinecap="round">
        {Array.from({ length: count(4) }, (_, i) => {
          const span = W + 400;
          const x = ((random(`bx${i}`) * span + t * (60 + i * 18)) % span) - 200;
          const y = 140 + random(`by${i}`) * 220 + sin(t * 1.3 + i) * 12;
          const flap = sin(t * 9 + i * 2) * 9;
          const s = 0.7 + random(`bs${i}`) * 0.6;
          return <path key={i} d={`M${x - 18 * s} ${y - flap * s} Q ${x - 8 * s} ${y - 6 * s} ${x} ${y} Q ${x + 8 * s} ${y - 6 * s} ${x + 18 * s} ${y - flap * s}`} />;
        })}
      </g>
    );
  }
  // frente
  if (outdoor && night)
    return (
      <g>
        {Array.from({ length: count(18) }, (_, i) => {
          const x = random(`fx${i}`) * W + sin(t * 0.7 + i * 1.7) * 60;
          const y = 380 + random(`fy${i}`) * 520 + sin(t * 0.9 + i) * 40;
          const glow = Math.max(0, sin(t * 2.2 + i * 1.3));
          return (
            <g key={i} opacity={0.25 + 0.75 * glow}>
              <circle cx={x} cy={y} r={14} fill="rgba(255,236,120,0.25)" />
              <circle cx={x} cy={y} r={4.5} fill="#fff59a" />
            </g>
          );
        })}
      </g>
    );
  if (outdoor && (GREEN.includes(setting) || !URBAN.includes(setting)))
    return (
      <g>
        {Array.from({ length: count(16) }, (_, i) => {
          const fall = 40 + random(`lv${i}`) * 50;
          const y = ((random(`ly${i}`) * (H + 100) + t * fall) % (H + 100)) - 50;
          const x = random(`lx${i}`) * W + sin(t * 1.4 + i) * 70 + t * 20;
          const c = ["#6fae3f", "#d9a43a", "#b8562e", "#8fc25a"][i % 4];
          return <ellipse key={i} cx={x % (W + 40)} cy={y} rx={13} ry={6} fill={c} stroke={INK} strokeWidth={2} transform={`rotate(${(t * 90 + i * 40) % 360} ${x % (W + 40)} ${y})`} />;
        })}
      </g>
    );
  if (outdoor)
    return (
      <g stroke="rgba(255,255,255,0.55)" strokeWidth={3} strokeLinecap="round">
        {Array.from({ length: count(12) }, (_, i) => {
          const span = W + 600;
          const x = ((random(`wx${i}`) * span + t * (500 + random(`wv${i}`) * 400)) % span) - 300;
          const y = 200 + random(`wy${i}`) * 700;
          return <line key={i} x1={x} y1={y} x2={x + 90 + random(`wl${i}`) * 80} y2={y - 4} opacity={0.5 + 0.5 * random(`wo${i}`)} />;
        })}
      </g>
    );
  return null;
};

/** Poeira levantando dos pés quando o boneco corre. */
export const DustKick: React.FC<{ x: number; y: number; t: number }> = ({ x, y, t }) => (
  <g fill="rgba(170,150,120,0.55)">
    {[0, 1, 2, 3].map((i) => {
      const k = (((t * 2.6 + i / 4) % 1) + 1) % 1;
      return <circle key={i} cx={x - 30 - k * 160} cy={y - 14 - k * 40} r={8 + k * 26} opacity={1 - k} />;
    })}
  </g>
);
