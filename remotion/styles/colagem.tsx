// Estilo "colagem" (scrapbook): papel kraft, fotos polaroide com fita adesiva, títulos em recortes de revista,
// post-its para listas, papel de caderno para citações e legenda em fita de rotuladora.
import React from "react";
import { AbsoluteFill, Img, interpolate, random } from "remotion";
import { useCurrentFrame } from "../clock";
import { loadFont as loadMarker } from "@remotion/google-fonts/PermanentMarker";
import { loadFont as loadType } from "@remotion/google-fonts/SpecialElite";
import { loadFont as loadCaveat } from "@remotion/google-fonts/Caveat";
import { Captions, countUp, fitFont, itemAt, SANS, SERIF, statSpan, useLayout } from "../common";
import type { RenderScene, VideoProps } from "../types";
import type { StyleDef } from "./index";

const { fontFamily: MARKER } = loadMarker("normal", { weights: ["400"], subsets: ["latin"] });
const { fontFamily: TYPE } = loadType("normal", { weights: ["400"], subsets: ["latin"] });
const { fontFamily: HANDW } = loadCaveat("normal", { weights: ["700"], subsets: ["latin", "latin-ext"] });

const INK = "#1f1a17";
const PAPER =
  "radial-gradient(circle at 20% 15%, rgba(255,255,255,0.35), transparent 40%), radial-gradient(circle at 80% 85%, rgba(120,80,30,0.25), transparent 45%), repeating-radial-gradient(circle at 37% 61%, rgba(0,0,0,0.025) 0 2px, transparent 2px 5px), linear-gradient(135deg, #e4d2ad, #d6bf91)";

