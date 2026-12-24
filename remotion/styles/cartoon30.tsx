// Estilo "cartoon anos 30": desenho animado antigo em preto e branco. Película com grão, riscos, poeira e tremor de
// projetor, brilho que pisca, vinheta; cada cena abre com a ÍRIS (círculo que se abre); títulos em cartelas de
// cinema mudo com moldura art déco; tudo "balança" no ritmo (o famoso bounce dos desenhos de mangueira de borracha).
import React from "react";
import { AbsoluteFill, Img, interpolate, random } from "remotion";
import { useCurrentFrame } from "../clock";
import { KineticText } from "../motion";
import { loadFont as loadLimelight } from "@remotion/google-fonts/Limelight";
import { loadFont as loadRye } from "@remotion/google-fonts/Rye";
import { Captions, countUp, fitFont, itemAt, SERIF, statSpan, useLayout } from "../common";
import type { RenderScene, VideoProps } from "../types";
import type { StyleDef } from "./index";

const { fontFamily: DECO } = loadLimelight("normal", { weights: ["400"], subsets: ["latin", "latin-ext"] });
const { fontFamily: WEST } = loadRye("normal", { weights: ["400"], subsets: ["latin", "latin-ext"] });

const INK = "#111";
const CREAM = "#efe9dc";
/** Batida do "bounce" (quadros por ciclo), como os desenhos que dançavam no compasso da música. */
const BEAT = 16;

function useBounce(seed: string, amp = 1) {
  const frame = useCurrentFrame();
  const ph = random(seed) * Math.PI * 2;
  const s = Math.sin((frame / BEAT) * Math.PI * 2 + ph);
  const up = Math.abs(s);
  return { transform: `translateY(${-up * 14 * amp}px) scale(${1 + (1 - up) * 0.03 * amp}, ${1 - (1 - up) * 0.03 * amp})` } as React.CSSProperties;
}

/** Película: grão que muda a cada 2 frames, riscos verticais, poeira, pisca-pisca e vinheta. */
export const FilmOverlay: React.FC<{ seed: string; strength?: number }> = ({ seed, strength = 1 }) => {
  const frame = useCurrentFrame();
  const f = Math.floor(frame / 2);
  const flicker = 0.06 + random(`${seed}fl${f}`) * 0.08;
  const scratches = Array.from({ length: 3 }, (_, i) => ({ x: random(`${seed}s${i}${Math.floor(f / 3)}`) * 100, on: random(`${seed}o${i}${f}`) > 0.55 }));
  const dust = Array.from({ length: 7 }, (_, i) => ({ x: random(`${seed}dx${i}${f}`) * 100, y: random(`${seed}dy${i}${f}`) * 100, r: 2 + random(`${seed}dr${i}${f}`) * 7, on: random(`${seed}do${i}${f}`) > 0.6 }));
  return (
    <AbsoluteFill style={{ pointerEvents: "none", opacity: strength }}>
      <AbsoluteFill
        style={{
          backgroundImage: "repeating-radial-gradient(circle at 50% 50%, rgba(0,0,0,0.09) 0 1px, transparent 1px 3px)",
          backgroundPosition: `${(f * 37) % 50}px ${(f * 23) % 50}px`,
          mixBlendMode: "multiply",
        }}
      />
      <AbsoluteFill style={{ background: `rgba(255,250,235,${flicker})` }} />
      {scratches.map((s, i) => (s.on ? <div key={i} style={{ position: "absolute", left: `${s.x}%`, top: 0, bottom: 0, width: 2, background: "rgba(20,20,20,0.35)" }} /> : null))}
      {dust.map((d, i) => (d.on ? <div key={`d${i}`} style={{ position: "absolute", left: `${d.x}%`, top: `${d.y}%`, width: d.r, height: d.r, borderRadius: "50%", background: "rgba(10,10,10,0.6)" }} /> : null))}
      <AbsoluteFill style={{ background: "radial-gradient(ellipse at center, transparent 45%, rgba(0,0,0,0.62) 100%)" }} />
    </AbsoluteFill>
  );
};

/** Abertura em íris: círculo preto que se abre no começo da cena. */
const Iris: React.FC = () => {
  const frame = useCurrentFrame();
  const { width, height } = useLayout();
  const r = interpolate(frame, [0, 14], [0, Math.hypot(width, height) / 2 + 20], { extrapolateRight: "clamp" });
  if (frame > 14) return null;
  return <AbsoluteFill style={{ background: INK, WebkitMaskImage: `radial-gradient(circle at 50% 50%, transparent ${r}px, black ${r + 1}px)`, maskImage: `radial-gradient(circle at 50% 50%, transparent ${r}px, black ${r + 1}px)` }} />;
};

