// Direção de cinema — planos de detalhe: um objeto, papel, relógio, celular, tela, rota ou calendário ocupando o quadro, com
// uma luz só e a câmera chegando devagar. Coordenadas centradas em (0,0); quem usa posiciona e aumenta.
import React from "react";
import type { StickDrawing } from "../../types";
import { ramp, spring } from "../../ease";
import { HAND, INK, sin } from "../core";
import { Icon } from "../drawings";
import { CINE_FONT } from "./light";
import { mix, type CinePalette, type Insert } from "./look";

const fit = (text: string, max: number, min: number, chars: number) => Math.max(min, Math.min(max, (max * chars) / Math.max(1, text.length)));
/** Quebra em linhas de até n letras. */
const wrap = (s: string, n: number, max = 3): string[] => {
  const out: string[] = [];
  for (const w of s.split(/\s+/)) {
    const last = out[out.length - 1];
    if (last !== undefined && (last + " " + w).length <= n) out[out.length - 1] = `${last} ${w}`;
    else out.push(w);
  }
  return out.slice(0, max);
};
const timeOf = (s?: string) => {
  const m = s?.match(/(\d{1,2})[:h](\d{2})/);
  return m ? { h: Number(m[1]), m: Number(m[2]) } : null;
};

export const Watch: React.FC<{ time: string; t: number; pal: CinePalette }> = ({ time, t, pal }) => {
  const at = timeOf(time) ?? { h: 10, m: 10 };
  const sec = Math.floor(t + 12) * 6 + ramp((t + 12) % 1, 0, 0.12, -6, 0, "pop");
  const hand = (deg: number, len: number, w: number, c: string) => <path d={`M0 ${len * 0.16} L 0 ${-len}`} transform={`rotate(${deg})`} stroke={c} strokeWidth={w} strokeLinecap="round" />;
  return (
    <g>
      <rect x={-88} y={-700} width={176} height={1400} fill={mix(pal.base, "#6a4a33", 0.45)} />
      <circle r={262} fill={mix("#c9ccd6", pal.base, 0.12)} />
      <circle r={232} fill={mix(pal.ink, "#1d2430", 0.5)} />
      {Array.from({ length: 12 }, (_, i) => <path key={i} d={`M0 -208 v ${i % 3 ? 18 : 34}`} transform={`rotate(${i * 30})`} stroke={pal.paper} strokeWidth={i % 3 ? 5 : 10} strokeLinecap="round" />)}
      {hand((at.h % 12) * 30 + at.m / 2, 112, 15, pal.paper)}
      {hand(at.m * 6 + t * 0.1, 170, 10, pal.light)}
      {hand(sec, 190, 4, pal.accent)}
      <circle r={12} fill={pal.light} />
    </g>
  );
};

