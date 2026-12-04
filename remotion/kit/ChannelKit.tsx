// Kit do canal (Fase 15): banner 2560x1440, foto de perfil 800x800 e marca d'água 150x150 (PNG transparente).
// Renderizados com renderStill (scripts/render-kit.ts). Texto e logo do banner ficam SEMPRE dentro da área segura
// (1235x338 no centro), que é o que aparece no celular; o resto é decoração que só a TV/PC mostram.
import React from "react";
import { AbsoluteFill, Img } from "remotion";
import type { KitRenderProps } from "../../lib/channelKitSchema";
import { fitLines } from "../thumbnail/Thumbnail";

const HEAVY = '"Segoe UI Black", "Arial Black", Impact, "Segoe UI", sans-serif';
const CLEAN = '"Segoe UI Semibold", "Segoe UI", "Helvetica Neue", Arial, sans-serif';

export const BANNER_W = 2560;
export const BANNER_H = 1440;
const SAFE_W = 1235;
const SAFE_H = 338;

/** Cor de texto legível (preto ou branco) sobre um fundo. */
function inkOn(bg: string): string {
  const v = [1, 3, 5].map((i) => parseInt(bg.slice(i, i + 2), 16) / 255);
  const lum = 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
  return lum > 0.55 ? "#0b0c10" : "#ffffff";
}
function contrast(a: string, b: string): number {
  const lum = (h: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => {
      const v = parseInt(h.slice(i, i + 2), 16) / 255;
      return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}
const alpha = (h: string, a: number) => `${h}${Math.round(Math.max(0, Math.min(1, a)) * 255).toString(16).padStart(2, "0")}`;
const norm = (w: string) => w.toUpperCase().replace(/[^\p{L}\p{N}%$€£]/gu, "");

const Headline: React.FC<{ text: string; highlight: string; color: string; accent: string; boxW: number; boxH: number; stroke: boolean }> = ({
  text,
  highlight,
  color,
  accent,
  boxW,
  boxH,
  stroke,
}) => {
  const upper = text.toUpperCase();
  const { lines, size } = fitLines(upper, boxW, boxH, { maxLines: 2, charW: 0.68, maxSize: 190 });
  const hl = new Set(highlight.split(/\s+/).map(norm).filter(Boolean));
  return (
    <div
      style={{
        fontFamily: HEAVY,
        fontWeight: 900,
        fontSize: size,
        lineHeight: 1.0,
        color,
        textAlign: "center",
        letterSpacing: -1,
        WebkitTextStroke: stroke ? `${Math.max(3, Math.round(size * 0.045))}px rgba(0,0,0,0.85)` : undefined,
        paintOrder: "stroke fill",
        textShadow: stroke ? `0 ${Math.round(size * 0.05)}px ${Math.round(size * 0.14)}px rgba(0,0,0,0.6)` : undefined,
      }}
    >
      {lines.map((l, i) => (
        <div key={i} style={{ whiteSpace: "nowrap" }}>
          {l.split(" ").map((w, j) => (
            <span key={j} style={{ color: hl.has(norm(w)) ? accent : undefined }}>
              {j > 0 ? " " : ""}
              {w}
            </span>
          ))}
        </div>
      ))}
    </div>
  );
};

/** Bloco de texto do banner, centralizado na área segura. */
const SafeText: React.FC<{ p: KitRenderProps; color: string; accent: string; stroke: boolean; badgeBg?: string }> = ({ p, color, accent, stroke, badgeBg }) => {
  const { banner } = p.spec;
  const hasTag = !!banner.tagline;
  const hasBadge = !!banner.badge;
  const headH = SAFE_H - (hasTag ? 78 : 0) - (hasBadge ? 70 : 0);
  const tagSize = Math.min(52, Math.floor(SAFE_W / Math.max(10, banner.tagline.length * 0.52)));
  const bg = badgeBg ?? accent;
  return (
    <div
      style={{
        position: "absolute",
        left: (BANNER_W - SAFE_W) / 2,
        top: (BANNER_H - SAFE_H) / 2,
        width: SAFE_W,
        height: SAFE_H,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 12,
      }}
    >
      {hasBadge && (
        <div
          style={{
            background: bg,
            color: inkOn(bg),
            fontFamily: HEAVY,
            fontWeight: 900,
            fontSize: 34,
            padding: "6px 22px",
            borderRadius: 999,
            textTransform: "uppercase",
            letterSpacing: 1,
            whiteSpace: "nowrap",
            boxShadow: "0 6px 18px rgba(0,0,0,0.35)",
          }}
        >
          {banner.badge}
        </div>
      )}
      <Headline text={banner.headline} highlight={banner.highlight} color={color} accent={accent} boxW={SAFE_W} boxH={headH} stroke={stroke} />
      {hasTag && (
        <div
          style={{
            fontFamily: CLEAN,
            fontWeight: 600,
            fontSize: tagSize,
            color,
            opacity: 0.92,
            textAlign: "center",
            whiteSpace: "nowrap",
            textShadow: stroke ? "0 3px 12px rgba(0,0,0,0.7)" : undefined,
          }}
        >
          {banner.tagline}
        </div>
      )}
    </div>
  );
};

const Photo: React.FC<{ src: string; style?: React.CSSProperties }> = ({ src, style }) => (
  <Img src={src} delayRenderTimeoutInMilliseconds={60_000} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", ...style }} />
);

// ───────────────────────── banner ─────────────────────────

const BannerFoto: React.FC<KitRenderProps> = (p) => {
  const c = p.spec.colors;
  return (
    <AbsoluteFill style={{ background: `linear-gradient(135deg, ${c.bg}, ${c.bg2})` }}>
      {p.imageUrl && <Photo src={p.imageUrl} style={{ filter: "saturate(1.15) contrast(1.05) brightness(0.8)" }} />}
      <AbsoluteFill style={{ background: `radial-gradient(ellipse 60% 45% at 50% 50%, ${alpha(c.bg, 0.55)} 0%, ${alpha(c.bg, 0.25)} 60%, ${alpha(c.bg, 0.05)} 100%)` }} />
      <AbsoluteFill style={{ boxShadow: "inset 0 0 420px rgba(0,0,0,0.75)" }} />
      {/* fio de destaque embaixo da área do PC */}
      <div style={{ position: "absolute", left: 0, right: 0, top: (BANNER_H + 423) / 2 - 14, height: 14, background: c.accent, opacity: 0.9 }} />
      <SafeText p={p} color={c.text} accent={c.accent} stroke />
    </AbsoluteFill>
  );
};

const BannerGradiente: React.FC<KitRenderProps> = (p) => {
  const c = p.spec.colors;
  const rings = [
    { x: 380, y: 300, r: 520, w: 60, o: 0.18 },
    { x: 2250, y: 1150, r: 640, w: 80, o: 0.15 },
    { x: 2050, y: 330, r: 220, w: 34, o: 0.35 },
    { x: 520, y: 1180, r: 180, w: 28, o: 0.3 },
  ];
  return (
    <AbsoluteFill style={{ background: `linear-gradient(120deg, ${c.bg} 0%, ${c.bg2} 100%)`, overflow: "hidden" }}>
      {p.imageUrl && <Photo src={p.imageUrl} style={{ opacity: 0.18, filter: "grayscale(0.4) blur(2px)", mixBlendMode: "screen" }} />}
      {rings.map((r, i) => (
        <div
          key={i}
          style={{
            position: "absolute",
            left: r.x - r.r,
            top: r.y - r.r,
            width: r.r * 2,
            height: r.r * 2,
            borderRadius: "50%",
            border: `${r.w}px solid ${alpha(c.accent, r.o)}`,
          }}
        />
      ))}
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <div
          key={`l${i}`}
          style={{ position: "absolute", left: 1500 + i * 70, top: -200, width: 18, height: 900, background: alpha(c.text, 0.05), transform: "rotate(30deg)" }}
        />
      ))}
      <SafeText p={p} color={c.text} accent={c.accent} stroke={false} />
    </AbsoluteFill>
  );
};

