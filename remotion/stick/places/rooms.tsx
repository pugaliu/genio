// Lugares — cômodos: parede, piso, teto, janelas e móveis sorteados pela semente. O estilo do lugar (cores, papel de
// parede, piso) vem da semente; o ângulo (`view`) muda a arrumação, como se a câmera olhasse para outro lado da sala.
import React from "react";
import { GROUND, H, INK, W, type Time } from "../core";
import { LOOKS, placeById, type Weather } from "./catalog";
import { FLOOR, HANG, WALL, type Pal } from "./furniture";
import { PlaceSky } from "./nature";
import { rng, type Rng } from "./rng";

const TOP = -150; // linha do teto (só aparece na vertical)
const LINE = GROUND - 52; // encontro da parede com o piso
/** Onde ficam as coisas que outras partes da cena esperam: a janela dos zumbis/tábuas e a cama de quem dorme. */
export const FIXED_WINDOW = { x: 1240, y: 170, w: 460, h: 340 };

const Wall: React.FC<{ tex: string; c: string; r: Rng; p: Pal }> = ({ tex, c, r, p }) => {
  const x0 = -500;
  const w = W + 1000;
  const line = "rgba(0,0,0,0.13)";
  const lite = "rgba(255,255,255,0.16)";
  const id = `pw-${tex}`;
  const s = r.n("esc", 0.85, 1.25);
  const pat: Record<string, [number, number, React.ReactNode]> = {
    listras: [90 * s, 40, <rect key="a" width={45 * s} height={40} fill={lite} />],
    bolinhas: [80 * s, 80 * s, <g key="a" fill={lite}><circle cx={20 * s} cy={20 * s} r={9} /><circle cx={60 * s} cy={60 * s} r={9} /></g>],
    papel: [96 * s, 110 * s, <path key="a" d={`M${48 * s} ${12 * s} q${26 * s} ${22 * s} 0 ${50 * s} q${-26 * s} ${-28 * s} 0 ${-50 * s} M${48 * s} ${62 * s} v${28 * s} M${20 * s} ${90 * s} q${28 * s} ${-22 * s} ${56 * s} 0`} fill="none" stroke={line} strokeWidth={5} />],
    tijolos: [120, 80, <g key="a" stroke={line} strokeWidth={5} fill="none"><path d="M0 2 H120 M0 42 H120 M30 2 V42 M90 42 V80" /></g>],
    pedra: [260, 190, <g key="a" stroke="rgba(0,0,0,0.24)" strokeWidth={6} fill="none"><path d="M0 4 H260 M0 98 H260 M70 4 V98 M190 4 V98 M20 98 V190 M130 98 V190 M230 98 V190" /><rect x={76} y={14} width={108} height={76} fill={lite} stroke="none" /><rect x={138} y={106} width={86} height={76} fill={line} stroke="none" /></g>],
    concreto: [420, 330, <g key="a" stroke={line} strokeWidth={4} fill="none"><path d="M0 2 H420 M2 0 V330" /><g fill={line} stroke="none"><circle cx={36} cy={36} r={6} /><circle cx={384} cy={36} r={6} /><circle cx={36} cy={294} r={6} /><circle cx={384} cy={294} r={6} /></g></g>],
    chapa: [300, 260, <g key="a" stroke="rgba(0,0,0,0.3)" strokeWidth={5} fill="none"><rect x={8} y={8} width={284} height={244} rx={14} fill={lite} /><path d="M40 210 h90 M40 228 h60" strokeWidth={4} /><g fill="rgba(0,0,0,0.35)" stroke="none"><circle cx={24} cy={24} r={5} /><circle cx={276} cy={24} r={5} /><circle cx={24} cy={236} r={5} /><circle cx={276} cy={236} r={5} /></g></g>],
    tabuas_parede: [110, 400, <g key="a" stroke="rgba(0,0,0,0.27)" strokeWidth={6} fill="none"><path d="M2 0 V400" /><path d="M36 60 q10 70 0 150 M74 240 q-10 60 0 120" strokeWidth={3} /></g>],
    paineis: [380, 1000, <rect key="a" x={30} y={0} width={320} height={1000} fill="none" stroke={line} strokeWidth={8} />],
  };
  const t = pat[tex];
  return (
    <g>
      <rect x={x0} y={TOP} width={w} height={LINE - TOP} fill={c} />
      {t && (
        <>
          <defs>
            <pattern id={id} width={t[0]} height={t[1]} patternUnits="userSpaceOnUse">
              {t[2]}
            </pattern>
          </defs>
          <rect x={x0} y={TOP} width={w} height={LINE - TOP} fill={`url(#${id})`} />
        </>
      )}
      {tex === "lambri" && (
        <g>
          <rect x={x0} y={LINE - 270} width={w} height={270} fill={p.wood} opacity={0.75} />
          {Array.from({ length: 42 }, (_, i) => <line key={i} x1={x0 + i * 72} x2={x0 + i * 72} y1={LINE - 262} y2={LINE} stroke="rgba(0,0,0,0.25)" strokeWidth={4} />)}
          <rect x={x0} y={LINE - 282} width={w} height={18} fill={p.wood} stroke={INK} strokeWidth={4} />
        </g>
      )}
      {tex === "azulejo_meio" && (
        <g>
          <rect x={x0} y={LINE - 340} width={w} height={340} fill="rgba(255,255,255,0.45)" />
          {Array.from({ length: 42 }, (_, i) => <line key={i} x1={x0 + i * 72} x2={x0 + i * 72} y1={LINE - 340} y2={LINE} stroke={line} strokeWidth={3} />)}
          {Array.from({ length: 5 }, (_, i) => <line key={`h${i}`} x1={x0} x2={x0 + w} y1={LINE - 340 + i * 72} y2={LINE - 340 + i * 72} stroke={line} strokeWidth={3} />)}
          <rect x={x0} y={LINE - 350} width={w} height={14} fill={p.acc} />
        </g>
      )}
      {tex === "faixa" && <rect x={x0} y={r.n("fy", 300, 560)} width={w} height={r.n("fh", 40, 120)} fill={p.acc} opacity={0.4} />}
      {tex === "manchas" && Array.from({ length: 12 }, (_, i) => <ellipse key={i} cx={r.n(`mx${i}`, x0, W + 400)} cy={r.n(`my${i}`, -60, 760)} rx={r.n(`mr${i}`, 50, 190)} ry={r.n(`mq${i}`, 30, 110)} fill="rgba(0,0,0,0.10)" />)}
      <rect x={x0} y={LINE - 24} width={w} height={24} fill="rgba(0,0,0,0.22)" />
    </g>
  );
};

