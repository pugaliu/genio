// Biblioteca do palitinho — visual NOIR (estilo "noir", molde Stickerman Noir): preto e branco em degraus chapados, como
// quadrinho de tinta; UMA cor (vermelho) só no objeto que importa; personagens com borda branca de adesivo, para ler no
// escuro; luz dura que recorta (cone na rua, persiana dentro de casa), sombra comprida, chuva e grão de filme.
import React from "react";
import { AbsoluteFill, random } from "remotion";
import { useCurrentFrame } from "../clock";
import { GROUND, H, W, sin, type Body, type Time } from "./core";
import { Figure } from "./figure";
import type { StickDrawing } from "../types";

export const NOIR = { black: "#0a0a0c", paper: "#f1eee6", gray: "#8b8a88", red: "#ff2436" };

/** Luz do cenário em degraus: de noite a luminância original já é baixa; de dia ela é puxada para o escuro. */
const STEPS: Record<Time, string> = {
  noite: "0.03 0.09 0.17 0.25 0.34 0.46 0.6 0.76 0.9 1",
  amanhecer: "0.02 0.05 0.08 0.12 0.17 0.23 0.29 0.35 0.41 0.46",
  entardecer: "0.02 0.05 0.09 0.13 0.18 0.24 0.29 0.35 0.41 0.46",
  manha: "0.02 0.05 0.09 0.14 0.2 0.26 0.32 0.38 0.43 0.47",
  tarde: "0.02 0.05 0.09 0.14 0.2 0.26 0.32 0.38 0.43 0.47",
};
const GRAY = "0.3 0.59 0.11 0 0  0.3 0.59 0.11 0 0  0.3 0.59 0.11 0 0  0 0 0 1 0";

/** noir-back: cenário em cinza chapado. noir-cut: cinza que poupa só o vermelho forte + contorno branco de adesivo. */
export const NoirDefs: React.FC<{ time: Time }> = ({ time }) => {
  const area = { filterUnits: "userSpaceOnUse" as const, x: -160, y: -960, width: W + 320, height: H + 1120, colorInterpolationFilters: "sRGB" as const };
  return (
    <defs>
      <filter id="noir-back" {...area}>
        <feColorMatrix type="matrix" values={GRAY} />
        <feComponentTransfer>
          <feFuncR type="discrete" tableValues={STEPS[time]} />
          <feFuncG type="discrete" tableValues={STEPS[time]} />
          <feFuncB type="discrete" tableValues={STEPS[time]} />
        </feComponentTransfer>
      </filter>
      <filter id="noir-cut" {...area}>
        <feColorMatrix in="SourceGraphic" type="matrix" values={GRAY} result="gray" />
        {/* só passa onde o vermelho domina de verdade (R − G alto): marrom, pele e laranja viram cinza */}
        <feColorMatrix in="SourceGraphic" type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  5 -5 0 0 -2.6" result="redOnly" />
        <feComposite in="redOnly" in2="SourceAlpha" operator="in" result="red" />
        <feMorphology in="SourceAlpha" operator="dilate" radius={7} result="fat" />
        <feFlood floodColor={NOIR.paper} />
        <feComposite in2="fat" operator="in" result="edge" />
        <feMerge>
          <feMergeNode in="edge" />
          <feMergeNode in="gray" />
          <feMergeNode in="red" />
        </feMerge>
      </filter>
      <linearGradient id="noir-cone" x1="0" y1={-500} x2="0" y2={GROUND} gradientUnits="userSpaceOnUse">
        <stop offset="0" stopColor="#fff" stopOpacity={0.05} />
        <stop offset="1" stopColor="#fff" stopOpacity={0.34} />
      </linearGradient>
    </defs>
  );
};

/** Uma cor só: o objeto ligado à palavra da narração (ou o primeiro) fica vermelho; o resto, claro. */
export function noirDrawings(list: StickDrawing[]): StickDrawing[] {
  const star = list.find((d) => d.word) ?? list[0];
  return list.map((d) => ({ ...d, color: d === star ? NOIR.red : "#d9d6ce" }));
}

