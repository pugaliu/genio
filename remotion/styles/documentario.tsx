// Estilo "documentário": imagens com Ken Burns, transições suaves, textos elegantes e legenda embaixo.
import React from "react";
import { AbsoluteFill, interpolate } from "remotion";
import { useCurrentFrame } from "../clock";
import { KineticText } from "../motion";
import { paceProfile, scenePace } from "../pace";
import { BlurBackground, Captions, countUp, fitFont, itemAt, KenBurns, SANS, SERIF, statSpan, useAppear, useLayout } from "../common";
import type { RenderScene, VideoProps } from "../types";
import type { StyleDef } from "./index";
import { DocScene } from "../doc/scenes";

const shadow = "0 4px 30px rgba(0,0,0,0.6)";

const ChapterTitle: React.FC<{ scene: RenderScene }> = ({ scene }) => {
  const frame = useCurrentFrame();
  const { vertical } = useLayout();
  const show = interpolate(frame, [10, 28, 120, 140], [0, 1, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  if (!scene.isChapterStart || show <= 0 || vertical) return null; // Short não tem capítulos
  return (
    <div
      style={{
        position: "absolute",
        left: vertical ? 70 : 110,
        top: vertical ? 200 : 90,
        opacity: show,
        transform: `translateX(${(1 - show) * -30}px)`,
        padding: "22px 40px 26px 30px",
        marginLeft: -30,
        background: "linear-gradient(90deg, rgba(0,0,0,0.6) 0%, rgba(0,0,0,0.35) 75%, rgba(0,0,0,0) 100%)",
        fontFamily: SANS,
        color: "white",
        textShadow: shadow,
      }}
    >
      <div style={{ fontSize: 28, letterSpacing: 8, textTransform: "uppercase", opacity: 0.85 }}>Capítulo {scene.chapterIndex + 1}</div>
      <div style={{ width: 90, height: 4, background: "#e8b04a", margin: "16px 0 18px" }} />
      <div style={{ fontFamily: SERIF, fontSize: vertical ? 60 : 64, fontWeight: 600, maxWidth: vertical ? 880 : 1300, lineHeight: 1.1 }}>{scene.chapterTitle}</div>
    </div>
  );
};

const Vignette = () => (
  <AbsoluteFill
    style={{
      background:
        "linear-gradient(to bottom, rgba(0,0,0,0.35) 0%, rgba(0,0,0,0) 25%, rgba(0,0,0,0) 60%, rgba(0,0,0,0.55) 100%), radial-gradient(ellipse at center, rgba(0,0,0,0) 55%, rgba(0,0,0,0.45) 100%)",
    }}
  />
);

const TextCard: React.FC<{ scene: RenderScene }> = ({ scene }) => {
  const text = scene.visual.heading || scene.chapterTitle;
  const a = useAppear(8);
  const bar = useAppear(20);
  const { pad } = useLayout();
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", padding: pad }}>
      <div style={{ ...a, fontFamily: SERIF, color: "white", fontSize: fitFont(text, 110, 56, 40), textAlign: "center", lineHeight: 1.15, textShadow: shadow }}>
        <KineticText text={text} delay={8} />
      </div>
      <div style={{ ...bar, width: 140, height: 4, background: "#e8b04a", marginTop: 40 }} />
    </AbsoluteFill>
  );
};

const Quote: React.FC<{ scene: RenderScene }> = ({ scene }) => {
  const text = scene.visual.quoteText || scene.visual.heading || "";
  const a0 = useAppear(0);
  const a1 = useAppear(8);
  const a2 = useAppear(26);
  const { vertical } = useLayout();
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", padding: vertical ? "0 70px 300px" : "0 220px" }}>
      <div style={{ ...a0, fontFamily: SERIF, color: "#e8b04a", fontSize: 220, lineHeight: 0.6, height: 110 }}>“</div>
      <div style={{ ...a1, fontFamily: SERIF, fontStyle: "italic", color: "white", fontSize: fitFont(text, 72, 40, 90), textAlign: "center", lineHeight: 1.3, textShadow: shadow }}>
        <KineticText text={text} delay={8} />
      </div>
      {scene.visual.quoteAuthor && (
        <div style={{ ...a2, fontFamily: SANS, color: "rgba(255,255,255,0.85)", fontSize: 34, marginTop: 40, letterSpacing: 2 }}>
          — {scene.visual.quoteAuthor}
        </div>
      )}
    </AbsoluteFill>
  );
};

