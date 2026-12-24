// Biblioteca do palitinho — núcleo: mundo 1920x1080, tinta, chão, fontes e o esqueleto (pose → juntas).
// Tudo do palitinho mora em remotion/stick/: ações, boneco, objetos, cenários, personagens, efeitos e peças novas.
import { loadFont as loadBangers } from "@remotion/google-fonts/Bangers";
import { loadFont as loadHand } from "@remotion/google-fonts/PatrickHand";
import type { StickScene } from "../types";

export const { fontFamily: HAND } = loadHand("normal", { weights: ["400"], subsets: ["latin", "latin-ext"] });
export const { fontFamily: BANG } = loadBangers("normal", { weights: ["400"], subsets: ["latin", "latin-ext"] });

export const W = 1920;
export const H = 1080;
export const INK = "#1c1b22";
export const ZINK = "#2f4a31";
export const GROUND = 880; // linha do chão (pés)

export type Setting = StickScene["setting"];
export type Action = StickScene["action"];
export type Time = StickScene["time"];
export const sin = Math.sin;

/** Cenários fechados (parede + chão + janela). */
export const INDOOR: readonly string[] = ["casa", "quarto", "mercado", "abrigo", "hospital", "escola", "celeiro"];

// ───────────────────────── esqueleto ─────────────────────────

export type Pose = {
  lean: number; // inclinação do tronco (graus, + = para frente)
  head: number; // inclinação da cabeça
  la: [number, number]; // braço de trás: ombro→cotovelo (graus a partir de "para baixo", + = para frente), cotovelo (relativo)
  ra: [number, number]; // braço da frente
  ll: [number, number]; // perna de trás: quadril→joelho, joelho (relativo)
  rl: [number, number]; // perna da frente
  lift?: number; // pulo (px)
};

export const rad = (d: number) => (d * Math.PI) / 180;
export const seg = (x: number, y: number, ang: number, len: number, dir: number): [number, number] => [x + Math.sin(rad(ang)) * len * dir, y + Math.cos(rad(ang)) * len];

export const THIGH = 78;
export const SHIN = 76;
export const TORSO = 128;
export const UPPER = 62;
export const FORE = 58;
export const HEAD_R = 36;

export type Body = {
  hip: [number, number];
  neck: [number, number];
  head: [number, number];
  sh: [number, number];
  le: [number, number];
  lh: [number, number];
  re: [number, number];
  rh: [number, number];
  lk: [number, number];
  lf: [number, number];
  rk: [number, number];
  rf: [number, number];
  lt?: [number, number]; // pontas dos pés
  rt?: [number, number];
};

/** Calcula as juntas a partir da pose, com os pés no chão. */
export function solve(p: Pose, x: number, dir: number, ground = GROUND): Body {
  // pernas a partir de um quadril provisório em (0,0)
  const lk0 = seg(0, 0, p.ll[0], THIGH, dir);
  const lf0 = seg(lk0[0], lk0[1], p.ll[0] + p.ll[1], SHIN, dir);
  const rk0 = seg(0, 0, p.rl[0], THIGH, dir);
  const rf0 = seg(rk0[0], rk0[1], p.rl[0] + p.rl[1], SHIN, dir);
  const hipY = ground - Math.max(lf0[1], rf0[1]) - (p.lift ?? 0);
  const hip: [number, number] = [x, hipY];
  const add = (a: [number, number]): [number, number] => [a[0] + x, a[1] + hipY];
  const neck: [number, number] = [x + Math.sin(rad(p.lean)) * TORSO * dir, hipY - Math.cos(rad(p.lean)) * TORSO];
  const sh: [number, number] = [x + Math.sin(rad(p.lean)) * TORSO * 0.86 * dir, hipY - Math.cos(rad(p.lean)) * TORSO * 0.86];
  const hl = p.lean + p.head;
  const head: [number, number] = [neck[0] + Math.sin(rad(hl)) * (HEAD_R + 6) * dir, neck[1] - Math.cos(rad(hl)) * (HEAD_R + 6)];
  const le = seg(sh[0], sh[1], p.la[0], UPPER, dir);
  const lh = seg(le[0], le[1], p.la[0] + p.la[1], FORE, dir);
  const re = seg(sh[0], sh[1], p.ra[0], UPPER, dir);
  const rh = seg(re[0], re[1], p.ra[0] + p.ra[1], FORE, dir);
  return { hip, neck, head, sh, le, lh, re, rh, lk: add(lk0), lf: add(lf0), rk: add(rk0), rf: add(rf0), lt: [lf0[0] + x + 20 * dir, lf0[1] + hipY + 1], rt: [rf0[0] + x + 20 * dir, rf0[1] + hipY + 1] };
}
