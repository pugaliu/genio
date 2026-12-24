// Estilo "pixel art" (videogame 8-bit): fotos pixeladas com poucas cores, linhas de CRT, HUD de jogo,
// caixas de diálogo de RPG com texto sendo digitado, menu com cursor ▶ e barra de energia para números.
import React from "react";
import { AbsoluteFill, Img, interpolate, random } from "remotion";
import { useCurrentFrame } from "../clock";
import { loadFont as loadPress } from "@remotion/google-fonts/PressStart2P";
import { loadFont as loadVT } from "@remotion/google-fonts/VT323";
import { Captions, countUp, itemAt, statSpan, useLayout } from "../common";
import type { RenderScene, VideoProps } from "../types";
import type { StyleDef } from "./index";

const { fontFamily: PRESS } = loadPress("normal", { weights: ["400"], subsets: ["latin", "latin-ext"] });
const { fontFamily: VT } = loadVT("normal", { weights: ["400"], subsets: ["latin", "latin-ext"] });

const BG = "#0e0b24";
const PAL = ["#ff004d", "#ffa300", "#ffec27", "#00e436", "#29adff", "#83769c", "#ff77a8"];

/** Filtro SVG: reduz as cores (posterize) e pixela em blocos de `size` px. */
const PixelFilter: React.FC<{ id: string; size: number }> = ({ id, size }) => {
  const half = Math.floor(size / 2);
  const levels = "0 0.2 0.45 0.7 1";
  return (
    <svg width={0} height={0} style={{ position: "absolute" }}>
      <filter id={id} x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
        <feComponentTransfer in="SourceGraphic" result="post">
          <feFuncR type="discrete" tableValues={levels} />
          <feFuncG type="discrete" tableValues={levels} />
          <feFuncB type="discrete" tableValues={levels} />
        </feComponentTransfer>
        <feFlood x={half - 1} y={half - 1} width={2} height={2} result="dot" />
        <feComposite in="dot" width={size} height={size} result="cell" />
        <feTile in="cell" result="grid" />
        <feComposite in="post" in2="grid" operator="in" result="sample" />
        <feMorphology in="sample" operator="dilate" radius={half} />
      </filter>
    </svg>
  );
};

/** Texto "digitado" letra por letra. */
function typed(text: string, frame: number, start: number, cps = 2.2) {
  const n = Math.max(0, Math.floor((frame - start) * cps));
  return text.slice(0, n);
}

const Box: React.FC<{ children: React.ReactNode; style?: React.CSSProperties }> = ({ children, style }) => (
  <div
    style={{
      background: "#000",
      border: "8px solid #fff",
      boxShadow: "0 0 0 8px #000, inset 0 0 0 6px #000, inset 0 0 0 10px #29adff",
      padding: "38px 46px",
      color: "#fff",
      imageRendering: "pixelated",
      ...style,
    }}
  >
    {children}
  </div>
);

const Hud: React.FC<{ scene: RenderScene }> = ({ scene }) => {
  const frame = useCurrentFrame();
  const { vertical } = useLayout();
  const score = Math.floor(scene.index * 1250 + frame * 7);
  return (
    <>
      <div style={{ position: "absolute", left: vertical ? 40 : 50, top: vertical ? 110 : 40, fontFamily: PRESS, fontSize: vertical ? 30 : 30, color: "#fff", textShadow: "4px 4px 0 #000" }}>
        LV {scene.chapterIndex + 1} <span style={{ color: PAL[0], marginLeft: 20 }}>♥♥♥</span>
      </div>
      <div style={{ position: "absolute", right: vertical ? 40 : 50, top: vertical ? 110 : 40, fontFamily: PRESS, fontSize: 30, color: PAL[2], textShadow: "4px 4px 0 #000" }}>
        SCORE {String(score).padStart(6, "0")}
      </div>
    </>
  );
};

const Stars: React.FC = () => {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill>
      {Array.from({ length: 60 }, (_, i) => (
        <div
          key={i}
          style={{
            position: "absolute",
            left: `${random(`px${i}`) * 100}%`,
            top: `${random(`py${i}`) * 100}%`,
            width: 8,
            height: 8,
            background: PAL[i % PAL.length],
            opacity: Math.floor(frame / 8 + i) % 3 === 0 ? 0.2 : 0.85,
          }}
        />
      ))}
    </AbsoluteFill>
  );
};

