// Template de thumbnail (1280x720) — um layout por preset do molde. Renderizado com renderStill pelo worker.
import React from "react";
import { AbsoluteFill, Img } from "remotion";
import type { ThumbnailProps } from "../types";

const W = 1280;
const H = 720;
const HEAVY = '"Segoe UI Black", "Arial Black", Impact, "Segoe UI", sans-serif';
const CLEAN = '"Segoe UI Semibold", "Segoe UI", "Helvetica Neue", Arial, sans-serif';

/** Quebra o texto em 1–3 linhas e escolhe o maior tamanho de fonte que cabe na caixa. */
export function fitLines(
  text: string,
  boxW: number,
  boxH: number,
  opts: { maxLines?: number; charW?: number; lineH?: number; maxSize?: number } = {},
) {
  const { maxLines = 3, charW = 0.62, lineH = 1.02, maxSize = 220 } = opts;
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return { lines: [] as string[], size: 10 };
  let best = { lines: [text], size: 0 };
  for (let n = 1; n <= Math.min(maxLines, words.length); n++) {
    // divide as palavras em n linhas o mais equilibradas possível
    const target = words.join(" ").length / n;
    const lines: string[] = [];
    let cur = "";
    for (const w of words) {
      const cand = cur ? `${cur} ${w}` : w;
      if (cur && cand.length > target && lines.length < n - 1) {
        // fica na linha atual se ultrapassar pouco; senão quebra
        if (cand.length - target < target - cur.length) {
          lines.push(cand);
          cur = "";
        } else {
          lines.push(cur);
          cur = w;
        }
      } else cur = cand;
    }
    if (cur) lines.push(cur);
    const longest = Math.max(...lines.map((l) => l.length));
    const size = Math.min(maxSize, boxW / (longest * charW), boxH / (lines.length * lineH));
    if (size > best.size) best = { lines, size };
  }
  return { lines: best.lines, size: Math.floor(best.size) };
}

const norm = (w: string) => w.toUpperCase().replace(/[^\p{L}\p{N}%$€£]/gu, "");

/** Pinta de `accent` as palavras que estão em `highlight`. */
const Words: React.FC<{ line: string; highlight: string; accent: string }> = ({ line, highlight, accent }) => {
  const hl = new Set(highlight.split(/\s+/).map(norm).filter(Boolean));
  return (
    <>
      {line.split(" ").map((w, i) => (
        <span key={i} style={{ color: hl.has(norm(w)) ? accent : undefined }}>
          {i > 0 ? " " : ""}
          {w}
        </span>
      ))}
    </>
  );
};

const BigText: React.FC<{
  text: string;
  highlight: string;
  accent: string;
  boxW: number;
  boxH: number;
  align?: "left" | "center";
  font?: string;
  stroke?: boolean;
  maxSize?: number;
}> = ({ text, highlight, accent, boxW, boxH, align = "left", font = HEAVY, stroke = true, maxSize }) => {
  const upper = text.toUpperCase();
  const { lines, size } = fitLines(upper, boxW, boxH, { charW: font === HEAVY ? 0.7 : 0.6, maxSize });
  return (
    <div
      style={{
        width: boxW,
        fontFamily: font,
        fontWeight: 900,
        fontSize: size,
        lineHeight: 1.02,
        color: "#fff",
        textAlign: align,
        letterSpacing: font === HEAVY ? -1 : 0,
        WebkitTextStroke: stroke ? `${Math.max(4, Math.round(size * 0.06))}px #000` : undefined,
        paintOrder: "stroke fill",
        textShadow: stroke ? `0 ${Math.round(size * 0.05)}px ${Math.round(size * 0.12)}px rgba(0,0,0,0.65)` : "0 4px 18px rgba(0,0,0,0.35)",
      }}
    >
      {lines.map((l, i) => (
        <div key={i} style={{ whiteSpace: "nowrap" }}>
          <Words line={l} highlight={highlight} accent={accent} />
        </div>
      ))}
    </div>
  );
};

