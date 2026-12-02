// Estilo "palitinho": animação 2D de boneco de palito desenhada em código (SVG), para HISTÓRIAS.
// Cada cena do tipo "stick" descreve: cenário, ação do boneco, horário, zumbis, objetos, clima e uma fala curta.
// O mundo tem 1920x1080; nos Shorts (vertical) ele é ampliado e cortado nas laterais, mantendo o boneco no centro.
import React from "react";
import { AbsoluteFill, interpolate, random, useCurrentFrame, useVideoConfig } from "remotion";
import { loadFont as loadBangers } from "@remotion/google-fonts/Bangers";
import { loadFont as loadHand } from "@remotion/google-fonts/PatrickHand";
import { Captions, fitFont, useLayout } from "../common";
import type { RenderScene, StickScene, VideoProps } from "../types";
import type { StyleDef } from "./index";
import { BarnInterior, FarmOutdoor, FlashbackOverlay, HeadAccessory, Scarecrow, ThreatFigure, type Look } from "./farm";

const { fontFamily: HAND } = loadHand("normal", { weights: ["400"], subsets: ["latin", "latin-ext"] });
const { fontFamily: BANG } = loadBangers("normal", { weights: ["400"], subsets: ["latin", "latin-ext"] });

const W = 1920;
const H = 1080;
const INK = "#1c1b22";
const ZINK = "#2f4a31";
const GROUND = 880; // linha do chão (pés)

type Setting = StickScene["setting"];
type Action = StickScene["action"];
type Time = StickScene["time"];

// ───────────────────────── esqueleto ─────────────────────────

type Pose = {
  lean: number; // inclinação do tronco (graus, + = para frente)
  head: number; // inclinação da cabeça
  la: [number, number]; // braço de trás: ombro→cotovelo (graus a partir de "para baixo", + = para frente), cotovelo (relativo)
  ra: [number, number]; // braço da frente
  ll: [number, number]; // perna de trás: quadril→joelho, joelho (relativo)
  rl: [number, number]; // perna da frente
  lift?: number; // pulo (px)
};

const rad = (d: number) => (d * Math.PI) / 180;
const seg = (x: number, y: number, ang: number, len: number, dir: number): [number, number] => [x + Math.sin(rad(ang)) * len * dir, y + Math.cos(rad(ang)) * len];

const THIGH = 78;
const SHIN = 76;
const TORSO = 128;
const UPPER = 62;
const FORE = 58;
const HEAD_R = 36;

type Body = {
  hip: [number, number];
  neck: [number, number];
  head: [number, number];
  sh: [number, number];
  le: [number, number];
  lh: [number, number];
  re: [number, number];
  rh: [number, number];
  lk: [number, number];
  lf: [number, number];
  rk: [number, number];
  rf: [number, number];
};

/** Calcula as juntas a partir da pose, com os pés no chão. */
function solve(p: Pose, x: number, dir: number, ground = GROUND): Body {
  // pernas a partir de um quadril provisório em (0,0)
  const lk0 = seg(0, 0, p.ll[0], THIGH, dir);
  const lf0 = seg(lk0[0], lk0[1], p.ll[0] + p.ll[1], SHIN, dir);
  const rk0 = seg(0, 0, p.rl[0], THIGH, dir);
  const rf0 = seg(rk0[0], rk0[1], p.rl[0] + p.rl[1], SHIN, dir);
  const hipY = ground - Math.max(lf0[1], rf0[1]) - (p.lift ?? 0);
  const hip: [number, number] = [x, hipY];
  const add = (a: [number, number]): [number, number] => [a[0] + x, a[1] + hipY];
  const neck: [number, number] = [x + Math.sin(rad(p.lean)) * TORSO * dir, hipY - Math.cos(rad(p.lean)) * TORSO];
  const sh: [number, number] = [x + Math.sin(rad(p.lean)) * TORSO * 0.86 * dir, hipY - Math.cos(rad(p.lean)) * TORSO * 0.86];
  const hl = p.lean + p.head;
  const head: [number, number] = [neck[0] + Math.sin(rad(hl)) * (HEAD_R + 6) * dir, neck[1] - Math.cos(rad(hl)) * (HEAD_R + 6)];
  const le = seg(sh[0], sh[1], p.la[0], UPPER, dir);
  const lh = seg(le[0], le[1], p.la[0] + p.la[1], FORE, dir);
  const re = seg(sh[0], sh[1], p.ra[0], UPPER, dir);
  const rh = seg(re[0], re[1], p.ra[0] + p.ra[1], FORE, dir);
  return { hip, neck, head, sh, le, lh, re, rh, lk: add(lk0), lf: add(lf0), rk: add(rk0), rf: add(rf0) };
}

const sin = Math.sin;

/** Pose do boneco para a ação, no tempo t (segundos) da cena. */
function heroPose(action: Action, t: number): Pose {
  const base: Pose = { lean: 0, head: 0, la: [-12, -8], ra: [12, 8], ll: [-7, 4], rl: [7, 4] };
  const breath = sin(t * 2.4) * 2;
  switch (action) {
    case "andar":
    case "procurar": {
      const k = action === "procurar" ? 3.6 : 5.6;
      const s = sin(t * k);
      return { lean: 4, head: action === "procurar" ? sin(t * 0.9) * 14 : 0, la: [-s * 26, -18], ra: [s * 26, 14], ll: [s * 28, Math.max(0, -s) * 32], rl: [-s * 28, Math.max(0, s) * 32], lift: Math.abs(s) * 5 };
    }
    case "correr":
    case "fugir": {
      const s = sin(t * 13);
      return { lean: 16, head: action === "fugir" && sin(t * 1.3) > 0.6 ? -50 : -6, la: [-s * 60, -85], ra: [s * 60, -85], ll: [s * 52, 20 + Math.max(0, -s) * 70], rl: [-s * 52, 20 + Math.max(0, s) * 70], lift: Math.abs(s) * 16 };
    }
    case "esconder": {
      const tremble = sin(t * 40) * 1.5;
      return { lean: 38 + tremble, head: -20, la: [40, 80], ra: [55, 75], ll: [85, -150], rl: [70, -140] };
    }
    case "espiar":
      return { lean: 30 + sin(t * 1.2) * 6, head: 18, la: [30, 60], ra: [60, 40], ll: [80, -140], rl: [60, -120] };
    case "lutar": {
      // golpe com o taco a cada 0,9 s
      const c = (t % 0.9) / 0.9;
      const swing = c < 0.55 ? interpolate(c, [0, 0.55], [-150, -165]) : interpolate(c, [0.55, 0.75, 1], [-165, 70, 40]);
      return { lean: c > 0.55 && c < 0.8 ? 16 : 2, head: 0, la: [-20, -30], ra: [swing, -15], ll: [-22, 10], rl: [24, 6] };
    }
    case "pular": {
      const c = (t % 1.3) / 1.3;
      const up = c < 0.6 ? sin((c / 0.6) * Math.PI) : 0;
      return { lean: 2, head: -6, la: [-150 * up - 10, 20], ra: [150 * up + 10, -20], ll: [-10 - up * 25, up * 60], rl: [10 + up * 20, up * 50], lift: up * 150 };
    }
    case "comer": {
      const bite = (sin(t * 4) + 1) / 2;
      return { ...base, lean: 3 + breath * 0.3, la: [-10, -10], ra: [30 + bite * 20, 130 - bite * 20], head: bite * 6 };
    }
    case "assustado": {
      const shake = sin(t * 45) * 3;
      return { lean: -14 + shake, head: -10, la: [-160 + shake * 2, 30], ra: [160 + shake * 2, -30], ll: [-14, 6], rl: [16, 6], lift: Math.max(0, sin(t * 3)) * 8 };
    }
    case "comemorar": {
      const c = (t % 0.8) / 0.8;
      const up = sin(c * Math.PI);
      return { lean: 0, head: -10, la: [-160, -10], ra: [160, 10], ll: [-14 - up * 10, up * 40], rl: [14 + up * 10, up * 40], lift: up * 70 };
    }
    case "pensar":
      return { ...base, lean: 2 + breath * 0.2, head: 12, la: [-8, -6], ra: [40, 140] };
    case "falar": {
      const g = sin(t * 3);
      return { ...base, lean: 3, head: g * 4, ra: [50 + g * 25, 60 + g * 20], la: [-14, -10] };
    }
    case "barricar": {
      const c = (t % 0.5) / 0.5;
      const hit = c < 0.5 ? interpolate(c, [0, 0.5], [120, 150]) : interpolate(c, [0.5, 0.7, 1], [150, 70, 120]);
      return { lean: 6, head: 0, la: [80, 20], ra: [hit, 10], ll: [-14, 6], rl: [16, 6] };
    }
    case "acenar": {
      const w = sin(t * 9) * 25;
      return { ...base, ra: [165, w], la: [-12, -8] };
    }
    case "dirigir":
      return { lean: 6, head: 0, la: [60, -40], ra: [65, -40], ll: [80, -80], rl: [85, -80] };
    case "dormir":
    case "acordar":
    case "cair":
      return { ...base };
    default:
      return { ...base, lean: breath * 0.3, la: [-12 + breath, -8], ra: [12 - breath, 8] };
  }
}

