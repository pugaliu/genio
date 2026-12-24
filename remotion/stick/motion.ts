// Biblioteca do palitinho — movimento: poses capturadas de pessoas de verdade (motion-data.json, feito por
// scripts/build-stick-motion.ts a partir da base mocap.cs.cmu.edu) + o que continua em código (actions.ts), e a
// passagem suave de uma ação para a outra.
import data from "./motion-data.json";
import { heroPose, zombiePose } from "./actions";
import { FORE, GROUND, UPPER, seg, sin, solve, type Action, type Body } from "./core";

type Clip = { n: number; once?: number; speed?: number; hits?: number[]; d: number[] };
const CLIPS = data.clips as Record<string, Clip>;
const FPS = data.fps;
const STRIDE = data.stride;

/** Movimento capturado que cada ação usa, quando o nome é outro. */
const ALIAS: Partial<Record<Action, string>> = { procurar: "andar" };
const clipOf = (action: string): Clip | null => CLIPS[ALIAS[action as Action] ?? action] ?? null;
export const hasMotion = (action: string) => !!clipOf(action);
export const MOTION_COUNT = Object.keys(CLIPS).length;

/** Velocidade do passo em px/s (0 = ação no lugar): quem desloca o boneco usa isto para o pé não escorregar. */
export const walkSpeed = (action: string) => clipOf(action)?.speed ?? 0;

/** Segundos desde a última batida (golpe, machadada, chute) e a posição dela no ciclo; null = a ação não bate. */
export function sinceHit(action: string, t: number): number | null {
  const c = clipOf(action);
  if (!c?.hits?.length) return null;
  const f = (t * FPS) % c.n;
  const past = c.hits.filter((h) => h <= f);
  const last = past.length ? past[past.length - 1] : c.hits[c.hits.length - 1] - c.n;
  // antes da primeira batida da cena ainda não houve golpe
  if (last < 0 && t * FPS < c.n) return null;
  return (f - last) / FPS;
}

/** Segundos até a próxima batida (para o corpo se preparar); null = a ação não bate. */
export function untilHit(action: string, t: number): number | null {
  const c = clipOf(action);
  if (!c?.hits?.length) return null;
  const f = (t * FPS) % c.n;
  const next = c.hits.find((h) => h > f) ?? c.hits[0] + c.n;
  return (next - f) / FPS;
}

const KEYS = ["neck", "head", "le", "lh", "re", "rh", "lk", "lf", "rk", "rf", "lt", "rt"] as const;

/** Corpo do movimento capturado no tempo t, com curva suave (Catmull-Rom) entre os quadros guardados. */
export function sampleMotion(action: string, t: number, x: number, dir: number, ground = GROUND): Body | null {
  const c = clipOf(action);
  if (!c) return null;
  const raw = Math.max(0, t) * FPS;
  const q = c.once ? Math.min(c.n - 1, raw) : raw % c.n;
  const i = Math.floor(q);
  const u = q - i;
  const row = (k: number) => (c.once ? Math.max(0, Math.min(c.n - 1, k)) : ((k % c.n) + c.n) % c.n) * STRIDE;
  const [r0, r1, r2, r3] = [row(i - 1), row(i), row(i + 1), row(i + 2)];
  const at = (k: number) => {
    const [a, b, d, e] = [c.d[r0 + k], c.d[r1 + k], c.d[r2 + k], c.d[r3 + k]];
    return b + 0.5 * u * (d - a + u * (2 * a - 5 * b + 4 * d - e + u * (3 * (b - d) + e - a)));
  };
  const hipX = x + at(STRIDE - 1) * dir;
  const hipY = ground - at(STRIDE - 2);
  const b = { hip: [hipX, hipY] } as unknown as Body;
  KEYS.forEach((n, k) => (b[n] = [hipX + at(k * 2) * dir, hipY + at(k * 2 + 1)]));
  b.sh = [hipX + (b.neck[0] - hipX) * 0.86, hipY + (b.neck[1] - hipY) * 0.86];
  return b;
}

export function blendBody(a: Body, b: Body, k: number): Body {
  if (k <= 0) return a;
  if (k >= 1) return b;
  const out = { ...b };
  for (const n of ["hip", "sh", ...KEYS] as const) {
    const p = a[n] ?? b[n];
    const q = b[n] ?? a[n];
    if (p && q) out[n] = [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k];
  }
  return out;
}

const smooth = (k: number) => {
  const c = Math.max(0, Math.min(1, k));
  return c * c * (3 - 2 * c);
};

/** Corpo capturado (parado, respirando) com o braço da ação feito em código. */
function withArms(action: Action, t: number, x: number, dir: number, both: boolean): Body {
  const b = sampleMotion("parado", t, x, dir)!;
  const p = heroPose(action, t);
  b.re = seg(b.sh[0], b.sh[1], p.ra[0], UPPER, dir);
  b.rh = seg(b.re[0], b.re[1], p.ra[0] + p.ra[1], FORE, dir);
  if (both) {
    b.le = seg(b.sh[0], b.sh[1], p.la[0], UPPER, dir);
    b.lh = seg(b.le[0], b.le[1], p.la[0] + p.la[1], FORE, dir);
  }
  return b;
}

/** Corpo do protagonista para a ação no tempo t (t já no ritmo do passo, para quem anda). */
export function heroBody(action: Action, t: number, x: number, dir: number): Body {
  if (action === "acenar" || action === "pensar") return withArms(action, t, x, dir, false);
  if (action === "barricar") return withArms(action, t, x, dir, true);
  // susto: o pulo exagerado para trás, que depois vira o tremor capturado
  if (action === "assustado") return blendBody(solve(heroPose(action, t), x, dir), sampleMotion(action, t, x, dir)!, smooth((t - 0.8) / 0.5));
  const m = sampleMotion(action, t, x, dir);
  if (!m) return solve(heroPose(action, t), x, dir);
  if (action === "procurar") {
    // anda virando a cabeça para os lados
    const a = sin(t * 1.4) * 12;
    m.head = [m.head[0] + a * dir, m.head[1] + Math.abs(a) * 0.25];
  }
  return m;
}

/** Zumbi: passo arrastado capturado; o ataque continua em código. */
export function zombieBody(t: number, phase: number, attacking: boolean, x: number, dir: number): Body {
  if (attacking) return solve(zombiePose(t, phase, true), x, dir);
  return sampleMotion("zumbi", (t * 55) / (walkSpeed("zumbi") || 55) + phase, x, dir) ?? solve(zombiePose(t, phase, false), x, dir);
}

const ENTER = 0.4;
/** Começo da cena: sai da pose da ação anterior (mesmo cenário) e entra na nova. */
export function enterFrom(from: Action | undefined, body: Body, t: number, x: number, dir: number): Body {
  if (!from || t >= ENTER) return body;
  const lying = ["dormir", "acordar", "cair", "dirigir", "escalar"];
  if (lying.includes(from)) return body;
  return blendBody(heroBody(from, 1.6 + t, x, dir), body, smooth(t / ENTER));
}
