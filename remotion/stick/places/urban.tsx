// Lugares — cidade: fachadas, mobiliário de rua e cenas especiais (posto, porto, obra, estação…), desenhados em código
// no traço do palitinho e sorteados pela semente (cores, telhados, janelas, vitrines, ordem). Nunca a mesma rua.
import React from "react";
import { GROUND, H, HAND, INK, W, sin, type Time } from "../core";
import type { Facade, UrbanTheme, Weather } from "./catalog";
import { URBAN } from "./catalog";
import { PlaceSky, wrap } from "./nature";
import { rng, type Rng } from "./rng";
import { Sprite, spritesOf } from "./sprites";

const P = W + 900;
const BASE = GROUND - 50; // pé das fachadas
type Part = { w: number; el: React.ReactNode };
const g = (...k: React.ReactNode[]) => React.createElement("g", null, ...k);
const B = (x: number, up: number, w: number, h: number, fill = "none", rx = 0, sw?: number) => <rect x={x} y={-up - h} width={Math.max(0, w)} height={Math.max(0, h)} rx={rx} fill={fill} strokeWidth={sw} />;
const D = (d: string, fill = "none", sw?: number, stroke?: string) => <path d={d} fill={fill} strokeWidth={sw} stroke={stroke} strokeLinejoin="round" strokeLinecap="round" />;
const many = (n: number, f: (i: number) => React.ReactNode) => Array.from({ length: n }, (_, i) => <React.Fragment key={i}>{f(i)}</React.Fragment>);

const WARM = ["#e8c29a", "#e3b7a0", "#d9a58a", "#f0d6a8", "#c98f78", "#dcc7a4"];
const COOL = ["#b7d3c3", "#c9c2e8", "#a9c4d6", "#b8c9b0", "#cdd6de", "#9fb8c9"];
const GREY = ["#a7a9ae", "#96999f", "#b5b1a8", "#8d93a6", "#9a9283"];
const ROOF = ["#8a4b3c", "#5a4a4a", "#6b4a3a", "#4f5f6b", "#a0573f"];
const SIGNS = ["PADARIA", "CAFÉ", "LIVROS", "FARMÁCIA", "MODA", "PIZZA", "FLORES", "BARBEARIA", "MERCEARIA", "JOIAS", "DOCES", "RELÓGIOS"];
const glass = (r: Rng, k: string, night: boolean, chance = 0.45) => (night ? (r.n(k, 0, 1) < chance ? "#ffd86b" : "#33406b") : r.pick(`${k}d`, ["#cfe9ff", "#b9dcf2", "#d9eef5"]));

/** Grade de janelas. */
const windows = (r: Rng, k: string, night: boolean, x: number, up: number, w: number, h: number, cw: number, ch: number, kind: number) => {
  const cols = Math.max(1, Math.floor(w / cw));
  const rows = Math.max(1, Math.floor(h / ch));
  const dx = w / cols;
  const dy = h / rows;
  return many(cols * rows, (i) => {
    const wx = x + (i % cols) * dx + dx * 0.2;
    const wu = up + Math.floor(i / cols) * dy + dy * 0.2;
    const ww = dx * 0.6;
    const wh = dy * 0.6;
    const c = glass(r, `${k}${i}`, night);
    return g(
      kind === 1 ? D(`M${wx} ${-wu} v${-wh * 0.6} q${ww / 2} ${-wh * 0.6} ${ww} 0 v${wh * 0.6} Z`, c, 4) : B(wx, wu, ww, wh, c, 0, 4),
      kind === 2 ? g(B(wx - ww * 0.3, wu, ww * 0.28, wh, "rgba(60,90,80,0.7)", 0, 3), B(wx + ww * 1.02, wu, ww * 0.28, wh, "rgba(60,90,80,0.7)", 0, 3)) : null,
      kind === 3 ? g(D(`M${wx + ww / 2} ${-wu} v${-wh} M${wx} ${-wu - wh / 2} h${ww}`, "none", 3)) : null,
      kind === 4 ? B(wx - 5, wu - 9, ww + 10, 9, "rgba(255,255,255,0.7)", 0, 3) : null,
    );
  });
};

