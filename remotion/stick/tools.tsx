// Biblioteca do palitinho — ferramentas das ações capturadas: a pá, o rastelo, o violino… presos às mãos do boneco,
// e o que fica no lugar (banquinho, panela, lousa, escada).
import React from "react";
import { GROUND, INK, sin, type Action, type Body } from "./core";
import { sinceHit } from "./motion";

type P = [number, number];
const WOOD = "#a0682f";
const line = (a: P, b: P, stroke: string, w: number) => (
  <>
    <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={INK} strokeWidth={w + 7} />
    <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={stroke} strokeWidth={w} />
  </>
);
/** Ponto além de b na direção a→b. */
const beyond = (a: P, b: P, d: number): P => {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  return [b[0] + ((b[0] - a[0]) / l) * d, b[1] + ((b[1] - a[1]) / l) * d];
};
const angle = (a: P, b: P) => (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;

/** Atrás do boneco: o que está no cenário. `x` = lugar da ação. */
export const ToolBack: React.FC<{ action: Action; b: Body; x: number; t: number; /** escreve em papel, não na lousa */ paper?: boolean; /** história de época */ old?: boolean }> = ({ action, b, x, t, paper, old }) => {
  const s = { stroke: INK, strokeWidth: 6, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };
  switch (action) {
    case "sentar":
      return (
        <g {...s}>
          <path d={`M${x - 34} ${GROUND - 62} L ${x - 44} ${GROUND} M${x + 22} ${GROUND - 62} L ${x + 32} ${GROUND}`} fill="none" strokeWidth={10} />
          <rect x={x - 52} y={GROUND - 74} width={92} height={18} rx={6} fill={WOOD} />
        </g>
      );
    case "escalar":
      return (
        <g {...s}>
          <path d={`M${x + 62} ${GROUND} L ${x + 62} ${GROUND - 640} M${x + 142} ${GROUND} L ${x + 142} ${GROUND - 640}`} stroke={WOOD} strokeWidth={15} />
          {Array.from({ length: 11 }, (_, i) => (
            <line key={i} x1={x + 62} x2={x + 142} y1={GROUND - 40 - i * 56} y2={GROUND - 40 - i * 56} stroke={WOOD} strokeWidth={11} />
          ))}
        </g>
      );
    case "escrever":
      return (
        <g {...s}>
          <path d={`M${x + 90} ${GROUND} L ${x + 130} ${GROUND - 420} M${x + 330} ${GROUND} L ${x + 290} ${GROUND - 420}`} strokeWidth={10} />
          <rect x={x + 62} y={GROUND - 400} width={296} height={210} rx={6} fill={paper ? "#efe4c8" : "#2f5d46"} />
          {[0, 1, 2].map((i) => {
            const k = Math.max(0, Math.min(1, t / 1.6 - i * 0.8));
            return k > 0 && <path key={i} d={`M${x + 90} ${GROUND - 350 + i * 52} q 20 -22 40 0 t 40 0 t 40 0 t 40 0 t 40 0`} fill="none" stroke={paper ? "#4a3f4d" : "#f4f4ec"} strokeWidth={6} strokeDasharray={260} strokeDashoffset={260 * (1 - k)} />;
          })}
        </g>
      );
    case "tocar_bateria":
      return (
        <g {...s}>
          <path d={`M${x + 200} ${GROUND} L ${x + 200} ${GROUND - 220}`} />
          <ellipse cx={x + 200} cy={GROUND - 222} rx={54} ry={9} fill="#e3b93c" transform={`rotate(${sin(t * 14) * 5} ${x + 200} ${GROUND - 222})`} />
          <circle cx={x + 150} cy={GROUND - 66} r={66} fill="#d9493f" />
          <circle cx={x + 150} cy={GROUND - 66} r={48} fill="#f5efe2" />
          <rect x={x + 58} y={GROUND - 152} width={84} height={40} rx={6} fill="#4d7cc7" />
        </g>
      );
    case "cozinhar":
      return (
        <g {...s}>
          <rect x={x + 40} y={GROUND - 118} width={190} height={118} fill="#c9ccd3" />
          <path d={`M${x + 66} ${GROUND - 124} L ${x + 74} ${GROUND - 178} L ${x + 180} ${GROUND - 178} L ${x + 188} ${GROUND - 124} Z`} transform={`translate(0 4)`} fill="#5b6270" />
          {[0, 1, 2].map((i) => {
            const k = (t * 0.5 + i / 3) % 1;
            return <circle key={i} cx={x + 128 + sin(t * 2 + i * 2) * 14} cy={GROUND - 200 - k * 150} r={12 + k * 20} fill="#fff" stroke="none" opacity={0.6 * (1 - k)} />;
          })}
        </g>
      );
    case "digitar":
      return (
        <g {...s}>
          <path d={`M${x + 40} ${GROUND} L ${x + 40} ${GROUND - 176} M${x + 230} ${GROUND} L ${x + 230} ${GROUND - 176}`} strokeWidth={10} />
          <rect x={x + 20} y={GROUND - 190} width={230} height={16} rx={4} fill={WOOD} />
          {old ? (
            <>
              <rect x={x + 98} y={GROUND - 282 - ((t * 9) % 26)} width={62} height={66} fill="#efe4c8" strokeWidth={4} />
              <path d={`M${x + 70} ${GROUND - 192} L ${x + 84} ${GROUND - 232} H ${x + 176} L ${x + 190} ${GROUND - 192} Z`} fill="#2c2a33" />
              <path d={`M${x + 78} ${GROUND - 238} H ${x + 182}`} strokeWidth={13} />
            </>
          ) : (
            <>
              <path d={`M${x + 62} ${GROUND - 194} L ${x + 160} ${GROUND - 194} L ${x + 190} ${GROUND - 268}`} fill="none" strokeWidth={9} />
              <path d={`M${x + 156} ${GROUND - 200} L ${x + 182} ${GROUND - 262}`} stroke="#8fd3ff" strokeWidth={5} opacity={0.6 + 0.4 * Math.abs(sin(t * 5))} />
            </>
          )}
        </g>
      );
    case "cortar_lenha": {
      const h = sinceHit(action, t);
      const chip = h !== null && h < 0.5 ? h / 0.5 : null;
      return (
        <g {...s}>
          <rect x={x + 120} y={GROUND - 74} width={104} height={74} rx={8} fill="#7a5230" />
          <ellipse cx={x + 172} cy={GROUND - 74} rx={52} ry={13} fill="#d9b27c" />
          {chip !== null &&
            [-1, -0.4, 0.4, 1].map((d, i) => (
              <rect key={i} x={x + 164 + d * 120 * chip} y={GROUND - 90 - 150 * chip + 190 * chip * chip} width={20} height={10} fill="#d9b27c" strokeWidth={4} opacity={1 - chip} transform={`rotate(${chip * 300 * d} ${x + 172 + d * 120 * chip} ${GROUND - 90 - 150 * chip + 190 * chip * chip})`} />
            ))}
        </g>
      );
    }
    case "plantar":
      return (
        <g {...s}>
          <path d={`M${x + 88} ${GROUND} q 52 -46 104 0 Z`} fill="#7a5230" />
          <g transform={`rotate(${sin(t * 2.2) * 5} ${x + 140} ${GROUND - 20})`}>
            <path d={`M${x + 140} ${GROUND - 22} l 0 -76`} stroke="#3e8a4a" />
            <path d={`M${x + 140} ${GROUND - 66} q 34 -34 50 -4 q -26 20 -50 4 M${x + 140} ${GROUND - 86} q -34 -32 -48 -4 q 24 20 48 4`} fill="#5fbf62" strokeWidth={5} />
          </g>
        </g>
      );
    case "empurrar":
      return (
        <g {...s}>
          <path d={`M${x + 210} ${GROUND} q -26 -120 40 -190 q 90 -70 180 -8 q 70 70 44 198 Z`} fill="#8b8f98" />
          <path d={`M${x + 290} ${GROUND - 150} l 34 40 l -12 40 M${x + 400} ${GROUND - 160} l -20 34`} fill="none" strokeWidth={5} />
        </g>
      );
    case "remar":
      return (
        <g {...s}>
          <ellipse cx={b.hip[0] + 20} cy={GROUND + 30} rx={420 + sin(t * 1.6) * 12} ry={46} fill="#3ea6d8" stroke="none" />
          <path d={`M${b.hip[0] - 330} ${GROUND + 30} q 30 -12 60 0 t 60 0 M${b.hip[0] + 250} ${GROUND + 40} q 30 -12 60 0 t 60 0`} stroke="#e6f6ff" strokeWidth={5} fill="none" />
          <path d={`M${b.hip[0] - 190} ${GROUND - 72} Q ${b.hip[0]} ${GROUND + 66} ${b.hip[0] + 230} ${GROUND - 82} L ${b.hip[0] + 190} ${GROUND - 60} L ${b.hip[0] - 160} ${GROUND - 54} Z`} fill="#8a5a2c" />
        </g>
      );
    default:
      return null;
  }
};

/** Na frente do boneco: o que ele segura. */
export const ToolFront: React.FC<{ action: Action; b: Body; dir: number; x: number; t: number; /** já há um objeto da história na mão (mala, pacote): não desenha a caixa */ held?: boolean; old?: boolean }> = ({ action, b, dir, x, t, held, old }) => {
  const r = b.rh;
  const l = b.lh;
  const g = { strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  switch (action) {
    case "cavar":
    case "rastelar":
    case "varrer": {
      // a ponta segue a mão mais baixa e encosta no chão; o cabo passa pelas duas mãos
      const low = r[1] > l[1] ? r : l;
      const tip: P = [low[0] + dir * (action === "cavar" ? 74 : 104), Math.min(GROUND + (action === "cavar" ? 16 : -2), low[1] + (action === "cavar" ? 96 : 190))];
      const top = beyond(tip, low, 96);
      const a = angle(low, tip);
      return (
        <g {...g}>
          {line(top, tip, WOOD, 8)}
          <g transform={`translate(${tip[0]} ${tip[1]}) rotate(${a})`} stroke={INK} strokeWidth={5}>
            {action === "cavar" ? (
              <path d="M-6 -20 L 34 -20 Q 62 0 34 20 L -6 20 Z" fill="#9aa3b0" />
            ) : action === "varrer" ? (
              <path d="M-26 -12 L 14 -30 L 22 28 L -26 12 Z" fill="#e8c04e" />
            ) : (
              <path d="M0 -36 L 0 36 M0 -34 l 22 0 M0 -17 l 22 0 M0 0 l 22 0 M0 17 l 22 0 M0 34 l 22 0" fill="none" strokeWidth={8} />
            )}
          </g>
        </g>
      );
    }
    case "cortar_lenha": {
      const tip = beyond(b.re, r, 104);
      return (
        <g {...g}>
          {line(beyond(tip, r, 26), tip, WOOD, 9)}
          <g transform={`translate(${tip[0]} ${tip[1]}) rotate(${angle(r, tip)})`}>
            <path d="M-16 6 L -26 46 Q 0 56 22 44 L 10 6 Z" fill="#aeb6c2" stroke={INK} strokeWidth={5} />
          </g>
        </g>
      );
    }
    case "pescar": {
      const tip: P = [r[0] + dir * 210, r[1] - 120 + sin(t * 3) * 6];
      const wy = GROUND + 46;
      return (
        <g {...g} fill="none">
          <path d={`M${r[0] - dir * 24} ${r[1] + 16} Q ${r[0] + dir * 130} ${r[1] - 70} ${tip[0]} ${tip[1]}`} stroke={INK} strokeWidth={9} />
          <path d={`M${tip[0]} ${tip[1]} Q ${tip[0] + dir * 20} ${(tip[1] + wy) / 2} ${tip[0] + dir * 34} ${wy}`} stroke="#555" strokeWidth={3} />
          <circle cx={tip[0] + dir * 34} cy={wy + sin(t * 4) * 5} r={10} fill="#e0352b" stroke={INK} strokeWidth={4} />
        </g>
      );
    }
    case "remar": {
      const mid: P = [(r[0] + l[0]) / 2, (r[1] + l[1]) / 2];
      const tip: P = [mid[0] + dir * 40, GROUND + 26];
      return (
        <g {...g}>
          {line(beyond(tip, mid, 40), tip, WOOD, 9)}
          <ellipse cx={tip[0]} cy={tip[1]} rx={17} ry={40} fill={WOOD} stroke={INK} strokeWidth={5} transform={`rotate(${angle(mid, tip) - 90} ${tip[0]} ${tip[1]})`} />
        </g>
      );
    }
    case "cozinhar":
      return <g {...g}>{line(r, [x + 124 + sin(t * 5) * 16, GROUND - 160], WOOD, 7)}</g>;
    case "beber":
      return <path d={`M${r[0] - 12} ${r[1] - 26} l 28 0 l -4 36 l -20 0 Z`} fill="#7fc7ff" stroke={INK} strokeWidth={4} {...g} />;
    case "telefonar":
      if (old)
        return (
          <g transform={`translate(${r[0]} ${r[1]}) rotate(${dir * 12}) scale(${dir} 1)`} stroke={INK} strokeWidth={4} fill="#2c2a33">
            <path d="M-6 -30 h14 v46 h-14 Z M-10 -40 h26 v14 h-26 Z M-10 14 h26 v14 h-26 Z" />
          </g>
        );
      return <rect x={r[0] - 10} y={r[1] - 28} width={20} height={42} rx={5} fill="#3a3f4b" stroke={INK} strokeWidth={4} transform={`rotate(${dir * 12} ${r[0]} ${r[1]})`} />;
    case "escrever":
      return <line x1={r[0]} y1={r[1]} x2={r[0] + dir * 14} y2={r[1] - 12} stroke="#fff" strokeWidth={9} {...g} />;
    case "pendurar": {
      const cx = Math.max(r[0], l[0]) + dir * 34;
      const cy = (r[1] + l[1]) / 2 - 30;
      return (
        <g stroke={INK} strokeWidth={6} {...g}>
          <rect x={cx - 52} y={cy - 40} width={104} height={80} fill="#e3b93c" />
          <rect x={cx - 38} y={cy - 27} width={76} height={54} fill="#bfe3ff" strokeWidth={4} />
          <path d={`M${cx - 38} ${cy + 27} l 26 -30 l 18 18 l 14 -12 l 18 24 Z`} fill="#5fa35f" strokeWidth={4} />
        </g>
      );
    }
    case "carregar": {
      if (held) return null;
      const cx = Math.max(r[0], l[0]) + dir * 30;
      const cy = Math.min(GROUND - 46, Math.max(r[1], l[1]) - 10);
      return (
        <g stroke={INK} strokeWidth={6} {...g}>
          <rect x={cx - 52} y={cy - 46} width={104} height={92} fill="#c99a5b" />
          <path d={`M${cx - 52} ${cy - 16} l 104 0 M${cx - 12} ${cy - 46} l 0 30 M${cx + 12} ${cy - 46} l 0 30`} strokeWidth={4} fill="none" />
        </g>
      );
    }
    case "arco_flecha": {
      const c = [l[0], l[1]] as P;
      return (
        <g fill="none" {...g}>
          <path d={`M${c[0] - dir * 26} ${c[1] - 104} Q ${c[0] + dir * 44} ${c[1]} ${c[0] - dir * 26} ${c[1] + 104}`} stroke={INK} strokeWidth={15} />
          <path d={`M${c[0] - dir * 26} ${c[1] - 104} Q ${c[0] + dir * 44} ${c[1]} ${c[0] - dir * 26} ${c[1] + 104}`} stroke={WOOD} strokeWidth={7} />
          <path d={`M${c[0] - dir * 26} ${c[1] - 104} L ${r[0]} ${r[1]} L ${c[0] - dir * 26} ${c[1] + 104}`} stroke="#555" strokeWidth={3} />
          <path d={`M${r[0]} ${r[1]} L ${c[0] + dir * 52} ${c[1]} l ${-dir * 18} -10 m ${dir * 18} 10 l ${-dir * 18} 10`} stroke={INK} strokeWidth={5} />
        </g>
      );
    }
    case "tocar_violino": {
      const chin: P = [b.head[0] + dir * 18, b.head[1] + 34];
      const mid: P = [(chin[0] + l[0]) / 2, (chin[1] + l[1]) / 2];
      const a = angle(chin, l);
      return (
        <g {...g}>
          <g transform={`translate(${mid[0]} ${mid[1]}) rotate(${a})`} stroke={INK} strokeWidth={5}>
            <path d="M10 0 L 52 0" strokeWidth={10} />
            <path d="M-34 -15 Q -14 -20 -8 -9 Q 2 -18 14 -10 Q 22 0 14 10 Q 2 18 -8 9 Q -14 20 -34 15 Q -44 0 -34 -15 Z" fill="#b5652b" />
          </g>
          <line x1={r[0]} y1={r[1]} x2={mid[0] + (mid[0] - r[0]) * 0.8} y2={mid[1] + (mid[1] - r[1]) * 0.8 - 8} stroke={INK} strokeWidth={5} />
        </g>
      );
    }
    case "tocar_bateria":
      return (
        <g {...g}>
          {line(r, beyond(b.re, r, 52), "#e9d3a6", 5)}
          {line(l, beyond(b.le, l, 52), "#e9d3a6", 5)}
        </g>
      );
    default:
      return null;
  }
};

/** Ações que já ocupam as mãos (não põem taco, lanterna nem objeto na mão). */
export const HANDS_BUSY: readonly string[] = [
  "cavar", "rastelar", "varrer", "cortar_lenha", "plantar", "pescar", "remar", "cozinhar", "beber", "telefonar", "digitar", "escrever",
  "pendurar", "carregar", "empurrar", "escalar", "arco_flecha", "tocar_violino", "tocar_bateria", "engatinhar", "estrelinha", "cair", "dirigir", "barricar", "comer",
];
