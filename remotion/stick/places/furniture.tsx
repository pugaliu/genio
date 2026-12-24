// Lugares — móveis e objetos dos lugares fechados, desenhados em código no traço do palitinho. Cada peça é uma função
// (sorteio, paleta) → { w, h, el }: x de 0 a w, base em y = 0 e para cima negativo. O cômodo (rooms.tsx) escolhe quais
// entram e onde. Para uma peça nova: escreva-a aqui e cite o nome no lugar (catalog.ts).
import React from "react";
import { HAND, INK } from "../core";
import type { Rng } from "./rng";

export type Pal = { wall: string; floor: string; wood: string; fab: string; acc: string };
export type Item = { w: number; h: number; el: React.ReactNode };
export type Draw = (r: Rng, p: Pal) => Item;

const g = (...k: React.ReactNode[]) => React.createElement("g", null, ...k);
/** caixa: x, altura da base, largura, altura */
const B = (x: number, up: number, w: number, h: number, fill = "none", rx = 0, sw?: number) => <rect x={x} y={-up - h} width={Math.max(0, w)} height={Math.max(0, h)} rx={rx} fill={fill} strokeWidth={sw} />;
const O = (x: number, up: number, r: number, fill = "none", sw?: number) => <circle cx={x} cy={-up} r={r} fill={fill} strokeWidth={sw} />;
const L = (x1: number, u1: number, x2: number, u2: number, sw?: number, stroke?: string) => <line x1={x1} y1={-u1} x2={x2} y2={-u2} strokeWidth={sw} stroke={stroke} strokeLinecap="round" />;
const P = (d: string, fill = "none", sw?: number, stroke?: string) => <path d={d} fill={fill} strokeWidth={sw} stroke={stroke} strokeLinejoin="round" strokeLinecap="round" />;
const T = (x: number, up: number, size: number, s: string, fill = INK, anchor: "start" | "middle" = "middle") => (
  <text x={x} y={-up} fontSize={size} fontFamily={HAND} fill={fill} stroke="none" textAnchor={anchor}>
    {s}
  </text>
);
const many = (n: number, f: (i: number) => React.ReactNode) => Array.from({ length: n }, (_, i) => <React.Fragment key={i}>{f(i)}</React.Fragment>);
const METAL = "#aab4bd";
const DARK = "#4d5660";
const PAPER = "#f7f3e8";
const BOOKS = ["#c0504d", "#4f81bd", "#9bbb59", "#e0a030", "#8064a2", "#3f8f8f", "#d98b6a", "#5a5f73"];
const it = (w: number, h: number, ...k: React.ReactNode[]): Item => ({ w, h, el: g(...k) });

/** Fileira de coisas numa prateleira (livros, potes, caixas, garrafas). */
const goods = (r: Rng, k: string, x: number, up: number, w: number, max: number, kind: "livros" | "potes" | "caixas" | "garrafas") => {
  const out: React.ReactNode[] = [];
  let cx = x + 4;
  for (let i = 0; cx < x + w - 14 && i < 40; i++) {
    const c = r.pick(`${k}c${i}`, BOOKS);
    const bw = kind === "livros" ? r.n(`${k}w${i}`, 13, 26) : kind === "garrafas" ? 20 : r.n(`${k}w${i}`, 28, 50);
    if (cx + bw > x + w - 4) break;
    const bh = max * r.n(`${k}h${i}`, 0.6, 0.95);
    if (r.n(`${k}g${i}`, 0, 1) > 0.12)
      out.push(
        <React.Fragment key={i}>
          {kind === "garrafas" ? P(`M${cx + 3} ${-up} V${-up - bh * 0.6} L${cx + 8} ${-up - bh * 0.74} V${-up - bh} H${cx + 13} V${-up - bh * 0.74} L${cx + 18} ${-up - bh * 0.6} V${-up} Z`, c, 3) : B(cx, up, bw, bh, c, kind === "potes" ? 7 : 1, 3)}
          {kind === "potes" && B(cx + 4, up + bh * 0.25, bw - 8, bh * 0.35, PAPER, 0, 0)}
        </React.Fragment>,
      );
    cx += bw + (kind === "livros" ? 1 : 7);
  }
  return out;
};
const shelf = (kind: "livros" | "potes" | "caixas" | "garrafas", color?: string): Draw => (r, p) => {
  const w = r.n("w", 230, 340);
  const n = 4 + r.i("n", 2);
  const h = n * 98 + 20;
  return it(w, h, B(0, 0, w, h, color ?? p.wood), ...Array.from({ length: n }, (_, i) => <React.Fragment key={i}>{B(12, 12 + i * 98, w - 24, 86, "rgba(0,0,0,0.28)", 0, 3)}{goods(r, `s${i}`, 14, 14 + i * 98, w - 28, 74, kind)}</React.Fragment>));
};
const chairs = (n: number, gap: number, fill: string) => many(n, (i) => g(B(i * gap, 44, 62, 12, fill), B(i * gap, 56, 12, 70, fill), L(i * gap + 6, 44, i * gap + 6, 0), L(i * gap + 56, 44, i * gap + 56, 0)));
const screen = (r: Rng, k: string, x: number, up: number, w: number, h: number) => {
  const kind = r.i(k, 4);
  return g(
    B(x, up, w, h, "#12303a", 4, 4),
    kind === 0 ? P(`M${x + 8} ${-up - h * 0.4} l${w * 0.18} 0 l${w * 0.08} ${-h * 0.35} l${w * 0.1} ${h * 0.6} l${w * 0.08} ${-h * 0.25} h${w * 0.35}`, "none", 4, "#5ef0a0") : null,
    kind === 1 ? many(4, (i) => B(x + 10 + (i * (w - 20)) / 4, up + 8, (w - 20) / 4 - 6, (h - 18) * r.n(`${k}${i}`, 0.2, 0.95), "#4fc3f7", 0, 0)) : null,
    kind === 2 ? many(4, (i) => B(x + 10, up + h - 18 - i * (h / 5), (w - 20) * r.n(`${k}${i}`, 0.3, 0.95), 6, "#9be7ff", 0, 0)) : null,
    kind === 3 ? g(<circle cx={x + w / 2} cy={-up - h / 2} r={h * 0.32} fill="none" stroke="#5ef0a0" strokeWidth={3} />, L(x + w / 2, up + h / 2, x + w / 2 + h * 0.22, up + h / 2 + h * 0.2, 3, "#5ef0a0")) : null,
  );
};

