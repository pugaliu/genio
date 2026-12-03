// Estilo "aprendido" (Fase 12): desenha qualquer receita de estilo (LearnedStyleSpec, remotion/learned.ts) criada pelo
// Claude a partir de prints de um vídeo de referência. A receita vem nas props (`video.custom`); sem receita, usa a padrão.
// As fontes são as já carregadas pelos outros estilos (Caveat, Permanent Marker, Bangers, Special Elite, Press Start, Baloo).
import React from "react";
import { AbsoluteFill, Easing, Img, interpolate, random, spring } from "remotion";
import { useCurrentFrame, useVideoConfig } from "../clock";
import { Captions, countUp, fitFont, useLayout } from "../common";
import { DEFAULT_LEARNED_SPEC, learnedFontCss, type LearnedStyleSpec } from "../learned";
import type { RenderScene, VideoProps } from "../types";
import type { StyleDef } from "./index";

const SpecCtx = React.createContext<LearnedStyleSpec>(DEFAULT_LEARNED_SPEC);
const useSpec = () => React.useContext(SpecCtx);

/** Frame "segurado" quando a receita pede animação quadro a quadro (stepFps < 30). */
function useFrameOf(spec: LearnedStyleSpec) {
  const frame = useCurrentFrame();
  const step = Math.max(1, Math.round(30 / Math.max(4, Math.min(30, spec.stepFps || 30))));
  return Math.floor(frame / step) * step;
}

function useEnter(delay: number, seed: string) {
  const spec = useSpec();
  const f = useFrameOf(spec);
  const { fps } = useVideoConfig();
  const a = spec.text.animation;
  if (a === "pop" || a === "bounce") {
    const s = spring({ frame: f - delay, fps, config: a === "bounce" ? { damping: 7, stiffness: 140 } : { damping: 12, stiffness: 170 } });
    return { opacity: Math.min(1, s * 2), transform: `scale(${0.4 + s * 0.6})` } as React.CSSProperties;
  }
  const p = interpolate(f - delay, [0, 16], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) });
  if (a === "slide") return { opacity: p, transform: `translateX(${(1 - p) * (random(seed) > 0.5 ? 120 : -120)}px)` } as React.CSSProperties;
  if (a === "wipe") return { clipPath: `inset(0 ${(1 - p) * 100}% 0 0)` } as React.CSSProperties;
  return { opacity: p, transform: `translateY(${(1 - p) * 30}px)` } as React.CSSProperties;
}

const hexA = (hex: string, a: number) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};

const Background: React.FC<{ scene: RenderScene }> = ({ scene }) => {
  const spec = useSpec();
  const f = useFrameOf(spec);
  const { background: bg, surface, accent, accent2 } = spec.palette;
  const t = (scene.startFrame + f) / 30;
  let layer: React.ReactNode = null;
  if (spec.background === "gradient") layer = <AbsoluteFill style={{ background: `linear-gradient(${135 + Math.sin(t / 6) * 20}deg, ${bg}, ${surface})` }} />;
  if (spec.background === "paper")
    layer = <AbsoluteFill style={{ backgroundImage: "repeating-radial-gradient(circle at 30% 40%, rgba(80,60,30,0.06) 0 1px, transparent 1px 4px)", boxShadow: "inset 0 0 200px rgba(90,60,20,0.25)" }} />;
  if (spec.background === "grid")
    layer = <AbsoluteFill style={{ backgroundImage: `linear-gradient(${hexA(spec.palette.text, 0.08)} 2px, transparent 2px), linear-gradient(90deg, ${hexA(spec.palette.text, 0.08)} 2px, transparent 2px)`, backgroundSize: "60px 60px", backgroundPosition: `${f * 0.3}px 0` }} />;
  if (spec.background === "dots")
    layer = <AbsoluteFill style={{ backgroundImage: `radial-gradient(${hexA(accent, 0.35)} 6px, transparent 7px)`, backgroundSize: "40px 40px" }} />;
  if (spec.background === "aurora")
    layer = (
      <AbsoluteFill
        style={{
          background: [accent, accent2, surface]
            .map((c, i) => `radial-gradient(ellipse 45% 38% at ${50 + Math.sin(t * (0.1 + i * 0.03) + i * 2) * 30}% ${45 + Math.cos(t * 0.09 + i) * 24}%, ${hexA(c, 0.6)}, transparent 70%)`)
            .join(", "),
          filter: "blur(40px)",
        }}
      />
    );
  if (spec.background === "photo-blur" && scene.blurUrl)
    layer = (
      <AbsoluteFill>
        <Img src={scene.blurUrl} delayRenderTimeoutInMilliseconds={120_000} style={{ width: "100%", height: "100%", objectFit: "cover", transform: "scale(1.15)" }} />
        <AbsoluteFill style={{ background: hexA(bg, 0.55) }} />
      </AbsoluteFill>
    );
  return (
    <AbsoluteFill style={{ background: bg, overflow: "hidden" }}>
      {layer}
      <Decorations seed={scene.id} />
    </AbsoluteFill>
  );
};

