// Estilo "sticker": tudo vira adesivo recortado. Fundo colorido com padrão de bolinhas, fotos com borda branca grossa
// (corte de adesivo), sombra e cantinho descolando, entrando com "tapa" (cresce, passa do ponto e assenta).
// Títulos em letra gorda com contorno branco, listas em adesivos-pílula, número dentro de uma estrela/explosão.
import React from "react";
import { AbsoluteFill, Img, interpolate, random } from "remotion";
import { springOf } from "../ease";
import { useCurrentFrame, useVideoConfig } from "../clock";
import { loadFont as loadLuckiest } from "@remotion/google-fonts/LuckiestGuy";
import { loadFont as loadFredoka } from "@remotion/google-fonts/Fredoka";
import { Captions, countUp, fitFont, itemAt, statSpan, useLayout } from "../common";
import type { RenderScene, VideoProps } from "../types";
import type { StyleDef } from "./index";

const { fontFamily: FAT } = loadLuckiest("normal", { weights: ["400"], subsets: ["latin", "latin-ext"] });
const { fontFamily: ROUND } = loadFredoka("normal", { weights: ["600", "700"], subsets: ["latin", "latin-ext"] });

const INK = "#1d1b2f";
const BGS = ["#ffd84d", "#7ce0c3", "#ff9ec7", "#8fb8ff", "#ffb163", "#b9a2ff"];
const STICKERS = ["#ff4d6d", "#2ec4b6", "#ffbe0b", "#3a86ff", "#8338ec", "#fb5607"];

/** "Tapa" do adesivo: cresce passando do ponto e assenta (spring). */
function useSlap(delay: number, seed: string) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = springOf(frame - delay, fps, "sticker");
  const rot = (random(seed) - 0.5) * 10;
  return { opacity: Math.min(1, s * 3), transform: `rotate(${rot + (1 - s) * -14}deg) scale(${0.3 + s * 0.7})` } as React.CSSProperties;
}

const Pattern: React.FC<{ scene: RenderScene }> = ({ scene }) => {
  const frame = useCurrentFrame();
  const bg = BGS[scene.chapterIndex % BGS.length];
  return (
    <AbsoluteFill style={{ background: bg, overflow: "hidden" }}>
      <AbsoluteFill
        style={{
          backgroundImage: "radial-gradient(rgba(255,255,255,0.55) 9px, transparent 10px)",
          backgroundSize: "64px 64px",
          backgroundPosition: `${frame * 0.4}px ${frame * 0.25}px`,
        }}
      />
      {/* adesivinhos de enfeite espalhados */}
      {Array.from({ length: 6 }, (_, i) => (
        <Deco key={i} i={i} seed={scene.id} />
      ))}
    </AbsoluteFill>
  );
};

const Deco: React.FC<{ i: number; seed: string }> = ({ i, seed }) => {
  const frame = useCurrentFrame();
  const slap = useSlap(4 + i * 3, `${seed}d${i}`);
  const x = 4 + random(`${seed}x${i}`) * 88;
  const y = 4 + random(`${seed}y${i}`) * 85;
  const kind = Math.floor(random(`${seed}k${i}`) * 3);
  const c = STICKERS[(i + Math.floor(random(seed) * 6)) % STICKERS.length];
  const size = 70 + random(`${seed}s${i}`) * 50;
  const wob = Math.sin((frame + i * 20) / 18) * 4;
  return (
    <div style={{ position: "absolute", left: `${x}%`, top: `${y}%`, width: size, height: size, ...slap, rotate: `${wob}deg`, opacity: 0.9 }}>
      <svg viewBox="0 0 100 100" width={size} height={size} style={{ filter: "drop-shadow(0 6px 4px rgba(0,0,0,0.25))", overflow: "visible" }}>
        {kind === 0 && <polygon points={star(50, 50, 46, 20, 5)} fill={c} stroke="white" strokeWidth={9} strokeLinejoin="round" />}
        {kind === 1 && <path d="M50 88 C10 60 5 30 28 18 C40 12 50 22 50 30 C50 22 60 12 72 18 C95 30 90 60 50 88 Z" fill={c} stroke="white" strokeWidth={9} strokeLinejoin="round" />}
        {kind === 2 && <circle cx={50} cy={50} r={40} fill={c} stroke="white" strokeWidth={9} />}
      </svg>
    </div>
  );
};

function star(cx: number, cy: number, R: number, r: number, n: number) {
  const pts: string[] = [];
  for (let i = 0; i < n * 2; i++) {
    const a = (Math.PI / n) * i - Math.PI / 2;
    const rad = i % 2 ? r : R;
    pts.push(`${(cx + Math.cos(a) * rad).toFixed(1)},${(cy + Math.sin(a) * rad).toFixed(1)}`);
  }
  return pts.join(" ");
}

