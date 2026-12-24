// Peças da identidade do documentário: letra carregada, linha-assinatura e o texto grosso com a palavra que acende.
import React from "react";
import { loadFont as loadAnton } from "@remotion/google-fonts/Anton";
import { loadFont as loadArchivo } from "@remotion/google-fonts/ArchivoBlack";
import { loadFont as loadBarlow } from "@remotion/google-fonts/BarlowCondensed";
import { loadFont as loadOswald } from "@remotion/google-fonts/Oswald";
import { loadFont as loadPlayfair } from "@remotion/google-fonts/PlayfairDisplay";
import { loadFont as loadRajdhani } from "@remotion/google-fonts/Rajdhani";
import { useCurrentFrame } from "../clock";
import { ramp } from "../ease";
import type { DocFontId, DocTheme } from "./look";

const LOAD: Record<DocFontId, () => unknown> = {
  placa: () => loadBarlow("normal", { weights: ["600", "800"], subsets: ["latin", "latin-ext"] }),
  cartaz: () => loadAnton("normal", { weights: ["400"], subsets: ["latin", "latin-ext"] }),
  arquivo: () => loadOswald("normal", { weights: ["500", "700"], subsets: ["latin", "latin-ext"] }),
  tecnica: () => loadRajdhani("normal", { weights: ["600", "700"], subsets: ["latin", "latin-ext"] }),
  pesada: () => loadArchivo("normal", { weights: ["400"], subsets: ["latin", "latin-ext"] }),
  jornal: () => loadPlayfair("normal", { weights: ["600", "800"], subsets: ["latin", "latin-ext"] }),
};
const loaded = new Set<DocFontId>();
/** Só a letra deste canal é carregada (e uma vez). */
export function loadDocFont(id: DocFontId) {
  if (typeof document === "undefined" || loaded.has(id)) return;
  loaded.add(id);
  LOAD[id]();
}

/** A linha-assinatura: o mesmo traço atravessa todas as cenas do canal, andando devagar. */
export const SignLine: React.FC<{ th: DocTheme; width: number; grow?: number; opacity?: number; seed?: number }> = ({ th, width, grow = 1, opacity = 1, seed = 0 }) => {
  const frame = useCurrentFrame() + seed * 40;
  const h = 34;
  const id = React.useId();
  const w = width + 200;
  const line = { fill: "none", stroke: th.accent, strokeWidth: 5, strokeLinecap: "round" as const };
  const move = (period: number, speed = 0.5) => -((frame * speed) % period);
  const shapes: Record<DocTheme["line"], React.ReactNode> = {
    rota: <path d={`M0 17H${w}`} {...line} strokeWidth={6} strokeDasharray="0.1 20" transform={`translate(${move(20.1)} 0)`} />,
    regua: (
      <g transform={`translate(${move(100)} 0)`}>
        <path d={`M0 26H${w}`} {...line} strokeWidth={3} />
        {Array.from({ length: Math.ceil(w / 20) }, (_, i) => <path key={i} d={`M${i * 20} 26V${i % 5 ? 18 : 6}`} {...line} strokeWidth={3} />)}
      </g>
    ),
    relevo: (
      <g transform={`translate(${move(180)} 0)`}>
        {[0, 9].map((dy) => (
          <path key={dy} d={"M0 " + (12 + dy) + Array.from({ length: Math.ceil(w / 180) + 1 }, () => "q22 -16 45 0t45 0q18 12 45 0t45 0").join("")} {...line} strokeWidth={dy ? 2 : 4} opacity={dy ? 0.5 : 1} />
        ))}
      </g>
    ),
    fita: (
      <g transform={`translate(${move(36)} 0)`}>
        {Array.from({ length: Math.ceil(w / 36) + 1 }, (_, i) => <path key={i} d={`M${i * 36} 24l12 -14h16l-12 14z`} fill={th.accent} />)}
      </g>
    ),
    pulso: <path transform={`translate(${move(240, 1)} 0)`} d={"M0 17" + Array.from({ length: Math.ceil(w / 240) + 1 }, () => "h150l12 -12l14 24l12 -18l10 6h42").join("")} {...line} strokeWidth={4} strokeLinejoin="round" />,
    morse: <path d={`M0 17H${w}`} {...line} strokeWidth={7} strokeDasharray="34 16 0.1 16 0.1 16 34 24" transform={`translate(${move(140.2)} 0)`} />,
  };
  return (
    <svg width={width} height={h} viewBox={`0 0 ${width} ${h}`} style={{ display: "block", opacity, overflow: "hidden" }}>
      <clipPath id={id}><rect x={0} y={0} width={Math.max(0, width * grow)} height={h} /></clipPath>
      <g clipPath={`url(#${id})`}>{shapes[th.line]}</g>
    </svg>
  );
};

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[^\p{L}\p{N}]/gu, "");

/**
 * Texto grosso em maiúsculas. A palavra `hit` ganha a cor do canal e dá um tranco no instante em que a voz a diz (`at`, em
 * quadros); antes disso ela já está na tela em branco, para o olho ler a frase inteira.
 */
export const Punch: React.FC<{ th: DocTheme; text: string; size: number; hit?: string; at?: number; now?: boolean; delay?: number; align?: "left" | "center"; dur: number }> = ({ th, text, size, hit, at, now, delay = 0, align = "left", dur }) => {
  const frame = useCurrentFrame();
  const words = text.split(/\s+/).filter(Boolean);
  const target = hit ? words.findIndex((w) => norm(w) === norm(hit)) : -1;
  const when = at ?? delay + 12;
  const out = ramp(frame, dur - 6, dur + 4);
  return (
    <div style={{ fontFamily: th.font, fontWeight: th.weight, fontSize: size * th.k, lineHeight: 1.17, textTransform: "uppercase", color: "white", textAlign: align, textShadow: `0 6px 34px ${th.deep}, 0 2px 6px rgba(0,0,0,.5)`, opacity: 1 - out }}>
      {words.map((w, i) => {
        const p = now ? 1 : ramp(frame, delay + 3 + i * 2, delay + 11 + i * 2, 0, 1, "pop");
        const lit = i === target ? ramp(frame, when - 1, when + 2) : 0;
        const kick = i === target && frame >= when ? Math.exp(-(frame - when) / 5) : 0;
        const shake = kick > 0.05 ? Math.sin((frame - when) * 2.4) * 7 * kick : 0;
        return (
          <React.Fragment key={i}>
            <span style={{ display: "inline-block", opacity: Math.min(1, p * 1.6), transform: `translate(${shake.toFixed(2)}px, ${((1 - p) * 34).toFixed(2)}px) scale(${(1 + kick * 0.24).toFixed(4)})`, transformOrigin: "50% 80%", position: "relative" }}>
              {w}
              {lit > 0 && <span style={{ position: "absolute", inset: 0, color: th.accent, opacity: lit }}>{w}</span>}
            </span>{" "}
          </React.Fragment>
        );
      })}
    </div>
  );
};