/** Pose do zumbi (andar arrastado, braços para frente). */
function zombiePose(t: number, phase: number, attacking: boolean): Pose {
  const s = sin(t * 3.1 + phase);
  if (attacking) {
    const r = sin(t * 7 + phase);
    return { lean: 18, head: 22, la: [95 + r * 10, -10], ra: [100 - r * 10, -5], ll: [-14, 10], rl: [18, 8] };
  }
  return { lean: 12 + s * 3, head: 24 + sin(t * 1.7 + phase) * 8, la: [88 + s * 6, -8], ra: [96 - s * 6, -4], ll: [s * 16, Math.max(0, -s) * 14], rl: [-s * 16, Math.max(0, s) * 14], lift: Math.abs(s) * 3 };
}

// ───────────────────────── desenho do boneco ─────────────────────────

type Face = "feliz" | "neutro" | "medo" | "bravo" | "dormindo" | "zumbi";

const Figure: React.FC<{
  b: Body;
  dir: number;
  color?: string;
  headFill?: string;
  face: Face;
  bandana?: boolean;
  look?: Look;
  t: number;
  width?: number;
  opacity?: number;
}> = ({ b, dir, color = INK, headFill = "#ffffff", face, bandana, look, t, width = 9, opacity = 1 }) => {
  const line = (pts: [number, number][]) => pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(" ");
  const [hx, hy] = b.head;
  const ex = hx + dir * 12;
  return (
    <g opacity={opacity} stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" fill="none">
      <path d={line([b.sh, b.le, b.lh])} />
      <path d={line([b.lf, b.lk, b.hip, b.rk, b.rf])} />
      <path d={line([b.hip, b.neck])} />
      <path d={line([b.sh, b.re, b.rh])} />
      <circle cx={hx} cy={hy} r={HEAD_R} fill={headFill} strokeWidth={width * 0.8} />
      {look && look !== "bandana" && <HeadAccessory hx={b.head[0]} hy={b.head[1]} dir={dir} look={look} r={HEAD_R} />}
      {bandana && (!look || look === "bandana") && (
        <g stroke="none" fill="#e0352b">
          <path d={`M${hx - HEAD_R + 2} ${hy - 10} Q ${hx} ${hy - 26} ${hx + HEAD_R - 2} ${hy - 10} L ${hx + HEAD_R - 4} ${hy - 1} Q ${hx} ${hy - 15} ${hx - HEAD_R + 4} ${hy - 1} Z`} />
          <path
            d={`M${hx - dir * (HEAD_R - 6)} ${hy - 6} q ${-dir * 26} ${4 + sin(t * 9) * 6} ${-dir * 46} ${12 + sin(t * 7) * 8} l ${dir * 6} 9 q ${dir * 18} -6 ${dir * 40} -12 Z`}
          />
        </g>
      )}
      {/* rosto */}
      {face === "dormindo" ? (
        <path d={`M${ex - 14} ${hy - 4} q 6 5 12 0 M${ex + 4} ${hy - 4} q 6 5 12 0`} strokeWidth={4} />
      ) : face === "zumbi" ? (
        <>
          <circle cx={ex - 9} cy={hy - 6} r={6} fill="#1a1a1a" stroke="none" />
          <circle cx={ex + 11} cy={hy - 8} r={7} fill="#1a1a1a" stroke="none" />
          <circle cx={ex - 9} cy={hy - 6} r={2} fill="#ff4d4d" stroke="none" />
          <circle cx={ex + 11} cy={hy - 8} r={2.4} fill="#ff4d4d" stroke="none" />
          <path d={`M${ex - 12} ${hy + 16} l 6 -5 l 6 5 l 6 -5 l 6 5`} strokeWidth={3.5} />
        </>
      ) : (
        <>
          <circle cx={ex - 9} cy={hy - 6} r={face === "medo" ? 7 : 4.5} fill={face === "medo" ? "#fff" : color} strokeWidth={face === "medo" ? 3 : 0} />
          <circle cx={ex + 11} cy={hy - 6} r={face === "medo" ? 7 : 4.5} fill={face === "medo" ? "#fff" : color} strokeWidth={face === "medo" ? 3 : 0} />
          {face === "medo" && (
            <>
              <circle cx={ex - 8} cy={hy - 5} r={2.5} fill={color} stroke="none" />
              <circle cx={ex + 12} cy={hy - 5} r={2.5} fill={color} stroke="none" />
            </>
          )}
          {face === "bravo" && <path d={`M${ex - 17} ${hy - 18} l 13 6 M${ex + 18} ${hy - 18} l -13 6`} strokeWidth={4} />}
          {face === "feliz" ? (
            <path d={`M${ex - 12} ${hy + 10} q 11 12 22 0`} strokeWidth={4} />
          ) : face === "medo" ? (
            <ellipse cx={ex + 1} cy={hy + 15} rx={7} ry={9} fill={color} stroke="none" />
          ) : (
            <path d={`M${ex - 9} ${hy + 13} l 18 0`} strokeWidth={4} />
          )}
        </>
      )}
    </g>
  );
};

// ───────────────────────── objetos ─────────────────────────

const Bat: React.FC<{ b: Body }> = ({ b }) => {
  const [x1, y1] = b.re;
  const [x2, y2] = b.rh;
  const a = Math.atan2(y2 - y1, x2 - x1);
  const ex = x2 + Math.cos(a) * 120;
  const ey = y2 + Math.sin(a) * 120;
  return (
    <g strokeLinecap="round">
      <line x1={x2} y1={y2} x2={ex} y2={ey} stroke="#5a3a1e" strokeWidth={13} />
      <line x1={x2 + Math.cos(a) * 50} y1={y2 + Math.sin(a) * 50} x2={ex} y2={ey} stroke="#a0682f" strokeWidth={19} />
      <line x1={x2 + Math.cos(a) * 40} y1={y2 + Math.sin(a) * 40} x2={x2 + Math.cos(a) * 58} y2={y2 + Math.sin(a) * 58} stroke="#8a8a8a" strokeWidth={21} />
    </g>
  );
};

