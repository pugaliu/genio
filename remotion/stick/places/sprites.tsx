// Lugares — peças recortadas (public/scenery, CC0): índice por monte, imagem dentro do SVG e a espera pelo carregamento
// (o Remotion não espera <image> de SVG sozinho: sem isso o quadro sairia sem o cenário).
import React, { useEffect, useState } from "react";
import { cancelRender, continueRender, delayRender, staticFile } from "remotion";
import INDEX from "./sprites.json";

export const SPRITES = INDEX as unknown as Record<string, Record<string, [number, number]>>;
export type SpriteRef = { id: string; w: number; h: number };
/** Todas as peças de um ou mais montes. */
export const spritesOf = (groups: string[]): SpriteRef[] => groups.flatMap((g) => Object.entries(SPRITES[g] ?? {}).map(([id, [w, h]]) => ({ id, w, h })));
const src = (id: string) => staticFile(`scenery/${id}.webp`);

const ready = new Map<string, HTMLImageElement>(); // guardado para o Chrome não descartar a imagem decodificada
const load = async (id: string) => {
  if (ready.has(id)) return;
  const img = new Image();
  img.src = src(id);
  await img.decode();
  ready.set(id, img);
};

/** true quando todas as imagens já foram decodificadas (segura o render até lá). */
export function useSprites(ids: string[]): boolean {
  const key = [...new Set(ids)].sort().join(",");
  const [done, setDone] = useState<string | null>(() => (key.split(",").every((k) => !k || ready.has(k)) ? key : null));
  useEffect(() => {
    if (done === key) return;
    let live = true;
    const h = delayRender(`cenário: ${key.slice(0, 80)}`);
    Promise.all(key.split(",").filter(Boolean).map(load))
      .then(() => {
        if (live) setDone(key);
        // dois quadros do navegador: o SVG já pintou as imagens quando o Remotion fotografar
        requestAnimationFrame(() => requestAnimationFrame(() => continueRender(h)));
      })
      .catch((e) => cancelRender(e instanceof Error ? e : new Error(`Peça de cenário não carregou (${key.slice(0, 120)})`)));
    return () => {
      live = false;
    };
  }, [key, done]);
  return done === key;
}

/** Uma peça com a base em (x, y) e altura h; `sway` balança a copa em graus. */
export const Sprite: React.FC<{ id: string; x: number; y: number; w: number; h: number; flip?: boolean; sway?: number }> = ({ id, x, y, w, h, flip, sway }) => (
  <image href={src(id)} x={-w / 2} y={-h} width={w} height={h} preserveAspectRatio="none" transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})${sway ? ` rotate(${sway.toFixed(3)})` : ""}${flip ? " scale(-1 1)" : ""}`} />
);
