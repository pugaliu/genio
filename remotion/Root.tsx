// Composições do Gênio. "Main" = o vídeo (as props vêm do worker: data/jobs/<id>/props.json).
import React from "react";
import { AbsoluteFill, Composition, Sequence } from "remotion";
import { loadFont as loadBaloo } from "@remotion/google-fonts/Baloo2";
import { FadeIn, ShortCaptions, VerticalFrame } from "./common";
import { STYLES } from "./styles";
import { sampleThumbnail, Thumbnail } from "./thumbnail/Thumbnail";
import { CaptionPreview, StyledCaptions, type CaptionPreviewProps } from "./captions/StyledCaptions";
import { SAMPLE_DURATION, presetStyle } from "./captions/style";
import { FADE_FRAMES, type RenderScene, type VideoProps } from "./types";
import { toBase } from "./clock";
import { SceneMotion } from "./motion";
import { linkBetween, Linked, type Link } from "./link";
import { paceProfile, scenePace } from "./pace";
import { learnedFontCss } from "./learned";
import { ChannelAvatar, ChannelBanner, ChannelWatermark, sampleKit } from "./kit/ChannelKit";
import { ProductCta } from "./cta";
import { GlobeScene } from "./doc/globe";
import { docTheme, type DocLook } from "./doc/look";
import { loadDocFont, SignLine } from "./doc/parts";
import { atlasLook, AtlasScene, hasAtlas, Stamp } from "./atlas";

loadBaloo("normal", { weights: ["800"], subsets: ["latin", "latin-ext"] });

export const Video: React.FC<VideoProps> = (props) => {
  const style = STYLES[props.style] ?? STYLES.documentario;
  const doc = props.style === "documentario" && props.doc ? docTheme(props.doc) : null; // identidade do canal de documentário
  if (doc) loadDocFont(props.doc!.font);
  const last = props.scenes.length - 1;
  const short = props.format === "short" || props.height > props.width;
  const framed = short && !style.nativeVertical;
  const transition = props.edit?.transition ?? "fade";
  const slide = transition === "slide" ? (short ? 140 : 220) : transition === "corte" ? 0 : style.slide;
  // ritmo (Fase 23): cada cena entra com a transição do seu ritmo (calmo = longa, frenético = curtíssima) e,
  // nos ritmos 4–5, com um "punch-in" de câmera. Ritmo 3 = exatamente o comportamento anterior.
  const base = props.edit?.pace ?? 3;
  const profiles = props.scenes.map((s) => paceProfile(scenePace(s, base)));
  const fadeOf = (i: number) => (transition === "corte" ? 0 : profiles[i].level === 3 ? FADE_FRAMES : profiles[i].fadeFrames);
  // FPS do molde (Fase 24): a timeline vem em quadros reais; os estilos contam quadros na escala de 30 qps
  // (remotion/clock.ts). `real(n)` converte uma duração "de 30 qps" em quadros reais; as cenas vão escaladas.
  const k = toBase(props.fps);
  const real = (n: number) => (k === 1 ? n : Math.round(n / k));
  const scaled = (s: RenderScene): RenderScene => (k === 1 ? s : { ...s, startFrame: s.startFrame * k, durationInFrames: s.durationInFrames * k, speechFrames: s.speechFrames * k });
  const look = atlasLook(props); // mapa animado e selo de data/lugar dos estilos de fotos
  const dyn = props.edit?.dynamics ?? 0; // movimento (Fase 24); ausente = 0 = como antes
  // emenda visual: links[i] = como a cena i nasce da anterior (null = transição do molde; na direção de cinema é corte seco)
  const links: (Link | null)[] = props.scenes.map((s, i) => (i && props.edit?.link && !props.cine ? linkBetween(scaled(props.scenes[i - 1]), scaled(s), style.ownCamera === true) : null));
  const overlap = (i: number) => links[i]?.frames ?? fadeOf(i);
  return (
    <AbsoluteFill style={{ background: props.custom?.palette.background ?? doc?.base ?? style.background }}>
      {props.scenes.map((s0, i) => {
        const s = scaled(s0);
        const atlas = look && hasAtlas(s.visual) ? doc ? <GlobeScene scene={s} th={doc} /> : <AtlasScene scene={s} look={look} /> : null;
        const scene = atlas ?? (
          <SceneMotion
            dyn={dyn}
            dur={s.durationInFrames}
            index={i}
            particles={style.particles}
            color={props.custom?.palette.text ?? style.particleColor}
            ownCamera={style.ownCamera}
          >
            <style.Scene scene={s} video={props} />
          </SceneMotion>
        );
        return (
          <Sequence
            key={s0.id}
            from={s0.startFrame}
            durationInFrames={s0.durationInFrames + (i === last ? 0 : real(overlap(i + 1)))}
            premountFor={real(15)}
            name={`${s0.id} ${s0.visual.type}`}
          >
            <Linked into={links[i]} out={links[i + 1] ?? null} end={s.durationInFrames}>
            <FadeIn frames={i === 0 || links[i] || s0.reveal ? 0 : fadeOf(i)} slide={slide} punch={i === 0 || links[i] ? 0 : profiles[i].punch}>
              {framed && !atlas ? (
                <VerticalFrame scene={s} background={style.background}>
                  {scene}
                </VerticalFrame>
              ) : (
                scene
              )}
            </FadeIn>
            </Linked>
            {look && s0.visual.stamp && !atlas && (!s0.isChapterStart || short) && <Stamp text={s0.visual.stamp} look={look} dur={s.durationInFrames} />}
            {/* Fase 13: chamada do produto animada na tela (por cima da cena; sai antes da troca) */}
            {s0.cta && <ProductCta cta={{ ...s0.cta, accent: s0.cta.accent ?? props.custom?.palette.accent ?? doc?.accent ?? style.accent }} durationInFrames={s.durationInFrames} raised={!short && (props.burnSubtitles || !!props.captionStyle)} />}
          </Sequence>
        );
      })}
      {/* Shorts sempre têm legenda; vídeos longos só se o molde pedir. Com estilo de legenda do molde, ele vale para os dois. */}
      {props.captionStyle && props.captionStyle.preset !== "estilo" ? (
        (short || props.burnSubtitles) && <StyledCaptions captions={props.captions} style={props.captionStyle} />
      ) : short ? (
        <ShortCaptions
          captions={props.captions}
          font={props.custom ? learnedFontCss(props.custom.headingFont) : (doc?.font ?? style.shortFont)}
          accent={props.custom?.palette.accent ?? doc?.accent ?? style.accent}
          y={style.shortCaptionY}
        />
      ) : (
        props.burnSubtitles && <style.Captions captions={props.captions} video={props} />
      )}
    </AbsoluteFill>
  );
};

