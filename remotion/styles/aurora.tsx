// Estilo "aurora glass": fundo escuro com manchas de luz de aurora boreal se mexendo devagar (verde-água, violeta,
// rosa) e tudo em cima vira VIDRO FOSCO: cartões translúcidos com borda clara, brilho que passa, fotos em molduras de
// vidro arredondadas, números dentro de um anel em degradê. Visual moderno e limpo (tecnologia, finanças, ciência).
import React from "react";
import { AbsoluteFill, Img, interpolate, random } from "remotion";
import { useCurrentFrame } from "../clock";
import { KineticText } from "../motion";
import { loadFont as loadOutfit } from "@remotion/google-fonts/Outfit";
import { Captions, countUp, fitFont, itemAt, statSpan, useLayout } from "../common";
import type { RenderScene, VideoProps } from "../types";
import type { StyleDef } from "./index";
import { EASE } from "../ease";

const { fontFamily: OUTFIT } = loadOutfit("normal", { weights: ["300", "600", "800"], subsets: ["latin", "latin-ext"] });

const PALETTES = [
  ["#2de2c4", "#7b5cff", "#ff5fa2"],
  ["#41b6ff", "#9c6bff", "#2de2c4"],
  ["#ff8a5c", "#ff5fa2", "#7b5cff"],
];
const TEXT = "#f4f7ff";

function useRise(delay: number, dur = 20) {
  const frame = useCurrentFrame();
  const p = interpolate(frame - delay, [0, dur], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: EASE.enter });
  return { p, style: { opacity: p, transform: `translateY(${(1 - p) * 50}px) scale(${0.96 + p * 0.04})`, filter: `blur(${(1 - p) * 10}px)` } as React.CSSProperties };
}

const Aurora: React.FC<{ scene: RenderScene }> = ({ scene }) => {
  const frame = useCurrentFrame();
  const pal = PALETTES[scene.chapterIndex % PALETTES.length];
  const t = (scene.startFrame + frame) / 30; // continua de uma cena para outra
  const blobs = pal.map((c, i) => {
    const x = 50 + Math.sin(t * (0.11 + i * 0.03) + i * 2) * 32;
    const y = 45 + Math.cos(t * (0.09 + i * 0.025) + i) * 26;
    return `radial-gradient(ellipse 55% 45% at ${x.toFixed(1)}% ${y.toFixed(1)}%, ${c}dd, transparent 72%)`;
  });
  return (
    <AbsoluteFill style={{ background: "#070a1a" }}>
      <AbsoluteFill style={{ background: blobs.join(", "), filter: "blur(40px) saturate(1.2)" }} />
      {/* estrelinhas */}
      {Array.from({ length: 30 }, (_, i) => (
        <div
          key={i}
          style={{
            position: "absolute",
            left: `${random(`st${i}`) * 100}%`,
            top: `${random(`sy${i}`) * 100}%`,
            width: 3,
            height: 3,
            borderRadius: 2,
            background: "white",
            opacity: 0.25 + 0.5 * Math.abs(Math.sin(t * 0.8 + i)),
          }}
        />
      ))}
      <AbsoluteFill style={{ background: "radial-gradient(ellipse at center, transparent 50%, rgba(3,5,15,0.6) 100%)" }} />
    </AbsoluteFill>
  );
};

/** Cartão de vidro fosco com brilho que passa. */
const Glass: React.FC<{ children: React.ReactNode; style?: React.CSSProperties; delay?: number; seed: string; radius?: number }> = ({ children, style, delay = 0, seed, radius = 36 }) => {
  const frame = useCurrentFrame();
  const { style: rise } = useRise(delay);
  const sweep = interpolate((frame - delay - 10 + random(seed) * 30) % 150, [0, 40], [-60, 160], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <div
      style={{
        position: "relative",
        borderRadius: radius,
        background: "linear-gradient(135deg, rgba(255,255,255,0.20), rgba(255,255,255,0.06))",
        border: "2px solid rgba(255,255,255,0.35)",
        boxShadow: "0 30px 80px rgba(0,0,0,0.35), inset 0 1px 0 rgba(255,255,255,0.5)",
        backdropFilter: "blur(26px) saturate(1.4)",
        WebkitBackdropFilter: "blur(26px) saturate(1.4)",
        overflow: "hidden",
        ...rise,
        ...style,
      }}
    >
      <div style={{ position: "absolute", top: 0, bottom: 0, left: `${sweep}%`, width: "30%", background: "linear-gradient(100deg, transparent, rgba(255,255,255,0.18), transparent)", transform: "skewX(-15deg)", pointerEvents: "none" }} />
      <div style={{ position: "relative" }}>{children}</div>
    </div>
  );
};

