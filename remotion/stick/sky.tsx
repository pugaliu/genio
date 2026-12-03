// Biblioteca do palitinho — céu (5 horários, sol/lua, estrelas, nuvens) e prédios (usados por vários cenários).
import React from "react";
import { random } from "remotion";
import { GROUND, H, INK, W, sin, type Time } from "./core";

export const SKY: Record<Time, string[]> = {
  amanhecer: ["#7f8bd6", "#ffb38a", "#ffe2b8"],
  manha: ["#7cc3ff", "#c9e9ff", "#eef8ff"],
  tarde: ["#4fa3f7", "#a9d4ff", "#dff0ff"],
  entardecer: ["#3b3779", "#e0637a", "#ffb067"],
  noite: ["#050822", "#0f1a45", "#1f2d63"],
};

export const Sky: React.FC<{ time: Time; f: number }> = ({ time, f }) => {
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

export const Building: React.FC<{ x: number; w: number; h: number; color: string; seed: string; night: boolean }> = ({ x, w, h, color, seed, night }) => {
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