const Backpack: React.FC<{ b: Body; dir: number }> = ({ b, dir }) => {
  const mx = (b.hip[0] + b.sh[0]) / 2 - dir * 26;
  const my = (b.hip[1] + b.sh[1]) / 2 - 4;
  return <rect x={mx - 22} y={my - 38} width={44} height={70} rx={12} fill="#3c7a54" stroke={INK} strokeWidth={5} />;
};

const Flashlight: React.FC<{ b: Body; dir: number; night: boolean }> = ({ b, dir, night }) => {
  const [x, y] = b.rh;
  return (
    <g>
      {night && <path d={`M${x} ${y} L ${x + dir * 640} ${y - 150} L ${x + dir * 640} ${y + 170} Z`} fill="rgba(255,240,170,0.28)" />}
      <rect x={x - 10} y={y - 9} width={30} height={18} rx={4} fill="#ffd54a" stroke={INK} strokeWidth={4} transform={`rotate(${dir > 0 ? -8 : 188} ${x} ${y})`} />
    </g>
  );
};

const HandItem: React.FC<{ b: Body; kind: string }> = ({ b, kind }) => {
  const [x, y] = b.rh;
  if (kind === "comida")
    return (
      <g>
        <rect x={x - 14} y={y - 24} width={28} height={34} rx={4} fill="#d9d9d9" stroke={INK} strokeWidth={4} />
        <rect x={x - 14} y={y - 14} width={28} height={12} fill="#e8553f" />
      </g>
    );
  if (kind === "martelo") {
    const [ex, ey] = b.re;
    const a = Math.atan2(y - ey, x - ex);
    const hx = x + Math.cos(a) * 60;
    const hy = y + Math.sin(a) * 60;
    return (
      <g strokeLinecap="round">
        <line x1={x} y1={y} x2={hx} y2={hy} stroke="#7a5230" strokeWidth={10} />
        <rect x={hx - 26} y={hy - 12} width={52} height={24} rx={4} fill="#777" stroke={INK} strokeWidth={4} transform={`rotate(${(a * 180) / Math.PI + 90} ${hx} ${hy})`} />
      </g>
    );
  }
  if (kind === "garrafa") return <rect x={x - 10} y={y - 34} width={20} height={44} rx={8} fill="#7fc7ff" stroke={INK} strokeWidth={4} />;
  if (kind === "mapa")
    return <path d={`M${x - 34} ${y - 30} l 22 8 l 22 -8 l 22 8 l 0 44 l -22 -8 l -22 8 l -22 -8 Z`} fill="#f3e2b3" stroke={INK} strokeWidth={4} />;
  if (kind === "chave") return <path d={`M${x} ${y} m -9 0 a 9 9 0 1 0 18 0 a 9 9 0 1 0 -18 0 M${x + 9} ${y} l 26 0 l 0 8 M${x + 26} ${y} l 0 8`} stroke="#c9a227" strokeWidth={5} fill="none" />;
  if (kind === "radio")
    return (
      <g>
        <rect x={x - 22} y={y - 30} width={44} height={36} rx={6} fill="#555" stroke={INK} strokeWidth={4} />
        <line x1={x + 14} y1={y - 30} x2={x + 26} y2={y - 62} stroke={INK} strokeWidth={4} />
      </g>
    );
  return null;
};

const Crate: React.FC<{ x: number }> = ({ x }) => (
  <g stroke={INK} strokeWidth={6} strokeLinejoin="round">
    <rect x={x - 110} y={GROUND - 190} width={220} height={190} fill="#b98a52" />
    <path d={`M${x - 110} ${GROUND - 190} L ${x + 110} ${GROUND} M${x + 110} ${GROUND - 190} L ${x - 110} ${GROUND}`} fill="none" />
  </g>
);

const Bush: React.FC<{ x: number }> = ({ x }) => (
  <g stroke={INK} strokeWidth={6} fill="#3e8a4a">
    <circle cx={x - 80} cy={GROUND - 70} r={80} />
    <circle cx={x + 40} cy={GROUND - 100} r={105} />
    <circle cx={x + 140} cy={GROUND - 60} r={70} />
  </g>
);

const Car: React.FC<{ x: number; color?: string; wreck?: boolean; wheelSpin?: number }> = ({ x, color = "#4d7cc7", wreck, wheelSpin = 0 }) => (
  <g stroke={INK} strokeWidth={6} strokeLinejoin="round">
    <path d={`M${x - 230} ${GROUND - 50} L ${x - 230} ${GROUND - 120} L ${x - 120} ${GROUND - 130} L ${x - 60} ${GROUND - 210} L ${x + 120} ${GROUND - 210} L ${x + 190} ${GROUND - 130} L ${x + 240} ${GROUND - 120} L ${x + 240} ${GROUND - 50} Z`} fill={color} />
    <path d={`M${x - 40} ${GROUND - 195} L ${x + 30} ${GROUND - 195} L ${x + 30} ${GROUND - 135} L ${x - 90} ${GROUND - 135} Z`} fill={wreck ? "#555" : "#cfe9ff"} />
    <path d={`M${x + 50} ${GROUND - 195} L ${x + 110} ${GROUND - 195} L ${x + 160} ${GROUND - 135} L ${x + 50} ${GROUND - 135} Z`} fill={wreck ? "#555" : "#cfe9ff"} />
    {[x - 140, x + 150].map((wx) => (
      <g key={wx} transform={`rotate(${wheelSpin} ${wx} ${GROUND - 45})`}>
        <circle cx={wx} cy={GROUND - 45} r={45} fill="#2a2a2a" />
        <line x1={wx - 30} y1={GROUND - 45} x2={wx + 30} y2={GROUND - 45} stroke="#888" strokeWidth={5} />
      </g>
    ))}
    {wreck && <path d={`M${x - 20} ${GROUND - 210} q -20 -60 10 -110 q 30 -50 0 -110`} stroke="rgba(90,90,90,0.55)" strokeWidth={34} fill="none" />}
  </g>
);

// ───────────────────────── cenários ─────────────────────────

const SKY: Record<Time, string[]> = {
  amanhecer: ["#7f8bd6", "#ffb38a", "#ffe2b8"],
  manha: ["#7cc3ff", "#c9e9ff", "#eef8ff"],
  tarde: ["#4fa3f7", "#a9d4ff", "#dff0ff"],
  entardecer: ["#3b3779", "#e0637a", "#ffb067"],
  noite: ["#050822", "#0f1a45", "#1f2d63"],
};

