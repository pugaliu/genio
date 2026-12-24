// Estilo "keynote": slides limpos e animados — títulos, listas numeradas, números grandes, imagem em cartão.
import React from "react";
import { AbsoluteFill, interpolate } from "remotion";
import { useCurrentFrame } from "../clock";
import { KineticText } from "../motion";
import { paceProfile, scenePace } from "../pace";
import { Captions, countUp, fitFont, itemAt, KenBurns, SANS, statSpan, useAppear } from "../common";
import type { RenderScene, VideoProps } from "../types";
import type { StyleDef } from "./index";

const BG = "#f4f5f7";
const INK = "#16181d";
const MUTED = "#6b7080";
const ACCENTS = ["#2f6bff", "#ff5a36", "#12b886", "#9c36b5", "#f59f00"];
const accentOf = (s: RenderScene) => ACCENTS[s.chapterIndex % ACCENTS.length];

const Header: React.FC<{ scene: RenderScene }> = ({ scene }) => {
  const a = useAppear(0, 14);
  return (
    <div style={{ ...a, position: "absolute", left: 120, top: 70, display: "flex", alignItems: "center", gap: 18, fontFamily: SANS }}>
      <div style={{ background: accentOf(scene), color: "white", fontWeight: 700, fontSize: 24, borderRadius: 8, padding: "6px 14px" }}>
        {String(scene.chapterIndex + 1).padStart(2, "0")}
      </div>
      <div style={{ color: MUTED, fontSize: 28, fontWeight: 600, letterSpacing: 1 }}>{scene.chapterTitle}</div>
    </div>
  );
};

const firstSentence = (s: string) => {
  const m = s.match(/^(.{20,110}?[.!?…])(\s|$)/);
  return m ? m[1] : s.length > 110 ? s.slice(0, 107).replace(/\s+\S*$/, "") + "…" : s;
};

const ImageSlide: React.FC<{ scene: RenderScene; basePace?: number }> = ({ scene, basePace = 3 }) => {
  const title = scene.visual.heading || scene.visual.place || firstSentence(scene.narration);
  const a = useAppear(6);
  const card = useAppear(0, 22);
  return (
    <AbsoluteFill>
      <div style={{ ...a, position: "absolute", left: 120, top: 230, width: 620, fontFamily: SANS }}>
        <div style={{ width: 70, height: 8, borderRadius: 4, background: accentOf(scene), marginBottom: 34 }} />
        <div style={{ color: INK, fontWeight: 700, fontSize: fitFont(title, 64, 38, 50), lineHeight: 1.15 }}>
          <KineticText text={title} delay={6} />
        </div>
        {scene.visual.type === "map" && scene.visual.place && (
          <div style={{ color: MUTED, fontSize: 32, marginTop: 24 }}>📍 {scene.visual.place}</div>
        )}
      </div>
      <div
        style={{
          ...card,
          position: "absolute",
          right: 110,
          top: 190,
          width: 960,
          height: 640,
          borderRadius: 28,
          overflow: "hidden",
          boxShadow: "0 30px 80px rgba(20,30,60,0.25)",
          background: "#dde1e8",
        }}
      >
        {scene.imageUrl && <KenBurns src={scene.imageUrl} variant={scene.index} duration={scene.durationInFrames + 20} intensity={paceProfile(scenePace(scene, basePace)).motion} />}
      </div>
    </AbsoluteFill>
  );
};

const BigText: React.FC<{ scene: RenderScene }> = ({ scene }) => {
  const text = scene.visual.heading || scene.visual.quoteText || scene.chapterTitle;
  const a = useAppear(4);
  const frame = useCurrentFrame();
  const w = interpolate(frame, [14, 40], [0, 260], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <AbsoluteFill style={{ justifyContent: "center", padding: "0 200px" }}>
      <div style={{ ...a, fontFamily: SANS, color: INK, fontWeight: 800, fontSize: fitFont(text, 120, 60, 30), lineHeight: 1.08, letterSpacing: -2 }}>
        <KineticText text={text} delay={4} />
      </div>
      <div style={{ width: w, height: 12, borderRadius: 6, background: accentOf(scene), marginTop: 46 }} />
    </AbsoluteFill>
  );
};

