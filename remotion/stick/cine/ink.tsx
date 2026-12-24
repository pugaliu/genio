// Direção de cinema — o personagem de tinta: cabeça escura com olhos e boca claros que piscam, contorno de luz nas costas,
// corpo com roupa chapada. O mesmo desenho serve para o corpo inteiro (sobre o movimento capturado) e para o close.
import React from "react";
import { HeadAccessory, type Look } from "../characters";
import type { Body } from "../core";
import type { Face } from "../figure";
import { mix, wearHex, type CinePalette, type Wear } from "./look";

const R = 36; // raio da cabeça nas unidades do desenho

/** Pisca de tempos em tempos (um pouco irregular). */
const blinks = (t: number, seed: number) => {
  const p = (t + seed * 1.37 + 1.1) % 3.4;
  return p < 0.11 || (seed % 2 === 0 && p > 0.3 && p < 0.38);
};

/** Cabeça centrada em (0,0), olhando para a direita. Quem usa espelha e aumenta. */
export const InkHead: React.FC<{ face: Face; look: Look | null; t: number; pal: CinePalette; seed?: number; fill?: string; wear?: Wear }> = ({ face, look, t, pal, seed = 0, fill, wear }) => {
  // chapéu de palha só com roupa de roça; com terno, casaco ou uniforme é de feltro, no tom da roupa
  const felt = wear && !["xadrez", "avental", "camisa"].includes(wear.outfit) ? mix(wearHex(wear.color, pal), pal.ink, 0.45) : undefined;
  const shut = face === "dormindo" || (face !== "medo" && blinks(t, seed));
  const paper = face === "zumbi" ? "#d8f0b0" : pal.paper;
  const skin = fill ?? pal.ink;
  // olhar que passeia devagar
  const gx = Math.round(Math.sin(t * 0.7 + seed) * 1.4) * 1.1;
  const eye = (x: number) => {
    if (shut) return <path key={x} d={`M${x - 6} -3 h 12`} stroke={paper} strokeWidth={3.4} />;
    if (face === "medo")
      return (
        <g key={x}>
          <ellipse cx={x} cy={-5} rx={7.6} ry={10} fill={paper} />
          <circle cx={x + 1 + gx * 0.6} cy={-4} r={2.7} fill={skin} />
        </g>
      );
    return <ellipse key={x} cx={x + gx} cy={-4} rx={5.4} ry={face === "feliz" ? 6.6 : 7.8} fill={paper} />;
  };
  const brow = face === "bravo" ? "M-3 -17 L 11 -10 L 11 -24 L -3 -24 Z M 32 -17 L 18 -10 L 18 -24 L 32 -24 Z" : face === "triste" ? "M-3 -7 L 11 -15 L 11 -24 L -3 -24 Z M 34 -7 L 19 -15 L 19 -24 L 34 -24 Z" : null;
  return (
    <g strokeLinecap="round" strokeLinejoin="round" fill="none">
      <circle r={R} fill={skin} />
      <g transform={look === "bone" || look === "menina" || look === "homem" ? "translate(0 4)" : undefined}>
        {eye(5)}
        {eye(24)}
      </g>
      {brow && !shut && <path d={brow} fill={skin} />}
      <g stroke={paper} strokeWidth={3.5}>
        {face === "triste" ? <path d="M7 20 q 8 -8 16 0" /> : face === "feliz" ? <path d="M6 13 q 9 9 18 0" /> : face === "medo" ? <ellipse cx={15} cy={18} rx={4} ry={5} fill={paper} stroke="none" /> : face === "zumbi" ? <path d="M6 18 l 5 -4 l 5 4 l 5 -4" /> : face === "bravo" ? <path d="M8 18 l 14 -2" /> : <path d="M8 16 h 14" />}
      </g>
      {/* luz de trás; o cabelo e o chapéu passam por cima dela */}
      <path d="M-15 -31 A 34.5 34.5 0 0 0 -9 33.3" stroke={pal.rim} strokeWidth={4.4} />
      {look && <HeadAccessory hx={0} hy={0} dir={1} look={look} r={R} felt={felt} />}
    </g>
  );
};