const FACADE: Record<Facade, (r: Rng, night: boolean) => Part> = {
  casinha: (r, night) => {
    const w = r.n("w", 280, 360), h = r.n("h", 190, 230), rh = r.n("rh", 100, 170), c = r.pick("c", [...WARM, ...COOL]), roof = r.pick("r", ROOF), door = r.n("dx", 0.15, 0.6) * w;
    return { w, el: g(r.i("ch", 2) ? B(w * 0.72, h + rh * 0.3, 40, rh * 0.8, "#9a5a48") : null, B(0, 0, w, h, c), D(`M-26 ${-h} L${w / 2} ${-h - rh} L${w + 26} ${-h} Z`, roof), B(door, 0, 66, 126, r.pick("dc", ["#6b4a2b", "#8a3b34", "#3f6a6a", "#4a5a8a"])), <circle cx={door + 54} cy={-60} r={5} fill="#e8c45a" strokeWidth={3} />, windows(r, "j", night, door > w * 0.35 ? 10 : door + 76, 60, door > w * 0.35 ? door - 14 : w - door - 90, 104, 130, 104, 3 + r.i("k", 2)), <circle cx={w / 2} cy={-h - rh * 0.42} r={20} fill={glass(r, "ol", night)} strokeWidth={4} />) };
  },
  sobrado: (r, night) => {
    const w = r.n("w", 320, 430), h = r.n("h", 330, 420), c = r.pick("c", [...WARM, ...COOL]), roof = r.pick("r", ROOF), k = r.i("k", 3), rh = r.n("rh", 90, 170);
    return { w, el: g(B(0, 0, w, h, c), k === 0 ? D(`M-24 ${-h} L${w / 2} ${-h - rh} L${w + 24} ${-h} Z`, roof) : k === 1 ? D(`M-20 ${-h} L40 ${-h - rh * 0.7} H${w - 40} L${w + 20} ${-h} Z`, roof) : B(-14, h, w + 28, 26, roof), windows(r, "a", night, 16, h * 0.54, w - 32, h * 0.36, 110, 150, 2 + r.i("jk", 3)), D(`M${w * 0.32} ${-h * 0.42} h${w * 0.36} l26 34 h${-w * 0.36 - 52} Z`, roof, 5), B(w / 2 - 36, 0, 72, 134, r.pick("dc", ["#6b4a2b", "#8a3b34", "#3f6a6a"])), B(28, 50, w * 0.2, 80, glass(r, "b1", night), 0, 4), B(w - 28 - w * 0.2, 50, w * 0.2, 80, glass(r, "b2", night), 0, 4)) };
  },
  loja: (r, night) => {
    const w = r.n("w", 330, 460), floors = r.i("fl", 3), h = 220 + floors * 120, c = r.pick("c", [...WARM, ...COOL, ...GREY]), a = r.pick("a", ["#c0504d", "#4f81bd", "#4fa36a", "#e0a030", "#8064a2", "#3f8f8f"]), n = Math.floor(w / 44), dw = w / n, right = r.i("lado", 2) === 1, vx = right ? 24 : 110;
    return { w, el: g(B(0, 0, w, h, c), floors ? windows(r, "a", night, 18, 236, w - 36, floors * 118, 96, 118, r.i("jk", 5)) : null, B(-8, h, w + 16, 20, r.pick("cor", GREY)), B(vx, 26, w - 134, 116, night ? "#ffe7a0" : "#d6eef8"), many(3, (i) => B(vx + 18 + i * ((w - 150) / 3), 26, (w - 190) / 3, r.n(`g${i}`, 30, 80), r.pick(`gc${i}`, ["#e85d4a", "#f2c14e", "#6cb6e8", "#9bbb59"]), 4, 4)), B(right ? w - 92 : 24, 0, 68, 140, "#5b4a3f"), B(right ? w - 82 : 34, 50, 48, 78, glass(r, "p", night, 0.8), 0, 4), many(n, (i) => D(`M${i * dw} -196 h${dw} l0 44 q${-dw / 2} 24 ${-dw} 0 Z`, i % 2 ? "#fff" : a, 4)), B(w * 0.16, 200, w * 0.68, 44, a, 6), <text x={w / 2} y={-211} fontSize={36} fontFamily={HAND} fill="#fff" stroke="none" textAnchor="middle">{r.pick("s", SIGNS)}</text>) };
  },
  predio: (r, night) => {
    const w = r.n("w", 260, 390), h = r.n("h", 480, 760), c = r.pick("c", [...GREY, ...WARM, ...COOL]);
    return { w, el: g(B(0, 0, w, h, c), B(-8, h, w + 16, 18, "rgba(0,0,0,0.25)"), windows(r, "a", night, 16, 160, w - 32, h - 180, r.n("cw", 62, 96), r.n("ch", 84, 112), r.i("jk", 5)), B(0, 134, w, 14, "rgba(0,0,0,0.2)", 0, 4), B(w / 2 - 44, 0, 88, 116, night ? "#ffe7a0" : "#9fc4d6"), D(`M${w / 2} 0 v-116`), r.i("cx", 2) ? g(B(w * 0.6, h + 18, 70, 60, "#9aa5ad", 6), D(`M${w * 0.6 + 14} ${-h - 18} v-4`)) : D(`M${w * 0.3} ${-h - 18} v-90 M${w * 0.3 - 26} ${-h - 80} h52 M${w * 0.3 - 16} ${-h - 98} h32`)) };
  },
  torre: (r, night) => {
    const w = r.n("w", 230, 330), h = r.n("h", 760, 1120), c = r.pick("c", ["#7fa3b8", "#8fb0c4", "#6f8fa8", "#9ab3b0", "#8d93b0"]), top = r.i("t", 3);
    return { w, el: g(top === 0 ? D(`M${w * 0.2} ${-h} L${w / 2} ${-h - 130} L${w * 0.8} ${-h} Z`, c) : top === 1 ? B(w * 0.18, h, w * 0.64, 80, c) : D(`M0 ${-h} L${w} ${-h - 110} V${-h} Z`, c), B(0, 0, w, h, c), many(Math.floor(h / 52) - 2, (i) => B(14, 120 + i * 52, w - 28, 34, night ? (r.n(`l${i}`, 0, 1) < 0.4 ? "#ffdf8a" : "#2c3a60") : i % 2 ? "#d6edf7" : "#bcdcec", 0, 3)), many(2, (i) => D(`M${(w * (i + 1)) / 3} -112 V${-h + 14}`, "none", 4)), B(w * 0.25, 0, w * 0.5, 96, night ? "#ffe7a0" : "#cfe9f2")) };
  },
  galpao: (r, night) => {
    const w = r.n("w", 460, 620), h = r.n("h", 260, 340), c = r.pick("c", ["#a4634a", "#8f9a9f", "#a08a68", "#7a8f8a"]), n = 3 + r.i("n", 2), s = w / n;
    return { w, el: g(many(1 + r.i("cham", 2), (i) => g(B(w * (0.2 + i * 0.45), h, 54, 320, "#9a5a48"), B(w * (0.2 + i * 0.45) - 6, h + 320, 66, 20, "#6b4038"), D(`M${w * (0.2 + i * 0.45) + 27} ${-h - 346} q-50 -60 20 -120 q60 -50 0 -130`, "none", 44, "rgba(90,86,92,0.4)"))), B(0, 0, w, h, c), many(n, (i) => D(`M${i * s} ${-h} V${-h - 90} L${(i + 1) * s} ${-h} Z`, "#7a848c")), windows(r, "a", night, 20, h * 0.5, w - 40, h * 0.38, 90, 110, 3), B(w * 0.36, 0, w * 0.28, h * 0.44, "#5d6770"), many(5, (i) => D(`M${w * 0.36} ${-h * 0.08 * (i + 1)} h${w * 0.28}`, "none", 3))) };
  },
  enxaimel: (r, night) => {
    const w = r.n("w", 270, 360), h = r.n("h", 210, 300), rh = r.n("rh", 170, 250), wood = r.pick("m", ["#5a3a24", "#4a3426", "#6b4a2b"]), c = r.pick("c", ["#efe2c6", "#e6d2ac", "#f2ead8", "#dcc9a8"]);
    return { w, el: g(B(0, 0, w, h, c), D(`M-34 ${-h} L${w / 2} ${-h - rh} L${w + 34} ${-h} Z`, r.pick("r", ["#a8843f", "#8a4b3c", "#7a6a4a", "#6b5a4a"])), many(4, (i) => D(`M${(i * w) / 3} 0 V${-h}`, "none", 13, wood)), D(`M0 ${-h * 0.5} H${w} M0 ${-h + 6} H${w}`, "none", 13, wood), D(`M0 ${-h * 0.5} L${w / 3} ${-h} M${w} ${-h * 0.5} L${(w * 2) / 3} ${-h}`, "none", 11, wood), D(`M${w * 0.38} 0 v-90 q${w * 0.12} -46 ${w * 0.24} 0 v90 Z`, "#4a2f1c"), B(w * 0.08, h * 0.6, w * 0.18, h * 0.24, glass(r, "a", night, 0.7), 0, 4), B(w * 0.74, h * 0.6, w * 0.18, h * 0.24, glass(r, "b", night, 0.7), 0, 4)) };
  },
  igreja: (r, night) => {
    const w = 380, h = r.n("h", 280, 340), c = r.pick("c", ["#efe6d2", "#d9cdb5", "#cfd4d6"]), roof = r.pick("r", ROOF);
    return { w, el: g(B(110, 0, w - 110, h, c), D(`M96 ${-h} L${(w + 110) / 2} ${-h - 130} L${w + 14} ${-h} Z`, roof), B(0, 0, 130, h + 150, c), D(`M-14 ${-h - 150} L65 ${-h - 330} L144 ${-h - 150} Z`, roof), D(`M65 ${-h - 330} v-70 M43 ${-h - 378} h44`, "none", 9), <circle cx={65} cy={-h - 90} r={30} fill="#fff" />, D(`M65 ${-h - 90} v-20 M65 ${-h - 90} h14`, "none", 5), D("M30 0 v-90 q35 -50 70 0 v90 Z", "#6b4a2b"), many(3, (i) => D(`M${170 + i * 72} -90 v-90 q20 -36 40 0 v90 Z`, glass(r, `v${i}`, night, 0.8), 5))) };
  },
  ruina: (r, night) => {
    const w = r.n("w", 260, 420), h = r.n("h", 300, 620), c = r.pick("c", ["#8d8880", "#7d7a78", "#978a7a"]);
    const top = many(1, () => D(`M0 0 V${-h * r.n("t0", 0.6, 1)} l${w * 0.14} 40 l${w * 0.12} -70 l${w * 0.16} 90 l${w * 0.14} -30 l${w * 0.12} 100 l${w * 0.16} -60 L${w} ${-h * r.n("t1", 0.35, 0.8)} V0 Z`, c));
    return { w, el: g(top, windows(r, "a", false, 20, 30, w - 40, h * 0.42, 84, 108, 0), many(3, (i) => B(20 + i * w * 0.3, 40 + r.n(`b${i}`, 0, h * 0.35), 46, 58, "#26242a", 0, 4)), D(`M${w * 0.5} ${-h * 0.5} l24 50 l-20 40 l30 60`, "none", 4), D(`M${w * 0.7} 0 q40 -60 90 -40 q50 10 70 40 Z`, "#6d6963"), night ? null : null) };
  },
  colonial: (r, night) => {
    const w = r.n("w", 250, 360), h = r.n("h", 230, 380), c = r.pick("c", ["#e8b04a", "#6fa8c9", "#d97b5a", "#8fbf8a", "#f0e6cf", "#c98ab0", "#e8d08a"]), n = Math.max(2, Math.floor(w / 120)), two = h > 300, bw = w / n;
    const open = (i: number, up: number, tall: number, k: string, door = false) => g(D(`M${i * bw + bw * 0.24} ${-up} v${-tall} q${bw * 0.26} ${-bw * 0.24} ${bw * 0.52} 0 v${tall} Z`, "#f6f0e0", 5), D(`M${i * bw + bw * 0.31} ${-up} v${-tall + 6} q${bw * 0.19} ${-bw * 0.16} ${bw * 0.38} 0 v${tall - 6} Z`, door ? r.pick("dc", ["#3f6a4a", "#2f5a8a", "#7a3b2f"]) : glass(r, k, night, 0.6), 4));
    return { w, el: g(B(0, 0, w, h, c), D(`M-16 ${-h} h${w + 32} l-20 -44 h${-w + 8} Z`, "#b5603f"), many(Math.floor(w / 26), (i) => D(`M${i * 26} ${-h - 2} l3 -38`, "none", 3)), many(n, (i) => open(i, 0, 120, `a${i}`, i === r.i("p", n))), two ? g(many(n, (i) => open(i, 196, 90, `b${i}`)), D(`M6 -196 h${w - 12} M6 -226 h${w - 12} ${Array.from({ length: Math.floor(w / 22) }, (_, i) => `M${10 + i * 22} -196 v-30`).join(" ")}`, "none", 4)) : null, B(0, 0, w, 24, "rgba(0,0,0,0.18)", 0, 4)) };
  },
  barraco: (r, night) => {
    const w = r.n("w", 180, 270), floors = 1 + r.i("f", 3);
    return { w, el: g(many(floors, (f) => { const c = r.pick(`c${f}`, ["#c9765a", "#b5654a", "#d9a05a", "#7fa8b0", "#c98f8a", "#a8b07a"]); const x = f ? r.n(`x${f}`, -14, 14) : 0; const up = f * 150; return g(B(x, up, w, 150, c), c === "#b5654a" || c === "#c9765a" ? many(5, (i) => D(`M${x + 6} ${-up - 24 - i * 28} h${w - 12}`, "none", 2)) : null, B(x + 22, up + 46, 58, 62, glass(r, `j${f}`, night, 0.7), 0, 4), f === 0 ? B(x + w - 86, 0, 58, 112, r.pick("d", ["#4f81bd", "#6b4a2b", "#4a7a5a"])) : B(x + w - 84, up + 46, 54, 62, glass(r, `k${f}`, night, 0.7), 0, 4)); }), D(`M-18 ${-floors * 150} l${w + 36} -16 v14 l${-w - 36} 16 Z`, "#9aa5ad"), r.i("cx", 2) ? g(B(w * 0.6, floors * 150 + 14, 70, 54, "#4f81bd", 8)) : D(`M${w * 0.3} ${-floors * 150 - 10} v-64 M${w * 0.3 - 22} ${-floors * 150 - 70} l44 -8`)) };
  },
};

