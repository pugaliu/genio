// Converte captura de movimento (BVH da base da CMU) para o esqueleto do palitinho → remotion/stick/motion-data.json.
// Só é preciso rodar de novo para incluir movimentos: o JSON pronto já vai no git e os BVH não.
// Uso: npx tsx scripts/build-stick-motion.ts --bvh <pasta com NN_NN.bvh> [--sheet <pasta>]  (--sheet = folhas de conferência em SVG)
// Fonte: mocap.cs.cmu.edu (livre para pesquisa e projetos comerciais; NSF EIA-0196217), conversão BVH de B. Hahne (cgspeed),
// baixada de github.com/una-dinosauria/cmu-mocap (data/<sujeito>/<clipe>.bvh).
import fs from "node:fs";
import path from "node:path";

const arg = (n: string) => {
  const i = process.argv.indexOf(`--${n}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
};

type V3 = [number, number, number];
type M3 = number[]; // 3x3 por linhas
type Opt = {
  clip: string;
  /** ângulo da câmera: 0 = perfil puro, 90 = de frente */
  view?: number;
  /** trecho do clipe em segundos */
  from?: number;
  to?: number;
  /** tamanho do ciclo em segundos (min–max) */
  min?: number;
  max?: number;
  /** toca uma vez e para na última pose (cair, levantar) */
  once?: boolean;
  /** anda de verdade: a velocidade do passo vai no arquivo e o mundo é quem desloca o boneco */
  travel?: boolean;
  /** direção do corpo travada na do começo (deitar, estrelinha) */
  fixedFacing?: boolean;
  /** só vale o trecho com o quadril abaixo disto (sentado, agachado), em px */
  maxHip?: number;
  /** marca as batidas (pico de velocidade) da mão ou do pé */
  hits?: "hand" | "foot";
};

export const CLIPS: Record<string, Opt> = {
  parado: { clip: "77_02", view: 42, min: 3, max: 6 },
  andar: { clip: "104_02", view: 18, travel: true, min: 0.9, max: 2.4 },
  correr: { clip: "02_03", view: 12, travel: true, min: 0.55, max: 0.95 },
  fugir: { clip: "09_06", view: 12, travel: true, min: 0.5, max: 0.9 },
  espiar: { clip: "74_10", min: 1.2, max: 2.6 },
  lutar: { clip: "02_07", min: 2.5, max: 6, hits: "hand" },
  pular: { clip: "13_39", min: 1.2, max: 2.8 },
  comer: { clip: "79_15" },
  assustado: { clip: "79_73" },
  comemorar: { clip: "79_69" },
  falar: { clip: "80_14", min: 3.5, max: 7 },
  cair: { clip: "90_18", from: 0.45, once: true, fixedFacing: true },
  acordar: { clip: "77_16", once: true, fixedFacing: true },
  zumbi: { clip: "104_41", view: 22, travel: true, min: 1.4, max: 4 },
  chorar: { clip: "79_72" },
  rir: { clip: "79_70" },
  andar_triste: { clip: "91_13", view: 20, travel: true, min: 1, max: 2.8 },
  bebado: { clip: "91_09", view: 25, travel: true, min: 2, max: 6 },
  mancar: { clip: "77_19", view: 18, travel: true, min: 1, max: 3 },
  esgueirar: { clip: "120_08", view: 18, travel: true, min: 1, max: 4 },
  cavar: { clip: "79_04" },
  rastelar: { clip: "79_87" },
  varrer: { clip: "79_55" },
  cortar_lenha: { clip: "79_01", min: 1.2, max: 3.5, hits: "hand" },
  plantar: { clip: "79_27" },
  pescar: { clip: "79_34" },
  remar: { clip: "79_95", min: 1.2, max: 4 },
  escrever: { clip: "79_31" },
  digitar: { clip: "79_85" },
  telefonar: { clip: "79_36" },
  beber: { clip: "79_38" },
  cozinhar: { clip: "79_13" },
  dancar: { clip: "103_03", view: 45, min: 1.2, max: 3.4 },
  tocar_violino: { clip: "79_17" },
  tocar_bateria: { clip: "79_18", hits: "hand" },
  arco_flecha: { clip: "79_86", view: 20 },
  arremessar: { clip: "113_24", min: 2, max: 5, hits: "hand" },
  chutar: { clip: "74_03", min: 1.4, max: 3, hits: "foot" },
  escalar: { clip: "13_33", view: 40, min: 2, max: 6 },
  carregar: { clip: "79_25", from: 2, to: 4.9, min: 1.8 },
  empurrar: { clip: "82_06", view: 15 },
  frio: { clip: "79_68" },
  engatinhar: { clip: "111_03", view: 12, travel: true, min: 1, max: 3.5 },
  marchar: { clip: "91_19", view: 18, travel: true, min: 0.9, max: 2.4 },
  estrelinha: { clip: "49_06", view: 80, once: true, fixedFacing: true },
  investigar: { clip: "77_08", maxHip: 120, min: 1 },
  pendurar: { clip: "79_20" },
  sentar: { clip: "14_30", min: 2.5, max: 6, maxHip: 118 },
};

// medidas do palitinho (as mesmas de remotion/stick/core.ts)
const LEN = { thigh: 78, shin: 76, torso: 128, upper: 62, fore: 58, head: 42, toe: 24 };
const OUT_FPS = 24;
const SRC_FPS = 60; // os BVH têm 120: metade basta

// ───────────────────────── BVH ─────────────────────────

type Joint = { name: string; parent: number; offset: V3; channels: string[]; at: number };

function parseBvh(text: string) {
  const joints: Joint[] = [];
  const stack: number[] = [];
  const lines = text.split(/\r?\n/);
  let i = 0;
  let count = 0;
  let endSite = false;
  for (; i < lines.length; i++) {
    const w = lines[i].trim().split(/\s+/);
    if (w[0] === "ROOT" || w[0] === "JOINT") {
      joints.push({ name: w[1], parent: stack.length ? stack[stack.length - 1] : -1, offset: [0, 0, 0], channels: [], at: 0 });
      stack.push(joints.length - 1);
    } else if (w[0] === "End") endSite = true;
    else if (w[0] === "OFFSET" && !endSite) joints[stack[stack.length - 1]].offset = [Number(w[1]), Number(w[2]), Number(w[3])];
    else if (w[0] === "CHANNELS") {
      const j = joints[stack[stack.length - 1]];
      j.channels = w.slice(2);
      j.at = count;
      count += j.channels.length;
    } else if (w[0] === "}") {
      if (endSite) endSite = false;
      else stack.pop();
    } else if (w[0] === "MOTION") break;
  }
  const dt = Number(lines[i + 2].split(":")[1]);
  const frames = lines.slice(i + 3).filter((l) => l.trim()).map((l) => l.trim().split(/\s+/).map(Number));
  return { joints, frames, fps: 1 / dt };
}

const mul = (a: M3, b: M3): M3 => {
  const o = new Array(9).fill(0) as number[];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) for (let k = 0; k < 3; k++) o[r * 3 + c] += a[r * 3 + k] * b[k * 3 + c];
  return o;
};
const app = (m: M3, v: V3): V3 => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];
const rot = (axis: string, deg: number): M3 => {
  const a = (deg * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  return axis === "X" ? [1, 0, 0, 0, c, -s, 0, s, c] : axis === "Y" ? [c, 0, s, 0, 1, 0, -s, 0, c] : [c, -s, 0, s, c, 0, 0, 0, 1];
};

/** Posição de cada junta no espaço, num quadro. */
function pose3d(joints: Joint[], f: number[]): V3[] {
  const R: M3[] = [];
  const P: V3[] = [];
  joints.forEach((j, i) => {
    let m: M3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];
    const pos: V3 = [...j.offset];
    j.channels.forEach((ch, k) => {
      const v = f[j.at + k];
      if (ch.endsWith("position")) pos["XYZ".indexOf(ch[0])] += v;
      else m = mul(m, rot(ch[0], v));
    });
    if (j.parent < 0) {
      R[i] = m;
      P[i] = pos;
    } else {
      const d = app(R[j.parent], pos);
      P[i] = [P[j.parent][0] + d[0], P[j.parent][1] + d[1], P[j.parent][2] + d[2]];
      R[i] = mul(R[j.parent], m);
    }
  });
  return P;
}

// ───────────────────────── contas ─────────────────────────

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const norm = (a: V3) => Math.hypot(a[0], a[1], a[2]);

function gauss(xs: number[], sigma: number): number[] {
  if (sigma <= 0) return xs;
  const r = Math.ceil(sigma * 3);
  const w = Array.from({ length: 2 * r + 1 }, (_, k) => Math.exp(-((k - r) ** 2) / (2 * sigma * sigma)));
  return xs.map((_, i) => {
    let s = 0;
    let t = 0;
    for (let k = -r; k <= r; k++) {
      const j = Math.max(0, Math.min(xs.length - 1, i + k));
      s += xs[j] * w[k + r];
      t += w[k + r];
    }
    return s / t;
  });
}

// Quadro final: [neck, head, le, lh, re, rh, lk, lf, rk, rf, lt, rt] relativos ao quadril (x, y; y para baixo),
// depois a altura do quadril acima do chão e o x do quadril.
export const JOINT_ORDER = ["neck", "head", "le", "lh", "re", "rh", "lk", "lf", "rk", "rf", "lt", "rt"] as const;
const NJ = JOINT_ORDER.length;
const HIP_H = NJ * 2;
const ROOT_X = HIP_H + 1;
const STRIDE = ROOT_X + 1;
const IDX = Object.fromEntries(JOINT_ORDER.map((n, i) => [n, i * 2])) as Record<(typeof JOINT_ORDER)[number], number>;

export type MotionClip = { n: number; once?: 1; speed?: number; hits?: number[]; d: number[] };

function convert(text: string, o: Opt): { clip: MotionClip; seam: number } {
  const bvh = parseBvh(text);
  const step = Math.max(1, Math.round(bvh.fps / SRC_FPS));
  const all = bvh.frames.slice(1).filter((_, i) => i % step === 0); // o quadro 0 é a pose em T
  // as pantomimas (sujeitos 79 e 80) começam e terminam em descanso: fica só o miolo
  const mime = /^(79|80)_/.test(o.clip) ? 0.16 : 0;
  const a = Math.round(o.from !== undefined ? o.from * SRC_FPS : all.length * mime);
  const b = Math.min(all.length, Math.round(o.to ? o.to * SRC_FPS : all.length * (1 - mime)));
  const P = all.slice(a, b).map((f) => pose3d(bvh.joints, f));
  const id = (n: string) => {
    const i = bvh.joints.findIndex((j) => j.name === n);
    if (i < 0) throw new Error(`junta ${n} não existe`);
    return i;
  };
  const J = {
    hip: id("Hips"), neck: id("Neck"), head: id("Head"),
    lul: id("LeftUpLeg"), ll: id("LeftLeg"), lf: id("LeftFoot"), lt: id("LeftToeBase"),
    rul: id("RightUpLeg"), rl: id("RightLeg"), rf: id("RightFoot"), rt: id("RightToeBase"),
    la: id("LeftArm"), lfa: id("LeftForeArm"), lh: id("LeftHand"),
    ra: id("RightArm"), rfa: id("RightForeArm"), rh: id("RightHand"),
  };
  // para onde o corpo olha (horizontal), suavizado: o boneco fica sempre de lado para a câmera
  const fx: number[] = [];
  const fz: number[] = [];
  P.forEach((p) => {
    const l = sub(p[J.lul], p[J.rul]);
    const m = Math.hypot(l[0], l[2]) || 1;
    fx.push(-l[2] / m);
    fz.push(l[0] / m);
  });
  const sx = o.fixedFacing ? fx.map(() => fx.slice(0, 30).reduce((s, v) => s + v, 0)) : gauss(fx, SRC_FPS * 0.6);
  const sz = o.fixedFacing ? fz.map(() => fz.slice(0, 30).reduce((s, v) => s + v, 0)) : gauss(fz, SRC_FPS * 0.6);
  const view = ((o.view ?? 32) * Math.PI) / 180;

  // proporção real → palitinho: cada osso mantém a direção (e o encurtamento da perspectiva) e ganha o nosso tamanho
  const legReal = norm(sub(P[0][J.ll], P[0][J.lul])) + norm(sub(P[0][J.lf], P[0][J.ll]));
  const scale = (LEN.thigh + LEN.shin) / legReal;
  const lows = P.map((p) => Math.min(...[J.lt, J.rt, J.lf, J.rf, J.lh, J.rh, J.hip, J.head].map((k) => p[k][1])));
  const floor = [...lows].sort((x, y) => x - y)[Math.floor(lows.length * 0.08)];

  let rows = P.map((p, i) => {
    const m = Math.hypot(sx[i], sz[i]) || 1;
    const f: [number, number] = [sx[i] / m, sz[i] / m];
    const proj = (v: V3): [number, number] => {
      const fwd = v[0] * f[0] + v[2] * f[1];
      const left = v[0] * f[1] - v[2] * f[0];
      return [fwd * Math.cos(view) + left * Math.sin(view), -v[1]];
    };
    const bone = (from: number, to: number, len: number, base: [number, number]): [number, number] => {
      const v = sub(p[to], p[from]);
      const [x, y] = proj(v);
      const k = len / (norm(v) || 1);
      return [base[0] + x * k, base[1] + y * k];
    };
    const neck = bone(J.hip, J.neck, LEN.torso, [0, 0]);
    const sh: [number, number] = [neck[0] * 0.86, neck[1] * 0.86];
    const head = bone(J.neck, J.head, LEN.head, neck);
    const le = bone(J.la, J.lfa, LEN.upper, sh);
    const lh = bone(J.lfa, J.lh, LEN.fore, le);
    const re = bone(J.ra, J.rfa, LEN.upper, sh);
    const rh = bone(J.rfa, J.rh, LEN.fore, re);
    const lk = bone(J.lul, J.ll, LEN.thigh, [0, 0]);
    const lf = bone(J.ll, J.lf, LEN.shin, lk);
    const rk = bone(J.rul, J.rl, LEN.thigh, [0, 0]);
    const rf = bone(J.rl, J.rf, LEN.shin, rk);
    const lt = bone(J.lf, J.lt, LEN.toe, lf);
    const rt = bone(J.rf, J.rt, LEN.toe, rf);
    const pts = [neck, head, le, lh, re, rh, lk, lf, rk, rf, lt, rt];
    // chão: o ponto mais baixo encosta nele; no ar (pulo, corrida), sobe o que a pessoa subiu
    const lowest = Math.max(12, ...pts.map((q, k) => q[1] + (k === 1 ? 36 : 0)));
    const lift = Math.max(0, (lows[i] - floor) * scale - 5);
    return [...pts.flat(), lowest + lift, 0];
  });

  // tira o tremido da captura (sem amolecer as batidas)
  const cols = Array.from({ length: STRIDE }, (_, c) => gauss(rows.map((r) => r[c]), 1.6));
  rows = rows.map((_, i) => cols.map((c) => c[i]));

  // x do quadril: o pé de apoio (o mais baixo) fica parado no chão
  let x = 0;
  let v = 0;
  for (let i = 1; i < rows.length; i++) {
    const low = (k: "lt" | "rt" | "lf" | "rf") => rows[i][IDX[k] + 1];
    const foot = Math.max(low("lt"), low("lf")) > Math.max(low("rt"), low("rf")) ? (low("lt") > low("lf") ? "lt" : "lf") : low("rt") > low("rf") ? "rt" : "rf";
    const air = rows[i][HIP_H] - Math.max(low("lt"), low("rt"), low("lf"), low("rf")) > 10;
    const d = air ? v : -(rows[i][IDX[foot]] - rows[i - 1][IDX[foot]]);
    v = v * 0.6 + d * 0.4;
    x += d;
    rows[i][ROOT_X] = x;
  }

  // ───── ciclo ─────
  const S = SRC_FPS;
  let from = 0;
  let to = rows.length - 1;
  let seam = 0;
  if (!o.once) {
    const minL = Math.round((o.min ?? 2.4) * S);
    const maxL = Math.min(rows.length - 20, Math.round((o.max ?? 6) * S));
    const vel = rows.map((r, i) => (i ? r.map((q, c) => (c === ROOT_X ? 0 : q - rows[i - 1][c])) : r.map(() => 0)));
    const energy = vel.map((q) => Math.hypot(...q));
    const cum = [0];
    energy.forEach((e) => cum.push(cum[cum.length - 1] + e));
    const meanE = cum[cum.length - 1] / energy.length;
    // quem anda precisa andar mesmo no trecho escolhido: compara com a melhor velocidade do clipe
    const pace = (i: number, j: number) => (rows[j][ROOT_X] - rows[i][ROOT_X]) / (j - i);
    let vref = 0.01;
    if (o.travel) for (let i = 0; i + minL < rows.length; i += 6) vref = Math.max(vref, pace(i, i + minL));
    let best = Infinity;
    const margin = 14;
    for (let i = margin; i + minL < rows.length - 2; i += 2)
      for (let j = i + minL; j <= Math.min(rows.length - 2, i + maxL); j += 2) {
        if (o.travel && pace(i, j) < vref * 0.7) continue;
        if (o.maxHip && [0, 0.25, 0.5, 0.75, 1].some((k) => rows[Math.round(i + (j - i) * k)][HIP_H] > o.maxHip!)) continue;
        let d = 0;
        for (let c = 0; c <= HIP_H; c++) d += (rows[i][c] - rows[j][c]) ** 2 + 9 * (vel[i][c] - vel[j][c]) ** 2;
        const act = (cum[j] - cum[i]) / (j - i) / (meanE || 1);
        const cost = Math.sqrt(d) - (o.travel ? 0 : 45 * Math.min(1.4, act));
        if (cost < best) {
          best = cost;
          seam = Math.sqrt(d);
          from = i;
          to = j;
        }
      }
    // emenda: os últimos quadros do ciclo escorregam para os que vêm antes do começo
    if (best === Infinity) throw new Error(`${o.clip}: nenhum trecho serve`);
    const n = 14;
    for (let k = 0; k < n; k++) {
      const w = 0.5 - Math.cos((Math.PI * (k + 1)) / (n + 1)) / 2;
      const src = rows[to - n + k];
      const dst = rows[from - n + k];
      const off = rows[to][ROOT_X] - rows[from][ROOT_X];
      rows[to - n + k] = src.map((q, c) => q + (dst[c] + (c === ROOT_X ? off : 0) - q) * w);
    }
  }
  const sec = (to - from) / S;
  const n = Math.max(2, Math.round(sec * OUT_FPS)) + (o.once ? 1 : 0);
  const at = (q: number) => {
    const i = Math.min(rows.length - 1, Math.floor(q));
    const j = Math.min(rows.length - 1, i + 1);
    return rows[i].map((s, c) => s + (rows[j][c] - s) * (q - i));
  };
  const span = o.once ? n - 1 : n;
  const out = Array.from({ length: n }, (_, i) => at(from + ((to - from) * i) / span));
  const x0 = out[0][ROOT_X];
  const drift = rows[to][ROOT_X] - rows[from][ROOT_X];
  // quem anda: fica a velocidade média (o mundo desloca); quem está no lugar: volta ao ponto de partida a cada ciclo
  out.forEach((r, i) => (r[ROOT_X] = r[ROOT_X] - x0 - (o.once ? 0 : (drift * i) / span)));
  const mid = o.once ? 0 : out.reduce((s, r) => s + r[ROOT_X], 0) / n;
  out.forEach((r) => (r[ROOT_X] = Math.max(-170, Math.min(170, r[ROOT_X] - mid))));

  const clip: MotionClip = { n, ...(o.once ? { once: 1 as const } : {}), ...(o.travel ? { speed: Math.round(Math.abs(drift) / sec) } : {}), d: out.flat().map((q) => Math.round(q)) };
  if (o.hits) {
    const k = o.hits === "hand" ? IDX.rh : IDX.rf;
    const sp = out.map((r, i) => {
      const p = out[(i - 1 + n) % n];
      return Math.hypot(r[k] - p[k], r[k + 1] - p[k + 1]);
    });
    const top = Math.max(...sp);
    const hits: number[] = [];
    [...sp.keys()].sort((p, q) => sp[q] - sp[p]).forEach((i) => {
      if (sp[i] > top * 0.55 && hits.every((h) => Math.min(Math.abs(h - i), n - Math.abs(h - i)) > OUT_FPS * 0.35)) hits.push(i);
    });
    clip.hits = hits.sort((p, q) => p - q);
  }
  return { clip, seam };
}

/** Folha de conferência: 9 quadros por movimento, uma linha para cada. */
function sheet(clips: Record<string, MotionClip>, ids: string[]): string {
  const CW = 210;
  const CH = 200;
  let s = "";
  ids.forEach((id, row) => {
    const c = clips[id];
    s += `<text x="8" y="${row * CH + 22}" font-size="18" font-family="Arial">${id} ${(c.n / OUT_FPS).toFixed(1)}s${c.speed ? ` ${c.speed}px/s` : ""}${c.hits ? ` hits ${c.hits.length}` : ""}</text><line x1="0" x2="${CW * 9}" y1="${row * CH + 186}" y2="${row * CH + 186}" stroke="#bbb"/>`;
    for (let k = 0; k < 9; k++) {
      const f = Math.min(c.n - 1, Math.floor((k * c.n) / (c.once ? 8 : 9)));
      const r = c.d.slice(f * STRIDE, (f + 1) * STRIDE);
      const g = (n: keyof typeof IDX) => `${r[IDX[n]]} ${r[IDX[n] + 1]}`;
      s += `<g transform="translate(${k * CW + 105 + r[ROOT_X] * 0.42} ${row * CH + 186 - r[HIP_H] * 0.42}) scale(0.42)" fill="none" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"><path stroke="#c33" d="M${r[0] * 0.86} ${r[1] * 0.86} L${g("le")} L${g("lh")} M0 0 L${g("lk")} L${g("lf")} L${g("lt")}"/><path stroke="#111" d="M0 0 L${g("neck")} M${r[0] * 0.86} ${r[1] * 0.86} L${g("re")} L${g("rh")} M0 0 L${g("rk")} L${g("rf")} L${g("rt")}"/><circle cx="${r[2]}" cy="${r[3]}" r="36" fill="#fff" stroke="#111"/></g>`;
    }
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${CW * 9}" height="${CH * ids.length}"><rect width="100%" height="100%" fill="#fff"/>${s}</svg>`;
}