const Decorations: React.FC<{ seed: string }> = ({ seed }) => {
  const spec = useSpec();
  const f = useFrameOf(spec);
  const { accent, accent2, text } = spec.palette;
  const d = spec.decoration;
  if (d === "none") return null;
  if (d === "corners")
    return (
      <AbsoluteFill style={{ pointerEvents: "none" }}>
        {[0, 1, 2, 3].map((i) => (
          <div key={i} style={{ position: "absolute", width: 120, height: 120, ...(i < 2 ? { top: 36 } : { bottom: 36 }), ...(i % 2 ? { right: 36 } : { left: 36 }), borderColor: accent, borderStyle: "solid", borderWidth: `${i < 2 ? 8 : 0}px ${i % 2 ? 8 : 0}px ${i < 2 ? 0 : 8}px ${i % 2 ? 0 : 8}px` }} />
        ))}
      </AbsoluteFill>
    );
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      {Array.from({ length: 7 }, (_, i) => {
        const x = random(`${seed}x${i}`) * 100;
        const y = random(`${seed}y${i}`) * 100;
        const c = i % 2 ? accent : accent2;
        const rot = (random(`${seed}r${i}`) - 0.5) * 60 + Math.sin((f + i * 15) / 25) * 8;
        const s = 50 + random(`${seed}s${i}`) * 60;
        let shape: React.ReactNode;
        if (d === "stars") shape = <path d="M50 2 L61 39 L98 50 L61 61 L50 98 L39 61 L2 50 L39 39 Z" fill={c} opacity={0.8} />;
        else if (d === "lines") shape = <path d="M5 50 L95 50 M5 70 L70 70" stroke={c} strokeWidth={8} strokeLinecap="round" opacity={0.7} />;
        else if (d === "doodles") shape = <path d="M10 60 C 25 20, 40 90, 55 50 S 85 30, 92 60" stroke={i % 3 ? c : text} strokeWidth={6} fill="none" strokeLinecap="round" opacity={0.7} />;
        else shape = i % 3 === 0 ? <circle cx={50} cy={50} r={40} fill={c} opacity={0.6} /> : i % 3 === 1 ? <rect x={15} y={15} width={70} height={70} fill="none" stroke={c} strokeWidth={8} opacity={0.7} /> : <polygon points="50,8 95,90 5,90" fill={c} opacity={0.55} />;
        return (
          <svg key={i} viewBox="0 0 100 100" width={s} height={s} style={{ position: "absolute", left: `${x}%`, top: `${y}%`, transform: `rotate(${rot}deg)` }}>
            {shape}
          </svg>
        );
      })}
    </AbsoluteFill>
  );
};

function photoFilter(spec: LearnedStyleSpec): string {
  switch (spec.photo.filter) {
    case "bw":
      return "grayscale(1) contrast(1.2)";
    case "sepia":
      return "sepia(0.75) contrast(1.05)";
    case "vivid":
      return "saturate(1.45) contrast(1.1)";
    case "faded":
      return "saturate(0.6) contrast(0.85) brightness(1.08)";
    case "duotone":
      return "grayscale(1) contrast(1.3)";
    default:
      return "none";
  }
}