const ListItem: React.FC<{ text: string; delay: number }> = ({ text, delay }) => (
  <div style={{ ...useAppear(delay), display: "flex", alignItems: "center", gap: 28, marginBottom: 26 }}>
    <div style={{ width: 18, height: 18, borderRadius: 9, background: "#e8b04a", flexShrink: 0 }} />
    <div style={{ fontFamily: SANS, color: "white", fontSize: fitFont(text, 54, 36, 40), textShadow: shadow }}>{text}</div>
  </div>
);

const List: React.FC<{ scene: RenderScene }> = ({ scene }) => {
  const items = (scene.visual.items ?? []).slice(0, 6);
  const spread = Math.max(10, Math.floor((scene.speechFrames * 0.7) / Math.max(1, items.length)));
  const head = useAppear(0);
  const { vertical } = useLayout();
  return (
    <AbsoluteFill style={{ justifyContent: "center", padding: vertical ? "0 70px 300px" : "0 200px" }}>
      {scene.visual.heading && (
        <div style={{ ...head, fontFamily: SERIF, color: "white", fontSize: 76, marginBottom: 50, textShadow: shadow }}>{scene.visual.heading}</div>
      )}
      {items.map((it, i) => (
        <ListItem key={i} text={it} delay={itemAt(scene, i, 12, spread)} />
      ))}
    </AbsoluteFill>
  );
};

