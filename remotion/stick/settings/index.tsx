// Biblioteca do palitinho — cenários: junta os fechados (indoor.tsx), os abertos (outdoor.tsx, farm.tsx) e os
// cenários NOVOS criados pelo Claude (receita CenarioPiece). Para um cenário pronto novo: desenhe-o num destes
// arquivos, registre em INDOOR_SETTINGS/OUTDOOR_SETTINGS, ponha o id em STICK_SETTINGS (types.ts) e descreva em catalog.ts.
import React from "react";
import { GROUND, H, INDOOR, INK, W, type Time } from "../core";
import { Sky } from "../sky";
import { Shapes } from "../custom";
import type { CenarioPiece } from "../pieces";
import { INDOOR_SETTINGS } from "./indoor";
import { OUTDOOR_SETTINGS, type OutdoorDef } from "./outdoor";

export { INDOOR_SETTINGS, OUTDOOR_SETTINGS };

/** O cenário é fechado (parede + chão)? Vale para os prontos e para os novos. */
export function isIndoor(setting: string, custom?: CenarioPiece | null): boolean {
  if (custom) return custom.base === "fechado";
  return INDOOR.includes(setting);
}

const Window: React.FC<{ time: Time; f: number }> = ({ time, f }) => (
  <>
    {/* janela com o céu */}
    <svg x={1240} y={170} width={460} height={340} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice">
      <Sky time={time} f={f} />
    </svg>
    <rect x={1240} y={170} width={460} height={340} fill="none" stroke={INK} strokeWidth={10} />
    <line x1={1470} y1={170} x2={1470} y2={510} stroke={INK} strokeWidth={8} />
    <line x1={1240} y1={340} x2={1700} y2={340} stroke={INK} strokeWidth={8} />
  </>
);

/** Cenário (atrás dos personagens). `scroll` desloca as camadas quando o boneco corre. `custom` = cenário novo. */
export const Backdrop: React.FC<{ setting: string; time: Time; f: number; scroll: number; custom?: CenarioPiece | null }> = ({ setting, time, f, scroll, custom }) => {
  const night = time === "noite";
  const t = f / 30;
  if (isIndoor(setting, custom)) {
    const def = custom ? null : (INDOOR_SETTINGS[setting] ?? INDOOR_SETTINGS.casa);
    const wall = custom ? (custom.wall ?? "#e9dcc4") : def!.wall;
    const floor = custom ? custom.ground : def!.floor;
    return (
      <g>
        <rect x={-W} y={-1400} width={W * 3} height={H + 1400} fill={wall} />
        {custom && <Shapes shapes={custom.far} t={t} night={night} />}
        {(!custom || custom.window !== false) && <Window time={time} f={f} />}
        <rect x={-W} y={GROUND} width={W * 3} height={H - GROUND + 600} fill={floor} stroke={INK} strokeWidth={5} />
        {def?.Furniture && <def.Furniture f={f} />}
        {custom && <Shapes shapes={custom.near} t={t} night={night} />}
        {custom?.tint && <rect x={-W} y={-1400} width={W * 3} height={H + 2000} fill={custom.tint} />}
        {night && <rect x={-W} y={-1400} width={W * 3} height={H + 2000} fill="rgba(10,14,40,0.35)" />}
      </g>
    );
  }

  // externos
  const par = (k: number) => -((scroll * k) % (W * 1.0));
  const def: OutdoorDef = custom ? { ground: custom.ground } : (OUTDOOR_SETTINGS[setting] ?? { ground: "#6b6b70" });
  const ctx = { night, par, f, scroll };
  // camadas do cenário novo: deslizam (repetidas) quando o boneco corre, como as dos cenários prontos
  const layer = (shapes: CenarioPiece["far"], k: number) =>
    custom!.parallax === false ? (
      <Shapes shapes={shapes} t={t} night={night} />
    ) : (
      [0, 1].map((rep) => (
        <g key={rep} transform={`translate(${par(k) + rep * W} 0)`}>
          <Shapes shapes={shapes} t={t} night={night} />
        </g>
      ))
    );
  return (
    <g>
      <Sky time={time} f={f} />
      {/* fundo distante */}
      {def.Far && <def.Far {...ctx} />}
      {custom && layer(custom.far, 0.25)}
      {/* chão */}
      <rect x={-W} y={GROUND - 60} width={W * 3} height={H - GROUND + 660} fill={def.ground} stroke={INK} strokeWidth={5} />
      {def.roadStripes &&
        Array.from({ length: 10 }, (_, i) => {
          const span = W + 240;
          const x = ((((i * 240 - scroll * 1.2) % span) + span) % span) - 120;
          return <rect key={i} x={x} y={GROUND + 40} width={120} height={14} fill="#f2d24b" />;
        })}
      {def.Near && <def.Near {...ctx} />}
      {custom && layer(custom.near, 0.6)}
      {custom?.tint && <rect x={-W} y={-1400} width={W * 3} height={H + 2000} fill={custom.tint} />}
      {night && <rect x={-W} y={-1400} width={W * 3} height={H + 2000} fill="rgba(8,12,40,0.38)" />}
    </g>
  );
};
