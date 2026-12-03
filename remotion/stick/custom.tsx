// Desenho das peças NOVAS da biblioteca (receitas de formas, remotion/stick/pieces.ts): formas com animação,
// objetos, personagens, poses-chave de ações e o efeito de cada ação.
import React from "react";
import { BANG, INK, W, sin, type Pose } from "./core";
import type { AcaoPiece, ObjetoPiece, PersonagemPiece, PieceShape, PoseKey, StickPiece } from "./pieces";

const TAU = Math.PI * 2;
const n = (v: number | undefined, d = 0) => (typeof v === "number" && Number.isFinite(v) ? v : d);
const color = (c: string | undefined, d: string) => (!c ? d : c === "ink" ? INK : c);

/** Transformação/opacidade da animação de uma forma no tempo t (s). */
function animOf(s: PieceShape, t: number): { transform?: string; op: number } {
  const sp = Math.max(0.05, Math.min(4, n(s.speed, 1)));
  const ph = TAU * sp * t;
  const ox = n(s.ox, s.cx ?? s.x ?? 0);
  const oy = n(s.oy, s.cy ?? s.y ?? 0);
  switch (s.anim) {
    case "balancar":
      return { transform: `rotate(${(sin(ph) * n(s.amount, 8)).toFixed(3)} ${ox} ${oy})`, op: 1 };
    case "girar":
      return { transform: `rotate(${((360 * sp * t) % 360).toFixed(3)} ${ox} ${oy})`, op: 1 };
    case "pulsar": {
      const k = 1 + sin(ph) * Math.min(0.5, n(s.amount, 0.08));
      return { transform: `translate(${ox} ${oy}) scale(${k.toFixed(4)}) translate(${-ox} ${-oy})`, op: 1 };
    }
    case "piscar":
      return { op: 0.3 + 0.7 * Math.abs(sin(ph)) };
    case "flutuar":
      return { transform: `translate(0 ${(sin(ph) * n(s.amount, 10)).toFixed(2)})`, op: 1 };
    case "tremer": {
      const a = n(s.amount, 3);
      return { transform: `translate(${(sin(t * 41) * a).toFixed(2)} ${(Math.cos(t * 37) * a).toFixed(2)})`, op: 1 };
    }
    case "deslizar": {
      const span = W + 600;
      const dx = (((t * n(s.amount, 40) * sp) % span) + span) % span;
      return { transform: `translate(${(dx > span - 300 ? dx - span : dx).toFixed(2)} 0)`, op: 1 };
    }
    default:
      return { op: 1 };
  }
}

/** Desenha uma lista de formas (a receita). `night` esconde/mostra as formas marcadas como só dia/só noite. */
export const Shapes: React.FC<{ shapes: PieceShape[]; t: number; night?: boolean }> = ({ shapes, t, night = false }) => (
  <>
    {shapes.map((s, i) => {
      if ((s.night === "noite" && !night) || (s.night === "dia" && night)) return null;
      const { transform, op } = animOf(s, t + i * 0.37);
      const common = {
        fill: color(s.fill, s.t === "line" ? "none" : "#cccccc"),
        stroke: color(s.stroke, INK),
        strokeWidth: n(s.sw, s.t === "line" ? 6 : 5),
        opacity: Math.max(0, Math.min(1, n(s.op, 1))) * op,
        strokeLinejoin: "round" as const,
        strokeLinecap: "round" as const,
      };
      let el: React.ReactNode = null;
      if (s.t === "rect") el = <rect x={n(s.x)} y={n(s.y)} width={Math.max(0, n(s.w))} height={Math.max(0, n(s.h))} rx={n(s.rx)} {...common} />;
      else if (s.t === "circle") el = <circle cx={n(s.cx)} cy={n(s.cy)} r={Math.max(0, n(s.r))} {...common} />;
      else if (s.t === "ellipse") el = <ellipse cx={n(s.cx)} cy={n(s.cy)} rx={Math.max(0, n(s.rx))} ry={Math.max(0, n(s.ry))} {...common} />;
      else if (s.t === "line") el = <line x1={n(s.x1)} y1={n(s.y1)} x2={n(s.x2)} y2={n(s.y2)} {...common} />;
      else if (s.t === "poly" && s.pts && s.pts.length >= 4) {
        const pts: string[] = [];
        for (let k = 0; k + 1 < s.pts.length; k += 2) pts.push(`${s.pts[k] + n(s.x)},${s.pts[k + 1] + n(s.y)}`);
        el = <polygon points={pts.join(" ")} {...common} />;
      } else if (s.t === "path" && s.d) el = <path d={s.d} transform={s.x || s.y ? `translate(${n(s.x)} ${n(s.y)})` : undefined} {...common} />;
      if (!el) return null;
      return (
        <g key={i} transform={transform}>
          {el}
        </g>
      );
    })}
  </>
);

// ───────────────────────── objeto ─────────────────────────

/** Objeto novo: (x, y) = ponto de apoio no mundo; `s` = escala; `dir` = para onde olha. */
export const CustomObject: React.FC<{ piece: ObjetoPiece; x: number; y: number; s?: number; dir?: number; t: number; night?: boolean }> = ({ piece, x, y, s = 1, dir = 1, t, night }) => (
  <g transform={`translate(${x} ${y}) scale(${s * dir} ${s})`}>
    <Shapes shapes={piece.shapes} t={t} night={night} />
  </g>
);

// ───────────────────────── personagem ─────────────────────────