const GlassPhoto: React.FC<{ scene: RenderScene; label?: string }> = ({ scene, label }) => {
  const { vertical } = useLayout();
  const frame = useCurrentFrame();
  const w = vertical ? 940 : 1320;
  const h = vertical ? 1120 : 760;
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: vertical ? "flex-start" : "center", paddingTop: vertical ? 300 : 0 }}>
      <Glass seed={scene.id} style={{ width: w, padding: 18 }} radius={44}>
        <div style={{ width: w - 36, height: h, borderRadius: 30, overflow: "hidden" }}>
          {scene.imageUrl && (
            <Img
              src={scene.imageUrl}
              delayRenderTimeoutInMilliseconds={120_000}
              style={{ width: "100%", height: "100%", objectFit: "cover", transform: `scale(${1.05 + frame / 2600})`, filter: "saturate(1.1)" }}
            />
          )}
        </div>
        {label && (
          <div style={{ position: "absolute", left: 44, bottom: 44 }}>
            <Glass seed={scene.id + "l"} delay={10} style={{ padding: "14px 30px" }} radius={22}>
              <div style={{ fontFamily: OUTFIT, fontWeight: 600, fontSize: fitFont(label, 48, 32, 28), color: TEXT }}>{label}</div>
            </Glass>
          </div>
        )}
      </Glass>
    </AbsoluteFill>
  );
};

const Ring: React.FC<{ value: string; scene: RenderScene }> = ({ value, scene }) => {
  const frame = useCurrentFrame();
  const p = interpolate(frame, statSpan(scene, 8, 50), [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: EASE.enter });
  const pal = PALETTES[scene.chapterIndex % PALETTES.length];
  const num = parseFloat((value.match(/[\d.,]+/)?.[0] ?? "").replace(",", "."));
  const frac = value.includes("%") && Number.isFinite(num) ? Math.min(1, num / 100) : 0.78;
  const R = 230;
  const C = 2 * Math.PI * R;
  return (
    <div style={{ position: "relative", width: 560, height: 560 }}>
      <svg width={560} height={560} style={{ position: "absolute", inset: 0, transform: "rotate(-90deg)" }}>
        <defs>
          <linearGradient id={`g${scene.id}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={pal[0]} />
            <stop offset="100%" stopColor={pal[1]} />
          </linearGradient>
        </defs>
        <circle cx={280} cy={280} r={R} fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth={26} />
        <circle cx={280} cy={280} r={R} fill="none" stroke={`url(#g${scene.id})`} strokeWidth={26} strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - frac * p)} style={{ filter: `drop-shadow(0 0 18px ${pal[0]})` }} />
      </svg>
      <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: OUTFIT, fontWeight: 800, fontSize: fitFont(value, 150, 70, 5), color: TEXT, textShadow: `0 0 30px ${pal[0]}88` }}>
        {countUp(value, p)}
      </div>
    </div>
  );
};

const Heading: React.FC<{ text: string; max?: number; delay?: number }> = ({ text, max = 110, delay = 4 }) => {
  const { vertical } = useLayout();
  const { style } = useRise(delay, 24);
  return (
    <div style={{ fontFamily: OUTFIT, fontWeight: 800, fontSize: fitFont(text, vertical ? max * 0.8 : max, 52, 22), color: TEXT, lineHeight: 1.1, textAlign: "center", textShadow: "0 0 40px rgba(140,180,255,0.45)", ...style }}>
      <KineticText text={text} delay={delay} />
    </div>
  );
};

