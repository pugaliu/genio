// Estilo "quadro a quadro": animação feita à mão, desenhada em papel. Tudo anda a ~10 quadros por segundo (como
// stop-motion/animação tradicional), os contornos "fervem" (tremem um pouco a cada quadro), as fotos viram desenho a
// lápis numa folha presa com fita, o texto é escrito à mão e as listas ganham um ✓ riscado na hora.
import React from "react";
import { AbsoluteFill, Img, interpolate, random } from "remotion";
import { useCurrentFrame } from "../clock";
import { loadFont as loadKalam } from "@remotion/google-fonts/Kalam";
import { loadFont as loadGaegu } from "@remotion/google-fonts/Gaegu";
import { Captions, countUp, fitFont, itemAt, statSpan, useLayout } from "../common";
import type { RenderScene, VideoProps } from "../types";
import type { StyleDef } from "./index";

const { fontFamily: HAND } = loadKalam("normal", { weights: ["700"], subsets: ["latin", "latin-ext"] });
const { fontFamily: SCRIBBLE } = loadGaegu("normal", { weights: ["700"], subsets: ["latin"] });

const GRAPHITE = "#2b2a28";
const RED = "#d64532";
const BLUE = "#2f5fb3";
const STEP = 3; // 30 fps ÷ 3 = 10 desenhos por segundo

/** Quadro "segurado" (anima de 3 em 3 frames, como desenho à mão). */
export function useStepFrame(step = STEP) {
  const frame = useCurrentFrame();
  return Math.floor(frame / step) * step;
}

/** Tremidinha do desenho: muda a cada quadro desenhado. */
function jitter(seed: string, f: number, amp = 2) {
  return { x: (random(`${seed}x${f}`) - 0.5) * amp * 2, y: (random(`${seed}y${f}`) - 0.5) * amp * 2, r: (random(`${seed}r${f}`) - 0.5) * amp * 0.6 };
}

/** Retângulo desenhado à mão (contorno que "ferve"). */
const RoughBox: React.FC<{ w: number; h: number; seed: string; color?: string; width?: number; fill?: string }> = ({ w, h, seed, color = GRAPHITE, width = 6, fill = "none" }) => {
  const f = useStepFrame();
  const j = (k: string) => (random(`${seed}${k}${f}`) - 0.5) * 10;
  const d = `M${j("a")} ${j("b")} L${w + j("c")} ${j("d")} L${w + j("e")} ${h + j("f")} L${j("g")} ${h + j("h")} Z`;
  const d2 = `M${j("i") + 4} ${j("k") + 3} L${w + j("l") - 3} ${j("m") + 5} L${w + j("n") - 2} ${h + j("o") - 4} L${j("p") + 3} ${h + j("q") - 2} Z`;
  return (
    <svg width={w} height={h} style={{ position: "absolute", left: 0, top: 0, overflow: "visible" }}>
      <path d={d} fill={fill} stroke={color} strokeWidth={width} strokeLinejoin="round" strokeLinecap="round" />
      <path d={d2} fill="none" stroke={color} strokeWidth={width * 0.45} opacity={0.6} strokeLinejoin="round" />
    </svg>
  );
};

const Paper: React.FC<{ scene: RenderScene }> = ({ scene }) => {
  const f = useStepFrame();
  // grão do papel muda a cada quadro (como folhas diferentes de animação)
  const gx = Math.floor(random(`${scene.id}g${f}`) * 40);
  const gy = Math.floor(random(`${scene.id}h${f}`) * 40);
  return (
    <AbsoluteFill style={{ background: "#f6f1e4" }}>
      <AbsoluteFill
        style={{
          backgroundImage:
            "repeating-radial-gradient(circle at 30% 40%, rgba(80,60,30,0.05) 0 1px, transparent 1px 4px), repeating-linear-gradient(115deg, rgba(0,0,0,0.018) 0 2px, transparent 2px 7px)",
          backgroundPosition: `${gx}px ${gy}px`,
        }}
      />
      <AbsoluteFill style={{ background: "radial-gradient(ellipse at center, transparent 55%, rgba(120,90,40,0.22) 100%)" }} />
    </AbsoluteFill>
  );
};

