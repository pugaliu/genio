// Montagem dentro da cena: a mesma frase é mostrada em 1 a 4 planos (geral, médio, close, detalhe), com corte seco a cada 2 a 5 s.
// O detalhe entra na palavra em que o objeto é dito. Tudo decidido pela cena: o mesmo vídeo sai sempre igual.
import type { StickScene } from "../../types";
import type { Insert } from "./look";

export type PlanKind = "geral" | "medio" | "close" | "detalhe";
export type Plan = { kind: PlanKind; from: number; to: number; insert?: Insert; drawing?: number };

/** Tamanho médio de um plano (s) por ritmo, 1 a 5. */
const TARGET = [4.8, 4.2, 3.5, 2.9, 2.4];
const MIN = 1.5;

/** Quanto tempo o detalhe precisa para ser lido. */
const readTime = (i: Insert) => {
  const chars = [i.title ?? "", ...(i.lines ?? [])].join(" ").length;
  return Math.min(5.5, Math.max(2.2, 1.3 + chars * 0.055 + (i.kind === "caderno" ? 0.8 : 0)));
};

/** O detalhe tem o que mostrar? */
const hasContent = (s: StickScene) => {
  const i = s.insert!;
  if (i.kind === "objeto") return !!s.drawings?.length;
  if (i.kind === "relogio") return !!(i.title || i.lines?.length || s.clock);
  if (i.kind === "rota") return (i.lines?.filter(Boolean).length ?? 0) >= 2;
  return !!(i.title || i.lines?.some(Boolean));
};

const NO_CLOSE = new Set(["dirigir", "dormir", "acordar", "cair", "estrelinha", "engatinhar"]);
export const canClose = (s: StickScene) => !NO_CLOSE.has(s.action) && !(s.odd ?? []).length && !s.extra?.action;

export function planShots(s: StickScene, dur: number, index: number, pace = 3): Plan[] {
  const close = canClose(s);
  const target = TARGET[Math.max(0, Math.min(4, Math.round(pace) - 1))];
  // 1) o detalhe: o que o roteiro pediu, ou o objeto dito na frase (uma cena sim, outra não)
  let cut: Plan | null = null;
  if (s.insert && dur >= 2.6 && hasContent(s)) {
    const need = readTime(s.insert);
    let from = Math.max(0, (s.insert.at ?? Math.max(MIN, dur * 0.4)) - 0.12);
    if (dur - from < Math.min(need, 1.6)) from = Math.max(0, dur - need);
    if (from < MIN) from = 0;
    const to = dur - (from + need) < MIN ? dur : from + need;
    cut = { kind: "detalhe", from, to, insert: s.insert };
  } else if (!s.narrator && dur >= 4.2) {
    const i = (s.drawings ?? []).findIndex((d) => d.word && (d.at ?? -1) >= MIN && (d.at ?? 0) <= dur - 1.3 && d.place !== "ceu");
    if (i >= 0 && index % 2 === 0) {
      const from = s.drawings![i].at! - 0.1;
      const to = dur - (from + 1.9) < MIN ? dur : from + 1.9;
      cut = { kind: "detalhe", from, to, drawing: i };
    }
  }
  // 2) o resto, alternando os planos
  const first: PlanKind = s.shot === "close" && close ? "close" : s.shot === "medio" || s.shot === "close" ? "medio" : s.shot ? "geral" : index === 0 ? "medio" : s.from ? (index % 2 && close ? "close" : "medio") : "geral";
  const cycle: PlanKind[] = close ? ["geral", "medio", "close"] : ["geral", "medio"];
  let k = cycle.indexOf(first);
  const out: Plan[] = [];
  const fill = (a: number, b: number) => {
    if (b - a <= 0.02) return;
    const n = Math.max(1, Math.min(Math.floor((b - a) / MIN), Math.round((b - a) / target)));
    for (let i = 0; i < n; i++) {
      out.push({ kind: cycle[k % cycle.length], from: a + ((b - a) * i) / n, to: a + ((b - a) * (i + 1)) / n });
      k++;
    }
  };
  fill(0, cut ? cut.from : dur);
  if (cut) {
    out.push(cut);
    // depois do detalhe, a reação de quem viu
    if (close && out.length > 1) k = cycle.indexOf(out[out.length - 2].kind === "close" ? "medio" : "close");
    fill(cut.to, dur);
  }
  return out;
}
export const planAt = (plans: Plan[], t: number): Plan => plans.find((p) => t < p.to - 1e-6) ?? plans[plans.length - 1];
