// Mundo 3D de brinquedo — base: unidades, cores da luz do dia e formas reaproveitadas.
// 1 unidade = 100 px do palitinho; chão em y = 0; o boneco anda no eixo x e a câmera olha de z positivo.
import React from "react";
import { random } from "remotion";
import type { Time } from "../stick/core";

export type V3 = [number, number, number];
export const rnd = (seed: string | number, a = 0, b = 1) => a + random(`toy-${seed}`) * (b - a);

export type Light = { sky: [string, string]; fog: string; sun: string; sunI: number; amb: string; ground: string; ambI: number; rim: string; pos: V3; dark: boolean };
export const LIGHT: Record<Time, Light> = {
  amanhecer: { sky: ["#8f8fe0", "#ffc9a3"], fog: "#f5c6b4", sun: "#ffc08a", sunI: 2.6, amb: "#d9ccff", ground: "#b88f7a", ambI: 1.15, rim: "#ff9d7a", pos: [-7, 6, 6], dark: false },
  manha: { sky: ["#58b4f5", "#dff4ff"], fog: "#d3edfa", sun: "#fff1d0", sunI: 3, amb: "#d8efff", ground: "#a7a487", ambI: 1.3, rim: "#bfe6ff", pos: [-6, 11, 7], dark: false },
  tarde: { sky: ["#3c97ee", "#cfe9ff"], fog: "#c4e2f7", sun: "#fff4d6", sunI: 3.1, amb: "#cfe8ff", ground: "#a59b80", ambI: 1.25, rim: "#ffe3b0", pos: [6, 12, 8], dark: false },
  entardecer: { sky: ["#4a3a86", "#ff9e70"], fog: "#e58f80", sun: "#ff9d5c", sunI: 3, amb: "#c7a4e0", ground: "#8a5a5a", ambI: 1.05, rim: "#ff6f91", pos: [8, 5, 5], dark: false },
  noite: { sky: ["#0b1030", "#33437f"], fog: "#28346a", sun: "#a9c0ff", sunI: 1.7, amb: "#6f86d8", ground: "#2c3050", ambI: 1, rim: "#7fd8ff", pos: [5, 11, 6], dark: true },
};

/** Material padrão: massinha (fosco, reage à luz). */
export const Clay: React.FC<{ c: string; r?: number; m?: number; e?: string; ei?: number; o?: number; flat?: boolean }> = ({ c, r = 0.72, m = 0, e, ei = 1, o, flat }) => (
  <meshStandardMaterial color={c} roughness={r} metalness={m} emissive={e ?? "#000000"} emissiveIntensity={e ? ei : 0} transparent={o !== undefined} opacity={o ?? 1} depthWrite={o === undefined} flatShading={flat} />
);

type P = { p?: V3; rot?: V3; s?: V3 | number; c: string; e?: string; ei?: number; r?: number; o?: number; shadow?: boolean };
const cast = (p: P) => ({ castShadow: p.shadow !== false && p.o === undefined, receiveShadow: p.o === undefined, position: p.p, rotation: p.rot, scale: p.s });
export const Box: React.FC<P & { a: V3 }> = (q) => (
  <mesh {...cast(q)}>
    <boxGeometry args={q.a} />
    <Clay {...q} />
  </mesh>
);
export const Ball: React.FC<P & { a: number }> = (q) => (
  <mesh {...cast(q)}>
    <sphereGeometry args={[q.a, 28, 20]} />
    <Clay {...q} />
  </mesh>
);
/** raio de cima, raio de baixo, altura, lados */
export const Cyl: React.FC<P & { a: [number, number, number, number?]; m?: number }> = (q) => (
  <mesh {...cast(q)}>
    <cylinderGeometry args={[q.a[0], q.a[1], q.a[2], q.a[3] ?? 20]} />
    <Clay {...q} flat={(q.a[3] ?? 20) < 9} />
  </mesh>
);
export const Torus: React.FC<P & { a: [number, number, number?] }> = (q) => (
  <mesh {...cast(q)}>
    <torusGeometry args={[q.a[0], q.a[1], 10, 28, q.a[2] ?? Math.PI * 2]} />
    <Clay {...q} />
  </mesh>
);

/** Clareia (k > 0) ou escurece (k < 0) uma cor #rrggbb. */
export function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.round(k >= 0 ? v + (255 - v) * k : v * (1 + k));
  return `#${[n >> 16, (n >> 8) & 255, n & 255].map((v) => f(v).toString(16).padStart(2, "0")).join("")}`;
}