/** Entrada "desenhando": aparece em poucos quadros (sem suavizar). */
function useDraw(delay: number, frames = 9) {
  const f = useStepFrame();
  return interpolate(f - delay, [0, frames], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
}

const Sketch: React.FC<{ scene: RenderScene; label?: string }> = ({ scene, label }) => {
  const { vertical } = useLayout();
  const f = useStepFrame();
  const p = useDraw(0, 6);
  const j = jitter(scene.id, f, 2.5);
  const w = vertical ? 900 : 1160;
  const h = vertical ? 1050 : 660;
  return (
    <div
      style={{
        position: "absolute",
        left: (vertical ? 1080 : 1920) / 2 - w / 2 + j.x,
        top: (vertical ? 300 : 120) + j.y,
        width: w,
        height: h,
        transform: `rotate(${j.r - 0.6}deg) scale(${0.92 + p * 0.08})`,
        opacity: p,
      }}
    >
      <div style={{ position: "absolute", inset: 0, overflow: "hidden", background: "#fffdf6" }}>
        {scene.imageUrl && (
          <Img
            src={scene.imageUrl}
            delayRenderTimeoutInMilliseconds={120_000}
            style={{
              width: "100%",
              height: "100%",
              objectFit: "cover",
              // vira "desenho a lápis": cinza, contraste alto e clareado, misturado ao papel
              filter: "grayscale(1) contrast(1.6) brightness(1.15)",
              mixBlendMode: "multiply",
              transform: `scale(${1.04 + (f % 6 === 0 ? 0.004 : 0)})`,
            }}
          />
        )}
        {/* hachuras de lápis por cima */}
        <AbsoluteFill style={{ backgroundImage: "repeating-linear-gradient(45deg, rgba(40,40,40,0.07) 0 2px, transparent 2px 9px)", mixBlendMode: "multiply" }} />
      </div>
      <RoughBox w={w} h={h} seed={scene.id + "b"} width={7} />
      {/* fita */}
      <div style={{ position: "absolute", left: w / 2 - 90, top: -26, width: 180, height: 50, background: "rgba(240,225,160,0.75)", transform: `rotate(${-3 + j.r}deg)` }} />
      {label && (
        <div style={{ position: "absolute", left: 20, right: 20, bottom: -88, textAlign: "center", fontFamily: HAND, fontSize: fitFont(label, 64, 40, 30), color: GRAPHITE, transform: `translate(${j.y}px, ${j.x}px)` }}>
          {label}
        </div>
      )}
    </div>
  );
};

/** Texto escrito à mão, letra a letra tremendo. */
const HandText: React.FC<{ text: string; seed: string; size: number; color?: string; delay?: number; font?: string }> = ({ text, seed, size, color = GRAPHITE, delay = 0, font = HAND }) => {
  const f = useStepFrame();
  const shown = Math.ceil(interpolate(f - delay, [0, Math.max(6, text.length * 0.9)], [0, text.length], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }));
  // agrupa as letras por palavra (a quebra de linha acontece entre palavras, nunca no meio)
  const parts = text.split(" ");
  const words = parts.map((w, wi) => ({ w, start: parts.slice(0, wi).reduce((n, x) => n + Array.from(x).length + 1, 0) }));
  return (
    <span style={{ fontFamily: font, fontSize: size, color, lineHeight: 1.15 }}>
      {words.map(({ w, start }, wi) => (
        <React.Fragment key={wi}>
          <span style={{ display: "inline-block", whiteSpace: "nowrap" }}>
            {Array.from(w).map((ch, k) => {
              const i = start + k;
              const j = jitter(`${seed}${i}`, f, 1.6);
              return (
                <span key={k} style={{ display: "inline-block", transform: `translate(${j.x}px, ${j.y}px) rotate(${j.r * 2}deg)`, opacity: i < shown ? 1 : 0 }}>
                  {ch}
                </span>
              );
            })}
          </span>
          {wi < words.length - 1 ? " " : ""}
        </React.Fragment>
      ))}
    </span>
  );
};

