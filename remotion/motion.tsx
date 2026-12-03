// Movimento (Fase 24): deixa todos os estilos mais vivos sem mudar o desenho de cada um.
// - câmera: a cena inteira "respira" (aproxima devagar, passeia alguns px, gira um fio) e sai empurrada na troca;
// - partículas: poeira, bokeh, brilhos, pixels, papel picado ou estrelas, conforme o estilo;
// - elementos entrando/saindo: useAppear (common.tsx) e useExit fazem os textos entrarem com impulso e saírem no fim;
// - texto animado: KineticText faz as palavras entrarem uma a uma.
// Nível 0 (ou ausente nas props) = exatamente como antes; 1 leve, 2 médio (padrão dos moldes), 3 forte.
import React, { createContext, useContext } from "react";
import { AbsoluteFill, Easing, interpolate, random } from "remotion";
import { useCurrentFrame, useVideoConfig } from "./clock";

export const PARTICLE_KINDS = ["nenhuma", "poeira", "bokeh", "brilhos", "pixels", "papel", "estrelas"] as const;
export type ParticleKind = (typeof PARTICLE_KINDS)[number];

/** Nível de movimento e duração da cena atual (quadros na escala de 30 qps). */
type MotionInfo = { dyn: number; dur: number };
const MotionCtx = createContext<MotionInfo>({ dyn: 0, dur: 0 });
export const useMotion = () => useContext(MotionCtx);

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

/** Saída de um elemento no fim da cena (sobe e some). Sem movimento = nada. */
export function useExit(): React.CSSProperties {
  const { dyn, dur } = useMotion();
  const frame = useCurrentFrame();
  if (!dyn || !dur) return {};
  const k = interpolate(frame, [dur - 8, dur + 6], [0, 1], { ...clamp, easing: Easing.in(Easing.cubic) });
  if (k <= 0) return {};
  return { opacity: 1 - k, transform: `translateY(${(-24 * k * dyn).toFixed(2)}px) scale(${(1 + 0.03 * k * dyn).toFixed(4)})` };
}

/** Texto em que as palavras entram uma a uma (sobem, crescem e assentam) e saem juntas no fim da cena. */
export const KineticText: React.FC<{ text: string; delay?: number; stagger?: number; style?: React.CSSProperties }> = ({ text, delay = 0, stagger, style }) => {
  const { dyn, dur } = useMotion();
  const frame = useCurrentFrame();
  if (!dyn) return <>{text}</>;
  const words = text.split(/(\s+)/);
  const step = stagger ?? Math.max(1.5, 5 - dyn);
  const out = dur ? interpolate(frame, [dur - 8, dur + 4], [0, 1], clamp) : 0;
  let wi = 0;
  return (
    <span style={style}>
      {words.map((w, i) => {
        if (/^\s+$/.test(w)) return w;
        const d = delay + wi++ * step;
        const p = interpolate(frame - d, [0, 10], [0, 1], { ...clamp, easing: Easing.out(Easing.back(1.6)) });
        const o = interpolate(frame - d, [0, 6], [0, 1], clamp) * (1 - out);
        return (
          <span key={i} style={{ display: "inline-block", opacity: o, transform: `translateY(${((1 - p) * 30 * dyn - out * 20).toFixed(2)}px) scale(${(0.85 + 0.15 * p).toFixed(4)})` }}>
            {w}
          </span>
        );
      })}
    </span>
  );
};

// ───────────────────────── partículas ─────────────────────────

