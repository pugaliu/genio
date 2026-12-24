// Estilo "livro pop-up": um livro aberto sobre a mesa. A página vira no começo de cada cena e a ilustração
// "levanta" da página como um recorte de papel (3D), com camadas de grama e nuvens de papel na frente.
// Texto na página da esquerda em letra de livro infantil. Nos Shorts vira uma página só, em pé.
import React from "react";
import { AbsoluteFill, Img, interpolate, random } from "remotion";
import { springOf } from "../ease";
import { useCurrentFrame, useVideoConfig } from "../clock";
import { KineticText } from "../motion";
import { loadFont as loadFredoka } from "@remotion/google-fonts/Fredoka";
import { loadFont as loadKalam } from "@remotion/google-fonts/Kalam";
import { Captions, countUp, fitFont, itemAt, statSpan, useLayout } from "../common";
import type { RenderScene, VideoProps } from "../types";
import type { StyleDef } from "./index";

const { fontFamily: FRED } = loadFredoka("normal", { weights: ["600"], subsets: ["latin", "latin-ext"] });
const { fontFamily: KALAM } = loadKalam("normal", { weights: ["400", "700"], subsets: ["latin", "latin-ext"] });

const INK = "#3a2a1a";
const PAGE = "#fbf3df";
const TABLE = "radial-gradient(ellipse at 50% 30%, #8a5d38, #5a3a20 70%, #3e2814)";

/** Mola: 0→1 com um leve "pulo" (o recorte levantando). */
function usePop(delay: number) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return springOf(frame - delay, fps, "paper");
}

/** Recorte de papel em pé (gira do deitado para o em pé, dobrando na base). */
const StandUp: React.FC<{ delay: number; children: React.ReactNode; style?: React.CSSProperties }> = ({ delay, children, style }) => {
  const p = usePop(delay);
  return (
    <div style={{ transformOrigin: "50% 100%", transform: `rotateX(${(1 - p) * 88}deg)`, opacity: interpolate(p, [0, 0.15], [0, 1], { extrapolateRight: "clamp" }), ...style }}>
      {children}
    </div>
  );
};

const PaperGrass: React.FC<{ color: string; seed: string; width: number }> = ({ color, seed, width }) => {
  const n = 14;
  const pts = Array.from({ length: n + 1 }, (_, i) => `${(i / n) * 100}% ${30 + random(`${seed}${i}`) * 55}%`).join(", ");
  return <div style={{ width, height: 120, background: color, clipPath: `polygon(0 100%, ${pts}, 100% 100%)`, filter: "drop-shadow(0 -3px 0 rgba(0,0,0,0.12))" }} />;
};

const Cloud: React.FC<{ x: number; y: number; s: number }> = ({ x, y, s }) => (
  <div style={{ position: "absolute", left: x, top: y, width: 220 * s, height: 90 * s, background: "#fff", borderRadius: 999, boxShadow: `${60 * s}px ${-30 * s}px 0 ${-10 * s}px #fff, ${-50 * s}px ${-14 * s}px 0 ${-18 * s}px #fff, 0 6px 0 rgba(0,0,0,0.08)` }} />
);

/** A página virando por cima no começo da cena. */
const PageTurn: React.FC<{ left: number; top: number; w: number; h: number }> = ({ left, top, w, h }) => {
  const frame = useCurrentFrame();
  const a = interpolate(frame, [0, 16], [0, -180], { extrapolateRight: "clamp" });
  if (frame > 16) return null;
  const shade = Math.abs(Math.sin((a * Math.PI) / 180));
  return (
    <div style={{ position: "absolute", left, top, width: w, height: h, transformOrigin: "0 50%", transform: `perspective(2400px) rotateY(${a}deg)`, background: PAGE, boxShadow: `inset ${-60 * shade}px 0 80px rgba(0,0,0,${0.25 * shade})`, zIndex: 20 }} />
  );
};

const Illustration: React.FC<{ scene: RenderScene; w: number; h: number }> = ({ scene, w, h }) => {
  const frame = useCurrentFrame();
  return (
    <div style={{ width: w, height: h, padding: 14, background: "#fff", borderRadius: 16, boxShadow: "0 18px 0 -6px rgba(0,0,0,0.18), 0 2px 0 #e9dcc0", position: "relative" }}>
      <div style={{ width: "100%", height: "100%", borderRadius: 10, overflow: "hidden", background: "#cfe6f5" }}>
        {scene.imageUrl && (
          <Img
            src={scene.imageUrl}
            delayRenderTimeoutInMilliseconds={120_000}
            style={{ width: "100%", height: "100%", objectFit: "cover", filter: "saturate(1.15)", transform: `scale(${1.05 + frame / 3000})` }}
          />
        )}
      </div>
    </div>
  );
};