const PixelImage: React.FC<{ scene: RenderScene }> = ({ scene }) => {
  const frame = useCurrentFrame();
  const id = `pix-${scene.id}`;
  // pixelado e "resolvendo" no começo da cena (blocos grandes → menores)
  const size = Math.round(interpolate(frame, [0, 14], [48, 14], { extrapolateRight: "clamp" }) / 2) * 2;
  return (
    <AbsoluteFill>
      <PixelFilter id={id} size={size} />
      {scene.imageUrl && (
        <Img
          src={scene.imageUrl}
          delayRenderTimeoutInMilliseconds={120_000}
          style={{ width: "100%", height: "100%", objectFit: "cover", filter: `url(#${id}) saturate(1.5) contrast(1.15)`, transform: `scale(${1.02 + frame / 4000})` }}
        />
      )}
    </AbsoluteFill>
  );
};

const Dialog: React.FC<{ title?: string; text: string; start?: number; bottom?: boolean }> = ({ title, text, start = 6, bottom }) => {
  const frame = useCurrentFrame();
  const { vertical } = useLayout();
  const shown = typed(text, frame, start);
  const done = shown.length >= text.length;
  return (
    <div style={{ position: "absolute", left: vertical ? 40 : 160, right: vertical ? 40 : 160, ...(bottom ? { bottom: vertical ? 520 : 70 } : { top: "50%", transform: "translateY(-50%)" }) }}>
      {title && (
        <div style={{ display: "inline-block", background: PAL[4], color: "#000", fontFamily: PRESS, fontSize: 26, padding: "12px 20px", marginLeft: 20, marginBottom: -4 }}>{title}</div>
      )}
      <Box>
        <div style={{ fontFamily: PRESS, fontSize: vertical ? 40 : 46, lineHeight: 1.6, minHeight: 80 }}>
          {shown}
          {done && Math.floor(frame / 10) % 2 === 0 && <span style={{ color: PAL[2] }}> ▼</span>}
        </div>
      </Box>
    </div>
  );
};

const Menu: React.FC<{ scene: RenderScene }> = ({ scene }) => {
  const frame = useCurrentFrame();
  const { vertical } = useLayout();
  const items = (scene.visual.items ?? []).slice(0, 6);
  const spread = Math.max(10, Math.floor((scene.speechFrames * 0.7) / Math.max(1, items.length)));
  const visible = items.filter((_, i) => frame >= itemAt(scene, i, 8, spread)).length;
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", padding: vertical ? "0 40px 300px" : 0 }}>
      <Box style={{ minWidth: vertical ? 0 : 1100, width: vertical ? "100%" : undefined }}>
        {scene.visual.heading && <div style={{ fontFamily: PRESS, fontSize: vertical ? 36 : 44, color: PAL[2], marginBottom: 34 }}>{scene.visual.heading}</div>}
        {items.map((it, i) => (
          <div key={i} style={{ fontFamily: VT, fontSize: vertical ? 64 : 72, lineHeight: 1.15, opacity: i < visible ? 1 : 0, display: "flex", gap: 22 }}>
            <span style={{ color: PAL[0], width: 40, visibility: i === visible - 1 && Math.floor(frame / 8) % 2 === 0 ? "visible" : "hidden" }}>▶</span>
            {it}
          </div>
        ))}
      </Box>
    </AbsoluteFill>
  );
};