/** Foto recortada como adesivo, com cantinho descolando. */
const PhotoSticker: React.FC<{ scene: RenderScene; label?: string }> = ({ scene, label }) => {
  const { vertical } = useLayout();
  const frame = useCurrentFrame();
  const slap = useSlap(0, scene.id + "p");
  const w = vertical ? 900 : 1180;
  const h = vertical ? 1100 : 720;
  const float = Math.sin(frame / 40) * 6;
  return (
    <div
      style={{
        position: "absolute",
        left: (vertical ? 1080 : 1920) / 2 - w / 2,
        top: vertical ? 330 : (1080 - h) / 2 - 20 + float,
        width: w,
        height: h,
        borderRadius: 48,
        border: "22px solid white",
        boxShadow: "0 26px 0 rgba(0,0,0,0.12), 0 30px 50px rgba(0,0,0,0.3)",
        overflow: "hidden",
        background: "#eee",
        ...slap,
      }}
    >
      {scene.imageUrl && (
        <Img
          src={scene.imageUrl}
          delayRenderTimeoutInMilliseconds={120_000}
          style={{ width: "100%", height: "100%", objectFit: "cover", filter: "saturate(1.25) contrast(1.05)", transform: `scale(${1.03 + frame / 2500})` }}
        />
      )}
      {/* cantinho descolando */}
      <div
        style={{
          position: "absolute",
          right: -2,
          bottom: -2,
          width: 120,
          height: 120,
          background: "linear-gradient(135deg, transparent 50%, #f1f1f1 50%, #d8d8d8 100%)",
          boxShadow: "-6px -6px 10px rgba(0,0,0,0.18)",
          borderTopLeftRadius: 30,
        }}
      />
      {label && (
        <div style={{ position: "absolute", left: 30, top: 26 }}>
          <Pill text={label} color={STICKERS[scene.index % STICKERS.length]} delay={8} seed={scene.id + "l"} size={46} />
        </div>
      )}
    </div>
  );
};

const Pill: React.FC<{ text: string; color: string; delay: number; seed: string; size?: number }> = ({ text, color, delay, seed, size = 54 }) => {
  const slap = useSlap(delay, seed);
  return (
    <div
      style={{
        display: "inline-block",
        padding: "12px 34px 8px",
        borderRadius: 999,
        background: color,
        color: "white",
        border: "8px solid white",
        fontFamily: ROUND,
        fontWeight: 700,
        fontSize: size,
        lineHeight: 1.1,
        boxShadow: "0 10px 0 rgba(0,0,0,0.15), 0 14px 22px rgba(0,0,0,0.25)",
        ...slap,
      }}
    >
      {text}
    </div>
  );
};

/** Letras gordas com contorno branco grosso (adesivo de palavra). */
const BigWord: React.FC<{ text: string; seed: string; max?: number; color?: string }> = ({ text, seed, max = 150, color = INK }) => {
  const { vertical } = useLayout();
  const slap = useSlap(2, seed);
  const size = fitFont(text, vertical ? max * 0.75 : max, 60, 18);
  return (
    <div
      style={{
        fontFamily: FAT,
        fontSize: size,
        lineHeight: 1.05,
        color,
        textAlign: "center",
        textTransform: "uppercase",
        WebkitTextStroke: `${Math.round(size / 7)}px white`,
        paintOrder: "stroke fill",
        filter: "drop-shadow(0 10px 0 rgba(0,0,0,0.18))",
        maxWidth: vertical ? 960 : 1600,
        ...slap,
      }}
    >
      {text}
    </div>
  );
};

const Burst: React.FC<{ scene: RenderScene; value: string; seed: string }> = ({ scene, value, seed }) => {
  const frame = useCurrentFrame();
  const slap = useSlap(4, seed);
  const p = interpolate(frame, statSpan(scene, 8, 46), [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const spin = frame * 0.3;
  const size = 540;
  return (
    <div style={{ position: "relative", width: size, height: size, ...slap }}>
      <svg viewBox="0 0 100 100" width={size} height={size} style={{ position: "absolute", inset: 0, rotate: `${spin}deg`, filter: "drop-shadow(0 14px 0 rgba(0,0,0,0.15))" }}>
        <polygon points={star(50, 50, 48, 38, 14)} fill="#ff4d6d" stroke="white" strokeWidth={4} strokeLinejoin="round" />
      </svg>
      <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: FAT, fontSize: fitFont(value, 190, 90, 4), color: "white", WebkitTextStroke: "10px #1d1b2f", paintOrder: "stroke fill" }}>
        {countUp(value, p)}
      </div>
    </div>
  );
};

