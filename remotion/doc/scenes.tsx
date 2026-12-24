// Documentário com identidade de canal: câmera que nunca para, texto curto e grosso, uma cor de destaque e a linha-assinatura
// em toda cena. Só vídeos com `video.doc` passam por aqui; os antigos continuam com o visual de antes (styles/documentario.tsx).
import React from "react";
import { AbsoluteFill, Img, interpolate } from "remotion";
import { useCurrentFrame } from "../clock";
import { fitFont, itemAt, KenBurns, SANS, statSpan, statText, useAppear, useLayout } from "../common";
import { clamp, ramp } from "../ease";
import { paceProfile, scenePace } from "../pace";
import type { RenderScene, VideoProps } from "../types";
import { docTheme, rgba, type DocTheme } from "./look";
import { Punch, SignLine, loadDocFont } from "./parts";
import { Compare, Section, Terrain } from "./visuals";

type P = { scene: RenderScene; th: DocTheme };

/** Fundo das cenas de texto: a cor do canal, com a foto borrada quase sumindo e luz de um lado. */
const Back: React.FC<P> = ({ scene, th }) => {
  const frame = useCurrentFrame();
  const k = interpolate(frame, [0, scene.durationInFrames], [0, 1], clamp);
  return (
    <AbsoluteFill style={{ background: th.base }}>
      {scene.blurUrl && <Img src={scene.blurUrl} delayRenderTimeoutInMilliseconds={120_000} style={{ width: "100%", height: "100%", objectFit: "cover", opacity: 0.3, filter: "grayscale(0.7)", transform: `scale(${1.1 + k * 0.08})` }} />}
      <AbsoluteFill style={{ background: `radial-gradient(ellipse at ${28 + k * 8}% 26%, ${rgba(th.accent, 0.13)}, rgba(0,0,0,0) 52%), linear-gradient(160deg, ${rgba(th.base, 0.55)}, ${th.deep})` }} />
    </AbsoluteFill>
  );
};

/** Foto: a câmera nunca para e o plano geral vira detalhe por dissolvência (nada de corte seco no meio da foto). */
const Photo: React.FC<P & { zoom: number }> = ({ scene, th, zoom }) => {
  const frame = useCurrentFrame();
  const dur = scene.durationInFrames + 20;
  const shots = zoom > 0 && dur > 165 ? Math.min(3, Math.floor(dur / 120)) : 1;
  const len = dur / shots;
  const at = [["50% 34%", 1], ["32% 42%", 1.42], ["68% 38%", 1.32]] as const;
  return (
    <AbsoluteFill style={{ background: th.deep }}>
      {Array.from({ length: shots }, (_, i) => {
        const from = i * len;
        if (frame < from || frame > from + len + 14) return null;
        const [origin, k] = i === 0 ? at[0] : at[1 + ((scene.index + i) % 2)];
        return (
          <AbsoluteFill key={i} style={{ opacity: i ? ramp(frame, from, from + 14) : 1, transform: k > 1 ? `scale(${k})` : undefined, transformOrigin: origin }}>
            <KenBurns src={scene.imageUrl!} variant={scene.index + i} duration={dur} intensity={Math.max(0.6, zoom)} />
          </AbsoluteFill>
        );
      })}
      {/* todas as fotos passam pela mesma cor: épocas e câmeras diferentes parecem o mesmo filme */}
      <AbsoluteFill style={{ background: th.base, mixBlendMode: "color", opacity: 0.32 }} />
      <AbsoluteFill style={{ background: `linear-gradient(to top, ${rgba(th.deep, 0.94)} 0%, ${rgba(th.deep, 0.42)} 26%, rgba(0,0,0,0) 52%), radial-gradient(ellipse at 50% 42%, rgba(0,0,0,0) 52%, ${rgba(th.deep, 0.72)} 100%)` }} />
    </AbsoluteFill>
  );
};

const Grain: React.FC = () => {
  const frame = useCurrentFrame();
  const n = Math.floor(frame / 3) % 6;
  return (
    <svg width="100%" height="100%" style={{ position: "absolute", inset: 0, opacity: 0.1, mixBlendMode: "overlay" }}>
      <filter id="docgrain2">
        <feTurbulence type="fractalNoise" baseFrequency={0.8} numOctaves={2} seed={n} stitchTiles="stitch" />
        <feColorMatrix type="saturate" values="0" />
      </filter>
      <rect width="100%" height="100%" filter="url(#docgrain2)" />
    </svg>
  );
};