const PROP: Record<string, (r: Rng, night: boolean) => React.ReactNode> = {
  poste: (_r, night) => g(D("M0 0 v-400 q0 -46 56 -46", "none", 10), D("M44 -454 h50 l12 24 h-74 Z", "#4d5660", 5), <circle cx={70} cy={-424} r={12} fill={night ? "#ffe680" : "#e9eef2"} strokeWidth={4} />, night ? <path d="M40 -420 L-60 0 H200 L100 -420 Z" fill="rgba(255,230,128,0.13)" stroke="none" /> : null),
  poste_fios: () => g(D("M0 0 v-520 M-70 -480 h140 M-54 -430 h108", "none", 12, "#5a4a3a"), D("M-70 -486 q-500 90 -1000 0 M70 -486 q500 90 1000 0", "none", 3)),
  poste_torto: () => g(<g transform="rotate(14)">{D("M0 0 v-420 q0 -40 50 -40", "none", 10)}{D("M40 -470 h50 l12 24 h-74 Z", "#4d5660", 5)}</g>),
  lampiao: (_r, night) => g(D("M0 0 v-300", "none", 9), D("M-24 -300 h48 l10 -70 h-68 Z", night ? "#ffe680" : "#e9eef2", 5), D("M-38 -370 h76 l-38 -34 Z", "#33393f", 5), night ? <circle cy={-334} r={120} fill="rgba(255,220,120,0.18)" stroke="none" /> : null),
  arvore: (r) => { const all = spritesOf(["oak"]).filter((s) => s.w < 700 && !s.id.includes("canopy_1")); const s = r.pick("a", all); const h = Math.min(s.h * 1.6, r.n("h", 300, 400)); return <Sprite id={s.id} x={0} y={8} w={(h * s.w) / s.h} h={h} flip={r.i("f", 2) === 1} />; },
  cerca: () => g(D("M-130 -70 h260 M-130 -34 h260", "none", 12, "#f4efe4"), many(8, (i) => D(`M${-130 + i * 36} 0 v-90 l10 -12 l10 12 v90 Z`, "#f4efe4", 4))),
  hidrante: () => g(B(-20, 0, 40, 66, "#e0453a", 6), D("M-20 -66 q20 -30 40 0 Z", "#e0453a"), B(-34, 30, 14, 18, "#e0453a", 0, 4), B(20, 30, 14, 18, "#e0453a", 0, 4)),
  caixa_correio: () => g(D("M0 0 v-80", "none", 10, "#6b4a2b"), D("M-34 -80 h68 v-30 q0 -26 -34 -26 q-34 0 -34 26 Z", "#4f81bd"), D("M34 -104 v-36 h16", "none", 5, "#e0453a")),
  banco: () => g(B(-90, 44, 180, 14, "#a8743f", 4), B(-90, 76, 180, 14, "#a8743f", 4), B(-90, 100, 180, 14, "#a8743f", 4), D("M-70 0 v-44 M70 0 v-44 M-70 -44 v-74 M70 -44 v-74", "none", 9)),
  lixeira: (r) => g(B(-34, 0, 68, 96, r.pick("c", ["#5f8f6a", "#6b7580", "#4f81bd"]), 6), B(-42, 96, 84, 14, "#4d5660", 5), D("M-14 -20 v56 M14 -20 v56", "none", 0)),
  semaforo: (r) => g(D("M0 0 v-330", "none", 11), B(-28, 330, 56, 136, "#33393f", 10), many(3, (i) => <circle cx={0} cy={-442 + i * 42} r={15} fill={r.i("on", 3) === i ? ["#ff5a4d", "#ffcf4d", "#5ef08a"][i] : "#5a626b"} strokeWidth={3} />)),
  ponto_onibus: () => g(D("M-130 0 v-230 M130 0 v-230", "none", 9), B(-150, 230, 300, 20, "#4f81bd", 4), B(-120, 40, 240, 170, "rgba(200,230,245,0.35)", 0, 4), B(-100, 44, 200, 14, "#a8743f", 0, 4), D("M170 0 v-250", "none", 7), <circle cx={170} cy={-270} r={28} fill="#e0a030" />),
  barril: () => g(D("M-40 0 h80 q18 -54 0 -108 h-80 q-18 54 0 108 Z", "#8a5a33"), D("M-46 -30 h92 M-46 -80 h92", "none", 7, "#4d5660")),
  carroca: () => g(D("M-140 -76 h260 l-16 -64 h-228 Z", "#8a5a33"), D("M120 -90 h130", "none", 10, "#6b4a2b"), many(2, (i) => g(<circle cx={-76 + i * 130} cy={-48} r={46} fill="none" strokeWidth={10} />, D(`M${-76 + i * 130} -94 v92 M${-122 + i * 130} -48 h92`, "none", 5))), D("M-120 -140 q100 -80 200 0 Z", "#d9b04a")),
  entulho: (r) => g(D(`M-150 0 l40 -50 l36 14 l30 -${40 + r.i("e", 50)} l50 40 l40 -26 l30 40 l44 22 Z`, "#7d7873"), D("M-60 -40 l70 -110 M10 -50 l90 -70", "none", 8, "#5a4a3a")),
  carro_velho: (r) => g(D("M-190 -34 q0 -50 50 -54 l46 -56 h130 l60 56 q90 4 94 54 Z", r.pick("c", ["#8a8f99", "#a06a50", "#6a7f7a"])), D("M-84 -94 l34 -36 h34 v36 Z M-4 -94 v-36 h30 l40 36 Z", "#2f3540", 4), <circle cx={-104} cy={-32} r={34} fill="#26282d" />, <circle cx={100} cy={-32} r={34} fill="#26282d" />),
  tambor: (r) => g(B(-42, 0, 84, 120, r.pick("c", ["#4f81bd", "#c0504d", "#e0a030"]), 8), D("M-42 -40 h84 M-42 -82 h84", "none", 5)),
  caixote: () => g(B(-60, 0, 120, 110, "#a8743f"), B(-46, 14, 92, 82, "#c08a50", 0, 4), D("M-44 -16 l88 -78", "none", 6)),
  corda: () => g(D("M-60 0 v-70 M60 0 v-70", "none", 16, "#4d5660"), D("M-60 -60 q60 50 120 0", "none", 8, "#c9a26a")),
  cone: () => g(B(-34, 0, 68, 10, "#e0662f", 3, 4), D("M-22 -10 L-6 -78 H6 L22 -10 Z", "#f0803a", 5), D("M-15 -38 h30", "none", 10, "#fff")),
  barraca: (r) => { const c = r.pick("c", ["#c0504d", "#4f81bd", "#4fa36a", "#e0a030"]); return g(D("M-120 0 v-240 M120 0 v-240", "none", 9, "#6b4a2b"), many(6, (i) => D(`M${-150 + i * 50} -220 L${-120 + i * 40} -290 h40 L${-100 + i * 50} -220 q-25 26 -50 0 Z`, i % 2 ? "#fff" : c, 4)), B(-130, 70, 260, 50, "#a8743f"), many(7, (i) => <circle cx={-105 + i * 35} cy={-130} r={16} fill={["#e85d4a", "#f2c14e", "#6cc070", "#f0803a"][(i + r.i("f", 4)) % 4]} strokeWidth={4} />)); },
  placa: (r) => g(D("M0 0 v-190", "none", 9), r.i("k", 2) ? D("M-60 -250 L0 -310 L60 -250 L0 -190 Z", "#f2c14e") : B(-100, 180, 200, 100, "#2f7a4f", 8), r.i("k", 2) ? D("M-14 -230 q30 -14 0 -40", "none", 7) : D("M-70 -240 h90 M-70 -214 h120", "none", 7, "#fff")),
  guard_rail: () => g(B(-260, 46, 520, 34, "#c9d0d6", 6), many(4, (i) => D(`M${-220 + i * 146} 0 v-46`, "none", 11))),
};