/** Tronco vestido, na vertical: quadril em (0,0), pescoço em (0,-128), olhando para a direita. `flare` = quanto da barra comprida aparece. */
export const Torso: React.FC<{ wear: Wear; pal: CinePalette; flare?: number; dim?: number }> = ({ wear, pal, flare = 1, dim = 0 }) => {
  const c = mix(wearHex(wear.color, pal), pal.base, dim);
  const dark = mix(c, pal.base, 0.42);
  const pale = mix(pal.paper, pal.base, dim);
  const o = wear.outfit;
  const long = (o === "jaleco" ? 46 : o === "casaco" ? 60 : 0) * flare;
  const body = `M-24 ${8 + long} L -28 -98 Q -27 -122 -9 -125 L 10 -125 Q 27 -122 28 -98 L 25 ${8 + long} Z`;
  const main = o === "jaleco" ? pale : o === "avental" ? mix(pal.ink, pal.mid, 0.35) : c;
  return (
    <g strokeLinejoin="round" strokeLinecap="round">
      {o === "moletom" && <path d="M-24 -112 Q -30 -138 -4 -136 L 16 -128 Z" fill={dark} stroke={dark} strokeWidth={8} />}
      <path d={body} fill={main} stroke={main} strokeWidth={8} />
      {o === "vestido" && <path d={`M-26 -4 L ${-28 - 18 * flare} ${8 + 66 * flare} L ${28 + 18 * flare} ${8 + 66 * flare} L 26 -4 Z`} fill={c} stroke={c} strokeWidth={8} />}
      {/* sombra do lado de trás */}
      <path d={`M-24 ${8 + long} L -28 -98 Q -26 -116 -16 -122 L -11 ${8 + long} Z`} fill={mix(main, pal.base, 0.36)} opacity={0.75} />
      {o === "camisa" && <path d="M0 -127 L 12 -108 L 24 -120" fill="none" stroke={mix(c, pal.paper, 0.45)} strokeWidth={5} />}
      {o === "vestido" && <path d="M-26 -6 H 27" stroke={mix(c, pal.paper, 0.5)} strokeWidth={6} />}
      {o === "terno" && (
        <>
          <path d="M-2 -126 L 13 -70 L 25 -120 Z" fill={pale} />
          <path d="M11 -122 l 5 8 l -2 34 l -5 6 l -3 -8 Z" fill={pal.id === "noir" ? "#8a8794" : pal.accent} />
          <path d="M-4 -126 L 12 -66 L 12 6 M26 -120 L 14 -66" stroke={dark} strokeWidth={4} fill="none" />
        </>
      )}
      {o === "jaleco" && (
        <>
          <path d={`M10 -122 L 13 ${8 + long}`} stroke={mix(pale, pal.base, 0.4)} strokeWidth={3.5} />
          <path d="M16 -88 h 11 v 12 h -11 Z M-2 -126 L 11 -96 L 22 -122" stroke={mix(pale, pal.base, 0.4)} strokeWidth={3} fill={c} />
        </>
      )}
      {o === "uniforme" && (
        <>
          <path d="M-25 -4 H 26" stroke={dark} strokeWidth={9} />
          <rect x={6} y={-96} width={20} height={12} rx={2} fill={pale} />
          <path d="M9 -127 V -8" stroke={dark} strokeWidth={3} />
        </>
      )}
      {o === "avental" && (
        <>
          <path d={`M-8 -84 H 27 L 28 ${8 + 44 * flare} H -14 Z`} fill={c} stroke={c} strokeWidth={6} />
          <path d="M-6 -84 L -4 -124 M25 -84 L 18 -124" stroke={c} strokeWidth={5} />
          <path d="M0 -34 h 20 v 20 h -20 Z" fill={dark} />
        </>
      )}
      {o === "moletom" && (
        <>
          <path d="M-4 -34 L 26 -34 L 26 -8 L -10 -8 Z" fill={dark} />
          <path d="M6 -122 v 26 M15 -122 v 20" stroke={mix(c, pal.paper, 0.6)} strokeWidth={3} />
        </>
      )}
      {o === "casaco" && (
        <>
          <path d={`M-2 -126 L 13 -86 L 13 ${8 + long} M25 -120 L 14 -86`} stroke={dark} strokeWidth={5} fill="none" />
          {[-66, -38, -10].map((y) => <circle key={y} cx={20} cy={y} r={3.2} fill={mix(c, pal.paper, 0.5)} />)}
        </>
      )}
      {o === "xadrez" && (
        <>
          {[-104, -80, -56, -32].map((y) => <path key={y} d={`M-27 ${y} H 27`} stroke={dark} strokeWidth={5} opacity={0.75} />)}
          {[-14, 4, 20].map((x) => <path key={x} d={`M${x} -122 V 6`} stroke={dark} strokeWidth={4} opacity={0.6} />)}
          <path d="M-14 -124 L -10 6 M20 -122 L 18 6" stroke={mix(pal.ink, "#7a5230", 0.6)} strokeWidth={6} />
        </>
      )}
      {/* contorno de luz nas costas */}
      <path d={`M-27 ${6 + long} L -32 -98 Q -30 -120 -18 -126`} stroke={pal.rim} strokeWidth={3} fill="none" opacity={0.75 * (1 - dim)} />
    </g>
  );
};