/** Texto curto sobre a foto, no terço de baixo, com a linha do canal. */
const OnPhoto: React.FC<P & { captions: boolean }> = ({ scene, th, captions }) => {
  const frame = useCurrentFrame();
  const { vertical, width, height } = useLayout();
  const text = scene.visual.punch!;
  return (
    <div style={{ position: "absolute", left: vertical ? 70 : 110, width: vertical ? width - 140 : 1300, ...(vertical ? { top: height * 0.2 } : { bottom: captions ? 200 : 110 }) }}>
      <Punch th={th} text={text} size={fitFont(text, vertical ? 124 : 132, 74, 14)} hit={scene.visual.punchWord} at={hitAt(scene)} dur={scene.durationInFrames} />
      <SignLine th={th} width={vertical ? 420 : 520} grow={ramp(frame, 6, 26)} opacity={1 - ramp(frame, scene.durationInFrames - 6, scene.durationInFrames + 4)} seed={scene.index} />
    </div>
  );
};
const hitAt = (s: RenderScene) => (s.on?.punch === undefined ? undefined : Math.max(2, s.on.punch * 30));

/** Cartela: a frase inteira no centro. Na 1ª cena ela já está lá no primeiro quadro (a pergunta vem antes da voz). */
const Card: React.FC<P & { text: string }> = ({ scene, th, text }) => {
  const frame = useCurrentFrame();
  const { pad, vertical } = useLayout();
  const first = scene.index === 0;
  const k = interpolate(frame, [0, scene.durationInFrames], [1, 1.06], clamp);
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", padding: pad, transform: `scale(${k})` }}>
      <Punch th={th} text={text} size={fitFont(text, vertical ? 140 : 168, 78, 26)} hit={scene.visual.punchWord} at={hitAt(scene)} now={first} align="center" dur={scene.durationInFrames} />
      <div style={{ marginTop: 34 }}>
        <SignLine th={th} width={vertical ? 520 : 760} grow={first ? 1 : ramp(frame, 8, 30)} seed={scene.index} />
      </div>
    </AbsoluteFill>
  );
};

const Quote: React.FC<P> = ({ scene, th }) => {
  const text = scene.visual.quoteText || scene.visual.heading || "";
  const { vertical } = useLayout();
  const frame = useCurrentFrame();
  const by = useAppear(26);
  return (
    <AbsoluteFill style={{ justifyContent: "center", padding: vertical ? "0 80px 280px" : "0 230px" }}>
      <div style={{ display: "flex", gap: 44 }}>
        <div style={{ width: 12, background: th.accent, transform: `scaleY(${ramp(frame, 0, 16)})`, transformOrigin: "50% 0" }} />
        <div style={{ flex: 1 }}>
          <div style={{ ...useAppear(6), fontFamily: th.font, fontWeight: th.weight === 800 ? 600 : th.weight, color: "white", fontSize: fitFont(text, 84, 46, 80) * th.k, lineHeight: 1.22 }}>“{text}”</div>
          {scene.visual.quoteAuthor && <div style={{ ...by, fontFamily: SANS, fontWeight: 600, color: th.accent, fontSize: 38, marginTop: 34 }}>{scene.visual.quoteAuthor}</div>}
        </div>
      </div>
    </AbsoluteFill>
  );
};

const List: React.FC<P> = ({ scene, th }) => {
  const frame = useCurrentFrame();
  const items = (scene.visual.items ?? []).slice(0, 6);
  const spread = Math.max(10, Math.floor((scene.speechFrames * 0.7) / Math.max(1, items.length)));
  const at = items.map((_, i) => itemAt(scene, i, 12, spread));
  const now = at.filter((a) => frame >= a).length - 1;
  const { vertical } = useLayout();
  return (
    <AbsoluteFill style={{ justifyContent: "center", padding: vertical ? "0 70px 280px" : "0 200px" }}>
      {scene.visual.heading && (
        <div style={{ marginBottom: 44 }}>
          <Punch th={th} text={scene.visual.heading} size={fitFont(scene.visual.heading, 104, 56, 22)} dur={scene.durationInFrames} />
          <SignLine th={th} width={520} grow={ramp(frame, 4, 24)} />
        </div>
      )}
      {items.map((it, i) => {
        const p = ramp(frame, at[i], at[i] + 14, 0, 1, "enter");
        return (
          <div key={i} style={{ display: "flex", alignItems: "center", gap: 30, padding: "14px 0", opacity: p * (i === now ? 1 : 0.62), transform: `translateX(${(1 - p) * -40}px)` }}>
            <div style={{ width: i === now ? 46 : 22, height: 12, background: i === now ? th.accent : th.edge, flexShrink: 0 }} />
            <div style={{ fontFamily: SANS, fontWeight: 600, color: "white", fontSize: fitFont(it, 58, 38, 36) }}>{it}</div>
          </div>
        );
      })}
    </AbsoluteFill>
  );
};