/** Personagem novo no chão em `x` (pé), com o movimento da receita. Mesmos parâmetros do ThreatFigure. */
export const CustomCharacter: React.FC<{ piece: PersonagemPiece; x: number; ground: number; t: number; phase: number; depth: number; dir: number; night?: boolean }> = ({
  piece,
  x,
  ground,
  t,
  phase,
  depth,
  dir,
  night,
}) => {
  let dy = 0;
  let rot = 0;
  let sy = 1;
  const p = t + phase;
  if (piece.motion === "andar") {
    dy = -Math.abs(sin(p * 6)) * 8;
    rot = sin(p * 6) * 3;
  } else if (piece.motion === "flutuar") dy = -60 + sin(p * 1.6) * 20;
  else if (piece.motion === "voar") {
    dy = -380 + sin(p * 2.2) * 40;
    rot = sin(p * 1.1) * 6;
  } else if (piece.motion === "pular") {
    const c = (p % 1.1) / 1.1;
    dy = c < 0.6 ? -sin((c / 0.6) * Math.PI) * 90 : 0;
  } else sy = 1 + sin(p * 2.4) * 0.015;
  return (
    <g transform={`translate(${x} ${ground + dy * depth}) rotate(${rot}) scale(${dir * depth} ${depth * sy})`}>
      <Shapes shapes={piece.shapes} t={p} night={night} />
    </g>
  );
};

// ───────────────────────── ação (poses-chave) ─────────────────────────

const ease = (k: number) => 0.5 - Math.cos(k * Math.PI) / 2;
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const mix2 = (a: [number, number], b: [number, number], k: number): [number, number] => [mix(a[0], b[0], k), mix(a[1], b[1], k)];

/** Pose da ação nova no tempo t: passa suavemente pelas poses-chave (em ciclo, ou para na última). */
export function customPose(piece: AcaoPiece, t: number): Pose {
  const frames: PoseKey[] = piece.frames.length ? piece.frames : [{ lean: 0, head: 0, la: [-12, -8], ra: [12, 8], ll: [-7, 4], rl: [7, 4] }];
  const period = Math.max(0.3, piece.period);
  const count = frames.length;
  if (count === 1) return { ...frames[0] };
  let pos: number;
  if (piece.loop) pos = ((t % period) / period) * count;
  else pos = Math.min(1, t / period) * (count - 1);
  const i = Math.min(count - 1, Math.floor(pos));
  const j = piece.loop ? (i + 1) % count : Math.min(count - 1, i + 1);
  const k = ease(pos - i);
  const a = frames[i];
  const b = frames[j];
  return { lean: mix(a.lean, b.lean, k), head: mix(a.head, b.head, k), la: mix2(a.la, b.la, k), ra: mix2(a.ra, b.ra, k), ll: mix2(a.ll, b.ll, k), rl: mix2(a.rl, b.rl, k), lift: mix(a.lift ?? 0, b.lift ?? 0, k) };
}

/** Efeito em volta da cabeça na ação nova. */
export const ActionEffect: React.FC<{ kind: AcaoPiece["effect"]; x: number; y: number; t: number }> = ({ kind, x, y, t }) => {
  if (!kind || kind === "nenhum") return null;
  const items = [0, 1, 2];
  if (kind === "estrelas")
    return (
      <g>
        {items.map((i) => {
          const a = t * 4 + (i * TAU) / 3;
          const sx = x + Math.cos(a) * 60;
          const sy = y - 50 + Math.sin(a) * 16;
          return <polygon key={i} points="0,-14 4,-4 14,-4 6,3 9,14 0,7 -9,14 -6,3 -14,-4 -4,-4" transform={`translate(${sx} ${sy})`} fill="#ffd23f" stroke={INK} strokeWidth={3} />;
        })}
      </g>
    );
  const glyph = { suor: "", coracoes: "❤", notas: "♪", fumaca: "", brilho: "✦" }[kind];
  if (kind === "suor")
    return (
      <g fill="#7cc7ff" stroke={INK} strokeWidth={3}>
        {items.map((i) => {
          const k = ((t * 1.2 + i / 3) % 1 + 1) % 1;
          const dx = x + (i - 1) * 50;
          const dy = y - 40 + k * 60;
          return <path key={i} d={`M${dx} ${dy - 16} q 10 14 0 22 q -10 -8 0 -22 Z`} opacity={1 - k} />;
        })}
      </g>
    );
  if (kind === "fumaca")
    return (
      <g fill="rgba(120,120,120,0.45)">
        {items.map((i) => {
          const k = ((t * 0.8 + i / 3) % 1 + 1) % 1;
          return <circle key={i} cx={x + 30 + k * 40} cy={y - 40 - k * 140} r={14 + k * 30} opacity={1 - k} />;
        })}
      </g>
    );
  return (
    <g>
      {items.map((i) => {
        const k = ((t * 0.7 + i / 3) % 1 + 1) % 1;
        return (
          <text key={i} x={x + (i - 1) * 46 + sin(t * 3 + i) * 8} y={y - 50 - k * 110} textAnchor="middle" fontFamily={BANG} fontSize={34 + k * 14} fill={kind === "coracoes" ? "#e5484d" : kind === "notas" ? INK : "#5fb3ff"} opacity={1 - k}>
            {glyph}
          </text>
        );
      })}
    </g>
  );
};

/** Procura a peça de um id dentro das peças da cena. */
export function pieceOf<K extends StickPiece["kind"]>(pieces: StickPiece[] | undefined, id: string | undefined, kind: K): Extract<StickPiece, { kind: K }> | null {
  if (!id || !pieces) return null;
  const p = pieces.find((x) => x.id === id && x.kind === kind);
  return (p as Extract<StickPiece, { kind: K }>) ?? null;
}