const Photo: React.FC<{ scene: RenderScene; label?: string }> = ({ scene, label }) => {
  const spec = useSpec();
  const f = useFrameOf(spec);
  const { vertical } = useLayout();
  const ph = spec.photo;
  const enter = useEnter(0, scene.id + "p");
  const dur = Math.max(1, scene.durationInFrames);
  const t = f / dur;
  const motion =
    ph.motion === "kenburns"
      ? `scale(${1.05 + 0.1 * t}) translate(${(scene.index % 2 ? -1 : 1) * 2 * t}%, 0)`
      : ph.motion === "float"
        ? `scale(1.06) translateY(${Math.sin(f / 30) * 1.2}%)`
        : ph.motion === "shake"
          ? `scale(1.08) translate(${(random(`${scene.id}a${Math.floor(f / 2)}`) - 0.5) * 1.2}%, ${(random(`${scene.id}b${Math.floor(f / 2)}`) - 0.5) * 1.2}%)`
          : "scale(1.04)";
  const img = scene.imageUrl ? (
    <div style={{ position: "relative", width: "100%", height: "100%", overflow: "hidden" }}>
      <Img
        src={scene.imageUrl}
        delayRenderTimeoutInMilliseconds={120_000}
        style={{
          width: "100%",
          height: "100%",
          objectFit: "cover",
          filter: photoFilter(spec),
          transform: motion,
          imageRendering: ph.filter === "pixel" ? "pixelated" : undefined,
        }}
      />
      {ph.filter === "duotone" && <AbsoluteFill style={{ background: `linear-gradient(135deg, ${spec.palette.accent}, ${spec.palette.accent2})`, mixBlendMode: "color" }} />}
      {ph.filter === "pixel" && <AbsoluteFill style={{ backgroundImage: "linear-gradient(rgba(0,0,0,0.15) 1px, transparent 1px), linear-gradient(90deg, rgba(0,0,0,0.15) 1px, transparent 1px)", backgroundSize: "12px 12px" }} />}
    </div>
  ) : null;
  const caption = label ? <TextBox text={label} size={fitFont(label, 54, 34, 28)} delay={10} seed={scene.id + "l"} /> : null;

  if (ph.frame === "full")
    return (
      <AbsoluteFill>
        {img}
        <AbsoluteFill style={{ background: `linear-gradient(transparent 55%, ${hexA(spec.palette.background, 0.7)})` }} />
        {caption && <div style={{ position: "absolute", left: 70, right: 70, bottom: vertical ? 520 : 170, display: "flex", justifyContent: spec.text.align === "left" ? "flex-start" : "center" }}>{caption}</div>}
      </AbsoluteFill>
    );
  if (ph.frame === "split" && !vertical)
    return (
      <AbsoluteFill style={{ flexDirection: "row" }}>
        <div style={{ width: "58%", height: "100%", ...enter }}>{img}</div>
        <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", padding: 60 }}>{caption}</div>
      </AbsoluteFill>
    );
  const W = vertical ? 900 : 1200;
  const H = ph.frame === "circle" ? W * (vertical ? 1 : 0.52) : vertical ? 1050 : 620;
  const tilt = (random(scene.id + "t") - 0.5) * 2 * ph.tilt;
  const frameStyle: React.CSSProperties =
    ph.frame === "polaroid"
      ? { padding: "24px 24px 90px", background: "#fbfaf6" }
      : ph.frame === "tv"
        ? { padding: 34, background: "#2a2622", borderRadius: 60 }
        : { padding: ph.border, background: spec.palette.surface };
  const inner: React.CSSProperties = {
    width: ph.frame === "circle" ? H : W,
    height: H,
    overflow: "hidden",
    borderRadius: ph.frame === "circle" ? "50%" : ph.frame === "tv" ? 70 : ph.radius,
    clipPath: ph.frame === "torn" ? "polygon(0 3%, 8% 0, 22% 2%, 40% 0, 61% 3%, 80% 0, 100% 2%, 98% 30%, 100% 62%, 97% 100%, 75% 97%, 52% 100%, 30% 97%, 10% 100%, 0 96%, 2% 60%)" : undefined,
  };
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: vertical ? "flex-start" : "center", paddingTop: vertical ? 300 : 0, paddingBottom: vertical ? 0 : 150, gap: 30 }}>
      <div style={{ ...enter, rotate: `${tilt}deg` }}>
        <div style={{ ...frameStyle, borderRadius: ph.frame === "circle" ? "50%" : ph.frame === "polaroid" ? 4 : (frameStyle.borderRadius ?? ph.radius + ph.border), boxShadow: ph.shadow ? "0 26px 60px rgba(0,0,0,0.4)" : undefined }}>
          <div style={inner}>{img}</div>
        </div>
      </div>
      {caption}
    </AbsoluteFill>
  );
};

