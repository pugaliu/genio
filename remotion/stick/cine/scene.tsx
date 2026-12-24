// Direção de cinema — a cena: escolhe os planos (shots.ts) e desenha cada um: o mundo (geral e médio), o close, o detalhe,
// o Espantalho narrador à luz do lampião e as cartelas de texto. Usada pelos estilos noir e palitinho quando o vídeo tem cine-look.json.
import React from "react";
import { AbsoluteFill } from "remotion";
import type { RenderScene, StickScene, VideoProps } from "../../types";
import { useCurrentFrame, useVideoConfig } from "../../clock";
import { fitFont, itemAt, statSpan, statText, useLayout } from "../../common";
import { ramp } from "../../ease";
import { KineticText } from "../../motion";
import { heroLook, Scarecrow } from "../characters";
import { GROUND, H, sin, W } from "../core";
import { Icon } from "../drawings";
import { faceFor } from "../figure";
import { noirDrawings, NoirRain } from "../noir";
import { PlaceBackdrop } from "../places";
import { placeById } from "../places/catalog";
import { Backdrop } from "../settings";
import { DEFAULT_STICK, StickWorld } from "../world";
import { InkHead, Torso } from "./ink";
import { InsertArt } from "./inserts";
import { Bokeh, CINE_FONT, CineDefs, CineGrain, CineHud, CineLight, CineVignette } from "./light";
import { CINE, defaultWear, mix, wearHex, type CinePalette } from "./look";
import { planAt, planShots, type Plan } from "./shots";