const Photo: React.FC<{ src: string | null; style?: React.CSSProperties }> = ({ src, style }) =>
  src ? (
    <Img src={src} delayRenderTimeoutInMilliseconds={60_000} style={{ width: "100%", height: "100%", objectFit: "cover", ...style }} />
  ) : (
    <div style={{ width: "100%", height: "100%", background: "radial-gradient(circle at 30% 30%, #3a3f4d, #0b0c10 75%)", ...style }} />
  );

const Tag: React.FC<{ text: string; accent: string; style?: React.CSSProperties }> = ({ text, accent, style }) =>
  text ? (
    <div
      style={{
        display: "inline-block",
        background: accent,
        color: "#000",
        fontFamily: HEAVY,
        fontWeight: 900,
        fontSize: 40,
        padding: "8px 22px",
        borderRadius: 10,
        textTransform: "uppercase",
        boxShadow: "0 6px 20px rgba(0,0,0,0.45)",
        whiteSpace: "nowrap",
        ...style,
      }}
    >
      {text}
    </div>
  ) : null;

// ───────────────────────── presets ─────────────────────────

const Impacto: React.FC<ThumbnailProps> = (p) => (
  <AbsoluteFill>
    <Photo src={p.imageUrl} style={{ transform: "scale(1.04)", filter: "saturate(1.25) contrast(1.1)" }} />
    <AbsoluteFill style={{ background: "linear-gradient(90deg, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0.55) 48%, rgba(0,0,0,0) 78%)", opacity: p.focus?.[0] ? 0.6 : 1 }} />
    <AbsoluteFill style={{ boxShadow: p.focus?.[0] ? undefined : "inset 0 0 160px rgba(0,0,0,0.7)" }} />
    <div style={{ position: "absolute", left: 56, top: 50, bottom: 50, display: "flex", flexDirection: "column", justifyContent: "center", gap: 24 }}>
      {p.subText && <Tag text={p.subText} accent={p.accent} style={{ alignSelf: "flex-start" }} />}
      <BigText text={p.text} highlight={p.highlight} accent={p.accent} boxW={p.focus?.[0] ? 700 : 800} boxH={p.subText ? 480 : 580} />
    </div>
  </AbsoluteFill>
);

const Minimalista: React.FC<ThumbnailProps> = (p) => (
  <AbsoluteFill style={{ background: "linear-gradient(135deg, #101216 0%, #1d2129 100%)" }}>
    <div
      style={{
        position: "absolute",
        right: -60,
        top: 70,
        width: 640,
        height: 580,
        borderRadius: 40,
        overflow: "hidden",
        boxShadow: "0 30px 80px rgba(0,0,0,0.6)",
        transform: "rotate(-3deg)",
      }}
    >
      <Photo src={p.imageUrl} />
    </div>
    <div style={{ position: "absolute", left: 64, top: 0, bottom: 0, display: "flex", flexDirection: "column", justifyContent: "center", gap: 28 }}>
      <div style={{ width: 120, height: 14, borderRadius: 7, background: p.accent }} />
      <BigText text={p.text} highlight={p.highlight} accent={p.accent} boxW={600} boxH={460} font={CLEAN} stroke={false} />
      {p.subText && <div style={{ fontFamily: CLEAN, fontSize: 38, color: "#b9c0cc", textTransform: "uppercase", letterSpacing: 3 }}>{p.subText}</div>}
    </div>
  </AbsoluteFill>
);