const Scene: React.FC<{ scene: RenderScene; video: VideoProps }> = ({ scene }) => {
  const frame = useCurrentFrame();
  const { vertical } = useLayout();
  const v = scene.visual;
  const t = v.type;
  const photo = (t === "stock_image" || t === "map" || t === "stick") && !!scene.imageUrl;
  const statP = interpolate(frame, statSpan(scene, 12, 50), [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const items = (v.items ?? []).slice(0, 5);
  const spread = Math.max(8, Math.floor((scene.speechFrames * 0.6) / Math.max(1, items.length)));
  const page2 = usePop(4);

  // geometria do livro
  const book = vertical ? { x: 50, y: 170, w: 980, h: 1480 } : { x: 110, y: 90, w: 1700, h: 900 };
  const pageW = vertical ? book.w : book.w / 2;
  const right = vertical ? { x: book.x, y: book.y, w: book.w, h: book.h * 0.62 } : { x: book.x + pageW, y: book.y, w: pageW, h: book.h };
  const leftText = vertical ? { x: book.x + 60, y: book.y + book.h * 0.62, w: book.w - 120 } : { x: book.x + 70, y: book.y + 90, w: pageW - 140 };

  const heading = v.heading || (t === "quote" ? "" : scene.chapterTitle);
  const body = t === "quote" ? `“${v.quoteText || ""}”` : t === "stat" ? v.statLabel || "" : t === "map" ? v.place || "" : "";

  // conteúdo que "levanta" na página da direita (ou de cima, no vertical)
  const popW = right.w - (vertical ? 120 : 140);
  const popH = right.h - (vertical ? 260 : 300);
  let pop: React.ReactNode = null;
  if (photo) pop = <Illustration scene={scene} w={popW} h={popH} />;
  else if (t === "stat")
    pop = (
      <div style={{ fontFamily: FRED, fontSize: fitFont(v.statValue || "", vertical ? 220 : 240, 120, 5), color: "#e85d3f", textShadow: "0 6px 0 #b8432a, 0 12px 0 #8f321f, 0 20px 18px rgba(0,0,0,0.25)" }}>
        {countUp(v.statValue || "", statP)}
      </div>
    );
  else if (t === "quote")
    pop = (
      <div style={{ background: "#fff", border: `6px solid ${INK}`, borderRadius: 60, padding: "40px 60px", maxWidth: popW, fontFamily: FRED, fontSize: 120, color: "#e85d3f", lineHeight: 0.8 }}>“ ”</div>
    );
  else
    pop = (
      <div style={{ background: "#ffd166", border: `6px solid ${INK}`, borderRadius: 18, padding: "34px 50px", maxWidth: popW, transform: "rotate(-2deg)" }}>
        <div style={{ fontFamily: FRED, fontSize: fitFont(heading, 90, 50, 22), color: INK, textAlign: "center", lineHeight: 1.1 }}>
          <KineticText text={heading} delay={10} />
        </div>
      </div>
    );

  return (
    <AbsoluteFill style={{ background: TABLE, overflow: "hidden" }}>
      {/* sombra e borda do livro */}
      <div style={{ position: "absolute", left: book.x - 18, top: book.y - 14, width: book.w + 36, height: book.h + 40, background: "#7b2d26", borderRadius: 26, boxShadow: "0 40px 60px rgba(0,0,0,0.5)" }} />
      {/* páginas */}
      <div
        style={{
          position: "absolute",
          left: book.x,
          top: book.y,
          width: book.w,
          height: book.h,
          background: vertical
            ? PAGE
            : `linear-gradient(90deg, ${PAGE} 0%, ${PAGE} 46%, #e9dcbc 49.6%, #d9c9a4 50%, #e9dcbc 50.4%, ${PAGE} 54%, ${PAGE} 100%)`,
          borderRadius: 10,
          boxShadow: "inset 0 -10px 0 #efe3c4, inset 0 -14px 0 #e2d3ae",
        }}
      />
      {/* lado da ilustração: céu de papel + recorte que levanta */}
      <div style={{ position: "absolute", left: right.x + 30, top: right.y + 30, width: right.w - 60, height: right.h - 70, perspective: 1600, overflow: "visible" }}>
        <div style={{ position: "absolute", inset: 0, borderRadius: 14, background: "linear-gradient(#bfe3ff, #eaf6ff)", opacity: page2 }} />
        <Cloud x={40} y={40} s={0.8} />
        <Cloud x={right.w - 330} y={90} s={0.6} />
        <div style={{ position: "absolute", left: 0, right: 0, bottom: 40, display: "flex", justifyContent: "center", alignItems: "flex-end", perspective: 1400 }}>
          <StandUp delay={6}>{pop}</StandUp>
        </div>
        <div style={{ position: "absolute", left: -10, right: -10, bottom: 0, perspective: 1400 }}>
          <StandUp delay={14}>
            <PaperGrass color="#7cc36a" seed={scene.id + "g1"} width={right.w - 40} />
          </StandUp>
        </div>
        <div style={{ position: "absolute", left: -20, right: -20, bottom: -18, perspective: 1400 }}>
          <StandUp delay={20}>
            <PaperGrass color="#4f9a46" seed={scene.id + "g2"} width={right.w - 20} />
          </StandUp>
        </div>
        {t === "map" && (
          <div style={{ position: "absolute", left: "58%", top: "26%", perspective: 1000 }}>
            <StandUp delay={22}>
              <svg width="90" height="120" viewBox="0 0 24 32">
                <path d="M12 0C5.4 0 0 5.4 0 12c0 9 12 20 12 20s12-11 12-20C24 5.4 18.6 0 12 0z" fill="#e63946" stroke={INK} strokeWidth="1.2" />
                <circle cx="12" cy="12" r="5" fill="#fff" />
              </svg>
            </StandUp>
          </div>
        )}
      </div>
      {/* lado do texto */}
      <div style={{ position: "absolute", left: leftText.x, top: leftText.y, width: leftText.w }}>
        {scene.isChapterStart && !vertical && (
          <div style={{ fontFamily: FRED, fontSize: 30, letterSpacing: 6, color: "#b5651d", marginBottom: 18 }}>CAPÍTULO {scene.chapterIndex + 1}</div>
        )}
        {t === "list" ? (
          <>
            {heading && <div style={{ fontFamily: FRED, fontSize: vertical ? 54 : 62, color: INK, marginBottom: 24 }}>{heading}</div>}
            {items.map((it, i) => {
              const k = interpolate(frame - itemAt(scene, i, 10, spread), [0, 12], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
              return (
                <div
                  key={i}
                  style={{
                    fontFamily: KALAM,
                    fontWeight: 700,
                    fontSize: fitFont(it, vertical ? 46 : 50, 32, 30),
                    color: INK,
                    background: ["#ffd166", "#a8dadc", "#f4a3a8", "#b8e0a0", "#cdb4db"][i % 5],
                    borderRadius: "0 14px 14px 0",
                    padding: "12px 26px",
                    marginBottom: 16,
                    transform: `translateX(${(1 - k) * 120}px)`,
                    opacity: k,
                    boxShadow: "0 5px 0 rgba(0,0,0,0.15)",
                  }}
                >
                  {it}
                </div>
              );
            })}
          </>
        ) : (
          <>
            {heading && t !== "text_card" && (
              <div style={{ fontFamily: FRED, fontSize: fitFont(heading, vertical ? 64 : 70, 40, 24), color: INK, lineHeight: 1.1, marginBottom: 22 }}>{heading}</div>
            )}
            <div style={{ fontFamily: KALAM, fontSize: fitFont(body || scene.narration, vertical ? 44 : 46, 30, 140), color: "#5a4632", lineHeight: 1.45 }}>
              {(body || scene.narration).split("").slice(0, Math.max(0, Math.floor((frame - 8) * 3.2))).join("")}
            </div>
            {t === "quote" && v.quoteAuthor && <div style={{ fontFamily: FRED, fontSize: 36, color: "#b5651d", marginTop: 20 }}>— {v.quoteAuthor}</div>}
          </>
        )}
      </div>
      {!vertical && (
        <div style={{ position: "absolute", left: book.x + 70, top: book.y + book.h - 70, fontFamily: KALAM, fontSize: 30, color: "#a08a6a" }}>{scene.index * 2 + 1}</div>
      )}
      <PageTurn left={vertical ? book.x : book.x + pageW} top={book.y} w={pageW} h={book.h} />
      <AbsoluteFill style={{ background: "radial-gradient(ellipse at center, transparent 65%, rgba(0,0,0,0.35) 100%)", pointerEvents: "none" }} />
    </AbsoluteFill>
  );
};

const PaperStrip: React.FC<{ text: string }> = ({ text }) => (
  <AbsoluteFill style={{ justifyContent: "flex-end", alignItems: "center", paddingBottom: 22 }}>
    <div style={{ fontFamily: KALAM, fontWeight: 700, fontSize: 46, color: INK, background: "#fff7e0", border: `4px solid ${INK}`, borderRadius: 14, padding: "4px 30px", maxWidth: 1600, textAlign: "center", lineHeight: 1.25 }}>{text}</div>
  </AbsoluteFill>
);

export const popup: StyleDef = {
  particles: "brilhos",
  background: "#5a3a20",
  nativeVertical: true,
  shortCaptionY: 0.875,
  shortFont: FRED,
  accent: "#ffd166",
  Scene,
  Captions: ({ captions }) => <Captions captions={captions} render={(t) => <PaperStrip text={t} />} />,
};