const line = (pts: [number, number][]) => pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(" ");
const lerp = (a: [number, number], b: [number, number], k: number): [number, number] => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];

/** Corpo inteiro sobre as juntas do movimento capturado. `dim` = mais escuro (figurante ao fundo). */
export const InkFigure: React.FC<{ b: Body; dir: number; look2?: number; face: Face; look: Look | null; wear: Wear; t: number; pal: CinePalette; dim?: number; seed?: number; headFill?: string }> = ({ b, dir, look2, face, look, wear, t, pal, dim = 0, seed = 0, headFill }) => {
  const c = mix(wear.outfit === "jaleco" ? pal.paper : wear.outfit === "avental" ? mix(pal.ink, pal.mid, 0.35) : wearHex(wear.color, pal), pal.base, dim);
  const back = mix(c, pal.base, 0.4);
  const skirt = wear.outfit === "vestido";
  const pants = mix(skirt ? pal.ink : wear.outfit === "terno" ? wearHex(wear.color, pal) : mix(pal.mid, "#39405a", 0.6), pal.base, 0.15 + dim * 0.6);
  const skin = mix(headFill ?? pal.ink, pal.base, dim * 0.5);
  const shoe = mix("#4d3626", pal.base, dim);
  const ang = (Math.atan2(b.neck[0] - b.hip[0], -(b.neck[1] - b.hip[1])) * 180) / Math.PI;
  // sentado ou agachado: a barra comprida encolhe para não virar uma tábua
  const bend = Math.max(...[b.lk, b.rk].map((k) => Math.abs(Math.atan2(k[0] - b.hip[0], k[1] - b.hip[1]))));
  const flare = Math.max(0, Math.min(1, 1.35 - bend));
  const [hx, hy] = b.head;
  const hd = look2 ?? dir;
  const tilt = (Math.atan2(hx - b.neck[0], -(hy - b.neck[1])) * 180) / Math.PI;
  const leg = (k: [number, number], f: [number, number], toe: [number, number] | undefined, col: string) => (
    <g>
      <path d={line([b.hip, k, f])} stroke={col} strokeWidth={skirt ? 15 : 25} />
      <path d={line([f, toe ?? [f[0] + 18 * dir, f[1]]])} stroke={shoe} strokeWidth={15} />
    </g>
  );
  const arm = (e: [number, number], h: [number, number], col: string) => (
    <g>
      <path d={line([e, h])} stroke={skin} strokeWidth={13} />
      <path d={line([b.sh, e, lerp(e, h, 0.72)])} stroke={col} strokeWidth={19} />
      <circle cx={h[0]} cy={h[1]} r={10.5} fill={skin} />
    </g>
  );
  return (
    <g strokeLinecap="round" strokeLinejoin="round" fill="none">
      {arm(b.le, b.lh, back)}
      {leg(b.lk, b.lf, b.lt, mix(pants, pal.base, 0.35))}
      {leg(b.rk, b.rf, b.rt, pants)}
      <path d={line([b.neck, b.head])} stroke={skin} strokeWidth={17} />
      <g transform={`translate(${b.hip[0].toFixed(1)} ${b.hip[1].toFixed(1)}) rotate(${ang.toFixed(2)}) scale(${dir} 1)`}>
        <Torso wear={wear} pal={pal} flare={flare} dim={dim} />
      </g>
      <g transform={`translate(${hx.toFixed(1)} ${(hy - 5).toFixed(1)}) rotate(${(tilt * 0.55).toFixed(2)}) scale(${hd * 1.24} 1.24)`} opacity={1 - dim * 0.25}>
        <InkHead face={face} look={look} t={t} pal={pal} seed={seed} fill={skin} wear={wear} />
      </g>
      {arm(b.re, b.rh, c)}
    </g>
  );
};