const Bubble: React.FC<{ scene: RenderScene }> = ({ scene }) => {
  const { vertical } = useLayout();
  const slap = useSlap(3, scene.id + "q");
  const text = scene.visual.quoteText || scene.visual.heading || "";
  return (
    <div style={{ position: "relative", maxWidth: vertical ? 920 : 1400, ...slap }}>
      <div style={{ background: "white", borderRadius: 60, padding: "60px 80px", border: `10px solid ${INK}`, boxShadow: "0 18px 0 rgba(0,0,0,0.15)" }}>
        <div style={{ fontFamily: ROUND, fontWeight: 700, fontSize: fitFont(text, 78, 44, 70), color: INK, lineHeight: 1.2, textAlign: "center" }}>“{text}”</div>
      </div>
      <svg width={120} height={90} viewBox="0 0 120 90" style={{ position: "absolute", left: 140, bottom: -78 }}>
        <path d="M0 0 L120 0 L20 88 Z" fill="white" stroke={INK} strokeWidth={10} strokeLinejoin="round" />
        <rect x={6} y={-12} width={108} height={16} fill="white" />
      </svg>
      {scene.visual.quoteAuthor && (
        <div style={{ position: "absolute", right: 30, bottom: -110 }}>
          <Pill text={`— ${scene.visual.quoteAuthor}`} color="#3a86ff" delay={14} seed={scene.id + "a"} size={42} />
        </div>
      )}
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
  return (
    <AbsoluteFill>
      <Pattern scene={scene} />
      {photo && <PhotoSticker scene={scene} label={t === "map" ? `📍 ${v.place || v.heading || ""}` : v.heading} />}
      {(t === "text_card" || ((t === "stock_image" || t === "stick" || t === "map") && !scene.imageUrl)) && (
        <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", padding: pad }}>
          <BigWord text={v.heading || v.place || scene.chapterTitle} seed={scene.id} />
        </AbsoluteFill>
      )}
      {t === "list" && (
        <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", padding: vertical ? "0 50px 240px" : "0 120px", gap: 34 }}>
          {v.heading && <BigWord text={v.heading} seed={scene.id + "h"} max={96} />}
          <div style={{ display: "flex", flexWrap: "wrap", gap: 26, justifyContent: "center", maxWidth: vertical ? 960 : 1600 }}>
            {items.map((it, i) => (
              <Pill key={i} text={it} color={STICKERS[i % STICKERS.length]} delay={itemAt(scene, i, 10, step)} seed={`${scene.id}i${i}`} size={fitFont(it, 58, 38, 22)} />
            ))}
          </div>
        </AbsoluteFill>
      )}
      {t === "stat" && (
        <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", padding: pad, gap: 20 }}>
          <Burst scene={scene} value={v.statValue || ""} seed={scene.id + "b"} />
          {v.statLabel && <Pill text={v.statLabel} color={INK} delay={16} seed={scene.id + "sl"} size={fitFont(v.statLabel, 54, 34, 36)} />}
        </AbsoluteFill>
      )}
      {t === "quote" && (
        <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", padding: vertical ? "0 50px 300px" : 0 }}>
          <Bubble scene={scene} />
        </AbsoluteFill>
      )}
      {scene.isChapterStart && (
        <div style={{ position: "absolute", left: vertical ? 50 : 70, top: vertical ? 110 : 50, maxWidth: vertical ? 960 : 900 }}>
          <Pill text={`#${scene.chapterIndex + 1} ${scene.chapterTitle}`} color={INK} delay={0} seed={scene.id + "c"} size={vertical ? 44 : 48} />
        </div>
      )}
    </AbsoluteFill>
  );
};

const Label: React.FC<{ text: string }> = ({ text }) => (
  <AbsoluteFill style={{ justifyContent: "flex-end", alignItems: "center", paddingBottom: 52 }}>
    <div style={{ fontFamily: ROUND, fontWeight: 700, fontSize: 46, color: INK, background: "white", padding: "10px 36px", borderRadius: 999, border: `6px solid ${INK}`, maxWidth: 1600, textAlign: "center", lineHeight: 1.2, boxShadow: "0 8px 0 rgba(0,0,0,0.18)" }}>
      {text}
    </div>
  </AbsoluteFill>
);

export const sticker: StyleDef = {
  particles: "estrelas",
  particleColor: "#ffffff",
  background: "#ffd84d",
  nativeVertical: true,
  shortFont: FAT,
  accent: "#ff4d6d",
  Scene,
  Captions: ({ captions }) => <Captions captions={captions} render={(t) => <Label text={t} />} />,
};