const BannerFaixa: React.FC<KitRenderProps> = (p) => {
  const c = p.spec.colors;
  const ink = inkOn(c.accent);
  // a faixa já é a cor de destaque: a palavra em destaque usa a cor do canal que mais aparece sobre a faixa
  const hl = [c.bg2, c.bg, c.text].filter((x) => x.toLowerCase() !== ink).sort((x, y) => contrast(y, c.accent) - contrast(x, c.accent))[0];
  const hlColor = hl && contrast(hl, c.accent) >= 2.5 ? hl : ink;
  return (
    <AbsoluteFill style={{ background: c.bg, overflow: "hidden" }}>
      {p.imageUrl && <Photo src={p.imageUrl} style={{ opacity: 0.35, filter: "grayscale(0.6) brightness(0.7)" }} />}
      <div
        style={{
          position: "absolute",
          left: -200,
          right: -200,
          top: BANNER_H / 2 - 250,
          height: 500,
          background: c.accent,
          transform: "rotate(-3deg)",
          boxShadow: "0 30px 80px rgba(0,0,0,0.5)",
        }}
      />
      <div style={{ position: "absolute", left: -200, right: -200, top: BANNER_H / 2 + 270, height: 26, background: c.bg2, transform: "rotate(-3deg)" }} />
      <SafeText p={p} color={ink} accent={hlColor} stroke={false} badgeBg={c.bg} />
    </AbsoluteFill>
  );
};

const BANNERS = { foto: BannerFoto, gradiente: BannerGradiente, faixa: BannerFaixa } as const;