const Floor: React.FC<{ tex: string; c: string }> = ({ tex, c }) => {
  const line = "rgba(0,0,0,0.2)";
  const rows = [LINE, LINE + 34, LINE + 82, LINE + 150, LINE + 250, LINE + 390];
  // linhas que fogem para o fundo (perspectiva simples)
  const rays = (n: number) => Array.from({ length: n }, (_, i) => { const x = -900 + (i * 3720) / (n - 1); return <line key={i} x1={960 + (x - 960) * 0.62} y1={LINE} x2={x} y2={LINE + 420} stroke={line} strokeWidth={4} />; });
  return (
    <g>
      <rect x={-W} y={LINE} width={W * 3} height={H - LINE + 700} fill={c} />
      {tex === "tabuas" && <g>{rays(23)}</g>}
      {tex === "tacos" && <g>{rays(23)}{rows.map((y, i) => <line key={i} x1={-W} x2={W * 2} y1={y} y2={y} stroke={line} strokeWidth={4} />)}</g>}
      {(tex === "porcelanato" || tex === "lajotas" || tex === "grade") && <g>{rays(tex === "grade" ? 30 : 13)}{rows.map((y, i) => <line key={i} x1={-W} x2={W * 2} y1={y} y2={y} stroke={line} strokeWidth={tex === "lajotas" ? 7 : 4} />)}</g>}
      {tex === "xadrez" &&
        rows.slice(0, 5).map((y, j) =>
          Array.from({ length: 13 }, (_, i) => {
            if ((i + j) % 2) return null;
            const h2 = rows[j + 1];
            const at = (x: number, yy: number) => 960 + (x - 960) * (0.62 + (0.38 * (yy - LINE)) / 420);
            const a = -900 + i * 286;
            return <path key={`${j}${i}`} d={`M${at(a, y)} ${y} L${at(a + 286, y)} ${y} L${at(a + 286, h2)} ${h2} L${at(a, h2)} ${h2} Z`} fill="rgba(0,0,0,0.2)" />;
          }),
        )}
      {tex === "carpete" && <rect x={-W} y={LINE} width={W * 3} height={26} fill="rgba(0,0,0,0.14)" />}
      {tex === "concreto" && <path d={`M-200 ${LINE + 90} l300 30 l120 -20 M1100 ${LINE + 60} l220 50 l90 80`} fill="none" stroke={line} strokeWidth={4} />}
      <line x1={-W} x2={W * 2} y1={LINE} y2={LINE} stroke={INK} strokeWidth={6} />
    </g>
  );
};

