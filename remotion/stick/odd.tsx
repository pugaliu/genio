// Biblioteca do palitinho — estranhezas do "mundo estranho" que ficam no céu e no ar: olhos, segunda lua e chuva de coisas.
// (gigante, minúsculo, clones, flutuar, mundo de ponta-cabeça, cores trocadas e cabeça solta ficam em world.tsx)
import React from "react";
import { random } from "remotion";
import type { StickDrawing } from "../types";
import { GROUND, INK, sin } from "./core";
import { Icon } from "./drawings";
import { spring } from "../ease";

export const SkyEyes: React.FC<{ min: number; max: number; top: number; vertical: boolean; t: number; hx: number }> = ({ min, max, top, vertical, t, hx }) => {
  const w = max - min;
  const at: [number, number, number][] = vertical ? [[0.2, 0.36, 1], [0.8, 0.02, 1.15], [0.14, 1.05, 0.7], [0.86, 0.9, 0.75]] : [[0.12, 0.35, 1], [0.5, 0.05, 1.25], [0.88, 0.4, 1], [0.3, 0, 0.7], [0.7, 0.1, 0.7]];
  return (
    <g>
      {at.map(([u, v, k], i) => {
        const x = min + u * w;
        const y = top + 60 + v * 420;
        const open = Math.max(0.03, Math.min(1, spring(t - 0.4 - i * 0.22))) * ((t + i * 1.3) % 3.6 < 0.14 ? 0.06 : 1);
        const dx = Math.max(-26, Math.min(26, (hx - x) / 14));
        return (
          <g key={i} transform={`translate(${x} ${y}) scale(${k} ${(k * open).toFixed(3)})`}>
            <path d="M-104 0 Q 0 -92 104 0 Q 0 92 -104 0 Z" fill="#fff8ee" stroke={INK} strokeWidth={9} strokeLinejoin="round" />
            <circle cx={dx} cy={12} r={40} fill="#c2334b" stroke={INK} strokeWidth={5} />
            <circle cx={dx * 1.12} cy={15} r={19} fill={INK} />
            <circle cx={dx * 1.12 - 9} cy={5} r={7} fill="#fff" />
          </g>
        );
      })}
    </g>
  );
};

export const SecondMoon: React.FC<{ x: number; y: number; t: number }> = ({ x, y, t }) => (
  <g transform={`translate(${x + sin(t * 0.4) * 10} ${y}) scale(${Math.max(0, spring(t - 0.3))})`}>
    <circle r={118} fill="#e58fb4" stroke={INK} strokeWidth={8} />
    <circle cx={-36} cy={-28} r={22} fill="#cc6f98" />
    <circle cx={42} cy={20} r={30} fill="#cc6f98" />
    <circle cx={-14} cy={56} r={14} fill="#cc6f98" />
  </g>
);

const Fish: React.FC<{ c: string }> = ({ c }) => (
  <g stroke={INK} strokeWidth={5} strokeLinejoin="round">
    <path d="M26 0 L 56 -22 L 56 22 Z" fill={c} />
    <ellipse rx={36} ry={22} fill={c} />
    <circle cx={-18} cy={-5} r={4} fill={INK} stroke="none" />
  </g>
);

export const FallingThings: React.FC<{ min: number; max: number; top: number; t: number; drawings: StickDrawing[] }> = ({ min, max, top, t, drawings }) => (
  <g>
    {Array.from({ length: 20 }, (_, i) => {
      const r = (k: string) => random(`fall-${i}-${k}`);
      const h = GROUND - top + 160;
      const y = top - 80 + ((t * (330 + 260 * r("v")) + r("o") * h) % h);
      const x = min + r("x") * (max - min);
      const d = drawings[i % Math.max(1, drawings.length)];
      return (
        <g key={i} transform={`translate(${x} ${y}) rotate(${(t * (60 + 140 * r("s")) * (i % 2 ? 1 : -1)).toFixed(1)})`}>
          {d ? <Icon d={d} x={0} y={0} size={84} /> : <Fish c={["#ff9f43", "#4fb0a5", "#e2574c"][i % 3]} />}
        </g>
      );
    })}
  </g>
);