/** Texto com a caixa da receita (sólida, contorno, vidro, fita, marca-texto, balão ou só texto). */
const TextBox: React.FC<{ text: string; size: number; delay: number; seed: string; heading?: boolean; color?: string }> = ({ text, size, delay, seed, heading = true, color }) => {
  const spec = useSpec();
  const f = useFrameOf(spec);
  const enter = useEnter(delay, seed);
  const { text: fg, surface, accent, background } = spec.palette;
  const shown = spec.text.animation === "type" ? Math.ceil(interpolate(f - delay, [0, Math.max(8, text.length * 1.2)], [0, text.length], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })) : text.length;
  const box = spec.text.box;
  const style: React.CSSProperties = {
    fontFamily: learnedFontCss(heading ? spec.headingFont : spec.bodyFont),
    fontSize: size,
    fontWeight: heading ? 800 : 500,
    lineHeight: 1.15,
    color: color ?? fg,
    textAlign: spec.text.align,
    textTransform: heading && spec.uppercase ? "uppercase" : undefined,
    padding: box === "none" ? 0 : "18px 36px",
    whiteSpace: "pre-wrap",
  };
  if (box === "solid") Object.assign(style, { background: surface, borderRadius: 14, boxShadow: "0 14px 30px rgba(0,0,0,0.3)" });
  if (box === "outline") Object.assign(style, { border: `5px solid ${accent}`, borderRadius: 10 });
  if (box === "glass") Object.assign(style, { background: "rgba(255,255,255,0.14)", border: "2px solid rgba(255,255,255,0.35)", borderRadius: 26, backdropFilter: "blur(20px)" });
  if (box === "tape") Object.assign(style, { background: accent, color: color ?? background, transform: "rotate(-1.5deg)", boxShadow: "0 8px 14px rgba(0,0,0,0.25)" });
  if (box === "highlight") Object.assign(style, { background: `linear-gradient(transparent 45%, ${hexA(accent, 0.75)} 45%, ${hexA(accent, 0.75)} 90%, transparent 90%)`, padding: "0 10px" });
  if (box === "bubble") Object.assign(style, { background: "#fff", color: color ?? "#111", borderRadius: 50, border: "6px solid #111" });
  if (box === "none") Object.assign(style, { textShadow: "0 6px 24px rgba(0,0,0,0.45)" });
  return (
    <div style={{ ...enter, maxWidth: 1500 }}>
      <div style={style}>
        {text.slice(0, shown)}
        <span style={{ opacity: 0 }}>{text.slice(shown)}</span>
      </div>
    </div>
  );
};

const Overlays: React.FC<{ seed: string }> = ({ seed }) => {
  const spec = useSpec();
  const frame = useCurrentFrame();
  const o = spec.overlays;
  const f = Math.floor(frame / 2);
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      {o.grain && <AbsoluteFill style={{ backgroundImage: "repeating-radial-gradient(circle at 50% 50%, rgba(0,0,0,0.08) 0 1px, transparent 1px 3px)", backgroundPosition: `${(f * 37) % 50}px ${(f * 23) % 50}px`, mixBlendMode: "multiply" }} />}
      {o.scanlines && <AbsoluteFill style={{ backgroundImage: "repeating-linear-gradient(rgba(0,0,0,0.18) 0 2px, transparent 2px 5px)" }} />}
      {o.flicker && <AbsoluteFill style={{ background: `rgba(255,250,235,${0.03 + random(`${seed}f${f}`) * 0.07})` }} />}
      {o.lightLeak && <AbsoluteFill style={{ background: `radial-gradient(ellipse 40% 60% at ${10 + Math.sin(frame / 40) * 8}% 20%, rgba(255,140,60,0.35), transparent 70%)`, mixBlendMode: "screen" }} />}
      {o.vignette > 0 && <AbsoluteFill style={{ background: `radial-gradient(ellipse at center, transparent 50%, rgba(0,0,0,${Math.min(0.9, o.vignette)}) 100%)` }} />}
    </AbsoluteFill>
  );
};

