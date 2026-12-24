// Estilo "terminal": texto sendo digitado num terminal verde, imagens em "monitor" com scanlines.
import React from "react";
import { AbsoluteFill, Img, interpolate } from "remotion";
import { useCurrentFrame } from "../clock";
import { Captions, countUp, itemAt, MONO, statSpan } from "../common";
import type { RenderScene, VideoProps } from "../types";
import type { StyleDef } from "./index";

const BG = "#050805";
const GREEN = "#39ff7a";
const DIM = "#1f8f47";
const glow = "0 0 8px rgba(57,255,122,0.55)";

const slug = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "")
    .slice(0, 28) || "capitulo";

/** Quantos caracteres já foram "digitados" (acompanha a fala). */
function useTyped(text: string, startFrame: number, framesToFinish: number) {
  const frame = useCurrentFrame();
  const n = Math.floor(interpolate(frame, [startFrame, startFrame + Math.max(1, framesToFinish)], [0, text.length], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }));
  return text.slice(0, n);
}

const Cursor: React.FC = () => {
  const frame = useCurrentFrame();
  return <span style={{ opacity: Math.floor(frame / 15) % 2 === 0 ? 1 : 0 }}>█</span>;
};

const Scanlines = () => (
  <AbsoluteFill
    style={{
      background: "repeating-linear-gradient(to bottom, rgba(0,0,0,0) 0px, rgba(0,0,0,0) 2px, rgba(0,0,0,0.28) 3px, rgba(0,0,0,0) 4px)",
      pointerEvents: "none",
    }}
  />
);

const Window: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <div
    style={{
      position: "absolute",
      inset: 60,
      border: `2px solid ${DIM}`,
      borderRadius: 14,
      overflow: "hidden",
      boxShadow: "0 0 40px rgba(57,255,122,0.12) inset",
    }}
  >
    <div style={{ height: 54, borderBottom: `2px solid ${DIM}`, display: "flex", alignItems: "center", padding: "0 22px", gap: 12, fontFamily: MONO, color: DIM, fontSize: 24 }}>
      <span style={{ color: "#ff5f56" }}>●</span>
      <span style={{ color: "#ffbd2e" }}>●</span>
      <span style={{ color: "#27c93f" }}>●</span>
      <span style={{ marginLeft: 18 }}>{title}</span>
    </div>
    <div style={{ position: "absolute", top: 54, left: 0, right: 0, bottom: 0, padding: "40px 54px" }}>{children}</div>
  </div>
);

const Prompt: React.FC<{ cmd: string }> = ({ cmd }) => (
  <div style={{ color: DIM, fontSize: 32, marginBottom: 26 }}>
    <span style={{ color: GREEN }}>genio@tty</span>:<span style={{ color: "#6cb8ff" }}>~</span>$ {cmd}
  </div>
);

const Narration: React.FC<{ scene: RenderScene; size: number }> = ({ scene, size }) => {
  const typed = useTyped(scene.narration, 6, scene.speechFrames * 0.92);
  return (
    <div style={{ color: GREEN, fontSize: size, lineHeight: 1.45, textShadow: glow, whiteSpace: "pre-wrap" }}>
      {typed}
      <Cursor />
    </div>
  );
};

const Banner: React.FC<{ text: string; scene: RenderScene }> = ({ text, scene }) => {
  const typed = useTyped(text.toUpperCase(), 4, Math.min(40, scene.speechFrames * 0.4));
  return (
    <div style={{ color: GREEN, fontSize: text.length > 40 ? 64 : 92, fontWeight: 700, letterSpacing: 4, textShadow: glow, lineHeight: 1.15 }}>
      {"> "}
      {typed}
      <Cursor />
    </div>
  );
};