/** Traço desenhado aos poucos (risco embaixo do título, ✓ da lista, círculo do número). */
const DrawnPath: React.FC<{ d: string; len: number; delay: number; color?: string; width?: number; w: number; h: number; style?: React.CSSProperties }> = ({ d, len, delay, color = RED, width = 8, w, h, style }) => {
  const p = useDraw(delay, 9);
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ overflow: "visible", ...style }}>
      <path d={d} fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={len} strokeDashoffset={len * (1 - p)} />
    </svg>
  );
};

/** Círculo de caneta desenhado em volta do número (ocupa o contêiner inteiro). */
const DrawnCircle: React.FC<{ delay: number }> = ({ delay }) => {
  const p = useDraw(delay, 9);
  const len = 1700;
  return (
    <path
      d="M40 120 C 20 30, 300 0, 520 30 C 660 60, 650 210, 400 240 C 170 260, 20 210, 50 110"
      fill="none"
      stroke={RED}
      strokeWidth={9}
      strokeLinecap="round"
      strokeDasharray={len}
      strokeDashoffset={len * (1 - p)}
    />
  );
};

const Title: React.FC<{ text: string; seed: string; max?: number }> = ({ text, seed, max = 120 }) => {
  const { vertical } = useLayout();
  const size = fitFont(text, vertical ? max * 0.8 : max, 54, 22);
  return (
    <div style={{ textAlign: "center", maxWidth: vertical ? 940 : 1550 }}>
      <HandText text={text} seed={seed} size={size} />
      <div style={{ display: "flex", justifyContent: "center", marginTop: 6 }}>
        <DrawnPath d="M10 20 C 200 4, 420 34, 610 12" len={640} delay={Math.min(30, text.length)} w={620} h={36} />
      </div>
    </div>
  );
};

