// Biblioteca do palitinho — cenários fechados: cor da parede, do chão e os móveis de cada um.
// (A janela com o céu do horário e o escurecer da noite são comuns a todos, em settings/index.tsx.)
import React from "react";
import { random } from "remotion";
import { GROUND, HAND, INK } from "../core";
import { BarnInterior } from "./farm";

export type IndoorDef = { wall: string; floor: string; Furniture?: React.FC<{ f: number }> };

const Casa: React.FC = () => (
  <g stroke={INK} strokeWidth={6}>
    <rect x={180} y={300} width={190} height={GROUND - 300} fill="#8a5a33" />
    <circle cx={340} cy={600} r={9} fill="#e0c060" />
    <rect x={560} y={260} width={180} height={130} fill="#fff" />
    <path d={`M580 370 l 40 -60 l 30 40 l 25 -30 l 45 50 Z`} fill="#7cc7a0" strokeWidth={4} />
  </g>
);

const Quarto: React.FC = () => (
  <g stroke={INK} strokeWidth={6}>
    <rect x={140} y={GROUND - 170} width={520} height={120} fill="#5b7fd1" />
    <rect x={140} y={GROUND - 250} width={40} height={250} fill="#8a5a33" />
    <rect x={140} y={GROUND - 210} width={150} height={60} rx={20} fill="#fff" />
    <rect x={700} y={GROUND - 140} width={110} height={140} fill="#8a5a33" />
  </g>
);

const Mercado: React.FC = () => (
  <>
    {[120, 520, 920].map((sx, i) => (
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
  </>
);

const Abrigo: React.FC = () => (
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
);

const Hospital: React.FC = () => (
  <g stroke={INK} strokeWidth={6}>
    <rect x={160} y={GROUND - 150} width={500} height={70} fill="#fff" />
    <line x1={170} y1={GROUND - 80} x2={170} y2={GROUND} />
    <line x1={650} y1={GROUND - 80} x2={650} y2={GROUND} />
    <rect x={820} y={230} width={140} height={140} fill="#fff" />
    <path d="M870 250 h40 v40 h40 v40 h-40 v40 h-40 v-40 h-40 v-40 h40 Z" fill="#e53935" strokeWidth={3} />
  </g>
);

const Escola: React.FC = () => (
  <g stroke={INK} strokeWidth={6}>
    <rect x={160} y={220} width={760} height={360} fill="#2f5d46" />
    <path d="M220 300 q 60 -40 120 0 t 120 0" stroke="#eee" strokeWidth={5} fill="none" />
    <text x={240} y={440} fontFamily={HAND} fontSize={64} fill="#f5f5f5" stroke="none">
      NÃO ABRA A PORTA
    </text>
  </g>
);

export const INDOOR_SETTINGS: Record<string, IndoorDef> = {
  casa: { wall: "#f2d9b0", floor: "#a8743f", Furniture: Casa },
  quarto: { wall: "#cfe0f5", floor: "#b88a5c", Furniture: Quarto },
  mercado: { wall: "#f0f0e6", floor: "#d0d0c8", Furniture: Mercado },
  abrigo: { wall: "#9aa0a6", floor: "#6d7177", Furniture: Abrigo },
  hospital: { wall: "#e3f2ee", floor: "#cfd8d6", Furniture: Hospital },
  escola: { wall: "#f5e7c8", floor: "#b07a48", Furniture: Escola },
  celeiro: { wall: "#8a5a36", floor: "#c9a25a", Furniture: ({ f }) => <BarnInterior ground={GROUND} t={f / 30} /> },
};