/** Moldura art déco das cartelas (linhas duplas e cantos). */
const DecoFrame: React.FC<{ children: React.ReactNode; w: number; dark?: boolean }> = ({ children, w, dark = true }) => (
  <div style={{ position: "relative", width: w, padding: "60px 70px", background: dark ? INK : CREAM, color: dark ? CREAM : INK, boxShadow: "0 0 0 10px " + (dark ? CREAM : INK) + ", 0 0 0 16px " + (dark ? INK : CREAM) }}>
    <div style={{ position: "absolute", inset: 16, border: `3px solid ${dark ? CREAM : INK}` }} />
    <div style={{ position: "absolute", inset: 26, border: `1px solid ${dark ? CREAM : INK}` }} />
    {[0, 1, 2, 3].map((i) => (
      <div key={i} style={{ position: "absolute", width: 38, height: 38, ...(i < 2 ? { top: 8 } : { bottom: 8 }), ...(i % 2 ? { right: 8 } : { left: 8 }), border: `5px solid ${dark ? CREAM : INK}`, borderRadius: "50%" }} />
    ))}
    <div style={{ position: "relative", textAlign: "center" }}>{children}</div>
  </div>
);

const Photo: React.FC<{ scene: RenderScene; label?: string }> = ({ scene, label }) => {
  const { vertical } = useLayout();
  const frame = useCurrentFrame();
  const f = Math.floor(frame / 2);
  // tremor de projetor (gate weave)
  const wx = (random(`${scene.id}wx${f}`) - 0.5) * 4;
  const wy = (random(`${scene.id}wy${f}`) - 0.5) * 4;
  const bounce = useBounce(scene.id, 0.4);
  return (
    <AbsoluteFill style={{ background: INK }}>
      {scene.imageUrl && (
        <AbsoluteFill style={{ transform: `translate(${wx}px, ${wy}px)` }}>
          <Img
            src={scene.imageUrl}
            delayRenderTimeoutInMilliseconds={120_000}
            style={{ width: "100%", height: "100%", objectFit: "cover", filter: "grayscale(1) contrast(1.45) brightness(1.05) sepia(0.12)", transform: `scale(${1.08 + frame / 4000})` }}
          />
        </AbsoluteFill>
      )}
      {label && (
        <div style={{ position: "absolute", left: 0, right: 0, bottom: vertical ? 520 : 170, display: "flex", justifyContent: "center" }}>
          <div style={{ ...bounce }}>
            <div style={{ fontFamily: DECO, fontSize: fitFont(label, 70, 42, 26), color: CREAM, background: INK, padding: "10px 46px", border: `4px solid ${CREAM}`, outline: `4px solid ${INK}`, letterSpacing: 2 }}>{label}</div>
          </div>
        </div>
      )}
    </AbsoluteFill>
  );
};

/** Notinhas musicais pulando (enfeite das cartelas). */
const Notes: React.FC<{ seed: string }> = ({ seed }) => {
  const frame = useCurrentFrame();
  const { vertical } = useLayout();
  return (
    <>
      {Array.from({ length: 4 }, (_, i) => {
        const x = i % 2 ? (vertical ? 820 : 1600) : vertical ? 120 : 220;
        const y = (i < 2 ? (vertical ? 360 : 180) : vertical ? 1300 : 780) + Math.sin((frame / BEAT) * Math.PI * 2 + i) * 18;
        return (
          <div key={i} style={{ position: "absolute", left: x + (random(seed + i) - 0.5) * 60, top: y, fontFamily: SERIF, fontSize: 90, color: INK, transform: `rotate(${Math.sin(frame / 10 + i) * 12}deg)` }}>
            {i % 2 ? "♫" : "♪"}
          </div>
        );
      })}
    </>
  );
};