export const Particles: React.FC<{ kind: ParticleKind; color?: string; amount: number; seed?: string }> = ({ kind, color, amount, seed = "p" }) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  if (kind === "nenhuma" || amount <= 0) return null;
  const t = frame / 30;
  const n = (base: number) => Math.max(2, Math.round(base * amount));
  const r = (k: string) => random(`${seed}${k}`);
  const items: React.ReactNode[] = [];
  if (kind === "poeira") {
    for (let i = 0; i < n(30); i++) {
      const x = r(`x${i}`) * width + Math.sin(t * 0.5 + i) * 40;
      const y = ((((r(`y${i}`) * height - t * (8 + r(`v${i}`) * 14)) % height) + height) % height);
      items.push(<circle key={i} cx={x} cy={y} r={1.5 + r(`r${i}`) * 3} fill={color ?? "#fff6dc"} opacity={0.15 + 0.45 * Math.abs(Math.sin(t * 0.8 + i))} />);
    }
  } else if (kind === "bokeh") {
    for (let i = 0; i < n(9); i++) {
      const x = r(`x${i}`) * width + Math.sin(t * 0.25 + i * 2) * 80;
      const y = r(`y${i}`) * height + Math.cos(t * 0.2 + i) * 60;
      const rad = 40 + r(`r${i}`) * 110;
      items.push(<circle key={i} cx={x} cy={y} r={rad} fill={color ?? "#ffffff"} opacity={0.04 + 0.05 * Math.abs(Math.sin(t * 0.4 + i))} />);
    }
  } else if (kind === "brilhos" || kind === "estrelas") {
    for (let i = 0; i < n(kind === "brilhos" ? 14 : 10); i++) {
      const x = r(`x${i}`) * width;
      const y = r(`y${i}`) * height + Math.sin(t + i) * 10;
      const tw = Math.max(0, Math.sin(t * 2.4 + i * 1.9));
      const s = (kind === "brilhos" ? 10 : 18) * (0.6 + r(`s${i}`)) * (0.4 + tw);
      const pts = kind === "brilhos" ? `0,${-s} ${s * 0.22},${-s * 0.22} ${s},0 ${s * 0.22},${s * 0.22} 0,${s} ${-s * 0.22},${s * 0.22} ${-s},0 ${-s * 0.22},${-s * 0.22}` : Array.from({ length: 10 }, (_, k) => {
        const a = (k / 10) * Math.PI * 2 - Math.PI / 2;
        const rr = k % 2 ? s * 0.45 : s;
        return `${(Math.cos(a) * rr).toFixed(1)},${(Math.sin(a) * rr).toFixed(1)}`;
      }).join(" ");
      items.push(<polygon key={i} points={pts} transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${((t * 40 + i * 30) % 360).toFixed(1)})`} fill={color ?? "#fff3b0"} opacity={0.25 + 0.6 * tw} />);
    }
  } else if (kind === "pixels") {
    for (let i = 0; i < n(18); i++) {
      const x = Math.floor((r(`x${i}`) * width) / 12) * 12;
      const y = Math.floor(((((r(`y${i}`) * height - t * (30 + r(`v${i}`) * 50)) % height) + height) % height) / 12) * 12;
      items.push(<rect key={i} x={x} y={y} width={12} height={12} fill={color ?? "#7cfc9a"} opacity={0.2 + 0.5 * (Math.floor(t * 6 + i) % 2)} />);
    }
  } else if (kind === "papel") {
    const colors = ["#ff595e", "#ffca3a", "#8ac926", "#1982c4", "#f4f1de"];
    for (let i = 0; i < n(14); i++) {
      const x = r(`x${i}`) * width + Math.sin(t * 1.1 + i) * 60;
      const y = ((r(`y${i}`) * (height + 80) + t * (40 + r(`v${i}`) * 40)) % (height + 80)) - 40;
      items.push(<rect key={i} x={x} y={y} width={18} height={10} fill={color ?? colors[i % colors.length]} opacity={0.55} transform={`rotate(${((t * 120 + i * 47) % 360).toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)})`} />);
    }
  }
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <svg width={width} height={height} style={{ position: "absolute", inset: 0 }}>
        {items}
      </svg>
    </AbsoluteFill>
  );
};

// ───────────────────────── câmera da cena ─────────────────────────

/**
 * Envolve uma cena: dá o contexto de movimento (para useAppear/useExit/KineticText), a câmera que respira e as
 * partículas do estilo. `ownCamera` = o estilo já mexe a câmera (palitinho): só o contexto.
 */
export const SceneMotion: React.FC<{ dyn: number; dur: number; index: number; particles?: ParticleKind; color?: string; ownCamera?: boolean; children: React.ReactNode }> = ({
  dyn,
  dur,
  index,
  particles = "nenhuma",
  color,
  ownCamera,
  children,
}) => {
  const frame = useCurrentFrame();
  if (!dyn) return <MotionCtx.Provider value={{ dyn: 0, dur }}>{children}</MotionCtx.Provider>;
  const k = Math.min(3, dyn) / 3;
  let transform: string | undefined;
  if (!ownCamera) {
    const p = interpolate(frame, [0, Math.max(1, dur)], [0, 1], clamp);
    const dir = index % 2 ? -1 : 1;
    const scale = 1 + 0.025 * k + 0.03 * k * p + 0.04 * k * interpolate(frame, [dur - 4, dur + 10], [0, 1], { ...clamp, easing: Easing.in(Easing.quad) });
    const dx = Math.sin(frame / 70 + index) * 10 * k * dir;
    const dy = Math.cos(frame / 90 + index * 1.7) * 6 * k;
    const rot = Math.sin(frame / 110 + index) * 0.35 * k;
    transform = `translate(${dx.toFixed(2)}px, ${dy.toFixed(2)}px) scale(${scale.toFixed(4)}) rotate(${rot.toFixed(3)}deg)`;
  }
  return (
    <MotionCtx.Provider value={{ dyn, dur }}>
      <AbsoluteFill style={transform ? { transform } : undefined}>{children}</AbsoluteFill>
      {!ownCamera && particles !== "nenhuma" && <Particles kind={particles} color={color} amount={0.5 + k} seed={`s${index}`} />}
    </MotionCtx.Provider>
  );
};
