// Composições do Gênio. "Main" = o vídeo (as props vêm do worker: data/jobs/<id>/props.json).
import React from "react";
import { AbsoluteFill, Composition, Sequence } from "remotion";
import { loadFont as loadBaloo } from "@remotion/google-fonts/Baloo2";
import { FadeIn, ShortCaptions, VerticalFrame } from "./common";
import { STYLES } from "./styles";
import { sampleThumbnail, Thumbnail } from "./thumbnail/Thumbnail";
import { FADE_FRAMES, type VideoProps } from "./types";

loadBaloo("normal", { weights: ["800"], subsets: ["latin", "latin-ext"] });

export const Video: React.FC<VideoProps> = (props) => {
  const style = STYLES[props.style] ?? STYLES.documentario;
  const last = props.scenes.length - 1;
  const short = props.format === "short" || props.height > props.width;
  const framed = short && !style.nativeVertical;
  const transition = props.edit?.transition ?? "fade";
  const fadeFrames = transition === "corte" ? 0 : FADE_FRAMES;
  const slide = transition === "slide" ? (short ? 140 : 220) : transition === "corte" ? 0 : style.slide;
  return (
    <AbsoluteFill style={{ background: style.background }}>
      {props.scenes.map((s, i) => (
        <Sequence
          key={s.id}
          from={s.startFrame}
          durationInFrames={s.durationInFrames + (i === last ? 0 : fadeFrames)}
          premountFor={15}
          name={`${s.id} ${s.visual.type}`}
        >
          <FadeIn frames={i === 0 ? 0 : fadeFrames} slide={slide}>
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
      {short ? (
        <ShortCaptions captions={props.captions} font={style.shortFont} accent={style.accent} y={style.shortCaptionY} />
      ) : (
        props.burnSubtitles && <style.Captions captions={props.captions} />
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
  </>
);