const Card: React.FC<{ scene: RenderScene }> = ({ scene }) => {
  const { vertical } = useLayout();
  const v = scene.visual;
  const frame = useCurrentFrame();
  const bounce = useBounce(scene.id + "c");
  const items = (v.items ?? []).slice(0, 6);
  const step = Math.max(8, Math.floor((scene.speechFrames * 0.6) / Math.max(1, items.length)));
  const statP = interpolate(frame, statSpan(scene, 8, 46), [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const w = vertical ? 900 : 1300;
  const heading = v.heading || v.place || scene.chapterTitle;
  return (
    <AbsoluteFill style={{ background: `radial-gradient(circle at 50% 45%, #f7f2e6, #cfc6b2)`, alignItems: "center", justifyContent: "center", paddingBottom: vertical ? 240 : 0 }}>
      <AbsoluteFill style={{ background: "repeating-conic-gradient(from 0deg at 50% 50%, rgba(0,0,0,0.05) 0 6deg, transparent 6deg 12deg)", transform: `rotate(${frame * 0.2}deg) scale(2)` }} />
      <Notes seed={scene.id} />
      <div style={bounce}>
        <DecoFrame w={w}>
          {v.type === "quote" ? (
            <>
              <div style={{ fontFamily: SERIF, fontStyle: "italic", fontSize: fitFont(v.quoteText || "", 70, 40, 70), lineHeight: 1.3 }}>“{v.quoteText || heading}”</div>
              {v.quoteAuthor && <div style={{ fontFamily: DECO, fontSize: 44, marginTop: 30 }}>~ {v.quoteAuthor} ~</div>}
            </>
          ) : v.type === "stat" ? (
            <>
              <div style={{ fontFamily: WEST, fontSize: vertical ? 170 : 220, lineHeight: 1 }}>{countUp(v.statValue || "", statP)}</div>
              {v.statLabel && <div style={{ fontFamily: DECO, fontSize: fitFont(v.statLabel, 56, 34, 36), marginTop: 26 }}>{v.statLabel}</div>}
            </>
          ) : v.type === "list" ? (
            <>
              {v.heading && <div style={{ fontFamily: WEST, fontSize: fitFont(v.heading, 74, 44, 22), marginBottom: 26 }}>{v.heading}</div>}
              {items.map((it, i) => (
                <div key={i} style={{ fontFamily: DECO, fontSize: fitFont(it, 54, 34, 26), lineHeight: 1.5, opacity: frame >= itemAt(scene, i, 10, step) ? 1 : 0 }}>
                  ★ {it} ★
                </div>
              ))}
            </>
          ) : (
            <div style={{ fontFamily: WEST, fontSize: fitFont(heading, vertical ? 96 : 120, 50, 20), lineHeight: 1.15 }}>
              <KineticText text={heading} delay={6} />
            </div>
          )}
        </DecoFrame>
      </div>
    </AbsoluteFill>
  );
};

const Scene: React.FC<{ scene: RenderScene; video: VideoProps }> = ({ scene }) => {
  const { vertical } = useLayout();
  const v = scene.visual;
  const photo = (v.type === "stock_image" || v.type === "map" || v.type === "stick") && scene.imageUrl;
  return (
    <AbsoluteFill style={{ background: INK }}>
      {photo ? <Photo scene={scene} label={v.type === "map" ? v.place || v.heading : v.heading} /> : <Card scene={scene} />}
      {scene.isChapterStart && (
        <div style={{ position: "absolute", left: 0, right: 0, top: vertical ? 120 : 46, display: "flex", justifyContent: "center" }}>
          <div style={{ fontFamily: DECO, fontSize: vertical ? 44 : 48, color: CREAM, background: INK, padding: "8px 40px", border: `3px solid ${CREAM}`, letterSpacing: 3, maxWidth: vertical ? 960 : 1400, textAlign: "center" }}>
            CAPÍTULO {scene.chapterIndex + 1} · {scene.chapterTitle}
          </div>
        </div>
      )}
      <FilmOverlay seed={scene.id} />
      <Iris />
    </AbsoluteFill>
  );
};

const Intertitle: React.FC<{ text: string }> = ({ text }) => (
  <AbsoluteFill style={{ justifyContent: "flex-end", alignItems: "center", paddingBottom: 50 }}>
    <div style={{ fontFamily: SERIF, fontSize: 44, color: CREAM, background: "rgba(10,10,10,0.88)", padding: "12px 40px", border: `3px double ${CREAM}`, maxWidth: 1600, textAlign: "center", lineHeight: 1.25 }}>{text}</div>
  </AbsoluteFill>
);

export const cartoon30: StyleDef = {
  particles: "poeira",
  particleColor: "#f4efe0",
  background: INK,
  nativeVertical: true,
  shortFont: WEST,
  accent: "#f2d16b",
  Scene,
  Captions: ({ captions }) => <Captions captions={captions} render={(t) => <Intertitle text={t} />} />,
};
