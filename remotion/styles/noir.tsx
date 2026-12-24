// Com `video.cine` (cine-look.json) a cena é filmada por stick/cine/scene.tsx; o resto deste arquivo é o desenho clássico, dos vídeos antigos.
// Estilo "noir" (Stickerman Noir): animação 2D UNIVERSAL em preto, branco e um vermelho só. As cenas "stick" usam a biblioteca do
// palitinho com o visual noir (remotion/stick/noir.tsx); as de texto, lista, número e citação viram cartelas na mesma luz, para
// servir a qualquer assunto: história, curiosidade, mistério, psicologia, finanças, documentário.
import React from "react";
import { AbsoluteFill, interpolate } from "remotion";
import { loadFont as loadOswald } from "@remotion/google-fonts/Oswald";
import { loadFont as loadType } from "@remotion/google-fonts/SpecialElite";
import { useCurrentFrame } from "../clock";
import { Captions, countUp, fitFont, itemAt, statSpan, useLayout } from "../common";
import { ramp } from "../ease";
import { KineticText } from "../motion";
import { CineScene } from "../stick/cine/scene";
import { DEFAULT_STICK, StickWorld } from "../stick/world";
import { NOIR, NoirGrain } from "../stick/noir";
import type { RenderScene, VideoProps } from "../types";
import type { StyleDef } from "./index";

const { fontFamily: HEAD } = loadOswald("normal", { weights: ["600"], subsets: ["latin", "latin-ext"] });
const { fontFamily: TYPE } = loadType("normal", { weights: ["400"], subsets: ["latin"] });

/** Luz de persiana atravessando a parede escura. */
const Blinds: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: `radial-gradient(circle at 50% 45%, #2a2a2e, ${NOIR.black} 72%)`, overflow: "hidden" }}>
      <AbsoluteFill
        style={{
          transform: `translateX(${(Math.sin(f / 90) * 30).toFixed(1)}px) rotate(-9deg) scale(1.5)`,
          background: "repeating-linear-gradient(180deg, rgba(255,255,255,0.10) 0 34px, transparent 34px 78px)",
          maskImage: "linear-gradient(100deg, transparent 12%, #000 38%, #000 62%, transparent 88%)",
          WebkitMaskImage: "linear-gradient(100deg, transparent 12%, #000 38%, #000 62%, transparent 88%)",
        }}
      />
      <AbsoluteFill style={{ background: "radial-gradient(ellipse at center, transparent 45%, rgba(0,0,0,0.8) 100%)" }} />
    </AbsoluteFill>
  );
};

/** Barra vermelha que abre da esquerda para a direita: a única cor da cartela. */
const RedBar: React.FC<{ delay?: number; w?: number }> = ({ delay = 4, w = 220 }) => {
  const f = useCurrentFrame();
  return <div style={{ height: 12, width: w * ramp(f - delay, 0, 12, 0, 1, "enter"), background: NOIR.red, margin: "26px 0" }} />;
};