type Win = { x: number; y: number; w: number; h: number; kind: number };
const Windows: React.FC<{ list: Win[]; time: Time; f: number; seed: string; weather?: Weather; p: Pal }> = ({ list, time, f, seed, weather, p }) =>
  list.length ? (
    <g>
      <defs>
        <clipPath id="pwin">{list.map((w, i) => (w.kind === 2 ? <path key={i} d={`M${w.x} ${w.y + w.h} V${w.y + w.h * 0.35} Q${w.x + w.w / 2} ${w.y - w.h * 0.2} ${w.x + w.w} ${w.y + w.h * 0.35} V${w.y + w.h} Z`} /> : <rect key={i} x={w.x} y={w.y} width={w.w} height={w.h} rx={w.kind === 3 ? 40 : 0} />))}</clipPath>
      </defs>
      <g clipPath="url(#pwin)">
        <PlaceSky time={time} seed={seed} f={f} weather={weather} />
        {list.map((w, i) => <path key={i} d={`M${w.x - 20} ${w.y + w.h} q${w.w * 0.3} ${-w.h * 0.34} ${w.w * 0.55} ${-w.h * 0.12} t${w.w * 0.6} ${-w.h * 0.06} v${w.h * 0.3} h${-w.w * 1.2} Z`} fill={time === "noite" ? "#1a2a3a" : "#7fa87a"} />)}
      </g>
      <g fill="none" stroke={INK}>
        {list.map((w, i) => (
          <g key={i} strokeWidth={9}>
            {w.kind === 2 ? <path d={`M${w.x} ${w.y + w.h} V${w.y + w.h * 0.35} Q${w.x + w.w / 2} ${w.y - w.h * 0.2} ${w.x + w.w} ${w.y + w.h * 0.35} V${w.y + w.h} Z`} /> : <rect x={w.x} y={w.y} width={w.w} height={w.h} rx={w.kind === 3 ? 40 : 0} />}
            <path d={w.kind === 1 ? `M${w.x + w.w / 3} ${w.y} v${w.h} M${w.x + (w.w * 2) / 3} ${w.y} v${w.h}` : w.kind === 3 ? "" : `M${w.x + w.w / 2} ${w.y + (w.kind === 2 ? 14 : 0)} V${w.y + w.h} M${w.x} ${w.y + w.h / 2} h${w.w}`} strokeWidth={7} />
            {w.kind !== 3 && <rect x={w.x - 18} y={w.y + w.h} width={w.w + 36} height={16} fill={p.wood} strokeWidth={5} />}
            {w.kind === 0 && <g fill={p.fab} strokeWidth={5}><path d={`M${w.x - 30} ${w.y - 24} h${w.w * 0.28} q${-w.w * 0.02} ${w.h * 0.7} ${-w.w * 0.2} ${w.h + 50} h${-w.w * 0.1} Z`} /><path d={`M${w.x + w.w + 30} ${w.y - 24} h${-w.w * 0.28} q${w.w * 0.02} ${w.h * 0.7} ${w.w * 0.2} ${w.h + 50} h${w.w * 0.1} Z`} /><line x1={w.x - 50} x2={w.x + w.w + 50} y1={w.y - 24} y2={w.y - 24} strokeWidth={10} /></g>}
          </g>
        ))}
      </g>
    </g>
  ) : null;