const ListOut: React.FC<{ scene: RenderScene }> = ({ scene }) => {
  const frame = useCurrentFrame();
  const items = (scene.visual.items ?? []).slice(0, 6);
  const spread = Math.max(10, Math.floor((scene.speechFrames * 0.7) / Math.max(1, items.length)));
  return (
    <div style={{ fontSize: 50, color: GREEN, textShadow: glow }}>
      {scene.visual.heading && <div style={{ color: "#6cb8ff", marginBottom: 30 }}># {scene.visual.heading}</div>}
      {items.map((it, i) => (frame >= itemAt(scene, i, 10, spread) ? <div key={i} style={{ marginBottom: 18 }}>[{i + 1}] {it}</div> : null))}
      <Cursor />
    </div>
  );
};

const StatOut: React.FC<{ scene: RenderScene }> = ({ scene }) => {
  const frame = useCurrentFrame();
  const p = interpolate(frame, statSpan(scene, 6, 50), [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const bar = Math.round(p * 30);
  return (
    <div style={{ color: GREEN, textShadow: glow }}>
      <div style={{ fontSize: 190, fontWeight: 700 }}>{countUp(scene.visual.statValue || "", p)}</div>
      <div style={{ fontSize: 40, color: DIM, margin: "10px 0 30px" }}>[{"#".repeat(bar)}{".".repeat(30 - bar)}]</div>
      {scene.visual.statLabel && <div style={{ fontSize: 48 }}>{scene.visual.statLabel}</div>}
    </div>
  );
};

const QuoteOut: React.FC<{ scene: RenderScene }> = ({ scene }) => {
  const text = scene.visual.quoteText || scene.visual.heading || "";
  const typed = useTyped(`"${text}"`, 4, scene.speechFrames * 0.7);
  return (
    <div style={{ color: GREEN, textShadow: glow, fontSize: text.length > 120 ? 46 : 58, lineHeight: 1.4 }}>
      {typed}
      {scene.visual.quoteAuthor && typed.length > text.length && <div style={{ color: DIM, marginTop: 30, fontSize: 40 }}>-- {scene.visual.quoteAuthor}</div>}
      <Cursor />
    </div>
  );
};

const Monitor: React.FC<{ src: string }> = ({ src }) => {
  const frame = useCurrentFrame();
  const flicker = 0.92 + 0.08 * Math.sin(frame / 3);
  const scale = 1.04 + frame * 0.0004;
  return (
    <div style={{ position: "absolute", inset: 0, border: `2px solid ${DIM}`, borderRadius: 10, overflow: "hidden", opacity: flicker }}>
      <Img
        src={src}
        delayRenderTimeoutInMilliseconds={120_000}
        style={{ width: "100%", height: "100%", objectFit: "cover", transform: `scale(${scale})`, filter: "grayscale(1) contrast(1.25) brightness(0.9)" }}
      />
      <AbsoluteFill style={{ background: "rgba(57,255,122,0.35)", mixBlendMode: "multiply" }} />
      <Scanlines />
    </div>
  );
};

const Scene: React.FC<{ scene: RenderScene; video: VideoProps }> = ({ scene }) => {
  const t = scene.visual.type;
  const photo = (t === "stock_image" || t === "map") && scene.imageUrl;
  const file = `${String(scene.chapterIndex + 1).padStart(2, "0")}_${slug(scene.chapterTitle)}.txt`;
  return (
    <AbsoluteFill style={{ background: BG, fontFamily: MONO }}>
      <Window title={`genio@tty: ~/${file}`}>
        <Prompt cmd={t === "list" ? `ls ./${slug(scene.visual.heading || "itens")}` : t === "stat" ? "calc --destaque" : `cat ${file}`} />
        {photo ? (
          <>
            <div style={{ position: "absolute", left: 54, top: 110, width: "46%" }}>
              {t === "map" && (scene.visual.place || scene.visual.heading) && (
                <div style={{ color: "#6cb8ff", fontSize: 34, marginBottom: 20 }}>@ {scene.visual.place || scene.visual.heading}</div>
              )}
              <Narration scene={scene} size={scene.narration.length > 220 ? 34 : 40} />
            </div>
            <div style={{ position: "absolute", right: 54, top: 110, bottom: 40, left: "52%" }}>
              <Monitor src={scene.imageUrl!} />
            </div>
          </>
        ) : t === "list" ? (
          <ListOut scene={scene} />
        ) : t === "stat" ? (
          <StatOut scene={scene} />
        ) : t === "quote" ? (
          <QuoteOut scene={scene} />
        ) : t === "text_card" && scene.visual.heading ? (
          <Banner text={scene.visual.heading} scene={scene} />
        ) : (
          <Narration scene={scene} size={scene.narration.length > 260 ? 42 : 50} />
        )}
      </Window>
      <Scanlines />
    </AbsoluteFill>
  );
};

const CaptionLine: React.FC<{ text: string }> = ({ text }) => (
  <AbsoluteFill style={{ justifyContent: "flex-end", alignItems: "center", paddingBottom: 14 }}>
    <div style={{ fontFamily: MONO, fontSize: 34, color: "#d9ffe6", background: "rgba(0,0,0,0.85)", padding: "4px 18px", maxWidth: 1700, textAlign: "center" }}>
      {text}
    </div>
  </AbsoluteFill>
);

export const terminal: StyleDef = {
  particles: "pixels",
  particleColor: "#39ff88",
  background: BG,
  Scene,
  Captions: ({ captions }) => <Captions captions={captions} render={(t) => <CaptionLine text={t} />} />,
};