const Sky: React.FC<{ time: Time; f: number }> = ({ time, f }) => {
  const c = SKY[time];
  const night = time === "noite";
  const sunY = { amanhecer: 640, manha: 260, tarde: 200, entardecer: 600, noite: 180 }[time];
  const sunX = { amanhecer: 300, manha: 520, tarde: 1450, entardecer: 1600, noite: 1500 }[time];
  return (
    <g>
      <defs>
        <linearGradient id="sky" x1="0" y1={-420} x2="0" y2={GROUND - 40} gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor={c[0]} />
          <stop offset="0.6" stopColor={c[1]} />
          <stop offset="1" stopColor={c[2]} />
        </linearGradient>
      </defs>
      <rect x={-W} y={-1400} width={W * 3} height={H + 1400} fill="url(#sky)" />
      {night &&
        Array.from({ length: 70 }, (_, i) => (
          <circle
            key={i}
            cx={random(`sx${i}`) * W}
            cy={random(`sy${i}`) * 560}
            r={1 + random(`sr${i}`) * 2.4}
            fill="white"
            opacity={0.5 + 0.5 * Math.abs(sin(f / 20 + i))}
          />
        ))}
      {night ? (
        <g>
          <circle cx={sunX} cy={sunY} r={70} fill="#f4f1d0" />
          <circle cx={sunX + 28} cy={sunY - 16} r={62} fill={c[1]} />
        </g>
      ) : (
        <g>
          <circle cx={sunX} cy={sunY} r={150} fill={time === "entardecer" || time === "amanhecer" ? "rgba(255,170,90,0.35)" : "rgba(255,240,150,0.35)"} />
          <circle cx={sunX} cy={sunY} r={78} fill={time === "entardecer" ? "#ff8a3d" : "#ffd84a"} stroke={INK} strokeWidth={5} />
        </g>
      )}
      {!night &&
        [0, 1, 2].map((i) => {
          const cx = ((random(`cl${i}`) * W + f * (0.4 + i * 0.15)) % (W + 400)) - 200;
          const cy = 120 + i * 90;
          return (
            <g key={i} fill="rgba(255,255,255,0.85)">
              <ellipse cx={cx} cy={cy} rx={110} ry={34} />
              <ellipse cx={cx + 60} cy={cy - 20} rx={70} ry={34} />
              <ellipse cx={cx - 50} cy={cy - 12} rx={60} ry={28} />
            </g>
          );
        })}
    </g>
  );
};

const Building: React.FC<{ x: number; w: number; h: number; color: string; seed: string; night: boolean }> = ({ x, w, h, color, seed, night }) => {
  const rows = Math.floor((h - 40) / 70);
  const cols = Math.max(1, Math.floor((w - 30) / 60));
  return (
    <g>
      <rect x={x} y={GROUND - 60 - h} width={w} height={h} fill={color} stroke={INK} strokeWidth={5} />
      {Array.from({ length: rows * cols }, (_, i) => {
        const r = Math.floor(i / cols);
        const c = i % cols;
        const broken = random(`${seed}b${i}`) < 0.25;
        const lit = night && random(`${seed}l${i}`) < 0.18;
        return (
          <rect
            key={i}
            x={x + 22 + c * ((w - 30) / cols)}
            y={GROUND - 60 - h + 26 + r * 70}
            width={30}
            height={40}
            fill={lit ? "#ffd86b" : broken ? "#2a2a2a" : night ? "#3a4677" : "#bfe1ff"}
            stroke={INK}
            strokeWidth={3}
          />
        );
      })}
    </g>
  );
};