const Scene: React.FC<{ scene: RenderScene; video: VideoProps }> = ({ scene }) => {
  const { vertical, pad } = useLayout();
  const f = useStepFrame();
  const v = scene.visual;
  const t = v.type;
  const photo = (t === "stock_image" || t === "map" || t === "stick") && scene.imageUrl;
  const items = (v.items ?? []).slice(0, 6);
  const step = Math.max(9, Math.floor((scene.speechFrames * 0.6) / Math.max(1, items.length)));
  const statP = interpolate(f, statSpan(scene, 6, 45), [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <AbsoluteFill>
      <Paper scene={scene} />
      {photo && <Sketch scene={scene} label={t === "map" ? `→ ${v.place || v.heading || ""}` : v.heading} />}
      {(t === "text_card" || ((t === "stock_image" || t === "stick" || t === "map") && !scene.imageUrl)) && (
        <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", padding: pad }}>
          <Title text={v.heading || v.place || scene.chapterTitle} seed={scene.id} />
        </AbsoluteFill>
      )}
      {t === "list" && (
        <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", padding: vertical ? "0 60px 260px" : "0 200px" }}>
          {v.heading && (
            <div style={{ marginBottom: 30 }}>
              <Title text={v.heading} seed={scene.id + "h"} max={90} />
            </div>
          )}
          <div style={{ display: "flex", flexDirection: "column", gap: 22, alignItems: "flex-start" }}>
            {items.map((it, i) => (
              <div key={i} style={{ display: "flex", alignItems: "center", gap: 26, opacity: f >= itemAt(scene, i, 8, step) ? 1 : 0 }}>
                <div style={{ position: "relative", width: 70, height: 70 }}>
                  <RoughBox w={70} h={70} seed={`${scene.id}c${i}`} width={5} />
                  <DrawnPath d="M10 38 L28 60 L66 4" len={110} delay={itemAt(scene, i, 8, step) + 6} w={70} h={70} style={{ position: "absolute", left: 4, top: -6 }} width={10} />
                </div>
                <HandText text={it} seed={`${scene.id}i${i}`} size={fitFont(it, 64, 40, 26)} delay={itemAt(scene, i, 8, step)} />
              </div>
            ))}
          </div>
        </AbsoluteFill>
      )}
      {t === "stat" && (
        <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", padding: pad }}>
          <div style={{ position: "relative", padding: "40px 90px", display: "inline-block" }}>
            <div style={{ fontFamily: SCRIBBLE, fontSize: vertical ? 220 : 280, color: GRAPHITE, lineHeight: 1, transform: `rotate(${jitter(scene.id, f, 1).r}deg)` }}>{countUp(v.statValue || "", statP)}</div>
            <svg viewBox="0 0 640 260" preserveAspectRatio="none" style={{ position: "absolute", left: 0, top: 0, width: "100%", height: "100%", overflow: "visible" }}>
              <DrawnCircle delay={30} />
            </svg>
          </div>
          {v.statLabel && (
            <div style={{ marginTop: 40, maxWidth: vertical ? 920 : 1400, textAlign: "center" }}>
              <HandText text={v.statLabel} seed={scene.id + "sl"} size={fitFont(v.statLabel, 60, 38, 36)} color={BLUE} delay={12} />
            </div>
          )}
        </AbsoluteFill>
      )}
      {t === "quote" && (
        <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", padding: vertical ? "0 60px 300px" : "0 200px" }}>
          <div style={{ textAlign: "center", maxWidth: vertical ? 940 : 1400 }}>
            <HandText text={`“${v.quoteText || v.heading || ""}”`} seed={scene.id + "q"} size={fitFont(v.quoteText || "", 76, 44, 70)} color={BLUE} />
            {v.quoteAuthor && (
              <div style={{ marginTop: 30 }}>
                <HandText text={`— ${v.quoteAuthor}`} seed={scene.id + "a"} size={46} delay={20} />
              </div>
            )}
          </div>
        </AbsoluteFill>
      )}
      {scene.isChapterStart && (
        <div style={{ position: "absolute", left: vertical ? 60 : 80, top: vertical ? 110 : 50, maxWidth: vertical ? 940 : 900 }}>
          <HandText text={`${scene.chapterIndex + 1}. ${scene.chapterTitle}`} seed={scene.id + "ch"} size={vertical ? 50 : 54} color={RED} />
        </div>
      )}
    </AbsoluteFill>
  );
};

const Caption: React.FC<{ text: string }> = ({ text }) => {
  const f = useStepFrame();
  const j = jitter(text.slice(0, 8), f, 1.2);
  return (
    <AbsoluteFill style={{ justifyContent: "flex-end", alignItems: "center", paddingBottom: 54 }}>
      <div style={{ position: "relative", fontFamily: HAND, fontSize: 48, color: GRAPHITE, background: "rgba(255,253,244,0.92)", padding: "8px 34px", maxWidth: 1600, textAlign: "center", lineHeight: 1.2, transform: `translate(${j.x}px, ${j.y}px) rotate(${j.r}deg)`, border: `4px solid ${GRAPHITE}`, borderRadius: "14px 6px 16px 8px" }}>
        {text}
      </div>
    </AbsoluteFill>
  );
};

export const quadro: StyleDef = {
  particles: "poeira",
  particleColor: "#3a3a3a",
  background: "#f6f1e4",
  nativeVertical: true,
  shortFont: HAND,
  accent: RED,
  shortCaptionY: 0.7,
  Scene,
  Captions: ({ captions }) => <Captions captions={captions} render={(t) => <Caption text={t} />} />,
};
