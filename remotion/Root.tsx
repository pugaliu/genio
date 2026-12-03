// Composições do Gênio. "Main" = o vídeo (as props vêm do worker: data/jobs/<id>/props.json).
import React from "react";
import { AbsoluteFill, Composition, Sequence } from "remotion";
import { loadFont as loadBaloo } from "@remotion/google-fonts/Baloo2";
import { FadeIn, ShortCaptions, VerticalFrame } from "./common";
import { STYLES } from "./styles";
import { sampleThumbnail, Thumbnail } from "./thumbnail/Thumbnail";
import { CaptionPreview, StyledCaptions, type CaptionPreviewProps } from "./captions/StyledCaptions";
import { SAMPLE_DURATION, presetStyle } from "./captions/style";
import { FADE_FRAMES, type VideoProps } from "./types";
import { paceProfile, scenePace } from "./pace";
import { learnedFontCss } from "./learned";

loadBaloo("normal", { weights: ["800"], subsets: ["latin", "latin-ext"] });

export const Video: React.FC<VideoProps> = (props) => {
  const style = STYLES[props.style] ?? STYLES.documentario;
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
  return (
    <AbsoluteFill style={{ background: props.custom?.palette.background ?? style.background }}>
      {props.scenes.map((s, i) => (
        <Sequence
          key={s.id}
          from={s.startFrame}
          durationInFrames={s.durationInFrames + (i === last ? 0 : fadeOf(i + 1))}
          premountFor={15}
          name={`${s.id} ${s.visual.type}`}
        >
          <FadeIn frames={i === 0 ? 0 : fadeOf(i)} slide={slide} punch={i === 0 ? 0 : profiles[i].punch}>
            {framed ? (
              <VerticalFrame scene={s} background={style.background}>
                <style.Scene scene={s} video={props} />
              </VerticalFrame>
            ) : (
              <style.Scene scene={s} video={props} />
            )}
          </FadeIn>
        </Sequence>
      ))}
      {/* Shorts sempre têm legenda; vídeos longos só se o molde pedir. Com estilo de legenda do molde, ele vale para os dois. */}
      {props.captionStyle && props.captionStyle.preset !== "estilo" ? (
        (short || props.burnSubtitles) && <StyledCaptions captions={props.captions} style={props.captionStyle} />
      ) : short ? (
        <ShortCaptions
          captions={props.captions}
          font={props.custom ? learnedFontCss(props.custom.headingFont) : style.shortFont}
          accent={props.custom?.palette.accent ?? style.accent}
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

export const RemotionRoot: React.FC = () => (
  <>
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