const QuoteSlide: React.FC<{ scene: RenderScene }> = ({ scene }) => {
  const text = scene.visual.quoteText || scene.visual.heading || "";
  const a = useAppear(4);
  const b = useAppear(24);
  return (
    <AbsoluteFill style={{ justifyContent: "center", padding: "0 240px" }}>
      <div style={{ ...a, borderLeft: `12px solid ${accentOf(scene)}`, paddingLeft: 60 }}>
        <div style={{ fontFamily: SANS, color: INK, fontSize: fitFont(text, 70, 40, 90), fontWeight: 600, lineHeight: 1.25 }}>“{text}”</div>
        {scene.visual.quoteAuthor && <div style={{ ...b, fontFamily: SANS, color: MUTED, fontSize: 36, marginTop: 34 }}>{scene.visual.quoteAuthor}</div>}
      </div>
    </AbsoluteFill>
  );
};

const Item: React.FC<{ text: string; i: number; delay: number; color: string }> = ({ text, i, delay, color }) => {
  const a = useAppear(delay, 16);
  return (
    <div style={{ ...a, display: "flex", alignItems: "center", gap: 30, marginBottom: 30, fontFamily: SANS }}>
      <div
        style={{
          width: 70,
          height: 70,
          borderRadius: 35,
          background: color,
          color: "white",
          fontWeight: 800,
          fontSize: 34,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0,
        }}
      >
        {i + 1}
      </div>
      <div style={{ color: INK, fontSize: fitFont(text, 54, 34, 40), fontWeight: 600 }}>{text}</div>
    </div>
  );
};

const ListSlide: React.FC<{ scene: RenderScene }> = ({ scene }) => {
  const items = (scene.visual.items ?? []).slice(0, 6);
  const spread = Math.max(10, Math.floor((scene.speechFrames * 0.7) / Math.max(1, items.length)));
  const h = useAppear(0);
  return (
    <AbsoluteFill style={{ justifyContent: "center", padding: "60px 200px 0" }}>
      {scene.visual.heading && <div style={{ ...h, fontFamily: SANS, color: INK, fontWeight: 800, fontSize: 72, marginBottom: 50 }}>{scene.visual.heading}</div>}
      {items.map((it, i) => (
        <Item key={i} text={it} i={i} delay={itemAt(scene, i, 10, spread)} color={accentOf(scene)} />
      ))}
    </AbsoluteFill>
  );
};

const StatSlide: React.FC<{ scene: RenderScene }> = ({ scene }) => {
  const frame = useCurrentFrame();
  const p = interpolate(frame, statSpan(scene, 4, 45), [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const value = scene.visual.statValue || "";
  const a = useAppear(0);
  const b = useAppear(18);
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", padding: 150 }}>
      <div style={{ ...a, fontFamily: SANS, fontWeight: 900, color: accentOf(scene), fontSize: fitFont(value, 300, 130, 6), letterSpacing: -6 }}>
        {countUp(value, p)}
      </div>
      {scene.visual.statLabel && (
        <div style={{ ...b, fontFamily: SANS, color: INK, fontSize: fitFont(scene.visual.statLabel, 56, 34, 50), fontWeight: 600, textAlign: "center", maxWidth: 1400 }}>
          {scene.visual.statLabel}
        </div>
      )}
    </AbsoluteFill>
  );
};

const Scene: React.FC<{ scene: RenderScene; video: VideoProps }> = ({ scene, video }) => {
  const t = scene.visual.type;
  return (
    <AbsoluteFill style={{ background: BG }}>
      {(t === "stock_image" || t === "map") && (scene.imageUrl ? <ImageSlide scene={scene} basePace={video.edit?.pace} /> : <BigText scene={scene} />)}
      {t === "text_card" && <BigText scene={scene} />}
      {t === "quote" && <QuoteSlide scene={scene} />}
      {t === "list" && <ListSlide scene={scene} />}
      {t === "stat" && <StatSlide scene={scene} />}
      <Header scene={scene} />
      {/* marca discreta do progresso no capítulo */}
      <div style={{ position: "absolute", left: 0, bottom: 0, height: 8, width: "100%", background: accentOf(scene), opacity: 0.85 }} />
    </AbsoluteFill>
  );
};

const CaptionPill: React.FC<{ text: string }> = ({ text }) => (
  <AbsoluteFill style={{ justifyContent: "flex-end", alignItems: "center", paddingBottom: 50 }}>
    <div
      style={{
        fontFamily: SANS,
        fontSize: 42,
        fontWeight: 600,
        color: "white",
        background: "rgba(22,24,29,0.88)",
        padding: "10px 28px",
        borderRadius: 40,
        maxWidth: 1500,
        textAlign: "center",
      }}
    >
      {text}
    </div>
  </AbsoluteFill>
);

export const keynote: StyleDef = {
  particles: "bokeh",
  particleColor: "#ffffff",
  background: BG,
  slide: 80,
  Scene,
  Captions: ({ captions }) => <Captions captions={captions} render={(t) => <CaptionPill text={t} />} />,
};