/** Cenário (atrás dos personagens). `scroll` desloca as camadas quando o boneco corre. */
const Backdrop: React.FC<{ setting: Setting; time: Time; f: number; scroll: number }> = ({ setting, time, f, scroll }) => {
  const night = time === "noite";
  const indoor = ["casa", "quarto", "mercado", "abrigo", "hospital", "escola", "celeiro"].includes(setting);
  if (indoor) {
    const wall = { casa: "#f2d9b0", quarto: "#cfe0f5", mercado: "#f0f0e6", abrigo: "#9aa0a6", hospital: "#e3f2ee", escola: "#f5e7c8", celeiro: "#8a5a36" }[setting as "casa"];
    const floor = { casa: "#a8743f", quarto: "#b88a5c", mercado: "#d0d0c8", abrigo: "#6d7177", hospital: "#cfd8d6", escola: "#b07a48", celeiro: "#c9a25a" }[setting as "casa"];
    return (
      <g>
        <rect x={-W} y={-1400} width={W * 3} height={H + 1400} fill={wall} />
        {/* janela com o céu */}
        <svg x={1240} y={170} width={460} height={340} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice">
          <Sky time={time} f={f} />
        </svg>
        <rect x={1240} y={170} width={460} height={340} fill="none" stroke={INK} strokeWidth={10} />
        <line x1={1470} y1={170} x2={1470} y2={510} stroke={INK} strokeWidth={8} />
        <line x1={1240} y1={340} x2={1700} y2={340} stroke={INK} strokeWidth={8} />
        <rect x={-W} y={GROUND} width={W * 3} height={H - GROUND + 600} fill={floor} stroke={INK} strokeWidth={5} />
        {setting === "casa" && (
          <g stroke={INK} strokeWidth={6}>
            <rect x={180} y={300} width={190} height={GROUND - 300} fill="#8a5a33" />
            <circle cx={340} cy={600} r={9} fill="#e0c060" />
            <rect x={560} y={260} width={180} height={130} fill="#fff" />
            <path d={`M580 370 l 40 -60 l 30 40 l 25 -30 l 45 50 Z`} fill="#7cc7a0" strokeWidth={4} />
          </g>
        )}
        {setting === "quarto" && (
          <g stroke={INK} strokeWidth={6}>
            <rect x={140} y={GROUND - 170} width={520} height={120} fill="#5b7fd1" />
            <rect x={140} y={GROUND - 250} width={40} height={250} fill="#8a5a33" />
            <rect x={140} y={GROUND - 210} width={150} height={60} rx={20} fill="#fff" />
            <rect x={700} y={GROUND - 140} width={110} height={140} fill="#8a5a33" />
          </g>
        )}
        {setting === "mercado" &&
          [120, 520, 920].map((sx, i) => (
            <g key={sx} stroke={INK} strokeWidth={5}>
              <rect x={sx} y={300} width={300} height={GROUND - 300} fill="#c9c9c0" />
              {[0, 1, 2, 3].map((r) =>
                [0, 1, 2, 3, 4].map((c) => (
                  <rect
                    key={`${r}${c}`}
                    x={sx + 15 + c * 56}
                    y={320 + r * 130}
                    width={44}
                    height={random(`m${i}${r}${c}`) < 0.35 ? 0 : 70}
                    fill={["#e85d4a", "#f2c14e", "#5da9e9", "#6cc070"][(r + c + i) % 4]}
                    strokeWidth={3}
                  />
                )),
              )}
            </g>
          ))}
        {setting === "abrigo" && (
          <g stroke={INK} strokeWidth={5}>
            {[0, 1, 2, 3].map((i) => (
              <line key={i} x1={0} y1={220 + i * 160} x2={1150} y2={220 + i * 160} stroke="rgba(0,0,0,0.15)" />
            ))}
            <rect x={150} y={360} width={420} height={18} fill="#6b4a2b" />
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <rect key={i} x={170 + i * 66} y={300} width={44} height={60} rx={4} fill={i % 2 ? "#d9d9d9" : "#e8553f"} strokeWidth={3} />
            ))}
            <line x1={900} y1={0} x2={900} y2={150} />
            <circle cx={900} cy={170} r={26} fill="#ffe680" />
          </g>
        )}
        {setting === "hospital" && (
          <g stroke={INK} strokeWidth={6}>
            <rect x={160} y={GROUND - 150} width={500} height={70} fill="#fff" />
            <line x1={170} y1={GROUND - 80} x2={170} y2={GROUND} />
            <line x1={650} y1={GROUND - 80} x2={650} y2={GROUND} />
            <rect x={820} y={230} width={140} height={140} fill="#fff" />
            <path d="M870 250 h40 v40 h40 v40 h-40 v40 h-40 v-40 h-40 v-40 h40 Z" fill="#e53935" strokeWidth={3} />
          </g>
        )}
        {setting === "escola" && (
          <g stroke={INK} strokeWidth={6}>
            <rect x={160} y={220} width={760} height={360} fill="#2f5d46" />
            <path d="M220 300 q 60 -40 120 0 t 120 0" stroke="#eee" strokeWidth={5} fill="none" />
            <text x={240} y={440} fontFamily={HAND} fontSize={64} fill="#f5f5f5" stroke="none">
              NÃO ABRA A PORTA
            </text>
          </g>
        )}
        {setting === "celeiro" && <BarnInterior ground={GROUND} t={f / 30} />}
        {night && <rect x={-W} y={-1400} width={W * 3} height={H + 2000} fill="rgba(10,14,40,0.35)" />}
      </g>
    );
  }

  // externos
  const groundColor = { rua: "#6b6b70", cidade: "#5e5e63", estrada: "#55565b", floresta: "#4f8a3c", telhado: "#7d6a5a", praia: "#ecd59a", fazenda: "#6f9a3f", milharal: "#6b5a3a" }[setting as "rua"] ?? "#6b6b70";
  const par = (k: number) => -((scroll * k) % (W * 1.0));
  return (
    <g>
      <Sky time={time} f={f} />
      {/* fundo distante */}
      {(setting === "cidade" || setting === "telhado" || setting === "rua") && (
        <g opacity={setting === "rua" ? 0.55 : 0.9}>
          {[0, 1].map((rep) => (
            <g key={rep} transform={`translate(${par(0.25) + rep * W} ${setting === "telhado" ? 120 : 0})`}>
              {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
                <Building key={i} x={i * 245 - 20} w={200} h={260 + random(`h${i}`) * 300} color={["#8d93a6", "#a2899c", "#7f9aa3", "#9a9283"][i % 4]} seed={`b${i}`} night={night} />
              ))}
              {/* fumaça */}
              <path d={`M${600} 380 q -40 -80 10 -150 q 50 -70 -10 -160`} stroke="rgba(70,70,70,0.45)" strokeWidth={60} fill="none" strokeLinecap="round" />
            </g>
          ))}
        </g>
      )}
      {setting === "estrada" && (
        <g>
          <path d="M0 640 L 300 420 L 620 600 L 980 380 L 1380 620 L 1700 450 L 1920 560 L 1920 820 L 0 820 Z" fill="#7a8aa8" stroke={INK} strokeWidth={5} opacity={0.85} />
        </g>
      )}
      {setting === "praia" && <rect x={0} y={560} width={W} height={260} fill="#3fa7d6" stroke={INK} strokeWidth={5} />}
      {/* chão */}
      <rect x={-W} y={GROUND - 60} width={W * 3} height={H - GROUND + 660} fill={groundColor} stroke={INK} strokeWidth={5} />
      {(setting === "rua" || setting === "cidade" || setting === "estrada") &&
        Array.from({ length: 10 }, (_, i) => {
          const span = W + 240;
          const x = ((((i * 240 - scroll * 1.2) % span) + span) % span) - 120;
          return <rect key={i} x={x} y={GROUND + 40} width={120} height={14} fill="#f2d24b" />;
        })}
      {setting === "rua" &&
        [0, 1].map((rep) => (
          <g key={rep} transform={`translate(${par(0.7) + rep * W} 0)`}>
            {[0, 1, 2, 3].map((i) => (
              <g key={i} stroke={INK} strokeWidth={6}>
                <rect x={60 + i * 480} y={GROUND - 380} width={360} height={320} fill={["#e8c29a", "#b7d3c3", "#e3b7b7", "#c9c2e8"][i]} />
                <path d={`M${40 + i * 480} ${GROUND - 380} L ${240 + i * 480} ${GROUND - 520} L ${440 + i * 480} ${GROUND - 380} Z`} fill="#8a4b3c" />
                <rect x={200 + i * 480} y={GROUND - 200} width={80} height={140} fill="#6b4a2b" />
                <rect x={90 + i * 480} y={GROUND - 320} width={80} height={70} fill={night ? "#3a4677" : "#cfe9ff"} />
              </g>
            ))}
            <g stroke={INK} strokeWidth={6}>
              <line x1={1780} y1={GROUND - 60} x2={1780} y2={GROUND - 420} />
              <path d={`M1780 ${GROUND - 420} q 50 -10 80 30`} fill="none" />
              <circle cx={1862} cy={GROUND - 382} r={16} fill={night ? "#ffe680" : "#ddd"} />
            </g>
          </g>
        ))}
      {setting === "floresta" &&
        [0, 1].map((rep) => (
          <g key={rep} transform={`translate(${par(0.6) + rep * W} 0)`}>
            {[0, 1, 2, 3, 4, 5, 6].map((i) => {
              const tx = i * 290 + 60;
              const th = 300 + random(`t${i}`) * 220;
              return (
                <g key={i} stroke={INK} strokeWidth={6}>
                  <rect x={tx - 22} y={GROUND - 60 - th} width={44} height={th} fill="#7a5230" />
                  <circle cx={tx} cy={GROUND - 60 - th} r={120 + random(`tr${i}`) * 50} fill={night ? "#244a2c" : "#3f8f4f"} />
                </g>
              );
            })}
          </g>
        ))}
      {setting === "telhado" && (
        <g stroke={INK} strokeWidth={6}>
          <rect x={1300} y={GROUND - 330} width={220} height={210} rx={30} fill="#9aa5ad" />
          <line x1={1330} y1={GROUND - 120} x2={1330} y2={GROUND - 60} />
          <line x1={1490} y1={GROUND - 120} x2={1490} y2={GROUND - 60} />
          <line x1={300} y1={GROUND - 60} x2={300} y2={GROUND - 360} />
          <path d={`M260 ${GROUND - 330} L 340 ${GROUND - 330} M270 ${GROUND - 300} L 330 ${GROUND - 300}`} />
        </g>
      )}
      {setting === "praia" && (
        <g stroke={INK} strokeWidth={6}>
          <path d={`M1500 ${GROUND - 60} q 30 -200 -20 -380`} fill="none" stroke="#7a5230" strokeWidth={26} />
          {[0, 1, 2, 3, 4].map((i) => (
            <path key={i} d={`M1480 ${GROUND - 440} q ${-160 + i * 80} ${-60 + Math.abs(i - 2) * 30} ${-220 + i * 110} ${40 + Math.abs(i - 2) * 30}`} fill="none" stroke="#3f8f4f" strokeWidth={22} />
          ))}
        </g>
      )}
      {(setting === "fazenda" || setting === "milharal") && <FarmOutdoor setting={setting} ground={GROUND} night={night} par={par} t={f / 30} />}
      {night && <rect x={-W} y={-1400} width={W * 3} height={H + 2000} fill="rgba(8,12,40,0.38)" />}
    </g>
  );
};

// ───────────────────────── efeitos ─────────────────────────

