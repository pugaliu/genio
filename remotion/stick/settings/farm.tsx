// Biblioteca do palitinho — cenários de fazenda: fazenda (casa, celeiro vermelho, moinho, cerca), milharal e o
// interior do celeiro.
import React from "react";
import { random } from "remotion";
import { INK, W, sin } from "../core";

/** Fazenda (casa + celeiro vermelho + cerca) e milharal, atrás dos personagens. `par(k)` = deslocamento de parallax. */
export const FarmOutdoor: React.FC<{ setting: "fazenda" | "milharal"; ground: number; night: boolean; par: (k: number) => number; t: number }> = ({ setting, ground, night, par, t }) => {
  if (setting === "milharal")
    return (
      <g>
        {[0, 1].map((rep) => (
          <g key={rep} transform={`translate(${par(0.5) + rep * W} 0)`}>
            {Array.from({ length: 34 }, (_, i) => {
              const cx = i * 58 + (random(`mx${i}`) - 0.5) * 20;
              const h = 300 + random(`mh${i}`) * 140;
              const lean = sin(t * 1.4 + i * 0.7) * 6;
              return (
                <g key={i} stroke={INK} strokeWidth={4} strokeLinecap="round">
                  <path d={`M${cx} ${ground - 50} q ${lean} ${-h / 2} ${lean * 2} ${-h}`} stroke={night ? "#4f6a2a" : "#7f9a3a"} strokeWidth={10} fill="none" />
                  <path d={`M${cx + lean} ${ground - 50 - h * 0.4} q 40 -10 60 20 M${cx + lean} ${ground - 50 - h * 0.6} q -40 -10 -60 20`} stroke={night ? "#4f6a2a" : "#8fb04a"} strokeWidth={8} fill="none" />
                  <ellipse cx={cx + lean * 1.5} cy={ground - 50 - h * 0.72} rx={10} ry={26} fill={night ? "#a8902a" : "#e8c45a"} strokeWidth={3} />
                </g>
              );
            })}
          </g>
        ))}
      </g>
    );
  return (
    <g>
      {[0, 1].map((rep) => (
        <g key={rep} transform={`translate(${par(0.4) + rep * W} 0)`} stroke={INK} strokeWidth={6} strokeLinejoin="round">
          {/* colinas */}
          <path d={`M-40 ${ground - 60} Q 400 ${ground - 260} 900 ${ground - 80} Q 1400 ${ground - 280} 1960 ${ground - 60} Z`} fill={night ? "#2c4a2c" : "#7fb35a"} />
          {/* celeiro vermelho */}
          <path d={`M300 ${ground - 60} L 300 ${ground - 360} L 460 ${ground - 470} L 620 ${ground - 360} L 620 ${ground - 60} Z`} fill={night ? "#6a1f1a" : "#b8352a"} />
          <path d={`M300 ${ground - 360} L 460 ${ground - 470} L 620 ${ground - 360}`} fill="none" stroke="#f4efe4" strokeWidth={10} />
          <rect x={400} y={ground - 220} width={120} height={160} fill={night ? "#3a120e" : "#8a241c"} />
          <path d={`M400 ${ground - 220} L 520 ${ground - 60} M520 ${ground - 220} L 400 ${ground - 60}`} stroke="#f4efe4" strokeWidth={8} />
          <rect x={430} y={ground - 330} width={60} height={50} fill={night ? "#ffd86b" : "#3a120e"} />
          {/* casa da fazenda */}
          <rect x={1200} y={ground - 300} width={380} height={240} fill={night ? "#7a6a5a" : "#f1e3c4"} />
          <path d={`M1170 ${ground - 300} L 1390 ${ground - 430} L 1610 ${ground - 300} Z`} fill="#5a4a3a" />
          <rect x={1360} y={ground - 190} width={70} height={130} fill="#6b4a2b" />
          {[1240, 1480].map((wx) => (
            <rect key={wx} x={wx} y={ground - 250} width={70} height={60} fill={night ? "#ffd86b" : "#cfe9ff"} />
          ))}
          {/* moinho */}
          <line x1={1760} y1={ground - 60} x2={1790} y2={ground - 420} strokeWidth={8} />
          <g transform={`rotate(${t * 30} 1790 ${ground - 420})`}>
            {[0, 90, 180, 270].map((a) => (
              <rect key={a} x={1786} y={ground - 520} width={10} height={100} fill="#ddd" transform={`rotate(${a} 1790 ${ground - 420})`} />
            ))}
          </g>
        </g>
      ))}
      {/* cerca na frente */}
      <g stroke={INK} strokeWidth={5}>
        {Array.from({ length: 22 }, (_, i) => {
          const fx = ((((i * 95 - (-par(1) % 95)) % W) + W) % W) - 20;
          return <rect key={i} x={fx} y={ground - 150} width={18} height={100} fill="#c9a26a" />;
        })}
        <rect x={-10} y={ground - 130} width={W + 20} height={14} fill="#c9a26a" />
        <rect x={-10} y={ground - 90} width={W + 20} height={14} fill="#c9a26a" />
      </g>
    </g>
  );
};

/** Interior do celeiro: tábuas, vigas, fardos de feno e lampião balançando. */
export const BarnInterior: React.FC<{ ground: number; t: number }> = ({ ground, t }) => (
  <g stroke={INK} strokeWidth={5}>
    {Array.from({ length: 14 }, (_, i) => (
      <line key={i} x1={i * 150} y1={-1400} x2={i * 150} y2={ground} stroke="rgba(0,0,0,0.25)" strokeWidth={6} />
    ))}
    <rect x={-40} y={140} width={W + 80} height={40} fill="#5a3a20" />
    <line x1={600} y1={180} x2={420} y2={ground} strokeWidth={14} stroke="#5a3a20" />
    {[[180, 0], [330, 0], [255, -95], [1450, 0], [1600, 0]].map(([bx, by], i) => (
      <g key={i}>
        <rect x={bx - 70} y={ground - 100 + by} width={140} height={95} rx={10} fill="#d9b04a" />
        <path d={`M${bx - 60} ${ground - 70 + by} h 120 M${bx - 60} ${ground - 40 + by} h 120`} stroke="#a8842a" strokeWidth={4} />
      </g>
    ))}
    <g transform={`rotate(${sin(t * 1.5) * 8} 1000 180)`}>
      <line x1={1000} y1={180} x2={1000} y2={300} />
      <rect x={975} y={300} width={50} height={60} rx={8} fill="#ffd86b" />
      <circle cx={1000} cy={330} r={120} fill="rgba(255,216,107,0.18)" stroke="none" />
    </g>
  </g>
);