export const FLOOR: Record<string, Draw> = {
  sofa: (r, p) => { const w = r.n("w", 300, 380); return it(w, 170, B(20, 60, w - 40, 110, p.fab, 26), B(0, 20, 60, 100, p.fab, 22), B(w - 60, 20, 60, 100, p.fab, 22), B(44, 30, w - 88, 52, p.fab, 14), L(w / 2, 32, w / 2, 80, 4), B(70, 78, 56, 50, p.acc, 10, 4), L(30, 20, 30, 0), L(w - 30, 20, w - 30, 0)); },
  poltrona: (_r, p) => it(180, 180, B(26, 40, 128, 140, p.acc, 34), B(0, 20, 48, 90, p.acc, 18), B(132, 20, 48, 90, p.acc, 18), B(36, 30, 108, 44, p.acc, 12), L(24, 20, 24, 0), L(156, 20, 156, 0)),
  tv: (r, p) => it(300, 270, B(0, 0, 300, 74, p.wood), L(150, 0, 150, 74, 4), B(50, 84, 200, 128, DARK, 10), screen(r, "tv", 62, 96, 176, 104), L(120, 212, 90, 262, 4), L(150, 212, 186, 262, 4)),
  estante: shelf("livros"),
  prateleira: shelf("caixas"),
  gondola: shelf("potes", "#c9c9c0"),
  adega: shelf("garrafas"),
  mesa: (_r, p) => it(330, 150, B(0, 100, 330, 18, p.wood), L(30, 100, 30, 0, 12, p.wood), L(300, 100, 300, 0, 12, p.wood), L(24, 100, 24, 0), L(36, 100, 36, 0), L(294, 100, 294, 0), L(306, 100, 306, 0), B(130, 118, 50, 34, p.acc, 6, 4), O(210, 130, 12, "#e85d4a", 4)),
  mesa_jantar: (_r, p) => it(420, 160, chairs(2, 330, p.wood), B(50, 100, 320, 16, p.wood), P(`M56 -100 h308 l-14 34 h-280 Z`, p.fab, 4), L(90, 66, 90, 0, 10), L(330, 66, 330, 0, 10), P(`M190 -116 q-14 -30 20 -34 q34 4 20 34 Z`, p.acc, 4)),
  comoda: (r, p) => it(230, 200, B(0, 14, 230, 150, p.wood), many(3, (i) => g(B(12, 24 + i * 46, 206, 38, "rgba(255,255,255,0.12)", 0, 3), O(115, 43 + i * 46, 6, p.acc, 3))), L(16, 14, 16, 0), L(214, 14, 214, 0), r.i("v", 2) ? g(B(30, 164, 40, 46, PAPER, 0, 4), O(170, 180, 18, p.acc, 4)) : g(P("M150 -164 l10 -34 h30 l10 34 Z", p.fab, 4), B(40, 164, 70, 12, BOOKS[1], 0, 3), B(46, 176, 60, 12, BOOKS[0], 0, 3))),
  guarda_roupa: (_r, p) => it(250, 440, B(0, 14, 250, 420, p.wood), B(12, 26, 108, 396, "rgba(255,255,255,0.1)", 0, 4), B(130, 26, 108, 396, "rgba(255,255,255,0.1)", 0, 4), O(108, 220, 6, p.acc, 3), O(142, 220, 6, p.acc, 3), L(16, 14, 16, 0), L(234, 14, 234, 0)),
  criado: (_r, p) => it(120, 250, B(0, 0, 120, 120, p.wood), O(60, 60, 7, p.acc, 3), L(60, 120, 60, 180, 6), P("M20 -180 L36 -250 H84 L100 -180 Z", "#ffe9a8", 5)),
  cama: (_r, p) => it(520, 250, B(0, 0, 36, 250, p.wood), B(484, 0, 36, 170, p.wood), B(30, 40, 460, 60, p.wood), B(30, 96, 460, 74, p.fab, 14), B(44, 150, 130, 54, "#fff", 20), B(210, 92, 276, 84, p.acc, 12)),
  beliche: (_r, p) => it(400, 430, L(8, 0, 8, 430, 14, DARK), L(392, 0, 392, 430, 14, DARK), many(2, (i) => g(B(8, 90 + i * 190, 384, 20, METAL), B(14, 110 + i * 190, 372, 40, p.fab, 10), B(24, 146 + i * 190, 80, 28, "#fff", 10, 4))), L(330, 0, 330, 380, 5), L(372, 0, 372, 380, 5), many(6, (i) => L(330, 40 + i * 56, 372, 40 + i * 56, 5))),
  porta: (r, p) => { const f = r.pick("f", [p.wood, p.acc, "#7a4b2d", "#5f7d8c"]); return it(200, 460, B(0, 0, 200, 460, "rgba(0,0,0,0.25)"), B(14, 0, 172, 446, f), r.i("k", 2) ? g(B(38, 240, 124, 170, "rgba(255,255,255,0.14)", 0, 4), B(38, 40, 124, 170, "rgba(255,255,255,0.14)", 0, 4)) : B(48, 270, 104, 120, "#cfe9ff", 8, 5), O(162, 220, 9, "#e8c45a", 4)); },
  geladeira: (r) => { const c = r.pick("c", ["#eef3f5", "#cfd8dc", "#f1b8a8", "#a8d8cf"]); return it(180, 400, B(0, 10, 180, 390, c, 14), L(0, 270, 180, 270), B(18, 290, 12, 80, METAL, 4, 3), B(18, 130, 12, 110, METAL, 4, 3), B(90, 180, 34, 34, "#ffe27a", 0, 3), B(128, 206, 28, 28, "#ff9e9e", 0, 3)); },
  fogao: () => it(200, 260, B(0, 0, 200, 180, "#e6eaec", 6), B(24, 24, 152, 92, DARK, 6), B(34, 34, 132, 60, "#7a4a2a", 4, 3), many(4, (i) => O(38 + i * 42, 150, 10, INK, 3)), B(0, 180, 200, 10, DARK), P("M50 -190 v-44 h84 v44 Z M134 -220 h34", METAL, 5)),
  pia: (r, p) => { const w = r.n("w", 330, 430); return it(w, 230, B(0, 0, w, 168, p.fab), many(3, (i) => g(B(10 + (i * (w - 10)) / 3, 14, (w - 40) / 3, 138, "rgba(255,255,255,0.16)", 0, 4), O(24 + (i * (w - 10)) / 3 + 10, 120, 6, METAL, 3))), B(-8, 168, w + 16, 18, "#e9e4d8"), P(`M${w * 0.55} -186 v-52 q0 -20 24 -20 q22 0 22 26`, "none", 9, METAL), B(24, 186, 44, 30, p.acc, 4, 4), O(110, 200, 16, "#e85d4a", 4), O(134, 198, 14, "#f2c14e", 4)); },
  banheira: () => it(360, 170, P("M10 -140 h340 q0 116 -70 120 h-200 q-70 -4 -70 -120 Z", "#fff"), B(-4, 132, 368, 18, "#fff", 9), L(70, 20, 56, 0, 10), L(290, 20, 304, 0, 10), P("M326 -150 v-50 h-34", "none", 9, METAL), many(6, (i) => O(70 + i * 38, 152 + (i % 2) * 10, 20, "#eaf6ff", 3))),
  privada: () => it(150, 220, B(0, 110, 70, 100, "#fff", 6), B(-6, 206, 82, 14, "#fff", 4), P("M30 -110 h110 q4 60 -52 70 v40 h-46 v-40 Z", "#fff"), B(24, 104, 124, 14, "#fff", 7)),
  lavatorio: () => it(170, 200, P("M0 -170 h170 q-10 54 -60 58 v112 h-50 v-112 q-50 -4 -60 -58 Z", "#fff"), P("M85 -172 v-26 h28", "none", 8, METAL)),
  mesa_trabalho: (r, p) => it(330, 250, B(0, 110, 330, 16, p.wood), B(222, 0, 100, 110, p.wood), many(2, (i) => g(B(232, 12 + i * 50, 80, 40, "rgba(255,255,255,0.14)", 0, 3), L(262, 32 + i * 50, 282, 32 + i * 50, 4))), L(16, 110, 16, 0, 10), B(80, 146, 130, 92, DARK, 6), screen(r, "pc", 90, 156, 110, 72), B(130, 126, 30, 20, DARK, 0, 3), B(236, 126, 60, 10, PAPER, 0, 3), B(240, 136, 54, 10, PAPER, 0, 3)),
  // escrivaninha de época: máquina de escrever, tinteiro e papéis
  mesa_antiga: (_r, p) => it(330, 220, B(0, 110, 330, 16, p.wood), B(222, 0, 100, 110, p.wood), many(2, (i) => g(B(232, 12 + i * 50, 80, 40, "rgba(255,255,255,0.14)", 0, 3), L(262, 32 + i * 50, 282, 32 + i * 50, 4))), L(16, 110, 16, 0, 10), B(112, 168, 64, 44, PAPER, 0, 3), B(86, 126, 116, 40, DARK, 8), B(98, 158, 92, 14, DARK, 4), B(236, 126, 60, 10, PAPER, 0, 3), B(28, 126, 26, 24, p.acc, 4, 4)),
  arquivo: () => it(130, 300, B(0, 0, 130, 300, "#8e9aa3", 4), many(4, (i) => g(B(10, 12 + i * 72, 110, 60, "rgba(255,255,255,0.16)", 0, 3), B(46, 44 + i * 72, 38, 12, PAPER, 0, 3)))),
  bebedouro: () => it(90, 290, B(6, 0, 78, 170, "#eef3f5", 6), P("M16 -170 h58 v-84 q-6 -20 -29 -20 q-23 0 -29 20 Z", "#8fd3f4", 5), L(30, 130, 40, 130, 6), L(52, 130, 62, 130, 6)),
  planta: (r, p) => { const h = r.n("h", 150, 260); return it(130, h, P("M30 0 h70 l12 -70 h-94 Z", r.pick("v", [p.acc, "#b5643c", "#e9e4d8"])), many(6, (i) => { const a = -1 + (i / 5) * 2; return P(`M65 -70 Q ${65 + a * 40} ${-h * 0.75} ${65 + a * 74} ${-h + Math.abs(a) * 60} Q ${65 + a * 10} ${-h * 0.55} 65 -70 Z`, i % 2 ? "#4f9a55" : "#3f8248", 4); })); },
  abajur: (_r, p) => it(130, 380, B(30, 0, 70, 12, DARK, 6), L(65, 12, 65, 300, 7), P("M14 -290 L36 -380 H94 L116 -290 Z", p.acc), P("M14 -290 L-60 0 H190 L116 -290 Z", "rgba(255,230,140,0.16)", 0)),
  lareira: () => it(360, 380, B(0, 0, 360, 300, "#a4634a"), many(5, (i) => many(6, (j) => B(6 + j * 60 - (i % 2) * 24, 12 + i * 58, 48, 44, "rgba(0,0,0,0.1)", 0, 2))), B(-20, 300, 400, 26, "#6b4a2b"), B(80, 0, 200, 190, "#2a1a16", 8), P("M130 -8 q-24 -60 24 -90 q-2 40 22 50 q6 -60 34 -90 q40 70 16 130 Z", "#ff9e3d", 4), P("M160 -8 q-6 -36 18 -56 q22 26 14 56 Z", "#ffe27a", 0), B(60, 326, 40, 50, PAPER, 0, 4), O(280, 350, 22, "#e8c45a", 4)),
  tapete: (_r, p) => it(420, 16, <ellipse cx={210} cy={44} rx={250} ry={30} fill={p.acc} opacity={0.85} strokeWidth={4} />, <ellipse cx={210} cy={44} rx={190} ry={19} fill="none" strokeWidth={3} />),
  caixas: (r) => { const n = 3 + r.i("n", 3); return it(280, 260, many(n, (i) => { const x = [0, 140, 60, 170, 10][i]; const up = [0, 0, 116, 112, 226][i]; const w = [130, 134, 120, 96, 80][i]; const h = [116, 112, 110, 90, 70][i]; return g(B(x, up, w, h, "#c8955a"), B(x + w / 2 - 12, up, 24, h, "#e2bb86", 0, 3)); })); },
  engradados: () => it(260, 250, many(3, (i) => { const [x, up] = [[0, 0], [134, 0], [64, 124]][i]; return g(B(x, up, 124, 120, "#a8743f"), B(x + 12, up + 12, 100, 96, "#c08a50", 0, 4), P(`M${x + 14} ${-up - 14} l96 -92 M${x + 110} ${-up - 14} l-96 -92`, "none", 6)); })),
  barris: (_r, p) => it(260, 280, many(3, (i) => { const [x, up] = [[0, 0], [130, 0], [66, 140]][i]; return g(P(`M${x + 12} ${-up} h96 q18 -66 0 -132 h-96 q-18 66 0 132 Z`, p.wood), L(x + 6, up + 36, x + 114, up + 36, 7, DARK), L(x + 6, up + 98, x + 114, up + 98, 7, DARK)); })),
  tambores: (r) => it(240, 170, many(2, (i) => g(B(i * 124, 0, 112, 164, r.pick(`c${i}`, ["#4f81bd", "#c0504d", "#e0a030", "#6a8f5a"]), 10), L(i * 124, 54, i * 124 + 112, 54, 5), L(i * 124, 112, i * 124 + 112, 112, 5), P(`M${i * 124 + 56} -100 l18 30 h-36 Z`, "#ffe27a", 4)))),
  balcao: (r, p) => { const w = r.n("w", 380, 520); return it(w, 230, B(0, 0, w, 168, p.wood), B(-14, 168, w + 28, 20, p.acc), many(Math.floor(w / 110), (i) => B(18 + i * 110, 20, 86, 124, "rgba(255,255,255,0.13)", 0, 4)), B(w - 130, 188, 92, 54, DARK, 6), B(w - 118, 206, 40, 24, "#9be7a8", 0, 3), O(50, 196, 15, "#e8c45a", 4)); },
  bar: (r, p) => it(560, 420, B(20, 200, 520, 220, "rgba(0,0,0,0.3)"), many(2, (i) => g(B(20, 226 + i * 98, 520, 10, p.wood, 0, 4), goods(r, `b${i}`, 26, 236 + i * 98, 508, 78, "garrafas"))), B(0, 0, 560, 160, p.wood), B(-14, 160, 588, 20, p.acc), many(4, (i) => g(O(70 + i * 140, 90, 24, p.fab), L(70 + i * 140, 66, 70 + i * 140, 0, 8)))),
  mesa_bar: (_r, p) => it(230, 150, g(L(30, 60, 30, 0, 8), O(30, 62, 24, p.fab), L(200, 60, 200, 0, 8), O(200, 62, 24, p.fab)), B(40, 112, 150, 14, p.wood, 6), L(115, 112, 115, 0, 10), P("M90 -126 l4 -30 h20 l4 30 Z", "#ffe27a", 4), P("M132 -126 l4 -30 h20 l4 30 Z", "#ffe27a", 4)),
  carteiras: (_r, p) => it(480, 130, many(3, (i) => g(B(i * 165, 84, 110, 12, p.wood), L(i * 165 + 10, 84, i * 165 + 10, 0), L(i * 165 + 100, 84, i * 165 + 100, 0), B(i * 165 + 104, 44, 46, 10, p.acc), B(i * 165 + 140, 54, 10, 62, p.acc), L(i * 165 + 108, 44, i * 165 + 108, 0), L(i * 165 + 145, 44, i * 165 + 145, 0), B(i * 165 + 24, 96, 48, 9, BOOKS[i], 0, 3)))),
  mesa_professor: (_r, p) => it(280, 190, B(0, 0, 280, 116, p.wood), B(-8, 116, 296, 14, p.wood), O(50, 146, 16, "#e85d4a", 4), P("M50 -162 q4 -12 14 -14", "none", 4), B(110, 130, 70, 12, BOOKS[1], 0, 3), B(116, 142, 60, 12, BOOKS[3], 0, 3), O(230, 158, 24, "#6cb6e8", 4), L(230, 130, 230, 134, 6)),
  armarios: (r, p) => { const n = 4 + r.i("n", 3); return it(n * 74, 400, many(n, (i) => g(B(i * 74, 0, 74, 400, p.fab), many(3, (j) => L(i * 74 + 20, 350 - j * 16, i * 74 + 54, 350 - j * 16, 4)), B(i * 74 + 52, 190, 10, 26, METAL, 3, 3)))); },
  maca: (_r, p) => it(500, 220, B(0, 96, 500, 20, METAL), B(10, 116, 480, 34, "#fff", 10), B(20, 146, 110, 34, "#dff0f7", 14), B(180, 108, 306, 46, p.acc, 8), L(20, 96, 60, 14, 7), L(480, 96, 440, 14, 7), O(60, 12, 12, DARK), O(440, 12, 12, DARK), L(0, 96, 0, 200, 8), L(500, 96, 500, 170, 8)),
  soro: () => it(90, 380, L(45, 0, 45, 370, 6), L(10, 0, 80, 0, 7), L(16, 360, 74, 360, 5), B(54, 280, 34, 66, "rgba(160,220,255,0.8)", 8, 4), P("M70 -280 q-6 80 -40 110", "none", 3)),
  monitor: (r) => it(150, 330, B(20, 0, 110, 150, "#dfe6ea", 6), L(20, 74, 130, 74, 4), L(75, 150, 75, 200, 8), B(0, 200, 150, 116, "#eef3f5", 10), screen(r, "m", 12, 212, 126, 90)),
  bancada_lab: (r, p) => it(460, 270, B(0, 0, 460, 140, "#e6eaec"), many(4, (i) => B(12 + i * 112, 14, 98, 112, "rgba(0,0,0,0.07)", 0, 4)), B(-8, 140, 476, 16, DARK), P("M50 -156 h60 l-20 -56 v-34 h-20 v34 Z", p.acc, 5), P("M150 -156 v-70 h26 v70 Z", "#7ed0a8", 5), P("M190 -156 v-50 h26 v50 Z", "#f2a0c0", 5), P("M270 -156 h70 M286 -156 q-14 -70 30 -84 l-10 -22 l24 -10 l14 34 M316 -200 h24", "none", 9, DARK), O(410, 184, 28, "#a0c4f0", 5)),
  pews: (_r, p) => it(560, 130, many(3, (i) => g(B(i * 190, 56, 160, 14, p.wood), B(i * 190, 70, 16, 62, p.wood), B(i * 190 + 6, 0, 14, 56, p.wood, 0, 4), B(i * 190 + 138, 0, 14, 56, p.wood, 0, 4)))),
  altar: (_r, p) => it(330, 360, B(0, 0, 330, 24, "#cfc6b4"), B(40, 24, 250, 116, "#f2ede0"), P("M30 -140 h270 v26 l-16 -10 l-16 10 l-16 -10 Z", p.acc, 4), L(165, 150, 165, 350, 14, "#7a5230"), L(110, 290, 220, 290, 14, "#7a5230"), many(2, (i) => g(B(64 + i * 180, 140, 20, 60, PAPER, 0, 4), P(`M${74 + i * 180} -202 q-10 -16 0 -30 q10 14 0 30 Z`, "#ffb347", 3)))),
  coluna: (r, p) => { const c = r.pick("c", ["#d9d2c2", p.wall, "#c9c4bb"]); return it(110, 1100, B(16, 30, 78, 1040, c), B(0, 0, 110, 34, c), many(3, (i) => L(34 + i * 21, 40, 34 + i * 21, 1000, 3, "rgba(0,0,0,0.3)"))); },
  trono: (_r, p) => it(230, 430, B(-30, 0, 290, 30, "#a09684"), B(30, 30, 170, 380, "#e0b040", 20), B(50, 130, 130, 250, p.acc, 14), B(20, 30, 190, 80, "#e0b040"), B(36, 104, 158, 30, p.acc, 10), many(3, (i) => O(50 + i * 65, 414, 16, "#e0b040"))),
  armadura: () => it(120, 360, B(20, 0, 80, 26, "#6b5a48"), B(38, 26, 18, 110, METAL), B(64, 26, 18, 110, METAL), P("M26 -136 h68 l10 -110 h-88 Z", METAL), P("M36 -250 h48 v-56 q-24 -30 -48 0 Z", METAL), L(44, 282, 76, 282, 6), L(108, 0, 108, 350, 6)),
  sarcofago: () => it(220, 440, P("M40 0 h140 l34 -290 q-10 -140 -104 -150 q-94 10 -104 150 Z", "#d9a93a"), P("M70 -300 q0 -90 40 -96 q40 6 40 96 Z", "#f0cf7a", 4), many(5, (i) => L(38, 40 + i * 44, 182, 40 + i * 44, 6, i % 2 ? "#2f6fa8" : "#b5452f")), O(96, 340, 5, INK), O(124, 340, 5, INK)),
  vasos: (_r, p) => it(230, 160, many(3, (i) => { const x = i * 76; const h = [150, 110, 130][i]; return P(`M${x + 20} 0 q-30 ${-h * 0.5} 6 ${-h * 0.75} v${-h * 0.25} h24 v${h * 0.25} q36 ${h * 0.25} 6 ${h * 0.75} Z`, [p.acc, "#c98a4a", "#8a5a3a"][i], 5); })),
  grades: () => it(560, 1000, many(11, (i) => L(20 + i * 52, 0, 20 + i * 52, 1000, 13, "#5b636b")), B(0, 200, 560, 18, "#5b636b"), B(0, 470, 560, 18, "#5b636b"), B(400, 270, 60, 60, "#7a838c", 4)),
  manequim: (r, p) => it(300, 330, B(0, 0, 300, 26, p.wood), many(2, (i) => g(L(80 + i * 140, 26, 80 + i * 140, 110, 6, METAL), P(`M${46 + i * 140} -100 l14 -130 h40 l14 130 Z`, r.pick(`m${i}`, [p.acc, p.fab, "#f2c14e", "#7ab6d9"]), 5), O(80 + i * 140, 262, 26, "#f0e2cf", 5)))),
  vitrine_museu: (r, p) => it(200, 330, B(0, 0, 200, 130, p.wood), B(10, 130, 180, 190, "rgba(200,235,255,0.45)"), r.i("k", 2) ? P("M70 -136 q-20 -50 20 -90 h20 q40 40 20 90 Z", "#c98a4a", 5) : g(O(100, 210, 38, "#f0e8d0"), O(86, 214, 9, INK), O(114, 214, 9, INK), B(82, 150, 36, 24, "#f0e8d0", 0, 4)), B(50, 60, 100, 30, PAPER, 0, 3)),
  estatua: () => it(150, 440, B(0, 0, 150, 120, "#cfc8ba"), P("M45 -120 h60 l10 -140 l28 -60 l-22 -8 l-24 44 h-44 l-30 40 l24 60 Z", "#e6e1d6"), O(75, 360, 34, "#e6e1d6")),
  palco: (_r, p) => it(900, 60, B(0, 0, 900, 58, p.wood), many(9, (i) => L(i * 100 + 40, 4, i * 100 + 40, 54, 3))),
  cortina: (_r, p) => it(260, 1100, B(0, 0, 260, 1100, p.fab), many(6, (i) => L(22 + i * 42, 0, 22 + i * 42 + (i % 2) * 6, 1100, 6, "rgba(0,0,0,0.35)"))),
  poltronas_cinema: (_r, p) => it(560, 150, many(5, (i) => g(B(i * 110, 40, 100, 110, p.fab, 22), B(i * 110 + 6, 14, 88, 44, p.fab, 10), B(i * 110 - 8, 10, 16, 70, DARK, 5, 4)))),
  camera_tv: () => it(180, 330, L(90, 190, 20, 0, 9), L(90, 190, 160, 0, 9), L(90, 190, 90, 0, 9), B(30, 190, 120, 90, DARK, 10), B(-6, 210, 40, 46, "#6b7580", 4), B(60, 280, 60, 30, "#6b7580", 4), O(126, 262, 7, "#ff4d4d", 3)),
  refletor: () => it(150, 420, L(75, 300, 20, 0, 7), L(75, 300, 130, 0, 7), P("M40 -320 h70 l20 -80 h-110 Z", DARK), P("M20 -400 h110 l70 -200 h-250 Z", "rgba(255,240,170,0.22)", 0)),
  esteira: () => it(300, 280, B(0, 16, 260, 34, DARK, 12), L(240, 40, 280, 250, 12, METAL), L(280, 250, 200, 210, 9), B(256, 230, 60, 46, "#2f4858", 6), O(24, 14, 12, INK), O(236, 14, 12, INK)),
  halteres: () => it(320, 230, L(20, 0, 20, 220, 10, DARK), L(300, 0, 300, 220, 10, DARK), many(3, (j) => g(L(14, 40 + j * 72, 306, 40 + j * 72, 8), many(4, (i) => g(B(34 + i * 68, 48 + j * 72, 16, 38, INK, 4, 3), B(66 + i * 68, 48 + j * 72, 16, 38, INK, 4, 3), L(50 + i * 68, 67 + j * 72, 66 + i * 68, 67 + j * 72, 7)))))),
  saco_boxe: (_r, p) => it(110, 760, L(55, 440, 55, 760, 6), B(10, 130, 90, 310, p.acc, 26), L(10, 370, 100, 370, 6), L(10, 210, 100, 210, 6)),
  engrenagens: (r) => { const s = 1; return it(420, 430, B(0, 0, 420, 250, "#7a848c", 8), many(3, (i) => { const x = [90, 220, 330][i]; const up = [300, 220, 320][i]; const q = [84, 62, 70][i] * s; return g(many(8, (j) => <rect x={x - 12} y={-up - q - 14} width={24} height={26} fill="#c9a14a" transform={`rotate(${j * 45} ${x} ${-up})`} />), O(x, up, q, "#c9a14a"), O(x, up, q * 0.34, "#7a848c")); }), screen(r, "e", 30, 40, 110, 80), many(3, (i) => O(190 + i * 46, 70, 15, ["#e85d4a", "#f2c14e", "#6cc070"][i], 4))); },
  esteira_fabrica: (r) => it(620, 200, B(0, 90, 620, 34, DARK, 16), many(8, (i) => O(34 + i * 78, 107, 12, METAL, 4)), many(3, (i) => L(60 + i * 250, 90, 60 + i * 250, 0, 12)), many(4, (i) => B(50 + i * 150, 124, 84, 60 + r.i(`h${i}`, 24), r.pick(`c${i}`, ["#c8955a", "#e2bb86", "#a8d8cf"]), 0, 5))),
  tubos: (r) => it(300, 1100, many(3, (i) => g(L(50 + i * 90, 0, 50 + i * 90, 1100, 40), L(50 + i * 90, 0, 50 + i * 90, 1100, 29, r.pick(`c${i}`, ["#c0704d", "#8a99a3", "#5f8f7a"])), B(26 + i * 90, 260 + i * 60, 48, 22, DARK, 4, 4))), <circle cx={140} cy={-430} r={34} fill="#e85d4a" />, L(110, 430, 170, 430, 6), L(140, 400, 140, 460, 6)),
  bancada: (_r, p) => it(400, 250, B(0, 120, 400, 26, p.wood), L(30, 120, 30, 0, 16, p.wood), L(370, 120, 370, 0, 16, p.wood), B(20, 30, 360, 14, p.wood, 0, 4), B(60, 146, 90, 50, "#c0504d", 4), L(80, 196, 130, 196, 6), P("M230 -146 v-44 h60 v20 h-30 v24 Z", METAL, 5), B(80, 44, 80, 50, METAL, 4, 4)),
  pneus: () => it(150, 230, many(4, (i) => g(<ellipse cx={75} cy={-26 - i * 52} rx={74} ry={28} fill="#33363c" />, <ellipse cx={75} cy={-34 - i * 52} rx={36} ry={11} fill="#14161a" strokeWidth={3} />))),
  carro_garagem: (r) => { const c = r.pick("c", ["#c0504d", "#4f81bd", "#e0a030", "#6a8f5a", "#8d93a6"]); return it(460, 200, P("M10 -50 q0 -60 60 -64 l60 -70 h180 l70 70 q70 4 70 64 Z", c), P("M144 -118 l44 -50 h50 v50 Z", "#cfe9ff", 5), P("M254 -168 h46 l48 50 h-94 Z", "#cfe9ff", 5), O(110, 44, 44, "#26282d"), O(110, 44, 18, METAL), O(350, 44, 44, "#26282d"), O(350, 44, 18, METAL)); },
  racks: (r) => { const n = 3 + r.i("n", 3); return it(n * 128, 480, many(n, (i) => g(B(i * 128, 0, 122, 480, "#23272f", 4), many(9, (j) => g(B(i * 128 + 12, 16 + j * 51, 98, 40, "#3a404b", 3, 3), many(4, (k) => O(i * 128 + 26 + k * 16, 36 + j * 51, 5, r.pick(`l${i}${j}${k}`, ["#5ef0a0", "#4fc3f7", "#ffcf4d", "#30363f"]), 0))))))); },
  console: (r) => it(620, 300, P("M0 0 L30 -120 H590 L620 0 Z", "#5d6b78"), many(12, (i) => O(70 + i * 44, 60, 12, r.pick(`b${i}`, ["#e85d4a", "#f2c14e", "#6cc070", "#4fc3f7", "#dfe6ea"]), 4)), many(3, (i) => g(B(40 + i * 184, 130, 170, 120, DARK, 8), screen(r, `c${i}`, 52 + i * 184, 142, 146, 96)))),
  capsula: () => it(190, 460, B(0, 0, 190, 60, "#5d6b78", 10), B(16, 60, 158, 330, "rgba(120,230,220,0.4)", 60), B(0, 390, 190, 60, "#5d6b78", 10), many(5, (i) => O(50 + ((i * 47) % 90), 100 + i * 54, 9, "rgba(255,255,255,0.7)", 0))),
  bancos_trem: (_r, p) => it(480, 230, many(2, (i) => g(B(i * 250, 50, 220, 44, p.fab, 12), B(i * 250, 94, 220, 120, p.fab, 16), L(i * 250 + 110, 96, i * 250 + 110, 210, 4), L(i * 250 + 30, 50, i * 250 + 30, 0, 9), L(i * 250 + 190, 50, i * 250 + 190, 0, 9)))),
  cofre: () => it(400, 440, B(0, 0, 400, 440, "#7c8790"), O(200, 220, 180, "#a9b4bc"), O(200, 220, 140, "#8d99a2"), many(3, (i) => <line x1={200 - 80} y1={-220} x2={200 + 80} y2={-220} strokeWidth={14} transform={`rotate(${i * 60} 200 -220)`} />), O(200, 220, 30, "#e0b040"), many(8, (i) => <circle cx={200} cy={-220 - 160} r={8} fill={DARK} transform={`rotate(${i * 45} 200 -220)`} />)),
  tribuna: (_r, p) => it(560, 330, B(0, 0, 560, 230, p.wood), many(5, (i) => B(20 + i * 108, 24, 88, 170, "rgba(255,255,255,0.12)", 0, 4)), B(-16, 230, 592, 22, p.wood), B(200, 0, 160, 300, p.wood), B(186, 300, 188, 20, p.wood), P("M280 -200 v-90 M236 -270 h88 M236 -270 l-18 44 h36 Z M324 -270 l-18 44 h36 Z", "none", 6, "#e8c45a"), P("M420 -262 h56 M432 -270 l34 -18", "none", 12, "#5a3a20")),
  cavalete: (r) => it(200, 360, L(100, 350, 30, 0, 9), L(100, 350, 170, 0, 9), B(20, 130, 160, 180, PAPER), P(`M34 -160 q40 -${40 + r.i("a", 60)} 70 -10 t66 -30 v44 h-136 Z`, r.pick("c", ["#7cc7a0", "#6cb6e8", "#e8a86a"]), 4), O(140, 272, 13, "#f2c14e", 4), B(14, 118, 172, 12, "#a8743f", 0, 4)),
  piano: () => it(330, 270, B(0, 0, 330, 260, "#2a2224"), B(-14, 120, 358, 26, "#2a2224"), B(0, 130, 330, 18, "#fff", 0, 3), many(14, (i) => B(14 + i * 22, 138, 10, 12, INK, 0, 0)), B(110, 160, 110, 70, PAPER, 0, 4)),
  escada: (_r, p) => it(460, 560, many(8, (i) => B(i * 56, 0, 460 - i * 56, (i + 1) * 58, p.wood, 0, 5)), L(10, 170, 440, 620, 10)),
  bau: (_r, p) => it(200, 150, B(0, 0, 200, 86, p.wood), P("M0 -86 v-14 q0 -48 50 -48 h100 q50 0 50 48 v14 Z", p.wood), B(84, 66, 32, 38, "#e8c45a", 4, 4), L(30, 0, 30, 140, 8, DARK), L(170, 0, 170, 140, 8, DARK)),
  colchao: (_r, p) => it(360, 60, B(0, 0, 360, 44, p.fab, 16), B(14, 34, 90, 30, "#f0ead8", 12, 4)),
  feno: () => it(300, 200, many(3, (i) => { const [x, up] = [[0, 0], [150, 0], [74, 96]][i]; return g(B(x, up, 144, 94, "#d9b04a", 10), P(`M${x + 12} ${-up - 30} h120 M${x + 12} ${-up - 62} h120`, "none", 4, "#a8842a")); })),
  mesa_cirurgia: (_r, p) => it(480, 420, B(0, 110, 420, 26, p.acc, 10), B(190, 0, 44, 110, METAL), B(120, 0, 180, 16, METAL), L(400, 420, 400, 340, 8), P("M330 -340 q70 -60 140 0 Z", "#eef3f5"), P("M330 -340 h140 l60 200 h-260 Z", "rgba(255,250,200,0.28)", 0)),
  lapides: (r) => it(330, 170, many(3, (i) => { const x = i * 112; const h = 110 + r.i(`h${i}`, 50); return g(P(`M${x} 0 v${-h + 40} q42 -60 84 0 v${h - 40} Z`, "#a7a9a6"), T(x + 42, h * 0.42, 26, "RIP")); })),
  fardos_dinheiro: () => it(240, 130, many(6, (i) => { const [x, up] = [[0, 0], [80, 0], [160, 0], [40, 42], [120, 42], [80, 84]][i]; return g(B(x, up, 76, 40, "#8fc98f", 3, 4), B(x + 28, up, 20, 40, PAPER, 0, 3)); })),
};