// Exemplo para abrir no Remotion Studio (npx remotion studio remotion/index.ts)
const sample: VideoProps = {
  style: "documentario",
  fps: 30,
  width: 1920,
  height: 1080,
  totalFrames: 300,
  title: "Exemplo",
  burnSubtitles: true,
  captions: [
    { start: 0, end: 2.5, text: "Esta é uma legenda de exemplo." },
    { start: 2.5, end: 5, text: "E aqui vem a segunda parte." },
  ],
  scenes: [
    {
      index: 0,
      id: "s001",
      chapterIndex: 0,
      chapterTitle: "Introdução",
      isChapterStart: true,
      startFrame: 0,
      durationInFrames: 150,
      speechFrames: 135,
      narration: "Um texto de exemplo para a primeira cena do vídeo.",
      visual: { type: "text_card", searchTerms: [], heading: "O segredo das pinturas antigas" },
      imageUrl: null,
      blurUrl: null,
    },
    {
      index: 1,
      id: "s002",
      chapterIndex: 0,
      chapterTitle: "Introdução",
      isChapterStart: false,
      startFrame: 150,
      durationInFrames: 150,
      speechFrames: 135,
      narration: "Uma lista de exemplo.",
      visual: { type: "list", searchTerms: [], heading: "Três pontos", items: ["Primeiro", "Segundo", "Terceiro"] },
      imageUrl: null,
      blurUrl: null,
    },
  ],
};

/** Amostra da letra ou da linha para a tela de Moldes, em fundo transparente (scripts/make-doc-samples.ts). */
const DocSample: React.FC<{ font: DocLook["font"] | null; line: DocLook["line"] | null; part: "texto" | "cor" }> = ({ font, line, part }) => {
  if (font) loadDocFont(font);
  const th = docTheme({ palette: "campanha", font: font ?? "placa", line: line ?? "rota" });
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
      {font && (
        <div style={{ fontFamily: th.font, fontWeight: th.weight, fontSize: 92 * th.k, lineHeight: 1.08, textAlign: "center", marginTop: -50 }}>
          <span style={{ color: part === "texto" ? "white" : "transparent" }}>NINGUÉM</span>
          <br />
          <span style={{ color: part === "cor" ? "white" : "transparent" }}>VOLTOU</span>
        </div>
      )}
      {line && <div style={{ position: "absolute", bottom: 62 }}><SignLine th={th} width={400} /></div>}
    </AbsoluteFill>
  );
};

export const RemotionRoot: React.FC = () => (
  <>
    <Composition id="DocSample" component={DocSample} durationInFrames={1} fps={30} width={640} height={360} defaultProps={{ font: "placa", line: null, part: "texto" }} />
    <Composition
      id="Main"
      component={Video}
      durationInFrames={300}
      fps={30}
      width={1920}
      height={1080}
      defaultProps={sample}
      calculateMetadata={({ props }) => ({
        durationInFrames: Math.max(1, props.totalFrames),
        fps: props.fps,
        width: props.width,
        height: props.height,
      })}
    />
    {/* Thumbnail 1280x720 (props vêm do worker: data/jobs/<id>/thumbnails.json) */}
    <Composition id="Thumbnail" component={Thumbnail} durationInFrames={1} fps={30} width={1280} height={720} defaultProps={sampleThumbnail} />
    {/* Kit do canal (Fase 15): banner, foto de perfil e marca d'água (props vêm de scripts/render-kit.ts) */}
    <Composition id="ChannelBanner" component={ChannelBanner} durationInFrames={1} fps={30} width={2560} height={1440} defaultProps={sampleKit} />
    <Composition id="ChannelAvatar" component={ChannelAvatar} durationInFrames={1} fps={30} width={800} height={800} defaultProps={sampleKit} />
    <Composition id="ChannelWatermark" component={ChannelWatermark} durationInFrames={1} fps={30} width={150} height={150} defaultProps={sampleKit} />
    {/* Prévia de um estilo de legenda (teste com renderStill: npm run test:captions) */}
    <Composition
      id="CaptionPreview"
      component={CaptionPreview}
      durationInFrames={Math.ceil(SAMPLE_DURATION * 30)}
      fps={30}
      width={1920}
      height={1080}
      defaultProps={{ style: presetStyle("karaoke"), imageUrl: null, vertical: false } as CaptionPreviewProps}
      calculateMetadata={({ props }) => ({ width: props.vertical ? 1080 : 1920, height: props.vertical ? 1920 : 1080 })}
    />
  </>
);