const Comparacao: React.FC<ThumbnailProps> = (p) => {
  const label = (t: string, side: "left" | "right") =>
    t ? (
      <div style={{ position: "absolute", top: 36, [side]: 36 }}>
        <Tag text={t} accent={side === "left" ? "#ffffff" : p.accent} />
      </div>
    ) : null;
  return (
    <AbsoluteFill style={{ background: "#000" }}>
      <div style={{ position: "absolute", left: 0, top: 0, width: W / 2, height: H, overflow: "hidden", filter: "saturate(0.6) brightness(0.85)" }}>
        <Photo src={p.imageUrl} style={p.focus?.[0] ? { objectPosition: "88% 50%" } : undefined} />
      </div>
      <div style={{ position: "absolute", right: 0, top: 0, width: W / 2, height: H, overflow: "hidden", filter: "saturate(1.3) contrast(1.08)" }}>
        <Photo src={p.image2Url ?? p.imageUrl} style={p.focus?.[p.image2Url ? 1 : 0] ? { objectPosition: "88% 50%" } : undefined} />
      </div>
      <div style={{ position: "absolute", left: W / 2 - 5, top: 0, width: 10, height: H, background: p.accent }} />
      <AbsoluteFill style={{ background: "linear-gradient(0deg, rgba(0,0,0,0.88) 0%, rgba(0,0,0,0) 45%)" }} />
      {label(p.leftLabel, "left")}
      {label(p.rightLabel, "right")}
      <div
        style={{
          position: "absolute",
          left: W / 2 - 80,
          top: H / 2 - 150,
          width: 160,
          height: 160,
          borderRadius: "50%",
          background: p.accent,
          border: "8px solid #000",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontFamily: HEAVY,
          fontSize: 72,
          fontWeight: 900,
          color: "#000",
        }}
      >
        VS
      </div>
      <div style={{ position: "absolute", left: 40, right: 40, bottom: 30, display: "flex", justifyContent: "center" }}>
        <BigText text={p.text} highlight={p.highlight} accent={p.accent} boxW={1200} boxH={220} align="center" />
      </div>
    </AbsoluteFill>
  );
};

const Numero: React.FC<ThumbnailProps> = (p) => {
  const num = p.bigNumber || p.text.split(" ")[0];
  const size = Math.round(Math.min(360, 1150 / Math.max(2, num.length * 0.68)));
  return (
    <AbsoluteFill>
      <Photo src={p.imageUrl} style={{ filter: "brightness(0.55) saturate(1.1)" }} />
      <AbsoluteFill style={{ background: "radial-gradient(circle at 35% 50%, rgba(0,0,0,0) 0%, rgba(0,0,0,0.6) 75%)" }} />
      <div style={{ position: "absolute", left: 56, top: 30, right: 56, bottom: 40, display: "flex", flexDirection: "column", justifyContent: "center", gap: 6 }}>
        <div
          style={{
            fontFamily: HEAVY,
            fontWeight: 900,
            fontSize: size,
            lineHeight: 0.95,
            color: p.accent,
            WebkitTextStroke: `${Math.round(size * 0.04)}px #000`,
            paintOrder: "stroke fill",
            textShadow: "0 14px 40px rgba(0,0,0,0.7)",
            letterSpacing: -4,
            whiteSpace: "nowrap",
          }}
        >
          {num}
        </div>
        <BigText text={p.text} highlight={p.highlight} accent={p.accent} boxW={1100} boxH={Math.max(160, 620 - size)} maxSize={130} />
      </div>
    </AbsoluteFill>
  );
};

const LAYOUTS = { impacto: Impacto, minimalista: Minimalista, comparacao: Comparacao, numero: Numero } as const;

export const Thumbnail: React.FC<ThumbnailProps> = (p) => {
  const Layout = LAYOUTS[p.preset] ?? Impacto;
  return (
    <AbsoluteFill style={{ background: "#000", overflow: "hidden" }}>
      <Layout {...p} />
    </AbsoluteFill>
  );
};

export const sampleThumbnail: ThumbnailProps = {
  preset: "impacto",
  text: "Mais caro que ouro",
  highlight: "ouro",
  subText: "Ultramarino",
  bigNumber: "",
  leftLabel: "",
  rightLabel: "",
  accent: "#ffd400",
  imageUrl: null,
  image2Url: null,
};
