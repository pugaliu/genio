// Biblioteca do palitinho — objetos: os da mão do boneco e os do cenário (caixote, arbusto, carro).
import React from "react";
import { GROUND, INK, type Body } from "./core";

export const Bat: React.FC<{ b: Body }> = ({ b }) => {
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

export const Backpack: React.FC<{ b: Body; dir: number }> = ({ b, dir }) => {
  const mx = (b.hip[0] + b.sh[0]) / 2 - dir * 26;
  const my = (b.hip[1] + b.sh[1]) / 2 - 4;
  return <rect x={mx - 22} y={my - 38} width={44} height={70} rx={12} fill="#3c7a54" stroke={INK} strokeWidth={5} />;
};

export const Flashlight: React.FC<{ b: Body; dir: number; night: boolean }> = ({ b, dir, night }) => {
  const [x, y] = b.rh;
  return (
    <g>
      {night && <path d={`M${x} ${y} L ${x + dir * 640} ${y - 150} L ${x + dir * 640} ${y + 170} Z`} fill="rgba(255,240,170,0.28)" />}
      <rect x={x - 10} y={y - 9} width={30} height={18} rx={4} fill="#ffd54a" stroke={INK} strokeWidth={4} transform={`rotate(${dir > 0 ? -8 : 188} ${x} ${y})`} />
    </g>
  );
};

export const HandItem: React.FC<{ b: Body; kind: string }> = ({ b, kind }) => {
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

export const Crate: React.FC<{ x: number }> = ({ x }) => (
  <g stroke={INK} strokeWidth={6} strokeLinejoin="round">
    <rect x={x - 110} y={GROUND - 190} width={220} height={190} fill="#b98a52" />
    <path d={`M${x - 110} ${GROUND - 190} L ${x + 110} ${GROUND} M${x + 110} ${GROUND - 190} L ${x - 110} ${GROUND}`} fill="none" />
  </g>
);

export const Bush: React.FC<{ x: number }> = ({ x }) => (
  <g stroke={INK} strokeWidth={6} fill="#3e8a4a">
    <circle cx={x - 80} cy={GROUND - 70} r={80} />
    <circle cx={x + 40} cy={GROUND - 100} r={105} />
    <circle cx={x + 140} cy={GROUND - 60} r={70} />
  </g>
);

export const Car: React.FC<{ x: number; color?: string; wreck?: boolean; wheelSpin?: number }> = ({ x, color = "#4d7cc7", wreck, wheelSpin = 0 }) => (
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