/** Luz que recorta o personagem, atrás dele: cone na rua, persiana dentro de casa; e a sombra comprida no chão. */
export const NoirLight: React.FC<{ x: number; outdoor: boolean; t: number; body: Body | null; dir: number }> = ({ x, outdoor, t, body, dir }) => {
  const flick = 1 - 0.1 * Math.max(0, sin(t * 9) * sin(t * 2.3));
  return (
    <g opacity={flick}>
      {outdoor ? (
        <>
          <path d={`M${x - 70} -500 L ${x + 70} -500 L ${x + 380} ${GROUND + 20} L ${x - 380} ${GROUND + 20} Z`} fill="url(#noir-cone)" />
          <ellipse cx={x} cy={GROUND + 20} rx={380} ry={52} fill="#fff" opacity={0.42} />
        </>
      ) : (
        <>
          <g transform={`translate(${x + sin(t * 0.25) * 18} 0) skewY(-11)`} fill="#fff">
            {Array.from({ length: 9 }, (_, i) => (
              <rect key={i} x={-430} y={230 + i * 66} width={860} height={34} opacity={0.3 - i * 0.014} />
            ))}
          </g>
          <ellipse cx={x} cy={GROUND + 22} rx={430} ry={46} fill="#fff" opacity={0.3} />
        </>
      )}
      {body && (
        <g transform={`translate(${x} ${GROUND + 6}) skewX(-52) scale(1 -0.42) translate(${-x} ${-GROUND})`} opacity={0.72}>
          <Figure b={body} dir={dir} face="neutro" color="#000" headFill="#000" t={t} width={13} />
        </g>
      )}
    </g>
  );
};

/** Escuro em volta de quem importa. */
export const NoirVignette: React.FC<{ x: number; panic: boolean }> = ({ x, panic }) => (
  <>
    <defs>
      <radialGradient id="noir-vig" gradientUnits="userSpaceOnUse" cx={x} cy={GROUND - 280} r={1150}>
        <stop offset="0.3" stopColor="#000" stopOpacity={0} />
        <stop offset="1" stopColor="#000" stopOpacity={panic ? 0.97 : 0.88} />
      </radialGradient>
    </defs>
    <rect x={-W} y={-1400} width={W * 3} height={H + 2000} fill="url(#noir-vig)" />
  </>
);

/** Chuva fina e inclinada, em duas distâncias. */
export const NoirRain: React.FC<{ f: number; tall: boolean }> = ({ f, tall }) => {
  const top = tall ? -720 : -60;
  const span = H + 100 - top;
  return (
    <g stroke="#fff" strokeLinecap="round">
      {Array.from({ length: tall ? 130 : 100 }, (_, i) => {
        const near = i % 3 === 0;
        const v = near ? 46 : 30;
        const y = ((random(`nry${i}`) * span + f * v) % span) + top;
        const x = ((random(`nrx${i}`) * (W + 200) - f * v * 0.22) % (W + 200) + W + 200) % (W + 200) - 100;
        return <line key={i} x1={x} y1={y} x2={x - (near ? 15 : 9)} y2={y + (near ? 68 : 40)} strokeWidth={near ? 3 : 2} opacity={near ? 0.34 : 0.2} />;
      })}
    </g>
  );
};

/** Grão de filme por cima de tudo: troca devagar e é fraco, porque grão forte a cada quadro multiplica o tamanho do arquivo. */
export const NoirGrain: React.FC = () => {
  const f = Math.floor(useCurrentFrame() / 6);
  return (
    <AbsoluteFill
      style={{
        pointerEvents: "none",
        backgroundImage: "radial-gradient(rgba(255,255,255,0.16) 0.7px, transparent 1.3px), radial-gradient(rgba(0,0,0,0.5) 0.8px, transparent 1.4px)",
        backgroundSize: "7px 7px, 5px 5px",
        backgroundPosition: `${(f * 13) % 7}px ${(f * 5) % 7}px, ${(f * 3) % 5}px ${(f * 11) % 5}px`,
        opacity: 0.16,
      }}
    />
  );
};