export const ChannelBanner: React.FC<KitRenderProps> = (p) => {
  const Layout = BANNERS[p.spec.banner.layout] ?? BannerFoto;
  return (
    <AbsoluteFill style={{ background: "#000", overflow: "hidden" }}>
      <Layout {...p} imageUrl={p.spec.banner.photo ? p.imageUrl : null} />
    </AbsoluteFill>
  );
};

// ───────────────────────── foto de perfil (800x800, o YouTube mostra em círculo) ─────────────────────────

const Monogram: React.FC<{ text: string; size: number; color: string }> = ({ text, size, color }) => {
  const fs = Math.round(size * (text.length <= 1 ? 0.56 : text.length === 2 ? 0.42 : 0.32));
  return (
    <div style={{ fontFamily: HEAVY, fontWeight: 900, fontSize: fs, color, letterSpacing: -2, lineHeight: 1, textShadow: "0 8px 30px rgba(0,0,0,0.35)" }}>{text}</div>
  );
};

export const ChannelAvatar: React.FC<KitRenderProps> = (p) => {
  const c = p.spec.colors;
  const S = 800;
  if (p.spec.avatar.layout === "foto" && p.imageUrl) {
    return (
      <AbsoluteFill style={{ background: c.bg, overflow: "hidden" }}>
        <Photo src={p.imageUrl} style={{ transform: "scale(1.15)", filter: "saturate(1.2) contrast(1.05)" }} />
        <AbsoluteFill style={{ background: `radial-gradient(circle at 50% 50%, rgba(0,0,0,0) 40%, ${alpha(c.bg, 0.7)} 72%)` }} />
        <div
          style={{
            position: "absolute",
            left: S / 2 - 170,
            top: S / 2 + 60,
            width: 340,
            height: 200,
            borderRadius: 100,
            background: c.accent,
            border: `10px solid ${c.bg}`,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Monogram text={p.spec.avatar.monogram} size={300} color={inkOn(c.accent)} />
        </div>
      </AbsoluteFill>
    );
  }
  return (
    <AbsoluteFill style={{ background: `radial-gradient(circle at 35% 30%, ${c.bg2}, ${c.bg} 75%)`, alignItems: "center", justifyContent: "center" }}>
      <div style={{ position: "absolute", left: 56, top: 56, width: S - 112, height: S - 112, borderRadius: "50%", border: `30px solid ${c.accent}` }} />
      <Monogram text={p.spec.avatar.monogram} size={S - 200} color={c.text} />
    </AbsoluteFill>
  );
};

// ───────────────────────── marca d'água (150x150, PNG transparente) ─────────────────────────

export const ChannelWatermark: React.FC<KitRenderProps> = (p) => {
  const c = p.spec.colors;
  const isButton = p.spec.watermark.layout === "botao";
  const label = isButton ? p.spec.watermark.text || "SUBSCRIBE" : p.spec.avatar.monogram;
  const parts = isButton && label.length > 9 && label.includes("-") ? [label.slice(0, label.indexOf("-") + 1), label.slice(label.indexOf("-") + 1)] : [label];
  const longest = Math.max(...parts.map((x) => x.length));
  const fs = isButton ? Math.min(34, Math.floor(112 / Math.max(3, longest * 0.66))) : Math.round(150 * (label.length <= 2 ? 0.42 : 0.3));
  const bg = isButton ? c.accent : c.bg;
  return (
    <AbsoluteFill style={{ background: "transparent", alignItems: "center", justifyContent: "center" }}>
      <div
        style={{
          width: 146,
          height: 146,
          borderRadius: "50%",
          background: bg,
          border: `6px solid ${isButton ? "#ffffff" : c.accent}`,
          boxSizing: "border-box",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {isButton && <div style={{ width: 0, height: 0, borderTop: "14px solid transparent", borderBottom: "14px solid transparent", borderLeft: `22px solid ${inkOn(bg)}`, marginBottom: 6 }} />}
        {parts.map((t, i) => (
          <div key={i} style={{ fontFamily: HEAVY, fontWeight: 900, fontSize: fs, lineHeight: 1.05, color: isButton ? inkOn(bg) : c.text, whiteSpace: "nowrap" }}>
            {t}
          </div>
        ))}
      </div>
    </AbsoluteFill>
  );
};

export const sampleKit: KitRenderProps = {
  imageUrl: null,
  spec: {
    channelName: "Mistérios da História",
    banner: { layout: "gradiente", headline: "Mistérios da História", highlight: "História", tagline: "Os segredos que os livros não contam", badge: "Vídeo novo toda terça", photo: true },
    avatar: { layout: "monograma", monogram: "MH" },
    watermark: { layout: "botao", text: "INSCREVA-SE" },
    colors: { bg: "#14110f", bg2: "#3b2a1a", accent: "#ffb703", text: "#ffffff" },
    about: "Um canal sobre os mistérios da história.",
    keywords: [],
    playlists: [
      { title: "Comece por aqui", description: "" },
      { title: "Os mais vistos", description: "" },
      { title: "Novidades", description: "" },
    ],
  },
};