/** Número gigante com a explicação pequena embaixo ("Só 65 km" / "do mar à fronteira"). */
const Stat: React.FC<P> = ({ scene, th }) => {
  const frame = useCurrentFrame();
  const { vertical, width } = useLayout();
  const [a, b] = statSpan(scene, 6, 50);
  const value = scene.visual.statValue || "";
  const label = scene.visual.statLabel;
  const p = ramp(frame, a, b);
  const kick = frame >= b ? Math.exp(-(frame - b) / 6) : 0;
  const lab = useAppear(16);
  return (
    <AbsoluteFill style={{ justifyContent: "center", padding: vertical ? "0 70px 260px" : "0 160px 40px", transform: `scale(${interpolate(frame, [0, scene.durationInFrames], [1, 1.05], clamp)})` }}>
      <div style={{ fontFamily: th.font, fontWeight: th.weight, color: th.accent, fontSize: fitFont(value, vertical ? 330 : 420, 130, 6) * th.k, lineHeight: 1, whiteSpace: "nowrap", opacity: ramp(frame, 0, 8), transform: `scale(${1 + kick * 0.07})`, transformOrigin: "0 60%" }}>{statText(value, p)}</div>
      <SignLine th={th} width={vertical ? width - 140 : 1100} grow={p} seed={scene.index} />
      {label && <div style={{ ...lab, fontFamily: SANS, fontWeight: 600, color: "white", fontSize: fitFont(label, 62, 38, 44), maxWidth: 1400, marginTop: 14 }}>{label}</div>}
    </AbsoluteFill>
  );
};

const Chapter: React.FC<P> = ({ scene, th }) => {
  const frame = useCurrentFrame();
  const { vertical } = useLayout();
  const show = interpolate(frame, [8, 22, 112, 128], [0, 1, 1, 0], clamp);
  if (!scene.isChapterStart || scene.index === 0 || show <= 0 || vertical) return null;
  return (
    <div style={{ position: "absolute", left: 110, top: 84, opacity: show, display: "flex", alignItems: "center", gap: 26, transform: `translateX(${(1 - show) * -30}px)` }}>
      <div style={{ fontFamily: th.font, fontWeight: th.weight, fontSize: 120 * th.k, lineHeight: 1, color: th.accent }}>{scene.chapterIndex + 1}</div>
      <div style={{ fontFamily: SANS, fontWeight: 600, fontSize: 44, lineHeight: 1.15, color: "white", maxWidth: 900, textShadow: `0 2px 20px ${th.deep}` }}>{scene.chapterTitle}</div>
    </div>
  );
};

export const DocScene: React.FC<{ scene: RenderScene; video: VideoProps }> = ({ scene, video }) => {
  loadDocFont(video.doc!.font);
  const th = docTheme(video.doc!);
  const { vertical } = useLayout();
  const v = scene.visual;
  const t = v.type;
  const zoom = (video.edit?.zoom === "nenhum" ? 0 : video.edit?.zoom === "forte" ? 2 : 1) * paceProfile(scenePace(scene, video.edit?.pace ?? 3)).motion;
  const onPhoto = (t === "stock_image" || t === "map") && !!scene.imageUrl;
  const label = t === "map" ? v.place || v.heading : undefined;
  // a 1ª cena com pergunta: a frase vai no centro, sobre a foto escurecida
  const hook = scene.index === 0 && !!v.punch;
  const card = t === "text_card" ? v.punch || v.heading || scene.chapterTitle : !onPhoto && (t === "stock_image" || t === "map") ? v.punch || label || v.heading : hook && onPhoto ? v.punch : undefined;
  return (
    <AbsoluteFill style={{ background: th.deep }}>
      {onPhoto ? <Photo scene={scene} th={th} zoom={zoom} /> : <Back scene={scene} th={th} />}
      {hook && onPhoto && <AbsoluteFill style={{ background: rgba(th.deep, 0.5) }} />}
      <Grain />
      {card && <Card scene={scene} th={th} text={card} />}
      {onPhoto && !hook && v.punch && <OnPhoto scene={scene} th={th} captions={video.burnSubtitles} />}
      {onPhoto && !hook && !v.punch && label && <OnPhoto scene={{ ...scene, visual: { ...v, punch: label } }} th={th} captions={video.burnSubtitles} />}
      {t === "quote" && <Quote scene={scene} th={th} />}
      {t === "list" && <List scene={scene} th={th} />}
      {t === "stat" && <Stat scene={scene} th={th} />}
      {t === "compare" && <Compare scene={scene} th={th} />}
      {t === "section" && scene.visual.terrain && scene.visual.route && <Terrain scene={scene} th={th} captions={video.burnSubtitles} />}
      {t === "section" && !scene.visual.terrain && <Section scene={scene} th={th} captions={video.burnSubtitles} />}
      {/* a assinatura na beira de baixo, em toda cena do vídeo longo */}
      {!vertical && (
        <div style={{ position: "absolute", left: 0, bottom: 8 }}>
          <SignLine th={th} width={1920} opacity={0.5} seed={scene.index} />
        </div>
      )}
      <Chapter scene={scene} th={th} />
    </AbsoluteFill>
  );
};