const Scene: React.FC<{ scene: RenderScene; video: VideoProps }> = ({ scene }) => {
  const { vertical, pad } = useLayout();
  const v = scene.visual;
  const t = v.type;
  const photo = (t === "stock_image" || t === "map" || t === "stick") && scene.imageUrl;
  const items = (v.items ?? []).slice(0, 6);
  const step = Math.max(7, Math.floor((scene.speechFrames * 0.6) / Math.max(1, items.length)));
  const pal = PALETTES[scene.chapterIndex % PALETTES.length];
  return (
    <AbsoluteFill>
      <Aurora scene={scene} />
      {photo && <GlassPhoto scene={scene} label={t === "map" ? `◉ ${v.place || v.heading || ""}` : v.heading} />}
      {(t === "text_card" || ((t === "stock_image" || t === "stick" || t === "map") && !scene.imageUrl)) && (
        <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", padding: pad }}>
          <Glass seed={scene.id} style={{ padding: vertical ? "60px 50px" : "70px 100px", maxWidth: vertical ? 960 : 1500 }}>
            <Heading text={v.heading || v.place || scene.chapterTitle} delay={8} />
          </Glass>
        </AbsoluteFill>
      )}
      {t === "list" && (
        <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", padding: vertical ? "0 50px 240px" : "0 160px", gap: 36 }}>
          {v.heading && <Heading text={v.heading} max={84} />}
          <div style={{ display: "flex", flexDirection: "column", gap: 20, width: vertical ? 960 : 1200 }}>
            {items.map((it, i) => (
              <Glass key={i} seed={`${scene.id}${i}`} delay={itemAt(scene, i, 10, step)} style={{ padding: "22px 34px" }} radius={26}>
                <div style={{ display: "flex", alignItems: "center", gap: 26 }}>
                  <div style={{ width: 54, height: 54, borderRadius: 27, background: `linear-gradient(135deg, ${pal[0]}, ${pal[1]})`, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: OUTFIT, fontWeight: 800, fontSize: 30, color: "#0a0d20", flexShrink: 0 }}>{i + 1}</div>
                  <div style={{ fontFamily: OUTFIT, fontWeight: 600, fontSize: fitFont(it, 52, 34, 30), color: TEXT }}>{it}</div>
                </div>
              </Glass>
            ))}
          </div>
        </AbsoluteFill>
      )}
      {t === "stat" && (
        <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", padding: pad, gap: 30 }}>
          <Glass seed={scene.id} style={{ padding: 40 }} radius={320}>
            <Ring value={v.statValue || ""} scene={scene} />
          </Glass>
          {v.statLabel && (
            <Glass seed={scene.id + "s"} delay={14} style={{ padding: "18px 40px", maxWidth: vertical ? 960 : 1300 }} radius={24}>
              <div style={{ fontFamily: OUTFIT, fontWeight: 300, fontSize: fitFont(v.statLabel, 50, 32, 36), color: TEXT, textAlign: "center" }}>{v.statLabel}</div>
            </Glass>
          )}
        </AbsoluteFill>
      )}
      {t === "quote" && (
        <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", padding: vertical ? "0 50px 300px" : 0 }}>
          <Glass seed={scene.id} style={{ padding: vertical ? "60px 50px" : "70px 100px", maxWidth: vertical ? 960 : 1400 }}>
            <div style={{ fontFamily: OUTFIT, fontWeight: 800, fontSize: 140, lineHeight: 0.6, color: pal[0], opacity: 0.8 }}>“</div>
            <div style={{ fontFamily: OUTFIT, fontWeight: 300, fontSize: fitFont(v.quoteText || "", 70, 40, 70), color: TEXT, lineHeight: 1.3 }}>{v.quoteText || v.heading}</div>
            {v.quoteAuthor && <div style={{ fontFamily: OUTFIT, fontWeight: 600, fontSize: 40, color: pal[0], marginTop: 30 }}>— {v.quoteAuthor}</div>}
          </Glass>
        </AbsoluteFill>
      )}
      {scene.isChapterStart && (
        <div style={{ position: "absolute", left: vertical ? 50 : 70, top: vertical ? 110 : 50 }}>
          <Glass seed={scene.id + "c"} style={{ padding: "12px 28px" }} radius={20}>
            <div style={{ fontFamily: OUTFIT, fontWeight: 600, fontSize: vertical ? 34 : 36, color: TEXT, maxWidth: vertical ? 900 : 900 }}>
              <span style={{ color: pal[0] }}>{String(scene.chapterIndex + 1).padStart(2, "0")}</span> · {scene.chapterTitle}
            </div>
          </Glass>
        </div>
      )}
    </AbsoluteFill>
  );
};

const GlassCaption: React.FC<{ text: string }> = ({ text }) => (
  <AbsoluteFill style={{ justifyContent: "flex-end", alignItems: "center", paddingBottom: 52 }}>
    <div style={{ fontFamily: OUTFIT, fontWeight: 600, fontSize: 44, color: TEXT, background: "rgba(20,24,50,0.55)", border: "1.5px solid rgba(255,255,255,0.3)", borderRadius: 22, padding: "10px 34px", maxWidth: 1600, textAlign: "center", lineHeight: 1.25, backdropFilter: "blur(18px)" }}>{text}</div>
  </AbsoluteFill>
);

export const aurora: StyleDef = {
  particles: "bokeh",
  particleColor: "#9ff5e6",
  background: "#070a1a",
  nativeVertical: true,
  shortFont: OUTFIT,
  accent: "#2de2c4",
  Scene,
  Captions: ({ captions }) => <Captions captions={captions} render={(t) => <GlassCaption text={t} />} />,
};