const FarSky: React.FC<{ kind: UrbanTheme["far"]; r: Rng; night: boolean; par: (k: number) => number }> = ({ kind, r, night, par }) => {
  if (!kind || kind === "nada") return null;
  if (kind === "pinheiros") {
    const m = spritesOf(["mountain"]);
    const t = spritesOf(["treeline", "pinehill"]).filter((x) => x.w / x.h > 1.4);
    return (
      <g opacity={0.88}>
        {[0, 1, 2].map((i) => { const s = r.pick(`m${i}`, m); return <Sprite key={i} id={s.id} x={wrap(i * (P / 3) + r.n(`x${i}`, 0, 300) + par(0.1))} y={810} w={900} h={(900 * s.h) / s.w} />; })}
        {[0, 1, 2].map((i) => { const s = r.pick(`t${i}`, t); return <Sprite key={`t${i}`} id={s.id} x={wrap(i * (P / 3) + 200 + par(0.2))} y={838} w={1000} h={(1000 * s.h) / s.w * 0.7} />; })}
      </g>
    );
  }
  if (kind === "morros")
    return (
      <g>
        {[0, 1].map((b) => (
          <g key={b} fill={night ? ["#26365a", "#1f3a44"][b] : [r.pick("mc", ["#8fb0c4", "#a3b9c9", "#b0b6d0"]), r.pick("md", ["#7fae78", "#93a86a", "#6fa38a"])][b]}>
            {Array.from({ length: 5 }, (_, i) => <ellipse key={i} cx={wrap(i * (P / 5) + r.n(`h${b}${i}`, 0, 260) + par(0.08 + b * 0.08))} cy={850} rx={r.n(`rx${b}${i}`, 340, 560)} ry={r.n(`ry${b}${i}`, 120, 300) - b * 50} />)}
          </g>
        ))}
      </g>
    );
  const sil = kind === "silhueta";
  const cols = night ? ["#1c2748", "#24305a"] : sil ? ["#8fa4bd", "#a3b5c9"] : ["#8d93a6", "#a2899c", "#7f9aa3", "#9a9283", "#a5a08e"];
  return (
    <g>
      {[0, 1].map((b) => (
        <g key={b} opacity={b ? 0.92 : 0.6}>
          {Array.from({ length: 13 }, (_, i) => {
            const w = r.n(`w${b}${i}`, 130, 240);
            const h = r.n(`h${b}${i}`, 240, sil ? 640 : 520) + (b ? 0 : 120);
            const t = r.i(`t${b}${i}`, 4);
            return (
              <g key={i} transform={`translate(${wrap(i * (P / 13) + r.n(`x${b}${i}`, -40, 40) + par(0.12 + b * 0.12)).toFixed(1)} 840)`} fill={r.pick(`c${b}${i}`, cols)} stroke={sil ? "none" : INK} strokeWidth={sil ? 0 : 4}>
                {t === 0 ? <path d={`M20 ${-h} L${w / 2} ${-h - 90} L${w - 20} ${-h} Z`} /> : t === 1 ? <rect x={w * 0.25} y={-h - 46} width={w * 0.5} height={50} /> : t === 2 ? <path d={`M${w / 2} ${-h} v-110`} stroke={INK} strokeWidth={5} /> : null}
                <rect y={-h} width={w} height={h} />
                {Array.from({ length: Math.floor(h / 58) * 3 }, (_, j) => {
                  const on = r.n(`j${b}${i}${j}`, 0, 1);
                  return on < (night ? 0.42 : 0.62) ? <rect key={j} x={18 + (j % 3) * ((w - 36) / 3) + 6} y={-h + 20 + Math.floor(j / 3) * 56} width={(w - 36) / 3 - 14} height={28} fill={night ? "#ffd86b" : "rgba(226,240,250,0.55)"} stroke="none" /> : null;
                })}
              </g>
            );
          })}
        </g>
      ))}
    </g>
  );
};