const PowerBar: React.FC<{ scene: RenderScene }> = ({ scene }) => {
  const frame = useCurrentFrame();
  const { vertical } = useLayout();
  const p = interpolate(frame, statSpan(scene, 8, 54), [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const value = scene.visual.statValue || "";
  const segs = 20;
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", padding: vertical ? "0 40px 300px" : 0 }}>
      <div style={{ fontFamily: PRESS, fontSize: vertical ? 110 : 150, color: PAL[2], textShadow: `10px 10px 0 ${PAL[0]}` }}>{countUp(value, p)}</div>
      <div style={{ display: "flex", gap: 8, marginTop: 50, padding: 10, border: "8px solid #fff", background: "#000" }}>
        {Array.from({ length: segs }, (_, i) => (
          <div key={i} style={{ width: vertical ? 34 : 50, height: 60, background: i / segs < p ? (i < segs * 0.5 ? PAL[3] : i < segs * 0.8 ? PAL[2] : PAL[0]) : "#222" }} />
        ))}
      </div>
      {scene.visual.statLabel && <div style={{ fontFamily: VT, fontSize: 64, color: "#fff", marginTop: 34, textAlign: "center", maxWidth: vertical ? 960 : 1500 }}>{scene.visual.statLabel}</div>}
    </AbsoluteFill>
  );
};

const TileMap: React.FC<{ scene: RenderScene }> = ({ scene }) => {
  const frame = useCurrentFrame();
  const cols = 24;
  const rows = 14;
  const mx = 8 + Math.floor(random(scene.id + "mx") * 8);
  const my = 4 + Math.floor(random(scene.id + "my") * 6);
  return (
    <AbsoluteFill style={{ background: "#29adff" }}>
      <div style={{ display: "grid", gridTemplateColumns: `repeat(${cols}, 1fr)`, width: "100%", height: "100%" }}>
        {Array.from({ length: cols * rows }, (_, i) => {
          const x = i % cols;
          const y = Math.floor(i / cols);
          const d = Math.hypot((x - cols / 2) / 1.4, y - rows / 2) + random(`${scene.id}t${i}`) * 3;
          const c = d < 4 ? "#ab5236" : d < 6.5 ? "#008751" : d < 8 ? "#00e436" : d < 9 ? "#ffccaa" : (x + y + Math.floor(frame / 15)) % 7 === 0 ? "#c2c3c7" : "#29adff";
          return <div key={i} style={{ background: c }} />;
        })}
      </div>
      <div style={{ position: "absolute", left: `${(mx / cols) * 100}%`, top: `${(my / rows) * 100}%`, fontFamily: PRESS, fontSize: 90, color: PAL[0], textShadow: "6px 6px 0 #000", opacity: Math.floor(frame / 9) % 2 ? 1 : 0.4 }}>X</div>
    </AbsoluteFill>
  );
};

const Scene: React.FC<{ scene: RenderScene; video: VideoProps }> = ({ scene }) => {
  const frame = useCurrentFrame();
  const v = scene.visual;
  const t = v.type;
  const photo = (t === "stock_image" || t === "stick") && scene.imageUrl;
  return (
    <AbsoluteFill style={{ background: BG, overflow: "hidden" }}>
      {photo ? <PixelImage scene={scene} /> : t === "map" ? <TileMap scene={scene} /> : <Stars />}
      {photo && v.heading && <Dialog text={v.heading} bottom start={10} />}
      {t === "map" && <Dialog title="MAPA" text={v.place || v.heading || ""} bottom start={10} />}
      {(t === "text_card" || ((t === "stock_image" || t === "stick") && !scene.imageUrl)) && <Dialog text={v.heading || scene.chapterTitle} />}
      {t === "quote" && <Dialog title={v.quoteAuthor || "???"} text={v.quoteText || v.heading || ""} />}
      {t === "list" && <Menu scene={scene} />}
      {t === "stat" && <PowerBar scene={scene} />}
      {scene.isChapterStart && scene.index > 0 && (
        <AbsoluteFill style={{ alignItems: "center", justifyContent: "flex-start", paddingTop: 200 }}>
          <div style={{ fontFamily: PRESS, fontSize: 40, color: PAL[2], textShadow: "5px 5px 0 #000", opacity: interpolate(frame, [0, 6, 70, 80], [0, 1, 1, 0], { extrapolateRight: "clamp" }) }}>
            STAGE {scene.chapterIndex + 1}
          </div>
        </AbsoluteFill>
      )}
      <Hud scene={scene} />
      {/* linhas de CRT + vinheta */}
      <AbsoluteFill style={{ background: "repeating-linear-gradient(to bottom, rgba(0,0,0,0.22) 0 3px, transparent 3px 6px)", pointerEvents: "none" }} />
      <AbsoluteFill style={{ background: "radial-gradient(ellipse at center, transparent 62%, rgba(0,0,0,0.6) 100%)", pointerEvents: "none" }} />
    </AbsoluteFill>
  );
};

const CaptionBox: React.FC<{ text: string }> = ({ text }) => (
  <AbsoluteFill style={{ justifyContent: "flex-end", alignItems: "center", paddingBottom: 40 }}>
    <div style={{ fontFamily: VT, fontSize: 60, color: "#fff", background: "#000", border: "6px solid #fff", padding: "4px 30px", maxWidth: 1600, textAlign: "center", lineHeight: 1.05 }}>{text}</div>
  </AbsoluteFill>
);

export const pixel: StyleDef = {
  particles: "pixels",
  background: BG,
  nativeVertical: true,
  shortCaptionY: 0.79,
  shortFont: PRESS,
  accent: "#ffec27",
  Scene,
  Captions: ({ captions }) => <Captions captions={captions} render={(t) => <CaptionBox text={t} />} />,
};