export const InsertArt: React.FC<{ insert: Insert; t: number; pal: CinePalette; clock?: string; drawing?: StickDrawing }> = ({ insert, t, pal, clock, drawing }) => {
  const font = CINE_FONT[pal.id];
  const head: React.CSSProperties = { fontFamily: font.head, fontWeight: font.weight };
  const title = insert.title?.trim() ?? "";
  const lines = (insert.lines ?? []).map((l) => l.trim()).filter(Boolean).slice(0, 5);
  const paper = mix(pal.paper, "#ffffff", 0.15);
  const inkText = mix(pal.ink, "#3a3050", 0.3);
  const sway = sin(t * 0.8) * 0.8;
  const drop = ramp(t, 0, 0.45, -70, 0, "enter");

  switch (insert.kind) {
    case "relogio":
      return <Watch time={title || lines[0] || clock || "10:10"} t={t} pal={pal} />;
    case "celular": {
      const big = timeOf(title) ? title : "";
      return (
        <g transform={`translate(0 ${drop}) rotate(${-3 + sway})`}>
          <rect x={-215} y={-420} width={430} height={840} rx={46} fill={mix(pal.ink, "#4a4a58", 0.3)} />
          <rect x={-190} y={-385} width={380} height={770} rx={22} fill={mix(pal.base, "#2c5a9a", 0.6)} />
          {big && <text y={-190} textAnchor="middle" fontSize={118} fill={paper} style={head}>{big}</text>}
          {(big ? lines : [title, ...lines].filter(Boolean)).slice(0, 4).map((l, i) => {
            const k = spring(t - 0.35 - i * 0.55);
            const mine = i % 2 === 1;
            const rows = wrap(l, 17);
            const y = (big ? -100 : -330) + i * 158;
            return k > 0 && (
              <g key={i} transform={`translate(${mine ? 170 : -170} ${y}) scale(${k})`}>
                <rect x={mine ? -310 : 0} y={0} width={310} height={34 + rows.length * 42} rx={22} fill={mine ? pal.light : paper} />
                {rows.map((r, j) => <text key={j} x={mine ? -288 : 22} y={50 + j * 42} fontSize={37} fill={inkText} style={{ ...head }}>{r}</text>)}
              </g>
            );
          })}
        </g>
      );
    }
    case "caderno": {
      const all = [title, ...lines].filter(Boolean);
      const total = all.join("").length;
      let left = Math.floor(ramp(t, 0.35, 0.35 + total * 0.045, 0, total, "travel"));
      let pen: [number, number] = [70, -250];
      return (
        <g transform={`rotate(${-2 + sway * 0.4})`}>
          <rect x={-650} y={-390} width={1300} height={790} rx={16} fill={mix(pal.base, pal.light, 0.28)} />
          <rect x={-628} y={-372} width={620} height={752} rx={6} fill={mix(paper, pal.base, 0.08)} />
          <rect x={8} y={-372} width={620} height={752} rx={6} fill={paper} />
          {Array.from({ length: 10 }, (_, i) => <path key={i} d={`M-600 ${-280 + i * 66} H -40 M40 ${-280 + i * 66} H 600`} stroke={mix(paper, pal.base, 0.22)} strokeWidth={2} />)}
          {all.map((l, i) => {
            const n = Math.max(0, Math.min(l.length, left));
            left -= l.length;
            const size = fit(l, 60, 36, 21);
            if (n > 0) pen = [62 + n * size * 0.42, -262 + i * 132 - 40];
            return <text key={i} x={56} y={-296 + i * 132 + 10} fontSize={size} fill={i ? inkText : mix(inkText, pal.accent, 0.35)} style={{ fontFamily: HAND }}>{l.slice(0, n)}</text>;
          })}
          <g transform={`translate(${Math.min(600, pen[0])} ${pen[1] + sin(t * 24) * 3}) rotate(28)`}>
            <path d="M0 0 L -11 -30 L -11 -190 L 11 -190 L 11 -30 Z" fill={pal.light} stroke={INK} strokeWidth={4} />
          </g>
        </g>
      );
    }
    case "cartao":
      return (
        <g transform={`translate(0 ${drop}) rotate(${-3 + sway})`}>
          <rect x={-480} y={-300} width={960} height={600} rx={30} fill="#000" opacity={0.35} transform="translate(14 20)" />
          <rect x={-480} y={-300} width={960} height={600} rx={30} fill={paper} />
          <path d="M-480 -160 V -270 a 30 30 0 0 1 30 -30 H 450 a 30 30 0 0 1 30 30 V -160 Z" fill={mix(pal.mid, pal.light, 0.25)} />
          <text y={-207} textAnchor="middle" fontSize={fit(title, 72, 34, 21)} fill={paper} style={head}>{title}</text>
          {lines.slice(0, 4).map((l, i) => (
            <text key={i} x={-420} y={-50 + i * 108} fontSize={fit(l, 74, 34, 21)} fill={i ? inkText : mix(inkText, pal.accent, 0.4)} style={i % 2 ? { fontFamily: HAND } : head} opacity={ramp(t, 0.25 + i * 0.25, 0.5 + i * 0.25)}>{l}</text>
          ))}
        </g>
      );
    case "placa": {
      const rows = wrap(title || lines[0] || "", 14);
      const glow = 0.72 + 0.28 * (sin(t * 21) > -0.86 ? 1 : 0.2);
      return (
        <g transform={`rotate(${sway * 0.5})`}>
          <path d="M-330 -900 V -170 M330 -900 V -170" stroke={mix(pal.base, "#8a8a94", 0.4)} strokeWidth={14} />
          <rect x={-560} y={-190} width={1120} height={380} rx={18} fill={mix(pal.base, pal.ink, 0.4)} stroke={mix(pal.mid, pal.light, 0.4)} strokeWidth={14} />
          {rows.map((r, i) => {
            const size = fit(rows.reduce((a, b) => (b.length > a.length ? b : a), ""), rows.length > 1 ? 150 : 210, 70, rows.length > 1 ? 11 : 8);
            const y = (i - (rows.length - 1) / 2) * size * 1.02 + size * 0.35;
            return (
              <g key={i} opacity={glow} style={{ ...head, letterSpacing: 4 }} textAnchor="middle" fontSize={size}>
                <text y={y} stroke={pal.light} strokeWidth={20} strokeOpacity={0.14} strokeLinejoin="round" fill="none">{r.toUpperCase()}</text>
                <text y={y} fill={mix(pal.light, "#ffffff", 0.4)}>{r.toUpperCase()}</text>
              </g>
            );
          })}
        </g>
      );
    }
    case "tela":
      return (
        <g>
          <rect x={-620} y={-390} width={1240} height={740} rx={30} fill={mix(pal.ink, "#4a4a58", 0.25)} />
          <rect x={-580} y={-350} width={1160} height={640} fill={mix(pal.base, "#3f8fa8", 0.72)} />
          <path d="M-120 350 h 240 l 30 60 h -300 Z" fill={mix(pal.ink, "#4a4a58", 0.25)} />
          {wrap(title, 22, 2).map((r, i) => <text key={i} y={-130 + i * 104 - (lines.length ? 40 : -100)} textAnchor="middle" fontSize={fit(title, 104, 60, 22)} fill={paper} style={head}>{r}</text>)}
          {lines.slice(0, 3).map((l, i) => <text key={i} y={80 + i * 74} textAnchor="middle" fontSize={fit(l, 54, 34, 32)} fill={mix(paper, pal.light, 0.35)} style={head} opacity={ramp(t, 0.3 + i * 0.3, 0.55 + i * 0.3)}>{l}</text>)}
          {Array.from({ length: 32 }, (_, i) => <path key={i} d={`M-580 ${-350 + i * 20} h 1160`} stroke="#000" strokeWidth={5} opacity={0.1} />)}
          <rect x={-580} y={-350 + ((t * 170) % 640)} width={1160} height={Math.min(60, 640 - ((t * 170) % 640))} fill="#fff" opacity={0.05} />
        </g>
      );
    case "rota": {
      const [a, b] = [lines[0] ?? "", lines[1] ?? ""];
      const k = ramp(t, 0.3, 1.7, 0, 1, "travel");
      const pts: [number, number][] = [[-430, 90], [-150, -70], [130, 110], [430, -30]];
      const seg = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]));
      const len = seg.reduce((x, y) => x + y, 0);
      const pos = (q: number): [number, number] => {
        let d = Math.max(0, Math.min(1, q)) * len;
        for (let i = 0; i < seg.length; i++) {
          if (d <= seg[i]) return [pts[i][0] + ((pts[i + 1][0] - pts[i][0]) * d) / seg[i], pts[i][1] + ((pts[i + 1][1] - pts[i][1]) * d) / seg[i]];
          d -= seg[i];
        }
        return pts[pts.length - 1];
      };
      const dot = pos(k < 1 ? k : ((t - 1.7) * 0.35) % 1);
      const node = (x: number, y: number, label: string, on: number) => (
        <g transform={`translate(${x} ${y})`} opacity={on}>
          <circle r={30} fill={pal.base} stroke={pal.light} strokeWidth={7} />
          <circle r={11} fill={pal.accent} />
          {wrap(label, 13, 2).map((r, i) => <text key={i} y={86 + i * 46} textAnchor="middle" fontSize={44} fill={pal.paper} style={head}>{r}</text>)}
        </g>
      );
      return (
        <g>
          <path d={`M${pts.map((p) => p.join(" ")).join(" L ")}`} fill="none" stroke={mix(pal.base, pal.light, 0.22)} strokeWidth={6} strokeDasharray="4 20" strokeLinecap="round" />
          <path d={`M${pts.map((p) => p.join(" ")).join(" L ")}`} fill="none" stroke={pal.light} strokeWidth={8} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={`${len * k} ${len}`} />
          <circle cx={dot[0]} cy={dot[1]} r={34} fill={pal.light} opacity={0.22} />
          <circle cx={dot[0]} cy={dot[1]} r={14} fill={mix(pal.light, "#ffffff", 0.5)} />
          {node(pts[0][0], pts[0][1], a, ramp(t, 0, 0.25))}
          {node(pts[3][0], pts[3][1], b, ramp(t, 1.4, 1.75))}
          {title && <text y={-190} textAnchor="middle" fontSize={fit(title, 120, 60, 12)} fill={pal.id === "noir" ? pal.light : pal.accent} style={head} opacity={ramp(t, 0.6, 1)}>{title}</text>}
        </g>
      );
    }
    case "calendario": {
      const cards = lines.length ? lines : [title];
      const w = Math.min(230, 1150 / cards.length - 24);
      const x = (i: number) => (i - (cards.length - 1) / 2) * (w + 24);
      const cur = Math.min(cards.length - 1, ramp(t, 0.6, 0.6 + cards.length * 0.45, 0, cards.length - 1, "travel"));
      return (
        <g>
          {lines.length > 0 && title && <text y={-210} textAnchor="middle" fontSize={fit(title, 92, 50, 20)} fill={pal.paper} style={head}>{title}</text>}
          {cards.map((c, i) => {
            const k = spring(t - i * 0.12);
            const on = Math.abs(cur - i) < 0.5;
            return (
              <g key={i} transform={`translate(${x(i)} 0) scale(${k})`}>
                <rect x={-w / 2} y={-w / 2} width={w} height={w} rx={12} fill={on ? paper : mix(paper, pal.base, 0.45)} />
                <rect x={-w / 2} y={-w / 2} width={w} height={w * 0.2} rx={12} fill={on ? pal.accent : mix(pal.accent, pal.base, 0.55)} />
                <text y={w * 0.2} textAnchor="middle" fontSize={fit(c, w * 0.36, 22, 5)} fill={inkText} style={head}>{c}</text>
              </g>
            );
          })}
          <path d={`M${x(cur)} ${w / 2 + 40} l -20 34 h 40 Z`} fill={pal.light} />
        </g>
      );
    }
    default: {
      const k = Math.max(0.01, spring(t * 1.2 + 0.12));
      return (
        <g>
          <ellipse cy={330} rx={270} ry={34} fill="#000" opacity={0.4} />
          {drawing && (
            <g transform={`rotate(${sway * 2}) scale(${0.86 + 0.14 * k})`}>
              <Icon d={{ ...drawing, color: drawing.color ?? pal.light }} x={0} y={0} size={600} />
            </g>
          )}
          {title && <text y={440} textAnchor="middle" fontSize={fit(title, 74, 40, 22)} fill={pal.paper} style={head}>{title}</text>}
        </g>
      );
    }
  }
};