/** Cenas que não são uma fileira de fachadas. */
const Special: React.FC<{ kind: NonNullable<UrbanTheme["scene"]>; r: Rng; v: Rng; night: boolean; f: number; par: (k: number) => number; theme: string }> = ({ kind, r, v, night, f, par, theme }) => {
  const at = (x: number, k: number, el: React.ReactNode, y = BASE, key?: string) => <g key={key} transform={`translate(${(k ? wrap(x + par(k)) : x).toFixed(1)} ${y})`}>{el}</g>;
  if (kind === "beco") {
    const c = [r.pick("p1", ["#7a4a3c", "#6b5a52", "#5a6068"]), r.pick("p2", ["#6a4238", "#5f5a58", "#77604c"])];
    const wall = (x: number, w: number, i: number) => (
      <g key={i}>
        <rect x={x} y={-1400} width={w} height={BASE + 1400} fill={c[i % 2]} />
        {Array.from({ length: 60 }, (_, j) => <rect key={j} x={x + 10 + r.n(`bx${i}${j}`, 0, w - 90)} y={-650 + r.n(`by${i}${j}`, 0, 1440)} width={64} height={26} fill="rgba(0,0,0,0.13)" stroke="none" />)}
        {[0, 1, 2].map((j) => <rect key={`w${j}`} x={x + w * r.n(`wx${i}${j}`, 0.15, 0.6)} y={-420 + j * 330 + r.n(`wy${i}${j}`, -40, 40)} width={110} height={140} fill={glass(r, `g${i}${j}`, night, 0.4)} />)}
      </g>
    );
    return (
      <g stroke={INK} strokeWidth={6}>
        {wall(-500, 1140, 0)}
        {wall(1290, 1140, 1)}
        <path d={`M640 -1400 V${BASE} H790 V-1400 Z M1140 -1400 V${BASE} H1290 V-1400 Z`} fill="rgba(0,0,0,0.45)" />
        {/* escada de incêndio */}
        <g transform={`translate(${r.i("esc", 2) ? 1420 : 330} 0)`} fill="none" strokeWidth={8}>
          {[0, 1, 2].map((i) => <path key={i} d={`M-130 ${420 - i * 300} h260 M-130 ${360 - i * 300} h260 M-130 ${360 - i * 300} v60 M130 ${360 - i * 300} v60 M-110 ${420 - i * 300} l200 -240`} />)}
        </g>
        <path d={`M640 ${v.n("varal", 60, 220)} Q960 ${v.n("varal", 60, 220) + 90} 1290 ${v.n("varal", 60, 220) - 10}`} fill="none" strokeWidth={4} />
        {[0, 1, 2, 3].map((i) => <rect key={i} x={740 + i * 120} y={v.n("varal", 60, 220) + 44} width={70} height={90 + (i % 2) * 30} fill={v.pick(`rp${i}`, ["#c0504d", "#4f81bd", "#f4efe4", "#e0a030"])} strokeWidth={4} transform={`rotate(${sin(f / 24 + i) * 3} ${775 + i * 120} ${v.n("varal", 60, 220) + 44})`} />)}
      </g>
    );
  }
  if (kind === "posto") {
    const c = r.pick("c", ["#c0504d", "#2f7a9a", "#4fa36a", "#e0a030"]);
    return (
      <g stroke={INK} strokeWidth={6}>
        {at(1120, 0.6, g(B(0, 0, 520, 270, "#efe9dc"), B(-20, 270, 560, 40, c), B(40, 40, 240, 160, night ? "#ffe7a0" : "#cfe9ff"), B(330, 0, 110, 200, "#8fb5c4"), <text x={260} y={-279} fontSize={34} fontFamily={HAND} fill="#fff" stroke="none" textAnchor="middle">CONVENIÊNCIA</text>))}
        {at(240, 0.6, g(B(0, 0, 34, 400, "#dfe4e8"), B(600, 0, 34, 400, "#dfe4e8"), B(-70, 400, 780, 80, c), B(-70, 400, 780, 18, "#fff"), many(2, (i) => g(B(150 + i * 230, 0, 110, 190, "#f4f4f0", 10), B(166 + i * 230, 100, 78, 60, "#2f3a44", 0, 4), D(`M${260 + i * 230} -150 q50 20 24 90 q-10 30 -20 10`, "none", 8))), night ? <path d="M-40 -400 h720 l120 400 h-960 Z" fill="rgba(255,246,200,0.13)" stroke="none" /> : null))}
        {at(1780, 0.6, g(B(-12, 0, 24, 470, "#8d99a2"), B(-90, 470, 180, 190, c, 16), <text x={0} y={-560} fontSize={54} fontFamily={HAND} fill="#fff" stroke="none" textAnchor="middle">GÁS</text>))}
      </g>
    );
  }
  if (kind === "porto")
    return (
      <g stroke={INK} strokeWidth={6}>
        <rect x={-W} y={600} width={W * 3} height={260} fill={night ? "#1c3f5c" : r.pick("mar", ["#3f8fb5", "#4a8a9f", "#3a7a9a"])} stroke="none" />
        {Array.from({ length: 12 }, (_, i) => <path key={i} d={`M${wrap(r.n(`wx${i}`, 0, P) + sin(f / 40 + i) * 20)} ${620 + r.n(`wy${i}`, 0, 190)} q40 -9 80 0 t80 0`} fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth={4} />)}
        {at(r.n("nv", 200, 700), 0.12, <g transform={`translate(0 ${sin(f / 34) * 5})`}>{D("M-60 0 L0 130 H760 L850 -20 Z", r.pick("cs", ["#8a3b34", "#2f4f6a", "#3f5f4a"]))}{many(6, (i) => B(40 + i * 92, 10, 86, 60 + (i % 3) * 56, r.pick(`ct${i}`, ["#c0504d", "#4f81bd", "#e0a030", "#4fa36a"]), 0, 5))}{B(640, 16, 130, 210, "#f4efe4")}{B(660, 170, 90, 36, "#2f3a44", 0, 4)}</g>, 640)}
        {at(r.n("gd", 1300, 1650), 0.3, g(D("M0 0 v-560 M170 0 v-560 M0 -200 l170 -180 M170 -200 l-170 -180", "none", 14, "#d98a2f"), B(-20, 560, 210, 90, "#d98a2f"), D("M80 -650 L-460 -760 M80 -650 L240 -690 M-420 -752 v300", "none", 12, "#d98a2f"), B(-480, 380, 120, 70, "#4f81bd")), 850)}
        {at(260, 0.6, g(many(5, (i) => { const [x, up] = [[0, 0], [290, 0], [140, 130], [580, 0], [440, 130]][(i + v.i("rot", 5)) % 5]; return g(B(x, up, 280, 126, v.pick(`cc${i}`, ["#c0504d", "#4f81bd", "#e0a030", "#4fa36a", "#8d93a6"])), many(9, (j) => D(`M${x + 24 + j * 29} ${-up - 10} v-106`, "none", 3))); })))}
      </g>
    );
  if (kind === "obra")
    return (
      <g stroke={INK} strokeWidth={6}>
        {at(r.n("gr", 1250, 1650), 0.25, g(D("M0 0 v-900 M60 0 v-900", "none", 10, "#e0a030"), many(12, (i) => D(`M0 ${-i * 75} l60 -75`, "none", 6, "#e0a030")), D(`M-620 -900 H260 M30 -1010 L-560 -900 M30 -1010 L240 -900 M30 -900 v-110`, "none", 10, "#e0a030"), D("M-440 -900 v260", "none", 4), B(-500, 580, 120, 60, "#a8743f"), B(190, 840, 80, 60, "#6b7580")), 840)}
        {at(180, 0.55, g(many(4, (i) => g(B(0, i * 190, 760, 26, "#b5b0a8"), many(5, (j) => B(10 + j * 180, i * 190 + 26, 26, 164, "#a8a39a")))), many(3, (i) => D(`M${70 + i * 180} ${-26 - i * 190} v-150 h120 v150`, "none", 0)), many(8, (i) => D(`M${20 + i * 100} -786 v-70`, "none", 5)), B(230, 26, 120, 120, "#b5654a"), B(590, 216, 100, 90, "#b5654a")))}
        {at(1180, 0.6, g(many(5, (i) => g(B(i * 130, 0, 122, 130, i % 2 ? "#e0a030" : "#f4efe4"), i % 2 ? null : D(`M${i * 130 + 10} -10 l100 -110`, "none", 14, "#e0453a")))))}
      </g>
    );
  if (kind === "estacao") {
    const c = r.pick("c", ["#c0504d", "#2f7a9a", "#e0a030", "#5f8f5a"]);
    return (
      <g stroke={INK} strokeWidth={6}>
        {at(0, 0, <g transform={`translate(${v.n("tx", -260, 260)} 0)`}>{many(3, (i) => g(B(-420 + i * 860, 24, 840, 300, "#dfe4e8", 26), B(-420 + i * 860, 60, 840, 46, c, 0, 5), many(5, (j) => B(-380 + i * 860 + j * 164, 150, 120, 110, night ? "#ffe7a0" : "#bcdcec", 10, 5)), B(-40 + i * 860, 24, 90, 250, "#c9d0d6", 6, 5)))}</g>)}
        {at(0, 0, g(many(5, (i) => g(B(80 + i * 440, 0, 30, 560, "#6b7580"), D(`M${95 + i * 440} -470 l-90 -90 M${95 + i * 440} -470 l90 -90`, "none", 12))), B(-500, 560, 3000, 44, "#4d5660")))}
        <g transform={`translate(${v.n("rel", 700, 1200)} ${BASE - 420})`}><line y1={-140} y2={-52} strokeWidth={8} /><circle r={54} fill="#fff" /><path d="M0 0 v-34 M0 0 l24 12" strokeWidth={6} /></g>
        <rect x={-W} y={BASE - 6} width={W * 3} height={14} fill="#f2c14e" />
      </g>
    );
  }
  if (kind === "estadio")
    return (
      <g stroke={INK} strokeWidth={5}>
        <path d={`M-500 300 Q960 200 2420 300 V760 H-500 Z`} fill={night ? "#3a4266" : "#b9bec9"} />
        {Array.from({ length: 5 }, (_, row) =>
          Array.from({ length: 48 }, (_, i) => (
            <circle key={`${row}${i}`} cx={-430 + i * 58 + (row % 2) * 28} cy={380 + row * 72 - Math.abs(24 - i) * -0.6 + (r.n(`p${row}${i}`, 0, 1) > 0.6 ? Math.abs(sin(f / 7 + i)) * -10 : 0)} r={17} fill={r.pick(`c${row}${i}`, [r.pick("time", ["#c0504d", "#2f6fa8", "#4fa36a"]), "#f4efe4", "#f3d3b4", "#e0a030"])} strokeWidth={2} />
          )),
        )}
        <rect x={-500} y={740} width={2920} height={74} fill={r.pick("pl", ["#2f3a5a", "#7a2f35", "#2f5a4a"])} />
        {[0, 1].map((i) => <g key={i}><path d={`M${120 + i * 1640} 320 v-560`} strokeWidth={16} /><rect x={20 + i * 1640} y={-370} width={200} height={130} fill="#dfe4e8" />{night && <circle cx={120 + i * 1640} cy={-300} r={320} fill="rgba(255,255,230,0.15)" stroke="none" />}</g>)}
        <g fill="none" stroke="#fff" strokeWidth={9}>
          <path d={v.i("gol", 2) ? "M1420 812 v-190 h420 v190" : "M80 812 v-190 h420 v190"} />
        </g>
      </g>
    );
  if (kind === "aeroporto")
    return (
      <g stroke={INK} strokeWidth={6}>
        {at(1240, 0.2, g(B(0, 0, 90, 420, "#dfe4e8"), D("M-50 -420 h190 l-24 -100 h-142 Z", night ? "#ffe7a0" : "#9fd0e4"), B(-40, 520, 170, 24, "#c0504d")), 830)}
        {at(1480, 0.2, g(B(0, 0, 760, 150, "#cfd6dc"), windows(r, "t", night, 20, 30, 720, 90, 90, 90, 0)), 830)}
        {at(r.n("av", 200, 620), 0.5, g(D("M0 -90 q-90 -10 -130 40 q60 40 200 40 h560 q90 -6 130 -50 l60 -170 h-60 l-90 110 Z", "#f4f6f8"), D("M0 -56 h700", "none", 12, r.pick("cia", ["#c0504d", "#2f7a9a", "#e0a030"])), many(9, (i) => <circle cx={110 + i * 60} cy={-78} r={11} fill="#8fc4dc" strokeWidth={4} />), D("M300 -30 l-150 80 h100 l220 -80 Z", "#c9d0d6"), D("M-70 -62 h54", "none", 14, "#2f3a44"), <circle cx={60} cy={6} r={18} fill="#26282d" />, <circle cx={400} cy={6} r={18} fill="#26282d" />), 822)}
        {Array.from({ length: 7 }, (_, i) => <rect key={i} x={wrap(i * 400 + par(1.2))} y={GROUND + 60} width={180} height={18} fill="#f4f6f8" stroke="none" />)}
      </g>
    );
  if (kind === "ponte")
    return (
      <g stroke={INK} strokeWidth={6}>
        <rect x={-W} y={700} width={W * 3} height={160} fill={night ? "#1c3f5c" : "#4a93b5"} stroke="none" />
        {at(0, 0, <g transform={`translate(${wrap(r.n("px", 200, 700) + par(0.5))} 0)`} fill="none">{many(2, (i) => g(B(i * 1000 - 40, -40, 34, 780, r.pick("c", ["#c0573f", "#7f8f9a", "#5f7f6a"])), B(i * 1000 + 40, -40, 34, 780, r.pick("c", ["#c0573f", "#7f8f9a", "#5f7f6a"])), B(i * 1000 - 50, 560, 134, 30, r.pick("c", ["#c0573f", "#7f8f9a", "#5f7f6a"])), B(i * 1000 - 50, 700, 134, 30, r.pick("c", ["#c0573f", "#7f8f9a", "#5f7f6a"]))))}{D("M-900 -140 Q-400 -160 0 -720 Q500 120 1000 -720 Q1400 -160 1900 -140", "none", 12)}{many(26, (i) => { const x = -850 + i * 110; const q = x < 0 ? 140 + Math.pow((x + 900) / 900, 2) * 580 : x > 1000 ? 140 + Math.pow((1900 - x) / 900, 2) * 580 : 300 + Math.pow((x - 500) / 500, 2) * 420; return D(`M${x} -40 V${-q}`, "none", 4); })}</g>)}
        <path d={`M-500 ${BASE - 70} H2420 M-500 ${BASE - 36} H2420`} strokeWidth={9} />
        {Array.from({ length: 24 }, (_, i) => <line key={i} x1={wrap(i * 118 + par(1.2))} x2={wrap(i * 118 + par(1.2))} y1={BASE - 74} y2={BASE + 4} strokeWidth={7} />)}
      </g>
    );
  if (kind === "telhado") {
    const parts: React.ReactNode[] = [
      g(D("M0 0 v-110 M150 0 v-110 M75 0 v-90", "none", 8), B(-30, 110, 220, 220, "#a8743f", 12), D("M-44 -330 L80 -420 L204 -330 Z", "#7a5230"), D("M-30 -180 h220 M-30 -260 h220", "none", 6)),
      g(B(0, 0, 230, 260, "#b5a08a"), B(-12, 260, 254, 20, "#8a7a6a"), B(60, 0, 96, 190, "#5f7d8c"), <circle cx={140} cy={-90} r={6} fill="#e8c45a" />),
      g(B(0, 30, 210, 120, "#c9d0d6", 6), D("M20 0 v-30 M190 0 v-30", "none", 8), <circle cx={70} cy={-90} r={40} fill="#8d99a2" />, D("M70 -130 v80 M30 -90 h80 M130 -60 h60 M130 -90 h60 M130 -120 h60", "none", 5)),
      g(D("M0 0 v-360 M-60 -330 h120 M-44 -290 h88 M-28 -250 h56", "none", 8)),
      g(D("M0 0 v-120", "none", 10), D("M-70 -120 q70 90 140 0 Z", "#dfe4e8"), D("M0 -110 l40 -80", "none", 6)),
      g(many(3, (i) => g(B(i * 90, 0, 80, 40, "#8a5a33"), many(3, (j) => D(`M${i * 90 + 16 + j * 24} -40 q-14 -40 0 -60 q14 20 0 60 Z`, "#5f9a4a", 4))))),
      g(D("M0 0 v-170 M420 0 v-170 M0 -160 q210 70 420 0", "none", 6), many(4, (i) => B(50 + i * 90, 34, 60, 90, v.pick(`rr${i}`, ["#c0504d", "#4f81bd", "#f4efe4", "#e0a030"]), 0, 4))),
    ];
    const first = v.i("ini", parts.length);
    return (
      <g stroke={INK} strokeWidth={6}>
        <rect x={-W} y={BASE - 76} width={W * 3} height={90} fill={theme === "telhado_noite" ? "#7d828c" : "#a08a74"} />
        <rect x={-W} y={BASE - 92} width={W * 3} height={22} fill="#c4b6a2" />
        {[0, 1, 2, 3, 4].map((i) => at(90 + i * 440 + v.n(`tx${i}`, -40, 60), 0.6, parts[(first + i * 3) % parts.length], BASE + 6, `t${i}`))}
      </g>
    );
  }
  // parque / parque de diversões
  const fun = theme === "parque_diversoes";
  return (
    <g stroke={INK} strokeWidth={6}>
      {fun ? (
        <>
          {at(r.n("roda", 380, 700), 0.2, g(D("M0 -430 L-190 0 M0 -430 L190 0", "none", 16, "#8d99a2"), <g transform={`translate(0 -430) rotate(${f * 0.35})`}><circle r={330} fill="none" strokeWidth={12} stroke="#c0504d" />{many(10, (i) => <g transform={`rotate(${i * 36})`}><line y2={-330} strokeWidth={6} /><g transform={`translate(0 -330) rotate(${-i * 36 - f * 0.35})`}><rect x={-34} y={0} width={68} height={56} rx={12} fill={["#e85d4a", "#f2c14e", "#4fb58a", "#6cb6e8", "#c98ab0"][i % 5]} />{night && <circle r={8} fill="#ffe680" />}</g></g>)}</g>), 836)}
          {at(r.n("tenda", 1300, 1600), 0.3, g(many(6, (i) => D(`M${-300 + i * 100} 0 L${-240 + i * 80} -240 h80 L${-200 + i * 100} 0 Z`, i % 2 ? "#fff" : "#c0504d", 5)), D("M-280 -236 L0 -470 L280 -236 Z", "#e0a030"), D("M0 -470 v-90 l70 24 l-70 24", "#4f81bd", 5)), 842)}
        </>
      ) : (
        <>
          {[0, 1, 2, 3, 4].map((i) => at(i * (P / 5) + v.n(`ax${i}`, -120, 120), 0.4, PROP.arvore(v.sub(`a${i}`), night), 850, `a${i}`))}
          {at(r.n("fonte", 900, 1500), 0.55, r.i("fk", 2) ? g(D("M-190 0 h380 l24 -56 h-428 Z", "#b9b3a6"), D("M-24 -56 h48 v-110 h-48 Z", "#cfc8ba"), D("M-100 -166 h200 l-30 40 h-140 Z", "#cfc8ba"), many(5, (i) => D(`M0 -190 q${(i - 2) * 50} -110 ${(i - 2) * 76} ${100 - Math.abs(i - 2) * 10}`, "none", 6, "#8fd3f4"))) : g(B(-80, 0, 160, 130, "#cfc8ba"), D("M-40 -130 h80 l12 -150 l36 -70 l-26 -10 l-30 50 h-64 l-34 50 l22 14 Z", "#7a9a8a"), <circle cx={0} cy={-356} r={34} fill="#7a9a8a" />), 858)}
        </>
      )}
    </g>
  );
};