export const RoomView: React.FC<{ place: string; theme: string; seed: string; view: number; time: Time; f: number; weather?: Weather; old?: boolean; needWindow?: boolean; bed?: "cama" | "maca" | null }> = ({ place, theme, seed, view, time, f, weather, old, needWindow, bed }) => {
  const def = placeById(place)?.room ?? placeById("casa")!.room!;
  const look = LOOKS[theme] ?? LOOKS[def.looks[0]];
  const r = rng(seed);
  const v = rng(`${seed}|v${view}`);
  const p = r.pick("pal", look.pals);
  const night = time === "noite";

  // ── móveis no chão: os obrigatórios primeiro, depois sorteados, até encher a parede
  type Placed = { name: string; x: number; w: number; h: number; el: React.ReactNode; y: number };
  const floor: Placed[] = [];
  // história de época: no lugar do que ainda não existia, um móvel antigo
  const past = (n: string) => (old ? (({ tv: "comoda", monitor: "armarios", mesa_trabalho: "mesa_antiga", telas: "quadro", placa_saida: "quadro", neon_noar: "cartaz" } as Record<string, string>)[n] ?? n) : n);
  const draw = (name: string, i: number) => FLOOR[past(name)]?.(rng(`${seed}|${name}|${i}`), p);
  const flat = new Set(["tapete", "palco"]);
  const must = def.must.filter((n) => n !== bed);
  const names = [...must];
  const opt = [...def.opt].map((n, i) => ({ n, k: v.n(`o${i}`, 0, 1) })).sort((a, b) => a.k - b.k).map((o) => o.n);
  if (bed) {
    const it = draw(bed, 0)!;
    floor.push({ name: bed, x: 140, w: it.w, h: it.h, el: it.el, y: GROUND });
  }
  // embaralha a ordem e junta até ~1.750 px de parede
  let width = floor.reduce((a, x) => a + x.w, 0);
  const picked: { name: string; it: ReturnType<(typeof FLOOR)[string]> }[] = [];
  [...names, ...opt].forEach((n, i) => {
    const it = draw(n, i);
    if (!it) return;
    if (flat.has(n)) {
      floor.push({ name: n, x: n === "palco" ? 510 : v.n("tapx", 520, 860), w: it.w, h: 0, el: it.el, y: n === "palco" ? GROUND - 6 : GROUND + 6 });
      return;
    }
    if (width + it.w > (i < names.length ? 2150 : 1760)) return;
    width += it.w + 26;
    picked.push({ name: n, it });
  });
  const order = picked.map((x, i) => ({ ...x, k: v.n(`ord${i}`, 0, 1) })).sort((a, b) => a.k - b.k);
  // janela obrigatória (zumbis lá fora, tábuas): embaixo dela só entra móvel baixo
  const blocked = (x: number, w: number, h: number) => !!needWindow && x < FIXED_WINDOW.x + FIXED_WINDOW.w + 20 && x + w > FIXED_WINDOW.x - 20 && LINE + 10 - h < FIXED_WINDOW.y + FIXED_WINDOW.h;
  const start = bed ? 700 : -70;
  const room = W + 90 - start;
  const total = order.reduce((a, x) => a + x.it.w, 0);
  const gap = Math.max(12, (room - total) / Math.max(1, order.length));
  let x = start + gap * v.n("g0", 0.1, 0.6);
  for (const o of order) {
    if (x + o.it.w > W + 260) break;
    if (blocked(x, o.it.w, o.it.h)) {
      // troca por algo que cabe embaixo da janela (ou deixa livre)
      const low = picked.find((q) => q.it.h < 270 && !floor.some((z) => z.el === q.it.el) && q !== o);
      if (low && !blocked(x, low.it.w, low.it.h)) {
        floor.push({ name: low.name, x, w: low.it.w, h: low.it.h, el: low.it.el, y: LINE + 10 });
        x += low.it.w + gap;
      } else x = FIXED_WINDOW.x + FIXED_WINDOW.w + 30;
      if (floor.some((z) => z.el === o.it.el) || blocked(x, o.it.w, o.it.h) || x + o.it.w > W + 260) continue;
    }
    if (floor.some((z) => z.el === o.it.el)) continue;
    floor.push({ name: o.name, x, w: o.it.w, h: o.it.h, el: o.it.el, y: LINE + 10 });
    x += o.it.w + gap;
  }

  // ── janelas e coisas na parede: só onde não há móvel alto na frente
  const taken: [number, number, number][] = floor.map((q) => [q.x - 10, q.x + q.w + 10, q.y - q.h]);
  const free = (a: number, b: number, bottom: number) => a > -160 && b < W + 160 && taken.every(([l, rr, top]) => b < l || a > rr || top >= bottom + 14);
  const wins: Win[] = [];
  const kind = r.i("jan", 4);
  if (needWindow) {
    wins.push({ ...FIXED_WINDOW, kind: 1 });
    taken.push([FIXED_WINDOW.x - 60, FIXED_WINDOW.x + FIXED_WINDOW.w + 60, 60]);
  } else if (def.win) {
    const ww = r.n("jw", 250, 420);
    const wh = r.n("jh", 240, 330);
    const y = r.n("jy", 150, 210);
    for (let i = 0; i < 14 && wins.length < def.win + (kind === 3 ? 1 : 0); i++) {
      const wx = v.n(`jx${i}`, -60, W - 300);
      if (!free(wx - 40, wx + ww + 40, y + wh + 16)) continue;
      wins.push({ x: wx, y, w: ww, h: wh, kind });
      taken.push([wx - 70, wx + ww + 70, 60]);
    }
  }
  const wall: { x: number; y: number; el: React.ReactNode }[] = [];
  const list = def.wall.map((n, i) => ({ n, i, k: v.n(`w${i}`, 0, 1) })).sort((a, b) => a.k - b.k);
  const twice = [...list, ...list.map((o) => ({ ...o, i: o.i + 50 }))];
  let count = 0;
  for (const o of twice) {
    if (count >= 7) break;
    const it = WALL[past(o.n)]?.(rng(`${seed}|p${o.n}|${o.i}`), p);
    if (!it || !it.w) continue;
    if (o.i >= 50 && !["quadro", "cartaz", "vitral", "estandarte", "tocha", "hieroglifos", "teia"].includes(o.n)) continue;
    for (let t = 0; t < 9; t++) {
      const wx = v.n(`wx${o.i}|${t}`, 20, W - it.w - 20);
      const up = o.n === "teia" ? 0 : o.n === "placa_saida" ? 110 : v.n(`wy${o.i}`, 170, 260);
      const bottom = up + it.h;
      if (!free(wx, wx + it.w, bottom)) continue;
      wall.push({ x: wx, y: bottom, el: it.el });
      taken.push([wx - 24, wx + it.w + 24, 0]);
      count++;
      break;
    }
  }
  const lamp = HANG[r.pick("lamp", def.hang ?? ["pendente"])];
  const nl = 2 + r.i("nl", 2);
  return (
    <g>
      <rect x={-W} y={-1500} width={W * 3} height={1500 + TOP + 4} fill={p.wall} />
      <rect x={-W} y={-1500} width={W * 3} height={1500 + TOP + 4} fill="rgba(0,0,0,0.28)" />
      <Wall tex={r.pick("wt", look.wallTex)} c={p.wall} r={r} p={p} />
      <rect x={-W} y={TOP - 14} width={W * 3} height={26} fill={p.wood} stroke={INK} strokeWidth={5} />
      <Windows list={wins} time={time} f={f} seed={seed} weather={weather} p={p} />
      <Floor tex={r.pick("ft", look.floorTex)} c={p.floor} />
      <g stroke={INK} strokeWidth={6}>
        {wall.map((q, i) => <g key={i} transform={`translate(${q.x.toFixed(1)} ${q.y.toFixed(1)})`}>{q.el}</g>)}
        {Array.from({ length: nl }, (_, i) => <g key={`l${i}`} transform={`translate(${((i + 0.5) * W) / nl + v.n(`lx${i}`, -90, 90)} ${r.n("ly", 60, 120)}) rotate(${(Math.sin(f / 40 + i) * 1.2).toFixed(2)} 0 -260)`}>{lamp?.(r, p)}</g>)}
        {floor.filter((q) => q.y <= LINE + 10).map((q, i) => <g key={`f${i}`} transform={`translate(${q.x.toFixed(1)} ${q.y})`}>{q.el}</g>)}
        {floor.filter((q) => q.y > LINE + 10).map((q, i) => <g key={`g${i}`} transform={`translate(${q.x.toFixed(1)} ${q.y})`}>{q.el}</g>)}
      </g>
      {look.dark && <rect x={-W} y={-1500} width={W * 3} height={H + 2200} fill="rgba(20,14,30,0.16)" />}
      {night && <rect x={-W} y={-1500} width={W * 3} height={H + 2200} fill="rgba(10,14,40,0.32)" />}
    </g>
  );
};
