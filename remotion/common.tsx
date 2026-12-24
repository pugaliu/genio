// Peças usadas por todos os estilos.
import React from "react";
import { AbsoluteFill, Img, interpolate } from "remotion";
import { useCurrentFrame, useVideoConfig } from "./clock";
import type { Caption, RenderScene } from "./types";
import { useMotion } from "./motion";
import { EASE } from "./ease";

export const SANS = '"Segoe UI", "Helvetica Neue", Arial, sans-serif';
export const SERIF = 'Georgia, "Times New Roman", serif';
export const MONO = '"Cascadia Mono", Consolas, "Courier New", monospace';

/** Zoom/pan lento numa imagem (Ken Burns). A direção muda conforme a cena. */
export const KenBurns: React.FC<{ src: string; variant: number; duration: number; style?: React.CSSProperties; intensity?: number }> = ({
  src,
  variant,
  duration,
  style,
  intensity = 1,
}) => {
  const frame = useCurrentFrame();
  const t = interpolate(frame, [0, Math.max(1, duration)], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const v = variant % 4;
  const k = intensity;
  const scale = v === 1 ? 1.06 + 0.1 * k - 0.1 * k * t : 1.06 + 0.1 * k * t;
  const dx = (v === 2 ? -3 + 6 * t : v === 3 ? 3 - 6 * t : 0) * k;
  const dy = (v === 0 ? -1.5 * t : v === 1 ? 1.5 * t : 0) * k;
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
/**
 * Entrada da cena: dissolve/desliza em `frames` quadros. `punch` (ritmo 4–5, Fase 23) = a câmera começa um pouco mais
 * perto e "assenta" em ~10 quadros, dando impacto ao corte.
 */
export const FadeIn: React.FC<{ frames: number; children: React.ReactNode; slide?: number; punch?: number }> = ({ frames, children, slide = 0, punch = 0 }) => {
  const frame = useCurrentFrame();
  const scale = punch > 0 ? 1 + punch * interpolate(frame, [0, 10], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: EASE.enter }) : 1;
  const zoom = scale !== 1 ? `scale(${scale.toFixed(4)})` : "";
  if (frames <= 0) return <AbsoluteFill style={zoom ? { transform: zoom } : undefined}>{children}</AbsoluteFill>;
  const o = interpolate(frame, [0, frames], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const x = slide ? interpolate(frame, [0, frames], [slide, 0], { extrapolateRight: "clamp", easing: EASE.enter }) : 0;
  const transform = [x ? `translateX(${x}px)` : "", zoom].filter(Boolean).join(" ");
  return <AbsoluteFill style={{ opacity: o, transform: transform || undefined }}>{children}</AbsoluteFill>;
};

/**
 * Animação de entrada (sobe + aparece) com atraso em frames. Com movimento (Fase 24) a entrada ganha impulso
 * (passa um pouco e volta) e o elemento sai no fim da cena (sobe e some).
 */
export function useAppear(delay = 0, dur = 18) {
  const frame = useCurrentFrame();
  const { dyn, dur: sceneDur } = useMotion();
  if (!dyn) {
    const p = interpolate(frame - delay, [0, dur], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: EASE.enter });
    return { opacity: p, transform: `translateY(${(1 - p) * 40}px)` } as React.CSSProperties;
  }
  const p = interpolate(frame - delay, [0, dur], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: EASE.pop });
  const o = interpolate(frame - delay, [0, dur * 0.6], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const out = sceneDur ? interpolate(frame, [sceneDur - 8, sceneDur + 6], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: EASE.exit }) : 0;
  const y = (1 - p) * (40 + 20 * dyn) - out * 24 * dyn;
  const sc = 0.94 + 0.06 * p + 0.03 * out * dyn;
  return { opacity: o * (1 - out), transform: `translateY(${y.toFixed(2)}px) scale(${sc.toFixed(4)})` } as React.CSSProperties;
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

/** Quadro em que o item i da lista entra: na palavra em que é dito; sem tempo de palavra, espalhado pela fala. */
export const itemAt = (scene: RenderScene, i: number, first: number, step: number) => {
  const at = scene.on?.items?.[i];
  return at === undefined ? first + i * step : Math.max(first * 0.5, at * 30 - 4);
};
/** Contagem do número em destaque: termina na hora em que ele é dito. */
export const statSpan = (scene: RenderScene, from: number, to: number): [number, number] => {
  const at = scene.on?.stat;
  if (at === undefined) return [from, to];
  const end = Math.max(14, at * 30 + 6);
  return [Math.max(2, end - (to - from)), end];
};

/** Tamanho de fonte que cabe: textos longos ficam menores. */
export function fitFont(text: string, max: number, min: number, idealChars: number) {
  const len = Math.max(1, text.length);
  return Math.round(Math.max(min, Math.min(max, max * Math.sqrt(idealChars / len))));
}

/** Número dos cartões novos: um ano aparece pronto (contar de 0 a 1909 não diz nada) e nada mostra "0" enquanto espera a palavra. */
export const statText = (value: string, progress: number) => (/^\s*(1\d{3}|20\d{2})\s*$/.test(value) ? value : progress <= 0 ? "\u00a0" : countUp(value, progress));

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

// ───────────────────────── vertical (Shorts) ─────────────────────────

/** Formato da composição: vertical (Short 1080x1920) ou horizontal (1920x1080). */
export function useLayout() {
  const { width, height } = useVideoConfig();
  const vertical = height > width;
  return { vertical, width, height, pad: vertical ? 64 : 160 };
}

/**
 * Encaixa uma cena desenhada para 16:9 dentro do vídeo vertical: o quadro 1920x1080 fica no meio (reduzido à largura)
 * e o resto da tela recebe a imagem da cena desfocada. Usado pelos estilos que não têm layout vertical próprio.
 */
export const VerticalFrame: React.FC<{ scene: RenderScene; background: string; children: React.ReactNode }> = ({ scene, background, children }) => {
  const { width, height } = useVideoConfig();
  const k = width / 1920;
  return (
    <AbsoluteFill style={{ background }}>
      {scene.blurUrl ? (
        <Img src={scene.blurUrl} delayRenderTimeoutInMilliseconds={120_000} style={{ width: "100%", height: "100%", objectFit: "cover", transform: "scale(1.15)", filter: "brightness(0.55)" }} />
      ) : null}
      <div
        style={{
          position: "absolute",
          left: 0,
          top: (height - 1080 * k) / 2 - 120,
          width: 1920,
          height: 1080,
          transform: `scale(${k})`,
          transformOrigin: "top left",
          overflow: "hidden",
          borderRadius: 24 / k,
          boxShadow: "0 30px 80px rgba(0,0,0,0.6)",
        }}
      >
        {children}
      </div>
    </AbsoluteFill>
  );
};

/** Legenda de Short: 2 linhas grandes no centro, palavras grossas com contorno, entrando com um "pop". */
export const ShortCaptions: React.FC<{ captions: Caption[]; font?: string; accent?: string; y?: number }> = ({ captions, font, accent = "#ffd400", y = 0.66 }) => {
  const frame = useCurrentFrame();
  const { fps, height } = useVideoConfig();
  const t = frame / fps;
  const c = captionAt(captions, t);
  if (!c) return null;
  const since = (t - c.start) * fps;
  const pop = interpolate(since, [0, 5, 9], [0.82, 1.06, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const words = c.text.split(/\s+/);
  // destaca a palavra "da vez" (estimativa pelo tempo dentro do bloco)
  const cur = Math.min(words.length - 1, Math.floor(((t - c.start) / Math.max(0.2, c.end - c.start)) * words.length));
  return (
    <AbsoluteFill style={{ justifyContent: "flex-start", alignItems: "center", paddingTop: Math.round(height * y) }}>
      <div
        style={{
          transform: `scale(${pop})`,
          maxWidth: 960,
          textAlign: "center",
          fontFamily: font ?? '"Baloo 2", "Segoe UI Black", Impact, sans-serif',
          fontWeight: 800,
          fontSize: fitFont(c.text, 92, 62, 22),
          lineHeight: 1.08,
          color: "white",
          textTransform: "uppercase",
          letterSpacing: 1,
          WebkitTextStroke: "12px black",
          paintOrder: "stroke fill",
          textShadow: "0 8px 0 rgba(0,0,0,0.35)",
        }}
      >
        {words.map((w, i) => (
          <span key={i} style={{ color: i === cur ? accent : "white" }}>
            {w}
            {i < words.length - 1 ? " " : ""}
          </span>
        ))}
      </div>
    </AbsoluteFill>
  );
};