const Body: React.FC<{ scene: RenderScene }> = ({ scene }) => {
  const spec = useSpec();
  const f = useFrameOf(spec);
  const { vertical, pad } = useLayout();
  const v = scene.visual;
  const t = v.type;
  const photo = (t === "stock_image" || t === "map" || t === "stick") && scene.imageUrl;
  const items = (v.items ?? []).slice(0, 6);
  const step = Math.max(7, Math.floor((scene.speechFrames * 0.6) / Math.max(1, items.length)));
  const statP = interpolate(f, [8, 46], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const align = spec.text.align === "left" ? "flex-start" : "center";
  return (
    <>
      {photo && <Photo scene={scene} label={t === "map" ? v.place || v.heading : v.heading} />}
      {(t === "text_card" || ((t === "stock_image" || t === "stick" || t === "map") && !scene.imageUrl)) && (
        <AbsoluteFill style={{ alignItems: align, justifyContent: "center", padding: pad }}>
          <TextBox text={v.heading || v.place || scene.chapterTitle} size={fitFont(v.heading || scene.chapterTitle, vertical ? 96 : 120, 50, 22)} delay={4} seed={scene.id} />
        </AbsoluteFill>
      )}
      {t === "list" && (
        <AbsoluteFill style={{ alignItems: align, justifyContent: "center", padding: vertical ? "0 60px 240px" : "0 180px", gap: 22 }}>
          {v.heading && <TextBox text={v.heading} size={fitFont(v.heading, 80, 44, 22)} delay={0} seed={scene.id + "h"} />}
          {items.map((it, i) => (
            <TextBox key={i} text={`${i + 1}. ${it}`} size={fitFont(it, 54, 34, 28)} delay={10 + i * step} seed={`${scene.id}${i}`} heading={false} />
          ))}
        </AbsoluteFill>
      )}
      {t === "stat" && (
        <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", padding: pad, gap: 30 }}>
          <div style={{ fontFamily: learnedFontCss(spec.headingFont), fontWeight: 900, fontSize: vertical ? 200 : 250, color: spec.palette.accent, lineHeight: 1, textShadow: "0 10px 40px rgba(0,0,0,0.4)" }}>{countUp(v.statValue || "", statP)}</div>
          {v.statLabel && <TextBox text={v.statLabel} size={fitFont(v.statLabel, 54, 34, 36)} delay={14} seed={scene.id + "s"} heading={false} />}
        </AbsoluteFill>
      )}
      {t === "quote" && (
        <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", padding: vertical ? "0 60px 300px" : "0 200px", gap: 26 }}>
          <TextBox text={`“${v.quoteText || v.heading || ""}”`} size={fitFont(v.quoteText || "", 70, 40, 70)} delay={2} seed={scene.id + "q"} heading={false} />
          {v.quoteAuthor && <div style={{ fontFamily: learnedFontCss(spec.headingFont), fontSize: 42, color: spec.palette.accent }}>— {v.quoteAuthor}</div>}
        </AbsoluteFill>
      )}
      {scene.isChapterStart && (
        <div style={{ position: "absolute", left: vertical ? 50 : 70, top: vertical ? 110 : 50, maxWidth: 900 }}>
          <TextBox text={`${scene.chapterIndex + 1} · ${scene.chapterTitle}`} size={vertical ? 40 : 42} delay={0} seed={scene.id + "c"} />
        </div>
      )}
    </>
  );
};

const Scene: React.FC<{ scene: RenderScene; video: VideoProps }> = ({ scene, video }) => (
  <SpecCtx.Provider value={video.custom ?? DEFAULT_LEARNED_SPEC}>
    <AbsoluteFill>
      <Background scene={scene} />
      <Body scene={scene} />
      <Overlays seed={scene.id} />
    </AbsoluteFill>
  </SpecCtx.Provider>
);

/** Legenda própria do estilo (fonte, cor e caixa da receita). */
const CaptionLine: React.FC<{ text: string; spec: LearnedStyleSpec }> = ({ text, spec }) => {
  const box = spec.captions.box;
  return (
    <AbsoluteFill style={{ justifyContent: spec.captions.position === "meio" ? "center" : "flex-end", alignItems: "center", paddingBottom: box === "bar" ? 0 : 54 }}>
      <div
        style={{
          fontFamily: learnedFontCss(spec.bodyFont),
          fontWeight: 600,
          fontSize: 46,
          color: spec.palette.text,
          background: box === "none" ? "transparent" : hexA(spec.palette.background, 0.82),
          padding: box === "bar" ? "16px 60px 30px" : "10px 34px",
          borderRadius: box === "box" ? 14 : 0,
          width: box === "bar" ? "100%" : undefined,
          maxWidth: box === "bar" ? undefined : 1600,
          textAlign: "center",
          lineHeight: 1.25,
          textShadow: box === "none" ? "0 3px 6px rgba(0,0,0,0.9), 0 0 3px rgba(0,0,0,0.9)" : undefined,
        }}
      >
        {text}
      </div>
    </AbsoluteFill>
  );
};

export const aprendido: StyleDef = {
  particles: "poeira",
  background: "#101418",
  nativeVertical: true,
  shortFont: learnedFontCss("sans-black"),
  accent: "#ffcc33",
  Scene,
  Captions: ({ captions, video }) => <Captions captions={captions} render={(t) => <CaptionLine text={t} spec={video?.custom ?? DEFAULT_LEARNED_SPEC} />} />,
};
