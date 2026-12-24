// Biblioteca do palitinho — o boneco: traço, cabeça, rosto (expressões) e acessório da cabeça.
import React from "react";
import { HEAD_R, INK, sin, type Action, type Body } from "./core";
import { HeadAccessory, type Look } from "./characters";
import type { StickScene } from "../types";

export type Face = "feliz" | "neutro" | "medo" | "bravo" | "dormindo" | "zumbi" | "triste";

export const Figure: React.FC<{
  b: Body;
  dir: number;
  /** para onde o rosto olha (padrão: dir) */
  look2?: number;
  color?: string;
  headFill?: string;
  face: Face;
  bandana?: boolean;
  look?: Look;
  t: number;
  width?: number;
  opacity?: number;
  /** luar em volta do corpo: à noite o traço preto sumia no fundo escuro */
  halo?: boolean;
}> = ({ b, dir, look2, color = INK, headFill = "#ffffff", face, bandana, look, t, width = 9, opacity = 1, halo }) => {
  const line = (pts: [number, number][]) => pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(" ");
  const [hx, hy] = b.head;
  const ex = hx + (look2 ?? dir) * 12;
  return (
    <g opacity={opacity} stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" fill="none">
      {halo && (
        <g stroke="#b9c8f2" strokeWidth={width + 7} opacity={0.75}>
          <path d={line([b.sh, b.le, b.lh])} />
          <path d={line([...(b.lt ? [b.lt] : []), b.lf, b.lk, b.hip, b.rk, b.rf, ...(b.rt ? [b.rt] : [])])} />
          <path d={line([b.hip, b.neck])} />
          <path d={line([b.sh, b.re, b.rh])} />
        </g>
      )}
      <path d={line([b.sh, b.le, b.lh])} />
      <path d={line([...(b.lt ? [b.lt] : []), b.lf, b.lk, b.hip, b.rk, b.rf, ...(b.rt ? [b.rt] : [])])} />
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
          {face === "triste" && (
            <>
              <path d={`M${ex - 18} ${hy - 15} l 12 -5 M${ex + 19} ${hy - 15} l -12 -5`} strokeWidth={4} />
              {[0, 1].map((i) => {
                const k = (t * 0.9 + i * 0.5) % 1;
                return <circle key={i} cx={ex + (i ? 13 : -11)} cy={hy + 2 + k * 40} r={4.5} fill="#6cb8ff" stroke="none" opacity={1 - k} />;
              })}
            </>
          )}
          {face === "triste" ? (
            <path d={`M${ex - 10} ${hy + 18} q 10 -11 20 0`} strokeWidth={4} />
          ) : face === "feliz" ? (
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

export function faceFor(action: Action, mood: StickScene["mood"]): Face {
  if (action === "dormir") return "dormindo";
  if (action === "chorar" || action === "andar_triste") return "triste";
  if (action === "assustado" || action === "fugir" || mood === "panico") return "medo";
  if (["lutar", "barricar", "chutar", "marchar", "empurrar", "arco_flecha"].includes(action)) return "bravo";
  if (["comemorar", "rir", "dancar", "acenar", "estrelinha", "tocar_violino", "tocar_bateria"].includes(action) || mood === "triunfo" || mood === "alivio" || mood === "engracado") return "feliz";
  return "neutro";
}