const Card: React.FC<{ scene: RenderScene }> = ({ scene }) => {
  const { vertical } = useLayout();
  const f = useCurrentFrame();
  const v = scene.visual;
  const items = (v.items ?? []).slice(0, 6);
  const step = Math.max(8, Math.floor((scene.speechFrames * 0.6) / Math.max(1, items.length)));
  const heading = v.heading || v.place || scene.chapterTitle;
  const big = (text: string, max: number, ideal: number): React.CSSProperties => ({ fontFamily: HEAD, fontWeight: 600, fontSize: fitFont(text, vertical ? max * 0.86 : max, 50, ideal), color: NOIR.paper, lineHeight: 1.12, textTransform: "uppercase" });
  const count = interpolate(f, statSpan(scene, 8, 46), [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", paddingBottom: vertical ? 220 : 60 }}>
      <div style={{ width: vertical ? 900 : 1380 }}>
        {v.type === "quote" ? (
          <>
            <RedBar />
            <div style={{ fontFamily: TYPE, fontSize: fitFont(v.quoteText || heading, 74, 42, 70), color: NOIR.paper, lineHeight: 1.35 }}>
              <KineticText text={`“${v.quoteText || heading}”`} delay={4} />
            </div>
            {v.quoteAuthor && <div style={{ fontFamily: HEAD, fontSize: 42, color: NOIR.gray, marginTop: 34, opacity: ramp(f, 18, 30) }}>{v.quoteAuthor}</div>}
          </>
        ) : v.type === "stat" ? (
          <>
            <div style={{ fontFamily: HEAD, fontWeight: 600, fontSize: fitFont(v.statValue || "", vertical ? 260 : 340, 130, 5), color: NOIR.red, lineHeight: 1.05 }}>{countUp(v.statValue || "", count)}</div>
            {v.statLabel && <div style={{ ...big(v.statLabel, 72, 30), opacity: ramp(f, 10, 22) }}>{v.statLabel}</div>}
          </>
        ) : v.type === "list" ? (
          <>
            {v.heading && <div style={big(v.heading, 92, 22)}>{v.heading}</div>}
            <RedBar />
            {items.map((it, i) => {
              const k = ramp(f - itemAt(scene, i, 10, step), 0, 9, 0, 1, "enter");
              return (
                <div key={i} style={{ display: "flex", alignItems: "baseline", gap: 30, marginTop: 20, opacity: k, transform: `translateX(${((1 - k) * -50).toFixed(1)}px)` }}>
                  <span style={{ fontFamily: HEAD, fontWeight: 600, fontSize: 60, color: NOIR.red, width: 60 }}>{i + 1}</span>
                  <span style={{ fontFamily: TYPE, fontSize: fitFont(it, 60, 40, 30), color: NOIR.paper, lineHeight: 1.25 }}>{it}</span>
                </div>
              );
            })}
          </>
        ) : (
          <>
            <div style={big(heading, 150, 20)}>
              <KineticText text={heading} delay={4} />
            </div>
            <RedBar delay={10} w={320} />
          </>
        )}
      </div>
    </AbsoluteFill>
  );
};

/** Etiqueta de dossiê (data, hora, dia): só quando o roteiro pede. */
const Tag: React.FC<{ text: string }> = ({ text }) => {
  const { vertical } = useLayout();
  const f = useCurrentFrame();
  const shown = Math.ceil(ramp(f, 4, 4 + text.length * 1.4) * text.length);
  return (
    <div style={{ position: "absolute", left: vertical ? 60 : 72, top: vertical ? 210 : 62, fontFamily: TYPE, fontSize: vertical ? 50 : 46, color: NOIR.paper, borderLeft: `10px solid ${NOIR.red}`, padding: "8px 26px 2px", background: "rgba(0,0,0,0.6)", letterSpacing: 2 }}>
      {text.slice(0, shown)}
      <span style={{ opacity: 0 }}>{text.slice(shown)}</span>
    </div>
  );
};

const Scene: React.FC<{ scene: RenderScene; video: VideoProps }> = ({ scene, video }) => {
  const raw = scene.visual.stick;
  // o narrador espantalho e a lembrança em sépia são de outro mundo: aqui viram cena normal
  const s = raw ? { ...raw, narrator: false, flashback: false } : null;
  const card = scene.visual.type !== "stick";
  const tag = s ? [s.label?.toUpperCase(), s.clock].filter(Boolean).join(" · ") : "";
  return (
    <AbsoluteFill style={{ background: NOIR.black }}>
      {card ? (
        <>
          <Blinds />
          <Card scene={scene} />
        </>
      ) : (
        <StickWorld scene={scene} s={s ?? DEFAULT_STICK} dyn={video.edit?.dynamics ?? 0} noir />
      )}
      {!card && tag && <Tag text={tag} />}
      <NoirGrain />
    </AbsoluteFill>
  );
};

export const noir: StyleDef = {
  particles: "nenhuma",
  ownCamera: true,
  background: NOIR.black,
  nativeVertical: true,
  shortCaptionY: 0.2,
  shortFont: HEAD,
  accent: NOIR.red,
  Scene: (p) => (p.video.cine ? <CineScene {...p} /> : <Scene {...p} />),
  Captions: ({ captions }) => (
    <Captions
      captions={captions}
      render={(t) => (
        <AbsoluteFill style={{ justifyContent: "flex-end", alignItems: "center", paddingBottom: 46 }}>
          <div style={{ fontFamily: HEAD, fontWeight: 600, fontSize: 50, color: NOIR.paper, background: "rgba(5,5,7,0.86)", borderBottom: `6px solid ${NOIR.red}`, padding: "6px 34px 10px", maxWidth: 1600, textAlign: "center", lineHeight: 1.25 }}>{t}</div>
        </AbsoluteFill>
      )}
    />
  ),
};