export type UrbanPlan = { theme: UrbanTheme; id: string; sprites: string[] };
export const planUrban = (id: string): UrbanPlan => {
  const theme = URBAN[id] ?? URBAN.bairro;
  const need = [...(theme.props?.includes("arvore") || theme.scene === "parque" ? ["oak"] : []), ...(theme.far === "pinheiros" ? ["mountain", "treeline", "pinehill"] : [])];
  return { theme, id, sprites: spritesOf(need).map((s) => s.id) };
};

export const Urban: React.FC<{ plan: UrbanPlan; seed: string; view: number; time: Time; f: number; scroll: number; weather?: Weather; old?: boolean }> = ({ plan, seed, view, time, f, scroll, weather, old }) => {
  const { theme } = plan;
  const night = time === "noite";
  const r = rng(seed);
  const v = rng(`${seed}|v${view}`);
  const par = (k: number) => -scroll * k;
  // fileira de fachadas: a rua é a mesma do lugar; o ângulo só desloca (outro trecho da rua)
  const row: { x: number; el: React.ReactNode }[] = [];
  if (theme.row) {
    let x = 0;
    let churches = 0;
    const others = theme.row.filter((k) => k !== "igreja");
    for (let i = 0; i < 24 && x < P * 1.5; i++) {
      let kind = theme.row[(i + r.i(`k${i}`, theme.row.length)) % theme.row.length];
      if (kind === "igreja" && churches++) kind = r.pick(`o${i}`, others); // uma igreja só por rua
      const p = FACADE[kind](r.sub(`f${i}`), night);
      row.push({ x, el: p.el });
      x += p.w + r.n(`gap${i}`, theme.gap?.[0] ?? 0, theme.gap?.[1] ?? 40);
    }
    const total = x;
    const shift = view * 760 + r.n("ini", 0, 500);
    row.forEach((p) => (p.x = ((((p.x - shift - scroll * 0.7 + 640) % total) + total) % total) - 640));
  }
  const props = (theme.props ?? []).map((k) => (old ? (({ semaforo: "lampiao", ponto_onibus: "banco", poste: "lampiao", poste_fios: "lampiao" } as Record<string, string>)[k] ?? k) : k));
  const nProps = props.length ? 6 : 0;
  return (
    <g>
      <PlaceSky time={time} seed={seed} f={f} weather={weather} />
      <FarSky kind={old && (theme.far === "predios" || theme.far === "silhueta") ? "morros" : theme.far} r={r} night={night} par={par} />
      <rect x={-W} y={BASE - 8} width={W * 3} height={H} fill={weather === "neve" ? "#e4ebf2" : theme.ground} stroke={INK} strokeWidth={5} />
      {theme.scene && <Special kind={theme.scene} r={r} v={v} night={night} f={f} par={par} theme={plan.id} />}
      {row.length > 0 && <g stroke={INK} strokeWidth={6}>{row.map((p, i) => (p.x < W + 500 ? <g key={i} transform={`translate(${p.x.toFixed(1)} ${BASE})`}>{p.el}</g> : null))}</g>}
      {/* calçada */}
      {theme.road && <rect x={-W} y={BASE - 4} width={W * 3} height={34} fill={r.pick("calc", ["#b9b6ae", "#c4bfb2", "#a9abb0"])} stroke={INK} strokeWidth={4} />}
      {theme.road && Array.from({ length: 11 }, (_, i) => <rect key={i} x={wrap(i * (P / 11) + par(1.2))} y={GROUND + 60} width={120} height={14} fill={r.pick("faixa", ["#f2d24b", "#eef0f2"])} />)}
      {!theme.road && Array.from({ length: 12 }, (_, i) => <ellipse key={i} cx={wrap(v.n(`mx${i}`, 0, P) + par(1.2))} cy={v.n(`my${i}`, 866, 1060)} rx={v.n(`mr${i}`, 24, 120)} ry={v.n(`mq${i}`, 3, 10)} fill={i % 2 ? "rgba(0,0,0,0.10)" : "rgba(255,255,255,0.12)"} />)}
      <g stroke={INK} strokeWidth={6}>
        {Array.from({ length: nProps }, (_, i) => {
          const kind = props[(i + v.i("p0", props.length)) % props.length];
          return (
            <g key={i} transform={`translate(${wrap((i + 0.5) * (P / nProps) + v.n(`px${i}`, -90, 90) + par(0.85)).toFixed(1)} ${GROUND - 26})`}>
              {PROP[kind]?.(v.sub(`o${i}`), night)}
            </g>
          );
        })}
      </g>
    </g>
  );
};