const Bubble: React.FC<{ x: number; y: number; text: string; appear: number; minX?: number; maxX?: number }> = ({ x, y, text, appear, minX = 40, maxX = W - 40 }) => {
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

const Burst: React.FC<{ x: number; y: number; text: string; k: number; color?: string }> = ({ x, y, text, k, color = "#ffd23f" }) => {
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

const Rain: React.FC<{ f: number }> = ({ f }) => (
  <g stroke="rgba(180,200,255,0.55)" strokeWidth={3}>
    {Array.from({ length: 90 }, (_, i) => {
      const x = (random(`rx${i}`) * W + f * 4) % W;
      const y = (random(`ry${i}`) * H + f * 38) % H;
      return <line key={i} x1={x} y1={y} x2={x - 10} y2={y + 34} />;
    })}
  </g>
);

const Confetti: React.FC<{ f: number }> = ({ f }) => (
  <g>
    {Array.from({ length: 60 }, (_, i) => {
      const x = random(`cx${i}`) * W + sin(f / 10 + i) * 30;
      const y = ((random(`cy${i}`) * H + f * (6 + random(`cv${i}`) * 6)) % (H + 40)) - 40;
      return <rect key={i} x={x} y={y} width={16} height={9} fill={["#ff595e", "#ffca3a", "#8ac926", "#1982c4", "#6a4c93"][i % 5]} transform={`rotate(${f * 6 + i * 40} ${x} ${y})`} />;
    })}
  </g>
);

// ───────────────────────── cena ─────────────────────────

const DEFAULT_STICK: StickScene = { setting: "rua", action: "parado", time: "manha", zombies: 0, props: [], mood: "calmo" };

function faceFor(action: Action, mood: StickScene["mood"]): Face {
  if (action === "dormir") return "dormindo";
  if (action === "assustado" || action === "fugir" || mood === "panico") return "medo";
  if (action === "lutar" || action === "barricar") return "bravo";
  if (action === "comemorar" || mood === "triunfo" || mood === "alivio" || mood === "engracado") return "feliz";
  return "neutro";
}

const StickWorld: React.FC<{ scene: RenderScene; s: StickScene }> = ({ scene, s }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { vertical } = useLayout();
  const t = frame / fps;
  const dur = scene.durationInFrames / fps;
  const outdoor = !["casa", "quarto", "mercado", "abrigo", "hospital", "escola", "celeiro"].includes(s.setting);
  const threat = s.threat ?? "zumbi";
  const running = s.action === "correr" || s.action === "fugir";
  const driving = s.action === "dirigir";
  const scroll = (running ? 22 : driving ? 30 : 0) * frame;
  const night = s.time === "noite";

  // posição do boneco
  let heroX = 860;
  if (s.action === "andar") heroX = interpolate(t, [0, dur], [460, 1250]);
  else if (s.action === "procurar") heroX = interpolate(t, [0, dur], [620, 1080]);
  else if (running) heroX = 1020;
  else if (s.action === "esconder" || s.action === "espiar") heroX = 760;
  else if (s.action === "barricar") heroX = outdoor ? 860 : 1120;
  const dir = 1;
  const pose = heroPose(s.action, t);
  let body = solve(pose, heroX, dir);
  // deitado: na cama (quarto/hospital) ou no chão; "acordar" levanta da cama até ficar em pé ao lado
  const bed = s.setting === "quarto" ? { x: 450, y: GROUND - 170 } : s.setting === "hospital" ? { x: 470, y: GROUND - 150 } : null;
  let rot = 0;
  let lieDx = 0;
  let lieDy = 0;
  if (s.action === "dormir" || s.action === "acordar") {
    if (bed) heroX = s.action === "acordar" ? 760 : bed.x;
    body = solve(heroPose("parado", t), heroX, dir, GROUND);
    const k = s.action === "acordar" ? interpolate(t, [0.6, Math.min(3.2, dur * 0.6)], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) : 0;
    const restX = bed ? bed.x : heroX;
    const restY = bed ? bed.y - 14 : GROUND - 16;
    rot = -90 * (1 - k);
    lieDx = (restX - body.hip[0]) * (1 - k);
    lieDy = (restY - body.hip[1]) * (1 - k);
  } else if (s.action === "cair") {
    body = solve(heroPose("parado", t), heroX, dir, GROUND);
    rot = interpolate(t, [0.3, 0.9], [0, 88], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  }

  // zumbis (dentro de casa, só aparecem "dentro" quando a ação é com eles; senão, lá fora, pela janela)
  const zombiesOutside = !outdoor && !["lutar", "esconder", "espiar", "fugir", "correr", "procurar", "cair"].includes(s.action);
  const nz = zombiesOutside ? 0 : Math.max(0, Math.min(6, Math.round(s.zombies)));
  const nzWindow = zombiesOutside ? Math.max(0, Math.min(6, Math.round(s.zombies))) : 0;
  const zombies = Array.from({ length: nz }, (_, i) => {
    const depth = i % 3 === 0 ? 1 : i % 3 === 1 ? 0.86 : 0.93;
    let zx: number;
    const attacking = s.action === "lutar" && i === 0;
    if (running) zx = heroX - 420 - i * 180 + sin(t * 2 + i) * 30 - interpolate(t, [0, dur], [0, 120]);
    else if (s.action === "lutar") zx = i === 0 ? heroX + 230 + (((t % 0.9) / 0.9 > 0.6 ? 40 : 0) as number) : heroX + 420 + i * 160;
    else if (s.action === "esconder" || s.action === "espiar") zx = interpolate(t, [0, dur], [1700 + i * 160, 1080 + i * 160]);
    else if (s.action === "dirigir") zx = 1900 + i * 200 - frame * 30;
    else zx = Math.max(heroX + 320 + i * 150, 1780 + i * 170 - t * 55);
    return { zx, depth, attacking, phase: i * 1.7 };
  });

  // câmera: aproxima devagar; treme no pânico
  const zoom = interpolate(frame, [0, scene.durationInFrames], [1, 1.07]);
  const shake = s.mood === "panico" || s.action === "assustado" ? [sin(frame * 1.9) * 7, sin(frame * 2.3) * 5] : [0, 0];
  const focusX = rot ? heroX : body.hip[0];
  const camera = `translate(${focusX} ${GROUND - 200}) scale(${zoom}) translate(${-focusX + shake[0]} ${-(GROUND - 200) + shake[1]})`;

  const cover = s.action === "esconder" || s.action === "espiar";
  const coverX = heroX + 150;
  const has = (p: string) => s.props.includes(p as never);
  const holding = s.action === "barricar" ? "martelo" : s.action === "comer" ? "comida" : s.action === "procurar" && has("mapa") ? "mapa" : has("radio") && s.action === "falar" ? "radio" : has("garrafa") && s.action === "parado" ? "garrafa" : null;
  const showBat = has("taco") && !rot && !["comer", "dirigir", "barricar"].includes(s.action);
  const showLight = has("lanterna") && !rot && !holding && !showBat;

  // batida do taco
  const hitPhase = (t % 0.9) / 0.9;
  const pow = s.action === "lutar" ? interpolate(hitPhase, [0.6, 0.68, 0.85], [0, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) : 0;

  // vertical: janela de ~860 px do mundo que segue o boneco (o céu continua para cima)
  const VW = 880;
  const VH = (VW * 1920) / 1080;
  const lying = (s.action === "dormir" || s.action === "acordar") && bed;
  const camX = Math.max(VW / 2, Math.min(W - VW / 2, lying ? bed.x + 120 : (rot ? heroX : body.hip[0]) + (running ? -120 : 60)));
  const viewBox = vertical ? `${camX - VW / 2} ${H + 70 - VH} ${VW} ${VH}` : `0 0 ${W} ${H}`;
  const viewMin = vertical ? camX - VW / 2 + 24 : 40;
  const viewMax = vertical ? camX + VW / 2 - 24 : W - 40;
  const say = s.say?.trim() ?? "";
  const sayAppear = interpolate(frame, [12, 22], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });

  return (
    <svg width="100%" height="100%" viewBox={viewBox} preserveAspectRatio="xMidYMid slice" style={{ position: "absolute", inset: 0, filter: s.mood === "triste" ? "saturate(0.6)" : undefined }}>
      <g transform={camera}>
        <Backdrop setting={s.setting} time={s.time} f={frame} scroll={scroll} />
        {/* zumbis lá fora, vistos pela janela */}
        {nzWindow > 0 && (
          <g>
            <defs>
              <clipPath id="winclip">
                <rect x={1245} y={175} width={450} height={330} />
              </clipPath>
            </defs>
            <g clipPath="url(#winclip)">
              {Array.from({ length: nzWindow }, (_, i) => {
                const zx = 1270 + ((i * 97 + t * (14 + i * 3)) % 430);
                return (
                  <g key={`zw${i}`} transform={`translate(${zx} 540) scale(0.42) translate(${-zx} ${-GROUND})`}>
                    {threat === "zumbi" ? (
                      <Figure b={solve(zombiePose(t, i * 1.3, false), zx, i % 2 ? 1 : -1)} dir={i % 2 ? 1 : -1} color={ZINK} headFill="#9fc495" face="zumbi" t={t} />
                    ) : (
                      <ThreatFigure kind={threat} x={zx} ground={GROUND} t={t} phase={i * 1.3} depth={1} dir={i % 2 ? 1 : -1} />
                    )}
                  </g>
                );
              })}
            </g>
            {s.action === "barricar" && <Burst x={1470} y={150} text="BAM!" k={interpolate((t % 1.1) / 1.1, [0.1, 0.2, 0.45], [0, 0.55, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })} color="#c8ffa8" />}
          </g>
        )}
        {/* carro (cenário ou dirigindo) */}
        {has("carro") && !driving && outdoor && <Car x={running ? 1500 - (scroll % 2600) : 1450} wreck={s.mood !== "triunfo"} color="#c0504d" />}
        {/* zumbis atrás */}
        {zombies
          .filter((z) => z.depth < 1)
          .map((z, i) => (
            <g key={`zb${i}`} transform={`translate(${z.zx} ${GROUND}) scale(${z.depth}) translate(${-z.zx} ${-GROUND - 40})`}>
              {threat === "zumbi" ? (
                <Figure b={solve(zombiePose(t, z.phase, z.attacking), z.zx, -1)} dir={-1} color={ZINK} headFill="#9fc495" face="zumbi" t={t} opacity={0.9} />
              ) : (
                <ThreatFigure kind={threat} x={z.zx} ground={GROUND + 40} t={t} phase={z.phase} depth={1} dir={-1} />
              )}
            </g>
          ))}
        {/* boneco */}
        {driving ? (
          <g>
            <Car x={900} color="#3f7fd9" wheelSpin={frame * 25} />
            <circle cx={930} cy={GROUND - 245} r={HEAD_R} fill="#fff" stroke={INK} strokeWidth={7} />
            <path d={`M${930 - HEAD_R + 2} ${GROUND - 255} Q ${930} ${GROUND - 271} ${930 + HEAD_R - 2} ${GROUND - 255} L ${930 + HEAD_R - 4} ${GROUND - 246} Q ${930} ${GROUND - 260} ${930 - HEAD_R + 4} ${GROUND - 246} Z`} fill="#e0352b" />
            <circle cx={942} cy={GROUND - 250} r={4.5} fill={INK} />
            <circle cx={962} cy={GROUND - 250} r={4.5} fill={INK} />
          </g>
        ) : (
          <g
            transform={
              s.action === "cair"
                ? `rotate(${rot} ${heroX} ${GROUND - 4})`
                : rot
                  ? `translate(${lieDx} ${lieDy}) rotate(${rot} ${body.hip[0]} ${body.hip[1]})`
                  : undefined
            }
          >
            {has("mochila") && <Backpack b={body} dir={dir} />}
            <Figure b={body} dir={dir} face={faceFor(s.action, s.mood)} bandana look={s.look} t={t} />
            {showBat && <Bat b={body} />}
            {showLight && <Flashlight b={body} dir={dir} night={night || s.setting === "abrigo"} />}
            {holding && <HandItem b={body} kind={holding} />}
          </g>
        )}
        {s.action === "barricar" && (
          <g stroke={INK} strokeWidth={6}>
            {[0, 1, 2].map((i) => {
              const k = interpolate(t, [i * 1.2 + 0.3, i * 1.2 + 0.6], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
              const bx = outdoor ? heroX + 170 : 1240;
              const byy = outdoor ? GROUND - 330 + i * 90 : 200 + i * 110;
              return <rect key={i} x={bx - 20} y={byy} width={outdoor ? 260 : 500} height={46} fill="#b98a52" transform={`rotate(${(i - 1) * 7} ${bx + 120} ${byy})`} opacity={k} />;
            })}
          </g>
        )}
        {cover && (["floresta", "praia", "milharal", "fazenda"].includes(s.setting) ? <Bush x={coverX} /> : outdoor ? <Car x={coverX + 60} wreck color="#8a8f99" /> : <Crate x={coverX} />)}
        {/* zumbis na frente */}
        {zombies
          .filter((z) => z.depth === 1)
          .map((z, i) => (
            threat === "zumbi" ? (
              <Figure key={`zf${i}`} b={solve(zombiePose(t, z.phase, z.attacking), z.zx, -1)} dir={-1} color={ZINK} headFill="#9fc495" face="zumbi" t={t} />
            ) : (
              <ThreatFigure key={`zf${i}`} kind={threat} x={z.zx} ground={GROUND} t={t} phase={z.phase} depth={1} dir={-1} />
            )
          ))}
        {/* efeitos */}
        {s.action === "lutar" && <Burst x={heroX + 220} y={GROUND - 330} text="POW!" k={pow} />}
        {s.action === "assustado" && <Burst x={body.head[0] - 120} y={body.head[1] - 40} text="!" k={interpolate(frame, [4, 12], [0, 0.7], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })} color="#ff6b6b" />}
        {s.action === "barricar" && <Burst x={heroX + 120} y={GROUND - 420} text="TOC!" k={interpolate((t % 0.5) / 0.5, [0.55, 0.65, 0.95], [0, 0.6, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })} color="#fff3b0" />}
        {s.action === "pensar" && (
          <g>
            <circle cx={body.head[0] + 70} cy={body.head[1] - 70} r={12} fill="#fff" stroke={INK} strokeWidth={4} />
            <circle cx={body.head[0] + 100} cy={body.head[1] - 120} r={44} fill="#fff" stroke={INK} strokeWidth={5} />
            <text x={body.head[0] + 100} y={body.head[1] - 102} textAnchor="middle" fontFamily={BANG} fontSize={58} fill={INK}>
              ?
            </text>
          </g>
        )}
        {s.action === "dormir" &&
          [0, 1, 2].map((i) => {
            const k = ((t + i * 0.7) % 2.1) / 2.1;
            return (
              <text key={i} x={(bed ? bed.x - 170 : heroX - 150) + k * 60} y={(bed ? bed.y : GROUND) - 70 - k * 160} fontFamily={BANG} fontSize={40 + k * 30} fill={INK} opacity={1 - k}>
                Z
              </text>
            );
          })}
        {s.action === "cair" && t > 0.8 && t < 1.8 && (
          <g fill="rgba(160,140,120,0.6)">
            {[0, 1, 2, 3].map((i) => (
              <circle key={i} cx={heroX - 120 + i * 60} cy={GROUND - 20} r={interpolate(t, [0.8, 1.8], [10, 40]) - i * 4} />
            ))}
          </g>
        )}
        {say && !rot && !driving && <Bubble x={body.head[0]} y={body.head[1] - HEAD_R} text={say} appear={sayAppear} minX={viewMin} maxX={viewMax} />}
      </g>
      {s.mood === "triste" && <Rain f={frame} />}
      {(s.mood === "triunfo" || s.action === "comemorar") && <Confetti f={frame} />}
      {/* vinheta */}
      <defs>
        <radialGradient id="vig" cx="0.5" cy="0.5" r="0.75">
          <stop offset="0.6" stopColor="rgba(0,0,0,0)" />
          <stop offset="1" stopColor={s.mood === "panico" ? `rgba(140,0,0,${0.45 + sin(frame / 4) * 0.12})` : s.mood === "tenso" ? "rgba(0,0,0,0.5)" : "rgba(0,0,0,0.28)"} />
        </radialGradient>
      </defs>
      <rect x={-W} y={-1400} width={W * 3} height={H + 2000} fill="url(#vig)" />
    </svg>
  );
};

const TIME_LABEL: Record<Time, string> = { amanhecer: "AMANHECER", manha: "MANHÃ", tarde: "TARDE", entardecer: "FIM DE TARDE", noite: "NOITE" };

const Hud: React.FC<{ s: StickScene }> = ({ s }) => {
  const { vertical } = useLayout();
  const night = s.time === "noite";
  return (
    <div
      style={{
        position: "absolute",
        left: vertical ? 40 : 48,
        top: vertical ? 120 : 40,
        display: "flex",
        alignItems: "center",
        gap: 14,
        padding: "10px 22px 8px",
        borderRadius: 999,
        background: "rgba(255,255,255,0.92)",
        border: `5px solid ${INK}`,
        fontFamily: BANG,
        fontSize: 40,
        color: INK,
        letterSpacing: 2,
        boxShadow: "0 6px 0 rgba(0,0,0,0.25)",
      }}
    >
      <span style={{ fontSize: 36 }}>{night ? "🌙" : "☀️"}</span>
      {s.label ? `${s.label.toUpperCase()}${s.clock ? ` · ${s.clock}` : ""}` : s.clock ? s.clock : TIME_LABEL[s.time]}
    </div>
  );
};

/** Outros tipos de cena (texto) no estilo palitinho: placa de madeira sobre um cenário calmo. */
const Sign: React.FC<{ scene: RenderScene }> = ({ scene }) => {
  const v = scene.visual;
  const text = v.heading || v.quoteText || v.statValue || scene.chapterTitle;
  const sub = v.items?.join(" • ") || v.statLabel || (v.quoteAuthor ? `— ${v.quoteAuthor}` : "");
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
      <div style={{ background: "#c8955a", border: `8px solid ${INK}`, borderRadius: 18, padding: "40px 70px", maxWidth: "80%", transform: "rotate(-2deg)", boxShadow: "0 14px 0 rgba(0,0,0,0.3)" }}>
        <div style={{ fontFamily: BANG, fontSize: fitFont(text, 120, 60, 18), color: INK, textAlign: "center", letterSpacing: 2 }}>{text}</div>
        {sub && <div style={{ fontFamily: HAND, fontSize: 48, color: INK, textAlign: "center", marginTop: 10 }}>{sub}</div>}
      </div>
    </AbsoluteFill>
  );
};

/** Cena do NARRADOR: o Espantalho no milharal, falando com o público (boca mexe enquanto há narração). */
const NarratorScene: React.FC<{ scene: RenderScene; s: StickScene }> = ({ scene, s }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { vertical } = useLayout();
  const t = frame / fps;
  const talking = frame < scene.speechFrames;
  const zoom = interpolate(frame, [0, scene.durationInFrames], [1, 1.08]);
  const time = s.time === "manha" || s.time === "tarde" ? "entardecer" : s.time;
  return (
    <svg width="100%" height="100%" viewBox={vertical ? `520 ${H + 70 - 1564} 880 1564` : `0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" style={{ position: "absolute", inset: 0 }}>
      <g transform={`translate(960 ${GROUND - 300}) scale(${zoom}) translate(-960 ${-(GROUND - 300)})`}>
        <Backdrop setting="milharal" time={time} f={frame} scroll={0} />
        <Scarecrow x={960} ground={GROUND - 20} scale={1.05} t={t} talking={talking} crows={2} />
        {Array.from({ length: 3 }, (_, i) => (
          <g key={i} transform={`translate(${((frame * (2 + i) + i * 600) % 2400) - 200} ${160 + i * 70})`}>
            <path d={`M-20 0 q 10 ${-10 - Math.sin(t * 12 + i) * 8} 20 0 q 10 ${-10 - Math.sin(t * 12 + i) * 8} 20 0`} stroke="#111" strokeWidth={5} fill="none" />
          </g>
        ))}
      </g>
      <defs>
        <radialGradient id="nvig" cx="0.5" cy="0.45" r="0.7">
          <stop offset="0.55" stopColor="rgba(0,0,0,0)" />
          <stop offset="1" stopColor="rgba(0,0,10,0.6)" />
        </radialGradient>
      </defs>
      <rect x={-W} y={-1400} width={W * 3} height={H + 2000} fill="url(#nvig)" />
    </svg>
  );
};

const Scene: React.FC<{ scene: RenderScene; video: VideoProps }> = ({ scene }) => {
  const s = scene.visual.stick ?? null;
  const { vertical } = useLayout();
  const frame = useCurrentFrame();
  if (s?.narrator)
    return (
      <AbsoluteFill style={{ background: "#141a33" }}>
        <NarratorScene scene={scene} s={s} />
      </AbsoluteFill>
    );
  return (
    <AbsoluteFill style={{ background: "#9fd3ff" }}>
      <AbsoluteFill style={s?.flashback ? { filter: "sepia(0.8) contrast(1.08) brightness(0.92) saturate(0.8)" } : undefined}>
        <StickWorld scene={scene} s={s ?? DEFAULT_STICK} />
      </AbsoluteFill>
      {s?.flashback && <FlashbackOverlay narratorTalking={frame < scene.speechFrames} vertical={vertical} />}
      {s ? <Hud s={s} /> : <Sign scene={scene} />}
    </AbsoluteFill>
  );
};

const CaptionBox: React.FC<{ text: string }> = ({ text }) => (
  <AbsoluteFill style={{ justifyContent: "flex-end", alignItems: "center", paddingBottom: 44 }}>
    <div style={{ fontFamily: HAND, fontSize: 52, color: INK, background: "rgba(255,255,255,0.94)", border: `5px solid ${INK}`, padding: "6px 30px", borderRadius: 22, maxWidth: 1600, textAlign: "center", lineHeight: 1.2 }}>
      {text}
    </div>
  </AbsoluteFill>
);

export const palitinho: StyleDef = {
  background: "#9fd3ff",
  nativeVertical: true,
  shortCaptionY: 0.17,
  shortFont: BANG,
  accent: "#ffd23f",
  Scene,
  Captions: ({ captions }) => <Captions captions={captions} render={(t) => <CaptionBox text={t} />} />,
};