const Canvas: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { vertical } = useLayout();
  return (
    <svg width="100%" height="100%" viewBox={vertical ? "520 -414 880 1564" : `0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" style={{ position: "absolute", inset: 0 }}>
      {children}
    </svg>
  );
};

/** Do peito para cima, na frente de luzes desfocadas. O que está na mão da pessoa aparece com ela. */
const CloseUp: React.FC<{ s: StickScene; pal: CinePalette; t: number; k: number; index: number; poster?: boolean }> = ({ s, pal, t, k, index, poster }) => {
  const { vertical } = useLayout();
  const face = faceFor(s.action, s.mood);
  const look = heroLook(s.look);
  const wear = s.wear ?? defaultWear(look, pal);
  const sad = face === "triste";
  const tilt = (sad ? 9 : s.action === "pensar" ? -7 : face === "medo" ? -3 : 2) + sin(t * 0.9 + index) * 1.6;
  const shake = face === "medo" ? sin(t * 38) * 2.4 : 0;
  const breath = sin(t * 1.9) * 5;
  const held = (s.drawings ?? []).find((d) => d.place === "mao" && (poster || (d.at ?? 0) <= t + 0.4));
  // miniatura: o objeto da cena grande, atrás da pessoa
  const big = poster && !held ? (s.drawings ?? [])[0] : undefined;
  const sleeve = wear.outfit === "jaleco" ? pal.paper : wearHex(wear.color, pal);
  const cx = poster ? (held ? 1230 : 1480) : held ? 800 : 900;
  const cy = sad ? 500 : 470;
  return (
    <Canvas>
      <g transform={`translate(960 540) scale(${1 + 0.05 * k}) translate(-960 -540)`}>
        <Bokeh pal={pal} seed={`c${index}`} t={t} vertical={vertical} />
        {big && <Icon d={big} x={1090} y={500} size={820} />}
        <g transform={`translate(${cx + shake} ${cy + breath})`}>
          <g transform="translate(-14 798) scale(5)">
            <Torso wear={wear} pal={pal} />
          </g>
          {/* o braço da frente, caído ao lado do corpo */}
          {!held && <path d={`M-46 ${330 + breath * 0.5} Q -64 520 -34 760`} fill="none" stroke={mix(sleeve, pal.base, 0.26)} strokeWidth={84} strokeLinecap="round" />}
          <path d="M-6 150 V 206" stroke={pal.ink} strokeWidth={92} strokeLinecap="round" />
          <g transform={`rotate(${tilt} 0 190) scale(6.1)`}>
            <InkHead face={face} look={look} wear={wear} t={t} pal={pal} seed={index} />
          </g>
          {held && (
            <g>
              <path d={`M100 300 Q 190 560 330 ${410 + breath}`} fill="none" stroke={mix(sleeve, pal.base, 0.12)} strokeWidth={88} strokeLinecap="round" />
              <Icon d={held} x={400} y={270 + breath} size={330} />
              <circle cx={345} cy={395 + breath} r={48} fill={pal.ink} />
            </g>
          )}
        </g>
      </g>
      <CineVignette pal={pal} x={poster ? 1350 : 960} y={500} r={poster ? 1500 : 1200} strong={!poster} />
    </Canvas>
  );
};

const Detail: React.FC<{ s: StickScene; pal: CinePalette; plan: Plan; t: number; k: number; index: number }> = ({ s, pal, plan, t, k, index }) => {
  const { vertical } = useLayout();
  const drawing = plan.drawing !== undefined ? s.drawings?.[plan.drawing] : s.drawings?.[0];
  const insert = plan.insert ?? { kind: "objeto" as const };
  const hue = pal.bokeh[(index * 2 + 1) % pal.bokeh.length]; // cada detalhe com a sua cor de fundo
  const mid = mix(pal.mid, hue, 0.3);
  const fit = vertical ? (insert.kind === "relogio" || insert.kind === "celular" || insert.kind === "objeto" ? 1.02 : insert.kind === "rota" ? 0.72 : 0.63) : 1;
  return (
    <Canvas>
      <defs>
        <radialGradient id="cine-spot" gradientUnits="userSpaceOnUse" cx={960} cy={vertical ? 300 : 470} r={900}>
          <stop offset="0" stopColor={mix(mid, pal.light, 0.22)} />
          <stop offset="0.5" stopColor={mid} />
          <stop offset="1" stopColor={pal.base} />
        </radialGradient>
      </defs>
      <rect x={-200} y={-500} width={2400} height={1700} fill="url(#cine-spot)" />
      <g transform={`translate(960 ${vertical ? 330 : 540}) scale(${fit * (0.98 + 0.07 * k)})`}>
        <InsertArt insert={insert} t={t} pal={pal} clock={s.clock} drawing={drawing} />
      </g>
      <CineVignette pal={pal} x={960} y={vertical ? 330 : 520} r={1250} />
    </Canvas>
  );
};

/** O Espantalho no milharal, à noite, com o lampião pendurado no braço. */
const Narrator: React.FC<{ scene: RenderScene; s: StickScene; pal: CinePalette; plan: Plan; t: number; k: number }> = ({ scene, s, pal, plan, t, k }) => {
  const f = useCurrentFrame();
  const time = s.time === "manha" || s.time === "tarde" ? "entardecer" : s.time;
  const z = plan.kind === "close" ? 2.25 : plan.kind === "medio" ? 1.5 : 1;
  const fy = plan.kind === "close" ? 285 : plan.kind === "medio" ? 420 : 540;
  const zoom = z * (1 + 0.06 * k);
  const flick = 0.86 + 0.09 * sin(t * 11) * sin(t * 3.1) + 0.05 * sin(t * 23);
  const lx = 960 + 226;
  const ly = 505 + sin(t * 1.3) * 3;
  return (
    <Canvas>
      <CineDefs pal={pal} time={time} />
      <g transform={`translate(960 540) scale(${zoom}) translate(-960 ${-fy})`}>
        <g filter="url(#cine-back)">{s.backdrop ? <PlaceBackdrop b={s.backdrop} time={time} f={f} scroll={0} /> : <Backdrop setting="milharal" time={time} f={f} scroll={0} />}</g>
        <CineLight x={lx - 60} cone={false} t={t} />
        <g filter="url(#cine-cut)">
          <Scarecrow x={960} ground={GROUND - 20} scale={1.05} t={t} talking={f < scene.speechFrames} crows={2} glow={pal.light} />
        </g>
        <circle cx={lx} cy={ly + 60} r={330} fill="url(#cine-pool)" opacity={1.1 * flick} />
        <g transform={`translate(${lx} ${ly}) rotate(${sin(t * 1.3) * 5} 0 -40)`}>
          <path d="M0 -44 V 8" stroke="#2a1d14" strokeWidth={5} />
          <path d="M-26 22 Q 0 -14 26 22 M-30 24 H 30 M-26 100 H 26" stroke="#2a1d14" strokeWidth={9} fill="none" strokeLinecap="round" />
          <rect x={-23} y={26} width={46} height={70} rx={10} fill={mix(pal.light, "#fff4c8", 0.35)} opacity={0.9 * flick + 0.1} />
          <path d={`M0 88 q -13 -18 0 ${-34 - 7 * flick} q 13 20 0 ${34 + 7 * flick} Z`} fill="#fff6d8" />
        </g>
      </g>
      <CineVignette pal={pal} x={1040} y={500} r={1150} strong />
    </Canvas>
  );
};

/** Texto, lista, número e citação na paleta do vídeo. */
const Card: React.FC<{ scene: RenderScene; pal: CinePalette }> = ({ scene, pal }) => {
  const { vertical } = useLayout();
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const v = scene.visual;
  const font = CINE_FONT[pal.id];
  const hot = pal.id === "noir" ? pal.light : pal.accent;
  const head = (text: string, max: number, ideal: number): React.CSSProperties => ({ fontFamily: font.head, fontWeight: font.weight, fontSize: fitFont(text, vertical ? max * 0.84 : max, 48, ideal), color: pal.paper, lineHeight: 1.16 });
  const items = (v.items ?? []).slice(0, 6);
  const step = Math.max(8, Math.floor((scene.speechFrames * 0.6) / Math.max(1, items.length)));
  const heading = v.heading || v.place || v.quoteText || v.statValue || scene.chapterTitle;
  const count = ramp(f, statSpan(scene, 8, 46)[0], statSpan(scene, 8, 46)[1]);
  const push = 1 + (0.045 * f) / Math.max(1, scene.durationInFrames);
  return (
    <>
      <Canvas>
        <Bokeh pal={pal} seed={`t${scene.index}`} t={f / fps} dim={0.6} vertical={vertical} />
        <CineVignette pal={pal} x={960} y={540} r={1200} />
      </Canvas>
      <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", paddingBottom: vertical ? 220 : 50, transform: `scale(${push.toFixed(4)})` }}>
        <div style={{ width: vertical ? 880 : 1320, textAlign: v.type === "list" ? "left" : "center" }}>
          {v.type === "stat" ? (
            <>
              <div style={{ ...head(v.statValue || "", vertical ? 250 : 320, 5), color: hot }}>{statText(v.statValue || heading, count)}</div>
              {v.statLabel && <div style={{ ...head(v.statLabel, 68, 32), opacity: ramp(f, 10, 22) }}>{v.statLabel}</div>}
            </>
          ) : v.type === "list" && items.length ? (
            <>
              {v.heading && <div style={{ ...head(v.heading, 92, 22), color: hot, marginBottom: 30 }}>{v.heading}</div>}
              {items.map((it, i) => {
                const k = ramp(f - itemAt(scene, i, 10, step), 0, 9);
                return (
                  <div key={i} style={{ ...head(it, 62, 34), marginTop: 22, opacity: k, transform: `translateX(${((1 - k) * -44).toFixed(1)}px)`, display: "flex", gap: 26, alignItems: "baseline" }}>
                    <span style={{ width: 18, height: 18, borderRadius: 9, background: pal.accent, flex: "none", transform: "translateY(-9px)" }} />
                    {it}
                  </div>
                );
              })}
            </>
          ) : v.type === "quote" ? (
            <>
              <div style={{ ...head(v.quoteText || heading, 76, 66), fontFamily: font.text }}>
                <KineticText text={`“${v.quoteText || heading}”`} delay={4} />
              </div>
              {v.quoteAuthor && <div style={{ ...head(v.quoteAuthor, 44, 40), color: hot, marginTop: 30, opacity: ramp(f, 18, 30) }}>{v.quoteAuthor}</div>}
            </>
          ) : (
            <div style={head(heading, 140, 20)}>
              <KineticText text={heading} delay={4} />
            </div>
          )}
        </div>
      </AbsoluteFill>
    </>
  );
};

export const CineScene: React.FC<{ scene: RenderScene; video: VideoProps }> = ({ scene, video }) => {
  const pal = CINE[video.cine!];
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { vertical } = useLayout();
  const t = f / fps;
  const raw = scene.visual.stick ?? (scene.visual.type === "stick" ? DEFAULT_STICK : null);
  if (!raw)
    return (
      <AbsoluteFill style={{ background: pal.base }}>
        <Card scene={scene} pal={pal} />
        <CineGrain />
      </AbsoluteFill>
    );
  // no noir uma cor só é forte: a do objeto que importa
  const s: StickScene = { ...raw, ...(pal.id === "noir" ? { narrator: false, drawings: noirDrawings(raw.drawings ?? []).map((d) => ({ ...d, color: d.color === "#d9d6ce" ? mix(raw.drawings!.find((x) => x.id === d.id)?.color ?? pal.paper, "#a39a8c", 0.55) : pal.accent })) } : {}) };
  if (video.poster && !s.narrator)
    return (
      <AbsoluteFill style={{ background: pal.base }}>
        <CloseUp s={s} pal={pal} t={1.4} k={0} index={scene.index} poster />
      </AbsoluteFill>
    );
  const plans = planShots(s, scene.durationInFrames / fps, scene.index, scene.pace ?? video.edit?.pace ?? 3);
  const plan = planAt(plans, t);
  const at = t - plan.from;
  const k = Math.max(0, Math.min(1, at / Math.max(0.1, plan.to - plan.from)));
  return (
    <AbsoluteFill style={{ background: pal.base }}>
      {plan.kind === "detalhe" ? (
        <Detail s={s} pal={pal} plan={plan} t={at} k={k} index={scene.index} />
      ) : s.narrator ? (
        <Narrator scene={scene} s={s} pal={pal} plan={plan} t={t} k={k} />
      ) : plan.kind === "close" ? (
        <CloseUp s={s} pal={pal} t={t} k={k} index={scene.index} />
      ) : (
        <StickWorld scene={scene} s={s} dyn={video.edit?.dynamics ?? 0} cine={{ pal, medium: plan.kind === "medio", k }} />
      )}
      {plan.kind === "close" && !(s.backdrop && placeById(s.backdrop.place)?.room) && (s.backdrop?.weather === "chuva" || s.backdrop?.weather === "tempestade") && (
        <Canvas>
          <g opacity={0.5}>
            <NoirRain f={f} tall={vertical} />
          </g>
        </Canvas>
      )}
      {!s.narrator && <CineHud pal={pal} label={s.label} clock={s.clock} />}
      <CineGrain />
    </AbsoluteFill>
  );
};
