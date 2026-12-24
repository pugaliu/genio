// Biblioteca do palitinho — desenhos prontos (Tabler e Game-icons, mais de 8 mil) no traço do palitinho: contorno de tinta que
// "ferve" como desenho à mão, entrada com mola e um balanço leve. Quem acha o desenho pelo nome é lib/stickIcons.ts.
import React from "react";
import type { StickDrawing } from "../types";
import { GROUND, INK, sin, type Body } from "./core";

const SIZE: Record<StickDrawing["place"], Record<"p" | "m" | "g", number>> = {
  mao: { p: 62, m: 92, g: 132 },
  chao: { p: 110, m: 190, g: 330 },
  fundo: { p: 200, m: 320, g: 460 },
  ceu: { p: 110, m: 190, g: 290 },
};
export const drawingSize = (d: StickDrawing) => SIZE[d.place][d.size ?? "m"];

/** Entrada com mola: passa do tamanho e assenta. */
export const spring = (t: number) => (t <= 0 ? 0 : 1 - Math.exp(-7 * t) * Math.cos(13 * t));

/** Um desenho centrado em (x, y), com `size` px de lado. */
export const Icon: React.FC<{ d: StickDrawing; x: number; y: number; size: number; flip?: boolean }> = ({ d, x, y, size, flip }) => {
  const k = size / d.box;
  const place = `translate(${x} ${y}) scale(${flip ? -k : k} ${k}) translate(${-d.box / 2} ${-d.box / 2})`;
  // o corpo vem dos pacotes instalados no projeto (só <path>/<g>), nunca da internet nem do Claude
  const html = { __html: d.body };
  if (d.line)
    return (
      <g transform={place}>
        {/* desenho de linha: tubo colorido com contorno de tinta, para combinar com os desenhos cheios */}
        <g color={INK} dangerouslySetInnerHTML={{ __html: d.body.replace(/stroke-width="[\d.]+"/g, `stroke-width="${((size > 150 ? 24 : 15) / k).toFixed(2)}"`) }} />
        <g color={d.color ?? "#ffffff"} dangerouslySetInnerHTML={{ __html: d.body.replace(/stroke-width="[\d.]+"/g, `stroke-width="${((size > 150 ? 13 : 7) / k).toFixed(2)}"`) }} />
      </g>
    );
  return (
    <g transform={place}>
      <g color={INK} stroke={INK} strokeWidth={13 / k} strokeLinejoin="round" dangerouslySetInnerHTML={html} />
      <g color={d.color ?? "#c98a4b"} dangerouslySetInnerHTML={html} />
    </g>
  );
};

/** Filtro do traço que "ferve" (8 vezes por segundo). */
export const BoilFilter: React.FC<{ t: number }> = ({ t }) => (
  <filter id="boil" x="-10%" y="-10%" width="120%" height="120%">
    <feTurbulence type="fractalNoise" baseFrequency={0.018} numOctaves={2} seed={Math.floor(t * 8) % 5} />
    <feDisplacementMap in="SourceGraphic" scale={6} xChannelSelector="R" yChannelSelector="G" />
  </filter>
);

/** Desenhos de um lugar da cena. `scroll` = quanto o chão já andou (quem corre passa por eles). */
export const Drawings: React.FC<{ list: StickDrawing[]; place: StickDrawing["place"]; t: number; baseX: number; scroll: number; body?: Body; dir?: number; morning?: boolean }> = ({ list, place, t, baseX, scroll, body, dir = 1, morning = false }) => {
  const mine = list.filter((d) => d.place === place);
  if (!mine.length) return null;
  // com desenho no chão (à direita), o do fundo vai para a esquerda, para não ficarem um em cima do outro
  const split = list.some((d) => d.place === "chao");
  // no chão, um ao lado do outro
  const left = mine.map((_, i) => baseX + mine.slice(0, i).reduce((w, d) => w + drawingSize(d) + 50, 0));
  return (
    <g filter="url(#boil)">
      {mine.map((d, i) => {
        const size = drawingSize(d);
        const pop = spring(t - 0.15 - i * 0.18);
        if (pop <= 0) return null;
        if (place === "mao") {
          if (!body || i > 0) return null;
          const [x, y] = body.rh;
          const a = (Math.atan2(y - body.re[1], x - body.re[0]) * 180) / Math.PI;
          return (
            <g key={d.id} transform={`translate(${x} ${y}) rotate(${(dir > 0 ? a : 180 - a) * 0.35}) scale(${pop})`}>
              <Icon d={d} x={dir * size * 0.2} y={-size * 0.3} size={size} flip={dir < 0} />
            </g>
          );
        }
        if (place === "ceu") {
          // longe do sol (de manhã à esquerda) e da lua/sol da tarde (à direita)
          const x = (morning ? 1000 + i * 420 : 980 - i * 420) - scroll * 0.1;
          return (
            <g key={d.id} transform={`translate(${x + sin(t * 0.5 + i) * 16} ${270 + i * 40 + sin(t * 1.3 + i * 2) * 12}) scale(${pop})`}>
              <Icon d={d} x={0} y={0} size={size} />
            </g>
          );
        }
        const back = place === "fundo";
        const x = back ? (split ? 330 + i * 460 : 1500 - i * 560) : left[i] + size / 2;
        const wide = 2600;
        const sx = scroll ? ((((x - scroll * (back ? 0.6 : 1.2)) % wide) + wide * 1.15) % wide) - wide * 0.15 : x;
        return (
          <g key={d.id} transform={`translate(${sx} ${back ? GROUND - 52 : GROUND + 4}) rotate(${back ? 0 : sin(t * 1.7 + i) * 1.3}) scale(${pop} ${pop * (1 + (1 - pop) * 0.4)})`}>
            <Icon d={d} x={0} y={-size / 2} size={size} />
          </g>
        );
      })}
    </g>
  );
};
