// Peças usadas por todos os estilos.
import React from "react";
import { AbsoluteFill, Easing, Img, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import type { Caption, RenderScene } from "./types";

export const SANS = '"Segoe UI", "Helvetica Neue", Arial, sans-serif';
export const SERIF = 'Georgia, "Times New Roman", serif';
export const MONO = '"Cascadia Mono", Consolas, "Courier New", monospace';

/** Zoom/pan lento numa imagem (Ken Burns). A direção muda conforme a cena. */
export const KenBurns: React.FC<{ src: string; variant: number; duration: number; style?: React.CSSProperties }> = ({
  src,
  variant,
  duration,
  style,
}) => {
  const frame = useCurrentFrame();
  const t = interpolate(frame, [0, Math.max(1, duration)], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const v = variant % 4;
  const scale = v === 1 ? 1.16 - 0.1 * t : 1.06 + 0.1 * t;
  const dx = v === 2 ? -3 + 6 * t : v === 3 ? 3 - 6 * t : 0;
  const dy = v === 0 ? -1.5 * t : v === 1 ? 1.5 * t : 0;
  return (
    <AbsoluteFill style={{ overflow: "hidden", ...style }}>
      <Img
        src={src}
        delayRenderTimeoutInMilliseconds={120_000}
        style={{
          width: "100%",
          height: "100%",
          objectFit: "cover",
          transform: `scale(${scale}) translate(${dx}%, ${dy}%)`,
        }}
      />
    </AbsoluteFill>
  );
};

/** Fundo desfocado (para cenas de texto) ou degradê se não houver imagem. */
export const BlurBackground: React.FC<{ scene: RenderScene; tint?: string; fallback?: string }> = ({ scene, tint, fallback }) => {
  const frame = useCurrentFrame();
  const scale = 1.1 + interpolate(frame, [0, scene.durationInFrames], [0, 0.06], { extrapolateRight: "clamp" });
  return (
    <AbsoluteFill style={{ background: fallback ?? "radial-gradient(circle at 30% 30%, #2b2f3a, #0b0c10 70%)" }}>
      {scene.blurUrl && (
        <Img
          src={scene.blurUrl}
          delayRenderTimeoutInMilliseconds={120_000}
          style={{ width: "100%", height: "100%", objectFit: "cover", transform: `scale(${scale})` }}
        />
      )}
      <AbsoluteFill style={{ background: tint ?? "rgba(0,0,0,0.45)" }} />
    </AbsoluteFill>
  );
};

/** Entrada suave: opacidade 0→1 nos primeiros frames da cena (a cena anterior continua por baixo). */
export const FadeIn: React.FC<{ frames: number; children: React.ReactNode; slide?: number }> = ({ frames, children, slide = 0 }) => {
  const frame = useCurrentFrame();
  if (frames <= 0) return <AbsoluteFill>{children}</AbsoluteFill>;
  const o = interpolate(frame, [0, frames], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const x = slide ? interpolate(frame, [0, frames], [slide, 0], { extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) }) : 0;
  return <AbsoluteFill style={{ opacity: o, transform: x ? `translateX(${x}px)` : undefined }}>{children}</AbsoluteFill>;
};

/** Animação de entrada (sobe + aparece) com atraso em frames. */
export function useAppear(delay = 0, dur = 18) {
  const frame = useCurrentFrame();
  const p = interpolate(frame - delay, [0, dur], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) });
  return { opacity: p, transform: `translateY(${(1 - p) * 40}px)` } as React.CSSProperties;
}

/** Legenda atual (busca binária). */
export function captionAt(captions: Caption[], t: number): Caption | null {
  let lo = 0;
  let hi = captions.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const c = captions[mid];
    if (t < c.start) hi = mid - 1;
    else if (t >= c.end) lo = mid + 1;
    else return c;
  }
  return null;
}

export const Captions: React.FC<{ captions: Caption[]; render: (text: string) => React.ReactNode }> = ({ captions, render }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const c = captionAt(captions, frame / fps);
  return c ? <>{render(c.text)}</> : null;
};

/** Tamanho de fonte que cabe: textos longos ficam menores. */
export function fitFont(text: string, max: number, min: number, idealChars: number) {
  const len = Math.max(1, text.length);
  return Math.round(Math.max(min, Math.min(max, max * Math.sqrt(idealChars / len))));
}

/** Se o valor for numérico ("97%", "1.200 km", "3,5 mil"), anima a contagem até ele. */
export function countUp(value: string, progress: number): string {
  const m = value.match(/^([^\d-]*)(-?[\d.,]+)(.*)$/);
  if (!m) return value;
  const raw = m[2];
  const usesComma = /,\d{1,2}$/.test(raw);
  const n = parseFloat(usesComma ? raw.replace(/\./g, "").replace(",", ".") : raw.replace(/,/g, "").replace(/\.(?=\d{3}\b)/g, ""));
  if (!Number.isFinite(n)) return value;
  const decimals = usesComma ? (raw.split(",")[1]?.length ?? 0) : raw.includes(".") && !/\.\d{3}\b/.test(raw) ? (raw.split(".")[1]?.length ?? 0) : 0;
  const cur = n * progress;
  let s = cur.toFixed(decimals);
  if (usesComma || /\.\d{3}\b/.test(raw)) {
    const [i, d] = s.split(".");
    s = i.replace(/\B(?=(\d{3})+(?!\d))/g, ".") + (d ? `,${d}` : "");
  } else if (raw.includes(",")) s = s.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${m[1]}${progress >= 1 ? raw : s}${m[3]}`;
}