/** Entrada "jogada na mesa": cai de cima girando e assenta. */
function useDrop(delay: number, seed: string) {
  const frame = useCurrentFrame();
  const p = interpolate(frame - delay, [0, 14], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const settle = 1 + (1 - p) * 0.25;
  const rot0 = (random(seed) - 0.5) * 9;
  return { opacity: p, transform: `rotate(${rot0 + (1 - p) * 12}deg) scale(${settle})` } as React.CSSProperties;
}

const Tape: React.FC<{ style: React.CSSProperties }> = ({ style }) => (
  <div style={{ position: "absolute", width: 170, height: 46, background: "rgba(245,230,160,0.72)", boxShadow: "0 2px 4px rgba(0,0,0,0.15)", ...style }} />
);

const Scraps: React.FC<{ seed: string }> = ({ seed }) => (
  <>
    {Array.from({ length: 5 }, (_, i) => {
      const x = random(`${seed}x${i}`) * 100;
      const y = random(`${seed}y${i}`) * 100;
      const c = ["#c94f3d", "#3d6fb6", "#e8c547", "#6aa36f", "#f4efe4"][i];
      return (
        <div
          key={i}
          style={{
            position: "absolute",
            left: `${x - 10}%`,
            top: `${y - 10}%`,
            width: 380,
            height: 240,
            background: c,
            opacity: 0.5,
            transform: `rotate(${(random(`${seed}r${i}`) - 0.5) * 50}deg)`,
            clipPath: "polygon(0 6%, 12% 0, 30% 5%, 55% 1%, 78% 6%, 100% 2%, 97% 40%, 100% 72%, 94% 100%, 60% 95%, 35% 100%, 8% 94%, 2% 60%)",
          }}
        />
      );
    })}
  </>
);

const Polaroid: React.FC<{ scene: RenderScene; label?: string }> = ({ scene, label }) => {
  const { vertical } = useLayout();
  const frame = useCurrentFrame();
  const drop = useDrop(0, scene.id + "p");
  const drift = Math.sin(frame / 60) * 0.6;
  const w = vertical ? 900 : 1120;
  const h = vertical ? 1020 : 720;
  const side = scene.index % 2 ? 1 : -1;
  return (
    <div
      style={{
        position: "absolute",
        left: vertical ? (1080 - w) / 2 : 960 - w / 2 + side * 140,
        top: vertical ? 380 : 90,
        width: w,
        padding: "26px 26px 96px",
        background: "#fbfaf6",
        boxShadow: "0 22px 40px rgba(60,40,20,0.45)",
        ...drop,
        rotate: `${drift}deg`,
      }}
    >
      <div style={{ width: "100%", height: h, overflow: "hidden", background: "#333" }}>
        {scene.imageUrl && (
          <Img
            src={scene.imageUrl}
            delayRenderTimeoutInMilliseconds={120_000}
            style={{ width: "100%", height: "100%", objectFit: "cover", filter: "sepia(0.18) contrast(1.05)", transform: `scale(${1.04 + frame / 3000})` }}
          />
        )}
      </div>
      {label && <div style={{ position: "absolute", left: 30, right: 30, bottom: 18, fontFamily: HANDW, fontSize: 58, color: INK, textAlign: "center", lineHeight: 1 }}>{label}</div>}
      <Tape style={{ left: -40, top: -14, transform: "rotate(-32deg)" }} />
      <Tape style={{ right: -40, top: -14, transform: "rotate(30deg)" }} />
    </div>
  );
};

const LABELS = [
  { bg: "#fffdf7", color: INK, font: SERIF, weight: 700 },
  { bg: "#151515", color: "#fff", font: SANS, weight: 900 },
  { bg: "#c93a2b", color: "#fff", font: "Impact, Haettenschweiler, sans-serif", weight: 400 },
  { bg: "#f2cc3d", color: INK, font: "", weight: 400 },
  { bg: "#2e5fa8", color: "#fff", font: "", weight: 400 },
];

const RansomWord: React.FC<{ word: string; i: number; seed: string; size: number }> = ({ word, i, seed, size }) => {
  const frame = useCurrentFrame();
  const L = LABELS[Math.floor(random(`${seed}${i}`) * LABELS.length)];
  const p = interpolate(frame - 6 - i * 5, [0, 6], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <span
      style={{
        display: "inline-block",
        margin: "10px 12px",
        padding: "6px 18px 2px",
        background: L.bg,
        color: L.color,
        fontFamily: L.font || TYPE,
        fontWeight: L.weight,
        fontSize: size * (0.85 + random(`${seed}s${i}`) * 0.3),
        transform: `rotate(${(random(`${seed}r${i}`) - 0.5) * 10}deg) scale(${1.5 - p * 0.5})`,
        opacity: p,
        boxShadow: "0 6px 12px rgba(0,0,0,0.25)",
      }}
    >
      {word}
    </span>
  );
};

const Ransom: React.FC<{ text: string; seed: string; max?: number }> = ({ text, seed, max = 110 }) => {
  const { vertical } = useLayout();
  const words = text.split(/\s+/).filter(Boolean);
  const size = fitFont(text, vertical ? max * 0.85 : max, 52, 26);
  return (
    <div style={{ textAlign: "center", lineHeight: 1.25, maxWidth: vertical ? 960 : 1500 }}>
      {words.map((w, i) => (
        <RansomWord key={i} word={w} i={i} seed={seed} size={size} />
      ))}
    </div>
  );
};

const Notebook: React.FC<{ scene: RenderScene }> = ({ scene }) => {
  const { vertical } = useLayout();
  const drop = useDrop(4, scene.id + "n");
  const text = scene.visual.quoteText || scene.visual.heading || "";
  return (
    <div
      style={{
        position: "relative",
        width: vertical ? 920 : 1300,
        padding: "70px 80px 60px 150px",
        background: "repeating-linear-gradient(#fdfcf5 0 58px, #9cc3e6 58px 60px)",
        boxShadow: "0 20px 40px rgba(60,40,20,0.4)",
        ...drop,
      }}
    >
      <div style={{ position: "absolute", left: 110, top: 0, bottom: 0, width: 3, background: "#e07070" }} />
      <div style={{ fontFamily: HANDW, fontSize: fitFont(text, 82, 48, 80), color: "#1e3a8a", lineHeight: "60px" }}>“{text}”</div>
      {scene.visual.quoteAuthor && <div style={{ fontFamily: MARKER, fontSize: 40, color: INK, marginTop: 30, textAlign: "right" }}>— {scene.visual.quoteAuthor}</div>}
      <Tape style={{ left: "42%", top: -22, transform: "rotate(-3deg)" }} />
    </div>
  );
};

const PostIt: React.FC<{ text: string; i: number; seed: string; delay: number }> = ({ text, i, seed, delay }) => {
  const drop = useDrop(delay, `${seed}${i}`);
  const color = ["#fff07a", "#ffb3c7", "#a9e3ff", "#b8f2a6", "#ffd59e"][i % 5];
  return (
    <div style={{ position: "relative", width: 380, minHeight: 300, padding: "46px 30px 30px", background: color, boxShadow: "0 16px 24px rgba(0,0,0,0.3)", ...drop }}>
      <div style={{ position: "absolute", left: "50%", top: 10, width: 30, height: 30, marginLeft: -15, borderRadius: 15, background: "radial-gradient(circle at 35% 35%, #ff8a8a, #b3261e)", boxShadow: "0 4px 4px rgba(0,0,0,0.35)" }} />
      <div style={{ fontFamily: HANDW, fontSize: fitFont(text, 60, 38, 24), color: INK, lineHeight: 1.05 }}>{text}</div>
    </div>
  );
};

const Scene: React.FC<{ scene: RenderScene; video: VideoProps }> = ({ scene }) => {
  const { vertical, pad } = useLayout();
  const frame = useCurrentFrame();
  const v = scene.visual;
  const t = v.type;
  const photo = (t === "stock_image" || t === "map" || t === "stick") && scene.imageUrl;
  const statP = interpolate(frame, statSpan(scene, 8, 50), [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const mapDrop = useDrop(18, scene.id + "m");
  const chapDrop = useDrop(2, scene.id + "c");
  return (
    <AbsoluteFill style={{ background: PAPER, overflow: "hidden" }}>
      <Scraps seed={scene.id} />
      {photo && <Polaroid scene={scene} label={t === "map" ? v.place || v.heading : v.heading} />}
      {t === "map" && (
        <div style={{ position: "absolute", left: vertical ? 120 : 1380, top: vertical ? 1420 : 820, fontFamily: MARKER, fontSize: 54, color: "#b3261e", ...mapDrop }}>
          📍 {v.place || v.heading}
        </div>
      )}
      {(t === "text_card" || ((t === "stock_image" || t === "stick") && !scene.imageUrl)) && (
        <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", padding: pad }}>
          <Ransom text={v.heading || scene.chapterTitle} seed={scene.id} />
        </AbsoluteFill>
      )}
      {t === "quote" && (
        <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", padding: vertical ? "0 40px 300px" : 0 }}>
          <Notebook scene={scene} />
        </AbsoluteFill>
      )}
      {t === "list" && (
        <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", padding: vertical ? "0 40px 260px" : "0 120px" }}>
          {v.heading && (
            <div style={{ marginBottom: 40 }}>
              <Ransom text={v.heading} seed={scene.id + "h"} max={80} />
            </div>
          )}
          <div style={{ display: "flex", flexWrap: "wrap", gap: 40, justifyContent: "center", maxWidth: vertical ? 900 : 1700 }}>
            {(v.items ?? []).slice(0, 5).map((it, i) => (
              <PostIt key={i} text={it} i={i} seed={scene.id} delay={itemAt(scene, i, 10, Math.max(8, Math.floor((scene.speechFrames * 0.6) / Math.max(1, (v.items ?? []).length))))} />
            ))}
          </div>
        </AbsoluteFill>
      )}
      {t === "stat" && (
        <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", padding: pad }}>
          <div style={{ display: "flex", gap: 8 }}>
            {countUp(v.statValue || "", statP)
              .split("")
              .map((ch, i) => (
                <span
                  key={i}
                  style={{
                    fontFamily: ["Impact, sans-serif", SERIF, MARKER, TYPE][i % 4],
                    fontSize: vertical ? 190 : 240,
                    background: ["#fffdf7", "#c93a2b", "#151515", "#f2cc3d"][i % 4],
                    color: i % 4 === 0 || i % 4 === 3 ? INK : "#fff",
                    padding: "0 18px",
                    transform: `rotate(${(random(scene.id + i) - 0.5) * 12}deg)`,
                    boxShadow: "0 10px 18px rgba(0,0,0,0.3)",
                  }}
                >
                  {ch}
                </span>
              ))}
          </div>
          {v.statLabel && (
            <div style={{ marginTop: 50, background: "#151515", color: "#fff", fontFamily: TYPE, fontSize: fitFont(v.statLabel, 52, 32, 40), padding: "12px 30px", transform: "rotate(-1.5deg)", maxWidth: vertical ? 900 : 1400, textAlign: "center" }}>
              {v.statLabel}
            </div>
          )}
        </AbsoluteFill>
      )}
      {scene.isChapterStart && (
        <div style={{ position: "absolute", ...(vertical || scene.index % 2 ? { left: vertical ? 50 : 70 } : { right: 70, textAlign: "right" as const }), top: vertical ? 120 : 50, maxWidth: vertical ? 900 : 560, ...chapDrop }}>
          <div style={{ background: "#151515", color: "#fff", fontFamily: TYPE, fontSize: 32, padding: "8px 22px", letterSpacing: 3 }}>CAPÍTULO {scene.chapterIndex + 1}</div>
          <div style={{ fontFamily: MARKER, fontSize: vertical ? 50 : 58, color: INK, marginTop: 10, maxWidth: vertical ? 900 : 900 }}>{scene.chapterTitle}</div>
        </div>
      )}
      {/* sombra de mesa nas bordas */}
      <AbsoluteFill style={{ background: "radial-gradient(ellipse at center, transparent 60%, rgba(60,35,10,0.35) 100%)", pointerEvents: "none" }} />
    </AbsoluteFill>
  );
};

const LabelTape: React.FC<{ text: string }> = ({ text }) => (
  <AbsoluteFill style={{ justifyContent: "flex-end", alignItems: "center", paddingBottom: 56 }}>
    <div style={{ fontFamily: TYPE, fontSize: 44, color: "#fafafa", background: "#141414", padding: "10px 34px", transform: "rotate(-0.8deg)", maxWidth: 1600, textAlign: "center", lineHeight: 1.25, boxShadow: "0 8px 14px rgba(0,0,0,0.35)" }}>
      {text}
    </div>
  </AbsoluteFill>
);

export const colagem: StyleDef = {
  particles: "papel",
  background: "#d9c398",
  nativeVertical: true,
  shortFont: MARKER,
  accent: "#ffd23f",
  Scene,
  Captions: ({ captions }) => <Captions captions={captions} render={(t) => <LabelTape text={t} />} />,
};
