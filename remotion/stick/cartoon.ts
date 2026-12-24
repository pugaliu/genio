// Preparação e impacto de desenho animado, tirados do PRÓPRIO movimento (vale para o 2D e o 3D):
// - preparação: um instante antes de sair do chão o corpo agacha; antes de um golpe, inclina para trás;
// - voo: estica na direção em que se move;
// - impacto: ao pousar ou acertar, amassa e volta com um tremor curto.
// O volume se mantém (mais baixo = mais largo). Tudo é função do tempo: olha à frente e atrás no movimento, sem estado.
import { sinceHit, untilHit } from "./motion";
import { GROUND, rad, type Action, type Body } from "./core";

export type Squash = { sx: number; sy: number; rot: number };
export const NO_SQUASH: Squash = { sx: 1, sy: 1, rot: 0 };

const LOOK = 0.18; // s de preparação
const LAND = 0.42; // s de assentamento depois do impacto
const AIR = 14; // px acima do chão para contar como "no ar"
const STEP = 1 / 30;
const bump = (k: number) => Math.sin(Math.PI * Math.max(0, Math.min(1, k)));
const settle = (s: number) => Math.exp(-9 * s) * Math.cos(20 * s);

/** Altura do pé mais baixo acima do chão. */
export const airOf = (b: Body) => GROUND - Math.max(b.lf[1], b.rf[1]);

/** Quem corre, anda ou está deitado não recebe: o pé sai do chão a cada passo e viraria gelatina. */
const SKIP: ReadonlySet<string> = new Set(["correr", "fugir", "andar", "marchar", "mancar", "bebado", "andar_triste", "esgueirar", "engatinhar", "dormir", "acordar", "dirigir", "escalar", "remar", "procurar"]);

/**
 * Deformação do corpo no tempo t. `bodyAt` = o corpo da cena em qualquer tempo; `amount` 0–1,5 = exagero
 * (movimento do molde + humor da cena).
 */
export function squashAt(action: Action, t: number, bodyAt: (t: number) => Body, amount: number): Squash {
  if (amount <= 0 || SKIP.has(action) || t < 0) return NO_SQUASH;
  let y = 0; // + estica, − amassa
  let rot = 0;
  const air = airOf(bodyAt(t));
  if (air > AIR) {
    const v = (airOf(bodyAt(t + STEP)) - airOf(bodyAt(Math.max(0, t - STEP)))) / (2 * STEP);
    y += Math.min(0.2, Math.abs(v) / 2600);
  } else {
    // vai sair do chão daqui a pouco? agacha antes
    for (let d = STEP; d <= LOOK; d += STEP) {
      if (airOf(bodyAt(t + d)) > AIR) {
        y -= 0.2 * bump(1 - d / LOOK + 0.25);
        break;
      }
    }
    // acabou de pousar? amassa e volta
    for (let d = STEP; d <= LAND && t - d >= 0; d += STEP) {
      if (airOf(bodyAt(t - d)) > AIR) {
        y -= 0.24 * settle(d - STEP);
        break;
      }
    }
  }
  const next = untilHit(action, t);
  if (next !== null && next < LOOK) {
    rot -= 7 * bump(1 - next / LOOK / 1.15);
    y -= 0.06 * bump(1 - next / LOOK);
  }
  const since = sinceHit(action, t);
  if (since !== null && since < LAND) {
    rot += 8 * settle(since);
    y += 0.07 * settle(since);
  }
  // susto e queda: o corpo inteiro reage no começo
  if (action === "assustado" && t < 0.8) y += t < 0.12 ? -0.16 * bump(t / 0.12) : 0.2 * settle(t - 0.12);
  const sy = Math.max(0.68, Math.min(1.34, 1 + y * amount));
  return { sx: 1 / Math.sqrt(sy), sy, rot: rot * amount };
}

/** Exagero da cena: o movimento do molde (0–3) e o humor. Drama fica contido; humor e susto vão além. */
export function cartoonAmount(dyn: number, mood: string): number {
  const base = Math.max(0, Math.min(3, dyn)) / 2;
  return base * ({ engracado: 1.35, panico: 1.15, triunfo: 1.15, triste: 0.45, calmo: 0.8 }[mood] ?? 1);
}

/** Aplica no corpo 2D em volta dos pés: as juntas mudam de lugar e o traço mantém a grossura. */
export function squashBody(b: Body, q: Squash, x: number): Body {
  if (q === NO_SQUASH || (q.sy === 1 && !q.rot)) return b;
  const foot = Math.max(b.lf[1], b.rf[1]);
  const [c, s] = [Math.cos(rad(q.rot)), Math.sin(rad(q.rot))];
  const out = { ...b } as Record<string, [number, number]>;
  for (const [k, p] of Object.entries(b) as [string, [number, number]][]) {
    if (!p) continue;
    const dx = (p[0] - x) * q.sx;
    const dy = (p[1] - foot) * q.sy;
    // a inclinação cresce com a altura: os pés ficam plantados
    const h = Math.min(1, Math.max(0, -dy / 280));
    out[k] = [x + dx + (dx * (c - 1) - dy * s) * h, foot + dy + (dx * s + dy * (c - 1)) * h];
  }
  return out as unknown as Body;
}