const Stat: React.FC<{ scene: RenderScene }> = ({ scene }) => {
  const frame = useCurrentFrame();
  const p = interpolate(frame, statSpan(scene, 6, 50), [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const value = scene.visual.statValue || "";
  const a0 = useAppear(0);
  const a1 = useAppear(20);
  const { pad } = useLayout();
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", padding: pad }}>
      <div style={{ ...a0, fontFamily: SERIF, fontWeight: 700, color: "#e8b04a", fontSize: fitFont(value, 260, 120, 6), textShadow: shadow }}>
        {countUp(value, p)}
      </div>
      {scene.visual.statLabel && (
        <div style={{ ...a1, fontFamily: SANS, color: "white", fontSize: fitFont(scene.visual.statLabel, 56, 34, 50), textAlign: "center", maxWidth: 1400, textShadow: shadow }}>
          {scene.visual.statLabel}
        </div>
      )}
    </AbsoluteFill>
  );
};

const MapLabel: React.FC<{ scene: RenderScene }> = ({ scene }) => {
  const place = scene.visual.place || scene.visual.heading;
  const a = useAppear(14);
  const { vertical } = useLayout();
  if (!place) return null;
  return (
    <div style={{ ...a, position: "absolute", left: vertical ? 50 : 110, bottom: vertical ? 300 : 200, display: "flex", alignItems: "center", gap: 22 }}>
      <svg width="54" height="72" viewBox="0 0 24 32">
        <path d="M12 0C5.4 0 0 5.4 0 12c0 9 12 20 12 20s12-11 12-20C24 5.4 18.6 0 12 0z" fill="#e8b04a" />
        <circle cx="12" cy="12" r="5" fill="#1a1a1a" />
      </svg>
      <div style={{ background: "rgba(0,0,0,0.6)", padding: "14px 26px", borderLeft: "5px solid #e8b04a" }}>
        <div style={{ fontFamily: SANS, color: "white", fontSize: 48, fontWeight: 600 }}>{place}</div>
        {scene.visual.heading && scene.visual.heading !== place && (
          <div style={{ fontFamily: SANS, color: "rgba(255,255,255,0.8)", fontSize: 30 }}>{scene.visual.heading}</div>
        )}
      </div>
    </div>
  );
};

/**
 * Foto em cenas longas: depois que o olho já leu a imagem, corta para um detalhe dela (plano geral → plano fechado), em vez
 * de deixar o mesmo quadro parado. O detalhe muda conforme a cena; cenas curtas ficam num plano só.
 */
const Photo: React.FC<{ scene: RenderScene; src: string; dur: number; zoom: number }> = ({ scene, src, dur, zoom }) => {
  const frame = useCurrentFrame();
  const cuts = zoom > 0 && dur > 165 ? Math.min(3, Math.floor(dur / 105)) : 1;
  const shot = Math.min(cuts - 1, Math.floor((frame / dur) * cuts));
  const at = [["50% 32%", 1], ["30% 42%", 1.55], ["68% 38%", 1.42]] as const;
  const [origin, k] = shot === 0 ? at[0] : at[1 + ((scene.index + shot) % 2)];
  return (
    <AbsoluteFill style={{ transform: k > 1 ? `scale(${k})` : undefined, transformOrigin: origin }}>
      <KenBurns src={src} variant={scene.index + shot} duration={dur} intensity={zoom} />
    </AbsoluteFill>
  );
};

/** Grão de filme bem leve: une fotos de épocas e qualidades diferentes. */
const Grain: React.FC = () => {
  const frame = useCurrentFrame();
  const n = Math.floor(frame / 3) % 6;
  return (
    <svg width="100%" height="100%" style={{ position: "absolute", inset: 0, opacity: 0.11, mixBlendMode: "overlay" }}>
      <filter id="docgrain">
        <feTurbulence type="fractalNoise" baseFrequency={0.8} numOctaves={2} seed={n} stitchTiles="stitch" />
        <feColorMatrix type="saturate" values="0" />
      </filter>
      <rect width="100%" height="100%" filter="url(#docgrain)" />
    </svg>
  );
};

const Scene: React.FC<{ scene: RenderScene; video: VideoProps }> = (p) => (p.video.doc ? <DocScene {...p} /> : <Classic {...p} />);

/** Visual de antes da identidade por canal: só para refazer vídeos antigos sem mudar a cara deles. */
const Classic: React.FC<{ scene: RenderScene; video: VideoProps }> = ({ scene, video }) => {
  // ritmo (Fase 23): trechos calmos têm zoom mais lento, trechos acelerados mais intenso
  const zoom = (video.edit?.zoom === "nenhum" ? 0 : video.edit?.zoom === "forte" ? 2.2 : 1) * paceProfile(scenePace(scene, video.edit?.pace ?? 3)).motion;
  const dur = scene.durationInFrames + 20;
  const t = scene.visual.type;
  const photo = t === "stock_image" || t === "map";
  return (
    <AbsoluteFill style={{ background: "#0b0c10" }}>
      {photo && scene.imageUrl ? (
        <>
          <Photo scene={scene} src={scene.imageUrl} dur={dur} zoom={zoom} />
          <Vignette />
          <Grain />
        </>
      ) : (
        <BlurBackground scene={scene} />
      )}
      {photo && !scene.imageUrl && scene.visual.heading && <TextCard scene={scene} />}
      {t === "text_card" && <TextCard scene={scene} />}
      {t === "quote" && <Quote scene={scene} />}
      {t === "list" && <List scene={scene} />}
      {t === "stat" && <Stat scene={scene} />}
      {t === "map" && <MapLabel scene={scene} />}
      <ChapterTitle scene={scene} />
    </AbsoluteFill>
  );
};

const CaptionBox: React.FC<{ text: string }> = ({ text }) => (
  <AbsoluteFill style={{ justifyContent: "flex-end", alignItems: "center", paddingBottom: 70 }}>
    <div
      style={{
        fontFamily: SANS,
        fontSize: 46,
        fontWeight: 600,
        color: "white",
        background: "rgba(0,0,0,0.62)",
        padding: "10px 26px",
        borderRadius: 10,
        maxWidth: 1500,
        textAlign: "center",
        lineHeight: 1.25,
      }}
    >
      {text}
    </div>
  </AbsoluteFill>
);

export const documentario: StyleDef = {
  particles: "poeira",
  background: "#0b0c10",
  nativeVertical: true,
  Scene,
  Captions: ({ captions }) => <Captions captions={captions} render={(t) => <CaptionBox text={t} />} />,
};