/** Letreiro de neon, com o texto do lugar. */
const neon = (r: Rng, texts: string[]): Item => {
  const s = r.pick("t", texts);
  const c = r.pick("c", ["#ff5fa2", "#4fe3ff", "#ffcf4d"]);
  const w = 70 + s.length * 40;
  return it(w, 110, <rect x={0} y={-110} width={w} height={110} rx={30} fill="rgba(30,30,40,0.85)" stroke={c} strokeWidth={7} />, T(w / 2, 30, 74, s, c));
};

export const WALL: Record<string, Draw> = {
  quadro: (r, p) => { const w = r.n("w", 130, 220), h = r.n("h", 100, 170), k = r.i("k", 4); return it(w, h, B(0, 0, w, h, p.wood), B(12, 12, w - 24, h - 24, k === 3 ? p.acc : "#dfeef5", 0, 4), k === 0 ? P(`M14 -14 v-${h * 0.3} l${w * 0.25} -${h * 0.25} l${w * 0.2} ${h * 0.2} l${w * 0.2} -${h * 0.15} l${w * 0.22} ${h * 0.22} v${h * 0.28} Z`, "#7cc7a0", 4) : k === 1 ? g(O(w / 2, h * 0.58, h * 0.17, "#f3d3b4", 4), P(`M${w * 0.28} -14 q${w * 0.22} -${h * 0.5} ${w * 0.44} 0 Z`, BOOKS[1], 4)) : k === 2 ? g(O(w * 0.35, h * 0.55, h * 0.18, "#e85d4a", 4), B(w * 0.5, h * 0.25, w * 0.28, h * 0.4, "#f2c14e", 0, 4)) : P(`M20 -${h * 0.5} q${w * 0.2} -40 ${w * 0.4} 0 t${w * 0.38} 0`, "none", 6)); },
  relogio: (r) => { const a = r.n("a", 0, 6.28), b = r.n("b", 0, 6.28); return it(96, 96, O(48, 48, 46, "#fff"), L(48, 48, 48 + Math.sin(a) * 22, 48 + Math.cos(a) * 22, 6), L(48, 48, 48 + Math.sin(b) * 34, 48 + Math.cos(b) * 34, 4)); },
  espelho: (_r, p) => it(150, 190, B(0, 0, 150, 190, p.wood, 70), B(12, 12, 126, 166, "#d8eef7", 60, 4), P("M40 -120 l34 -34 M50 -90 l60 -60", "none", 5, "#fff")),
  armario_parede: (r, p) => it(330, 130, B(0, 0, 330, 130, p.fab), many(3, (i) => g(B(8 + i * 107, 8, 98, 114, "rgba(255,255,255,0.18)", 0, 4), O(18 + i * 107 + (i % 2 ? 76 : 4), 24, 5, METAL, 3))), r.i("x", 2) ? P("M20 0 v18 M60 0 v24 M100 0 v18", "none", 5) : null),
  prateleira_parede: (r, p) => it(280, 90, B(0, 0, 280, 14, p.wood), goods(r, "p", 6, 14, 268, 66, r.pick("k", ["livros", "potes", "garrafas"] as const))),
  lousa: (r) => { const k = r.i("k", 5); return it(620, 300, B(0, 0, 620, 300, "#a8743f"), B(16, 16, 588, 268, r.pick("c", ["#2f5d46", "#2b3f4f", "#f7f7f2"]), 0, 4), k === 0 ? T(310, 130, 74, "a² + b² = c²", "#b9c9b9") : k === 1 ? g(P("M120 -70 l110 -130 l110 130 Z", "none", 6, "#b9c9b9"), T(440, 130, 60, "x = ?", "#b9c9b9")) : k === 2 ? g(<ellipse cx={300} cy={-150} rx={190} ry={70} fill="none" stroke="#b9c9b9" strokeWidth={5} />, O(300, 150, 28, "#f2c14e", 4), O(480, 170, 14, "#6cb6e8", 4)) : k === 3 ? T(310, 130, 74, "2 + 2 = 4", "#b9c9b9") : P("M70 -90 l110 80 l90 -120 l110 60 l130 -120", "none", 7, "#b9c9b9")); },
  mapa_parede: () => it(300, 190, B(0, 0, 300, 190, "#cfe4ee"), P("M40 -130 q30 -30 60 -4 q10 30 -20 40 q0 30 -14 50 q-30 -40 -26 -86 Z M150 -150 q40 -14 100 0 q20 40 -30 46 q-10 40 -40 60 q-30 -50 -30 -106 Z", "#9cc27a", 4)),
  cartaz: (r, p) => it(110, 150, B(0, 0, 110, 150, r.pick("c", [PAPER, p.acc, "#f2d27a"])), many(4, (i) => L(18, 40 + i * 22, 18 + r.n(`l${i}`, 40, 74), 40 + i * 22, 4)), O(55, 128, 10, "#e85d4a", 3)),
  cruz_medica: () => it(120, 120, B(0, 0, 120, 120, "#fff", 12), P("M46 -20 h28 v26 h26 v28 h-26 v26 h-28 v-26 h-26 v-28 h26 Z", "#e53935", 4)),
  vitral: (r) => it(170, 360, P("M0 0 v-270 q85 -160 170 0 v270 Z", "#5a5148"), P("M14 -14 v-250 q71 -130 142 0 v250 Z", "#6cb6e8", 4), many(4, (i) => P(`M14 ${-30 - i * 66} l71 -40 l71 40 l-71 40 Z`, r.pick(`c${i}`, ["#e85d4a", "#f2c14e", "#9a6cc0", "#6cc070"]), 4))),
  estandarte: (_r, p) => it(130, 330, B(-10, 320, 150, 12, "#6b4a2b", 6), P("M0 -320 h130 v300 l-65 -50 l-65 50 Z", p.acc), P("M65 -240 l16 34 l36 4 l-27 25 l8 36 l-33 -19 l-33 19 l8 -36 l-27 -25 l36 -4 Z", "#e8c45a", 4)),
  tocha: () => it(60, 170, L(30, 0, 30, 90, 14, "#6b4a2b"), B(14, 80, 32, 22, DARK, 3), P("M12 -100 q-10 -44 18 -76 q28 36 18 76 Z", "#ff9e3d", 4), P("M24 -102 q-2 -22 8 -36 q10 18 4 36 Z", "#ffe27a", 0), <circle cx={30} cy={-124} r={110} fill="rgba(255,190,90,0.16)" stroke="none" />),
  hieroglifos: (r) => it(300, 300, many(16, (i) => { const x = 18 + (i % 4) * 72, y = 20 + Math.floor(i / 4) * 72, k = r.i(`h${i}`, 6); return k === 0 ? O(x + 24, y + 24, 17, "none", 5) : k === 1 ? P(`M${x} ${-y - 24} q24 -26 48 0 q-24 26 -48 0 Z M${x + 24} ${-y - 24} h1`, "none", 5) : k === 2 ? P(`M${x + 24} ${-y} v-34 M${x + 8} ${-y - 34} h32 M${x + 24} ${-y - 34} q-14 -20 0 -20 q14 0 0 20`, "none", 5) : k === 3 ? P(`M${x} ${-y - 10} l12 -14 l12 14 l12 -14 l12 14`, "none", 5) : k === 4 ? P(`M${x + 4} ${-y} v-30 q18 -22 34 0 l12 6 l-14 6 v18 Z`, "none", 5) : B(x + 6, y, 34, 40, "none", 0, 5); })),
  telas: (r) => it(470, 210, many(2, (i) => g(B(i * 240, 0, 226, 210, DARK, 8), screen(r, `t${i}`, i * 240 + 12, 14, 202, 182)))),
  ferramentas: () => it(320, 190, B(0, 0, 320, 190, "#d8b98a"), P("M50 -40 v-90 M34 -130 h32 v-20 h-32 Z", METAL, 6), P("M120 -40 v-70 q-20 -10 -12 -36 l12 14 l12 -14 q8 26 -12 36", METAL, 6), P("M180 -50 h50 l0 -14 h-50 Z M230 -57 h40", METAL, 6), P("M190 -110 l90 -30 v34 l-90 14 Z", METAL, 5)),
  exaustor: () => it(170, 170, B(0, 0, 170, 170, "#7a848c", 8), O(85, 85, 66, "#33393f"), many(4, (i) => <path d="M85 -85 q-14 -36 0 -58 q22 16 0 58 Z" fill={METAL} transform={`rotate(${i * 90} 85 -85)`} />)),
  chuveiro: () => it(150, 260, P("M130 0 v-230 h-90", "none", 9, METAL), P("M10 -210 h60 l-10 -24 h-40 Z", METAL), many(4, (i) => L(18 + i * 15, 180, 14 + i * 17, 90, 3, "#8fd3f4"))),
  escotilha: () => it(200, 200, O(100, 100, 98, "#8d99a2"), O(100, 100, 74, "#0f1a45"), many(6, (i) => O(60 + ((i * 37) % 80), 66 + ((i * 53) % 74), 3, "#fff", 0)), many(8, (i) => <circle cx={100} cy={-186} r={6} fill={DARK} transform={`rotate(${i * 45} 100 -100)`} />)),
  janela: () => it(0, 0), // desenhada pelo cômodo (mostra o céu)
  neon_bar: (r) => neon(r, ["BAR", "24H", "CHOPP"]),
  neon_cafe: (r) => neon(r, ["CAFÉ", "PIZZA", "ABERTO"]),
  neon_loja: (r) => neon(r, ["ABERTO", "OFERTA", "NOVO"]),
  neon_noar: (r) => neon(r, ["NO AR"]),
  telao: (r) => it(820, 400, B(0, 0, 820, 400, DARK, 6), B(18, 18, 784, 364, "#f4f1e6", 2, 4), P("M18 -60 q160 -120 300 -50 q190 -120 484 20 v72 h-784 Z", r.pick("c", ["#9fb8c9", "#c9b08a", "#a9c29a"]), 0), O(r.n("x", 200, 620), 290, 36, "#f2c14e", 0)),
  cardapio: () => it(330, 170, B(0, 0, 330, 170, "#2b2f33"), many(5, (i) => g(L(22, 26 + i * 28, 140 + ((i * 31) % 60), 26 + i * 28, 5, "#e9e4d8"), L(270, 26 + i * 28, 304, 26 + i * 28, 5, "#f2c14e")))),
  teia: () => it(170, 150, P("M0 -150 L170 -150 M0 -150 L0 0 M0 -150 L120 -30 M0 -150 L150 -90 M0 -150 L60 0 M30 -150 q0 26 -30 26 M70 -150 q-4 60 -70 60 M120 -150 q-10 100 -120 104", "none", 3, "rgba(255,255,255,0.7)")),
  placa_saida: () => it(150, 66, B(0, 0, 150, 66, "#2f9a5a", 6), T(75, 18, 44, "SAÍDA", "#fff")),
};

