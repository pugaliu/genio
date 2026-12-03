// Biblioteca do palitinho — ações: a pose do boneco em cada instante (t em segundos) e o andar dos zumbis.
// Para uma ação nova: um "case" aqui, o id em STICK_ACTIONS (remotion/types.ts) e a descrição em catalog.ts.
import { interpolate } from "remotion";
import { sin, type Action, type Pose } from "./core";

/** Pose do boneco para a ação, no tempo t (segundos) da cena. */
export function heroPose(action: Action, t: number): Pose {
  const base: Pose = { lean: 0, head: 0, la: [-12, -8], ra: [12, 8], ll: [-7, 4], rl: [7, 4] };
  const breath = sin(t * 2.4) * 2;
  switch (action) {
    case "andar":
    case "procurar": {
      const k = action === "procurar" ? 3.6 : 5.6;
      const s = sin(t * k);
      return { lean: 4, head: action === "procurar" ? sin(t * 0.9) * 14 : 0, la: [-s * 26, -18], ra: [s * 26, 14], ll: [s * 28, Math.max(0, -s) * 32], rl: [-s * 28, Math.max(0, s) * 32], lift: Math.abs(s) * 5 };
    }
    case "correr":
    case "fugir": {
      const s = sin(t * 13);
      return { lean: 16, head: action === "fugir" && sin(t * 1.3) > 0.6 ? -50 : -6, la: [-s * 60, -85], ra: [s * 60, -85], ll: [s * 52, 20 + Math.max(0, -s) * 70], rl: [-s * 52, 20 + Math.max(0, s) * 70], lift: Math.abs(s) * 16 };
    }
    case "esconder": {
      const tremble = sin(t * 40) * 1.5;
      return { lean: 38 + tremble, head: -20, la: [40, 80], ra: [55, 75], ll: [85, -150], rl: [70, -140] };
    }
    case "espiar":
      return { lean: 30 + sin(t * 1.2) * 6, head: 18, la: [30, 60], ra: [60, 40], ll: [80, -140], rl: [60, -120] };
    case "lutar": {
      // golpe com o taco a cada 0,9 s
      const c = (t % 0.9) / 0.9;
      const swing = c < 0.55 ? interpolate(c, [0, 0.55], [-150, -165]) : interpolate(c, [0.55, 0.75, 1], [-165, 70, 40]);
      return { lean: c > 0.55 && c < 0.8 ? 16 : 2, head: 0, la: [-20, -30], ra: [swing, -15], ll: [-22, 10], rl: [24, 6] };
    }
    case "pular": {
      const c = (t % 1.3) / 1.3;
      const up = c < 0.6 ? sin((c / 0.6) * Math.PI) : 0;
      return { lean: 2, head: -6, la: [-150 * up - 10, 20], ra: [150 * up + 10, -20], ll: [-10 - up * 25, up * 60], rl: [10 + up * 20, up * 50], lift: up * 150 };
    }
    case "comer": {
      const bite = (sin(t * 4) + 1) / 2;
      return { ...base, lean: 3 + breath * 0.3, la: [-10, -10], ra: [30 + bite * 20, 130 - bite * 20], head: bite * 6 };
    }
    case "assustado": {
      const shake = sin(t * 45) * 3;
      return { lean: -14 + shake, head: -10, la: [-160 + shake * 2, 30], ra: [160 + shake * 2, -30], ll: [-14, 6], rl: [16, 6], lift: Math.max(0, sin(t * 3)) * 8 };
    }
    case "comemorar": {
      const c = (t % 0.8) / 0.8;
      const up = sin(c * Math.PI);
      return { lean: 0, head: -10, la: [-160, -10], ra: [160, 10], ll: [-14 - up * 10, up * 40], rl: [14 + up * 10, up * 40], lift: up * 70 };
    }
    case "pensar":
      return { ...base, lean: 2 + breath * 0.2, head: 12, la: [-8, -6], ra: [40, 140] };
    case "falar": {
      const g = sin(t * 3);
      return { ...base, lean: 3, head: g * 4, ra: [50 + g * 25, 60 + g * 20], la: [-14, -10] };
    }
    case "barricar": {
      const c = (t % 0.5) / 0.5;
      const hit = c < 0.5 ? interpolate(c, [0, 0.5], [120, 150]) : interpolate(c, [0.5, 0.7, 1], [150, 70, 120]);
      return { lean: 6, head: 0, la: [80, 20], ra: [hit, 10], ll: [-14, 6], rl: [16, 6] };
    }
    case "acenar": {
      const w = sin(t * 9) * 25;
      return { ...base, ra: [165, w], la: [-12, -8] };
    }
    case "dirigir":
      return { lean: 6, head: 0, la: [60, -40], ra: [65, -40], ll: [80, -80], rl: [85, -80] };
    case "dormir":
    case "acordar":
    case "cair":
      return { ...base };
    default:
      return { ...base, lean: breath * 0.3, la: [-12 + breath, -8], ra: [12 - breath, 8] };
  }
}

/** Pose do zumbi (andar arrastado, braços para frente). */
export function zombiePose(t: number, phase: number, attacking: boolean): Pose {
  const s = sin(t * 3.1 + phase);
  if (attacking) {
    const r = sin(t * 7 + phase);
    return { lean: 18, head: 22, la: [95 + r * 10, -10], ra: [100 - r * 10, -5], ll: [-14, 10], rl: [18, 8] };
  }
  return { lean: 12 + s * 3, head: 24 + sin(t * 1.7 + phase) * 8, la: [88 + s * 6, -8], ra: [96 - s * 6, -4], ll: [s * 16, Math.max(0, -s) * 14], rl: [-s * 16, Math.max(0, s) * 14], lift: Math.abs(s) * 3 };
}