function main() {
  const dir = arg("bvh");
  if (!dir) throw new Error("Informe a pasta dos BVH: --bvh <pasta>");
  const clips: Record<string, MotionClip> = {};
  for (const [id, o] of Object.entries(CLIPS)) {
    const { clip, seam } = convert(fs.readFileSync(path.join(dir, `${o.clip}.bvh`), "latin1"), o);
    clips[id] = clip;
    console.log(`${id.padEnd(14)} ${o.clip}  ${(clip.n / OUT_FPS).toFixed(1)}s  emenda ${seam.toFixed(0)}${clip.speed ? `  ${clip.speed}px/s` : ""}${clip.hits ? `  batidas ${clip.hits.join(",")}` : ""}`);
  }
  const out = path.join("remotion", "stick", "motion-data.json");
  fs.writeFileSync(out, `{"fps":${OUT_FPS},"stride":${STRIDE},"clips":{\n${Object.entries(clips).map(([k, c]) => `${JSON.stringify(k)}:${JSON.stringify(c)}`).join(",\n")}\n}}\n`);
  console.log(`${Object.keys(clips).length} movimentos → ${out} (${(fs.statSync(out).size / 1024).toFixed(0)} KB)`);
  const sh = arg("sheet");
  if (sh) {
    fs.mkdirSync(sh, { recursive: true });
    const ids = Object.keys(clips);
    for (let i = 0; i < ids.length; i += 9) fs.writeFileSync(path.join(sh, `folha-${i / 9 + 1}.svg`), sheet(clips, ids.slice(i, i + 9)));
  }
}
main();