/** Luminárias que descem do teto (h = quanto descem). */
export const HANG: Record<string, (r: Rng, p: Pal) => React.ReactNode> = {
  pendente: (_r, p) => g(L(0, 260, 0, 60, 4), P("M-46 0 q0 -60 46 -62 q46 2 46 62 Z", p.acc), O(0, -4, 14, "#ffe680", 4)),
  lampada: () => g(L(0, 260, 0, 34, 4), B(-10, 18, 20, 18, DARK, 3, 3), O(0, 0, 21, "#ffe680", 4), <circle cx={0} cy={0} r={90} fill="rgba(255,230,128,0.16)" stroke="none" />),
  lustre: () => g(L(0, 260, 0, 60, 6), P("M-120 -10 q120 70 240 0", "none", 8, "#c9a14a"), many(5, (i) => g(B(-126 + i * 60, i === 0 || i === 4 ? 6 : -14, 14, 34, PAPER, 0, 3), P(`M${-119 + i * 60} ${i === 0 || i === 4 ? -42 : -22} q-8 -14 0 -26 q8 12 0 26 Z`, "#ffb347", 3)))),
  fluorescente: () => g(L(-100, 260, -100, 14, 3), L(100, 260, 100, 14, 3), B(-150, -8, 300, 22, "#f4fbff", 6, 5), <path d="M-150 8 h300 l90 260 h-480 Z" fill="rgba(235,248,255,0.12)" stroke="none" />),
  lampiao: () => g(L(0, 260, 0, 60, 4), B(-24, -6, 48, 60, "#ffd86b", 8), B(-28, 52, 56, 10, DARK, 3, 4), <circle cx={0} cy={-20} r={120} fill="rgba(255,216,107,0.16)" stroke="none" />),
  gancho: () => g(L(0, 260, 0, 60, 7), P("M0 -60 v30 q0 26 -24 26 q-20 0 -20 -20", "none", 11, METAL)),
};
