// Biblioteca do palitinho — cenários abertos: cor do chão, o que fica LONGE (atrás do chão) e o que fica PERTO
// (na frente do chão, atrás dos personagens). `par(k)` desloca as camadas quando o boneco corre (parallax).
import React from "react";
import { random } from "remotion";
import { GROUND, INK, W } from "../core";
import { Building } from "../sky";
import { FarmOutdoor } from "./farm";

export type OutdoorCtx = { night: boolean; par: (k: number) => number; f: number; scroll: number };
export type OutdoorDef = { ground: string; Far?: React.FC<OutdoorCtx>; Near?: React.FC<OutdoorCtx>; roadStripes?: boolean };

/** Prédios ao longe (com fumaça). `y` = deslocamento vertical (telhado: mais baixo). */
const Skyline: React.FC<OutdoorCtx & { opacity: number; y: number }> = ({ night, par, opacity, y }) => (
  <g opacity={opacity}>
    {[0, 1].map((rep) => (
      <g key={rep} transform={`translate(${par(0.25) + rep * W} ${y})`}>
        {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
          <Building key={i} x={i * 245 - 20} w={200} h={260 + random(`h${i}`) * 300} color={["#8d93a6", "#a2899c", "#7f9aa3", "#9a9283"][i % 4]} seed={`b${i}`} night={night} />
        ))}
        {/* fumaça */}
        <path d={`M${600} 380 q -40 -80 10 -150 q 50 -70 -10 -160`} stroke="rgba(70,70,70,0.45)" strokeWidth={60} fill="none" strokeLinecap="round" />
      </g>
    ))}
  </g>
);

const StreetHouses: React.FC<OutdoorCtx> = ({ night, par }) => (
  <>
    {[0, 1].map((rep) => (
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
  </>
);

const Rooftop: React.FC = () => (
  <g stroke={INK} strokeWidth={6}>
    <rect x={1300} y={GROUND - 330} width={220} height={210} rx={30} fill="#9aa5ad" />
    <line x1={1330} y1={GROUND - 120} x2={1330} y2={GROUND - 60} />
    <line x1={1490} y1={GROUND - 120} x2={1490} y2={GROUND - 60} />
    <line x1={300} y1={GROUND - 60} x2={300} y2={GROUND - 360} />
    <path d={`M260 ${GROUND - 330} L 340 ${GROUND - 330} M270 ${GROUND - 300} L 330 ${GROUND - 300}`} />
  </g>
);

const Mountains: React.FC = () => (
  <g>
    <path d="M0 640 L 300 420 L 620 600 L 980 380 L 1380 620 L 1700 450 L 1920 560 L 1920 820 L 0 820 Z" fill="#7a8aa8" stroke={INK} strokeWidth={5} opacity={0.85} />
  </g>
);

const Forest: React.FC<OutdoorCtx> = ({ night, par }) => (
  <>
    {[0, 1].map((rep) => (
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
  </>
);

const Sea: React.FC = () => <rect x={0} y={560} width={W} height={260} fill="#3fa7d6" stroke={INK} strokeWidth={5} />;

const Palm: React.FC = () => (
  <g stroke={INK} strokeWidth={6}>
    <path d={`M1500 ${GROUND - 60} q 30 -200 -20 -380`} fill="none" stroke="#7a5230" strokeWidth={26} />
    {[0, 1, 2, 3, 4].map((i) => (
      <path key={i} d={`M1480 ${GROUND - 440} q ${-160 + i * 80} ${-60 + Math.abs(i - 2) * 30} ${-220 + i * 110} ${40 + Math.abs(i - 2) * 30}`} fill="none" stroke="#3f8f4f" strokeWidth={22} />
    ))}
  </g>
);

export const OUTDOOR_SETTINGS: Record<string, OutdoorDef> = {
  rua: { ground: "#6b6b70", roadStripes: true, Far: (c) => <Skyline {...c} opacity={0.55} y={0} />, Near: StreetHouses },
  cidade: { ground: "#5e5e63", roadStripes: true, Far: (c) => <Skyline {...c} opacity={0.9} y={0} /> },
  telhado: { ground: "#7d6a5a", Far: (c) => <Skyline {...c} opacity={0.9} y={120} />, Near: Rooftop },
  estrada: { ground: "#55565b", roadStripes: true, Far: Mountains },
  floresta: { ground: "#4f8a3c", Near: Forest },
  praia: { ground: "#ecd59a", Far: Sea, Near: Palm },
  fazenda: { ground: "#6f9a3f", Near: ({ night, par, f }) => <FarmOutdoor setting="fazenda" ground={GROUND} night={night} par={par} t={f / 30} /> },
  milharal: { ground: "#6b5a3a", Near: ({ night, par, f }) => <FarmOutdoor setting="milharal" ground={GROUND} night={night} par={par} t={f / 30} /> },
};
