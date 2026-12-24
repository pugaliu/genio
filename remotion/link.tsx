// Emenda visual: o fim de uma cena vira o começo da outra. As duas cenas se mexem JUNTAS durante a troca:
// - forma: a próxima cena nasce dentro da silhueta do objeto que estava na tela (ou de um círculo) e cresce até cobrir tudo;
// - mergulho: a câmera entra na imagem e sai do outro lado, na cena seguinte;
// - arrasto: a câmera varre para o lado e a cena seguinte chega no mesmo movimento.
// Só em algumas trocas (mudança de lugar, de capítulo, objeto em comum): se toda troca fosse assim, nenhuma chamaria atenção.
import React from "react";
import { AbsoluteFill } from "remotion";
import { useCurrentFrame, useVideoConfig } from "./clock";
import { ramp } from "./ease";
import type { RenderScene, StickDrawing } from "./types";

export type Link = { kind: "forma" | "mergulho" | "arrasto"; frames: number; dir: 1 | -1; shape?: string; at?: [number, number] };

/** Desenho cheio que sirva de silhueta (os de linha fina não cobrem). */
const silhouette = (list: StickDrawing[] | undefined) => list?.find((d) => !d.line && d.place !== "mao") ?? list?.find((d) => !d.line);

const maskOf = (d: StickDrawing) =>
  `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${d.box} ${d.box}" color="#fff">${d.body}</svg>`)}")`;

/** Onde o objeto está na tela deitada (fração da largura e da altura): o recorte nasce em cima dele e vai para o centro. */
const placeOf = (d: StickDrawing, list: StickDrawing[]): [number, number] | undefined => {
  if (list.find((x) => x.place === d.place) !== d) return undefined; // só o 1º de cada lugar tem posição certa
  if (d.place === "ceu") return [0.53, 0.2];
  if (d.place === "chao") return [0.66, 0.68];
  if (d.place === "fundo") return [list.some((x) => x.place === "chao") ? 0.17 : 0.78, 0.68];
  return undefined;
};

/** Que emenda usar entre duas cenas vizinhas. null = a transição normal do molde. */
export function linkBetween(a: RenderScene, b: RenderScene, story: boolean): Link | null {
  // depois do silêncio da revelação, corte seco: é o que mais bate
  if (b.reveal || a.durationInFrames < 30 || b.durationInFrames < 30) return null;
  const dir = b.index % 2 ? 1 : -1;
  if (story) {
    const s = a.visual.stick;
    const n = b.visual.stick;
    if (!s || !n || s.narrator || n.narrator) return b.isChapterStart ? { kind: "forma", frames: 16, dir } : null;
    // mesmo lugar: o corpo já passa de uma ação para a outra (stick.from) e os objetos em comum continuam na tela
    if (s.setting === n.setting && s.extra?.setting === n.extra?.setting && s.time === n.time && !b.isChapterStart) return null;
    const d = silhouette(s.drawings);
    if (d) return { kind: "forma", frames: 16, dir, shape: maskOf(d), at: placeOf(d, s.drawings ?? []) };
    return { kind: b.index % 3 === 0 ? "arrasto" : "forma", frames: 14, dir };
  }
  if (b.isChapterStart) return { kind: "forma", frames: 18, dir };
  const photo = (x: RenderScene) => !!x.imageUrl && (x.visual.type === "stock_image" || x.visual.type === "map");
  if (!photo(a) || !photo(b)) return null;
  if (b.index % 3 === 0) return { kind: "mergulho", frames: 16, dir };
  if (b.index % 7 === 2) return { kind: "arrasto", frames: 12, dir };
  return null;
}

/** Envolve uma cena com a metade de saída (`out`, a partir de `end`) e a de entrada (`into`) das emendas dela. */
export const Linked: React.FC<{ into: Link | null; out: Link | null; end: number; children: React.ReactNode }> = ({ into, out, end, children }) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const style: React.CSSProperties = {};
  if (into && frame < into.frames) {
    const n = into.frames;
    if (into.kind === "arrasto") {
      const k = ramp(frame, 0, n, 0, 1, "enter");
      style.transform = `translateX(${((1 - k) * width * into.dir).toFixed(1)}px)`;
    } else if (into.kind === "mergulho") {
      const k = ramp(frame, 0, n, 0, 1, "enter");
      style.opacity = ramp(frame, n * 0.35, n * 0.75);
      style.transform = `scale(${(0.72 + 0.28 * k).toFixed(4)})`;
      style.filter = k < 0.98 ? `blur(${((1 - k) * 10).toFixed(1)}px)` : undefined;
    } else {
      const k = ramp(frame, 0, n, 0, 1, "exit");
      const diag = Math.hypot(width, height);
      // o círculo garante a tela cheia no fim (a silhueta pode ter furos)
      const hole = into.shape ? ramp(frame, n * 0.45, n - 1, 0, diag * 0.56, "exit") : (0.03 + k) * diag * 0.56;
      const circle = `radial-gradient(circle ${hole.toFixed(1)}px at 50% 50%, #fff 97%, transparent 100%)`;
      const size = (0.28 + 2.5 * k) * Math.min(width, height);
      const from = into.at && width > height ? into.at : [0.5, 0.5];
      const c = Math.min(1, k * 1.6);
      const pos = [width * (from[0] + (0.5 - from[0]) * c) - size / 2, height * (from[1] + (0.5 - from[1]) * c) - size / 2].map((n) => `${n.toFixed(1)}px`).join(" ");
      const image = into.shape ? `${into.shape}, ${circle}` : circle;
      Object.assign(style, {
        WebkitMaskImage: image,
        maskImage: image,
        WebkitMaskRepeat: "no-repeat",
        maskRepeat: "no-repeat",
        WebkitMaskPosition: into.shape ? `${pos}, center` : "center",
        maskPosition: into.shape ? `${pos}, center` : "center",
        WebkitMaskSize: into.shape ? `${size.toFixed(1)}px ${size.toFixed(1)}px, 100% 100%` : "100% 100%",
        maskSize: into.shape ? `${size.toFixed(1)}px ${size.toFixed(1)}px, 100% 100%` : "100% 100%",
      });
      style.transform = `scale(${(1.14 - 0.14 * ramp(frame, 0, n + 6, 0, 1, "camera")).toFixed(4)})`;
    }
  }
  if (out && frame >= end) {
    const k = ramp(frame, end, end + out.frames, 0, 1, out.kind === "arrasto" ? "enter" : out.kind === "mergulho" ? "cameraOut" : "exit");
    if (out.kind === "arrasto") style.transform = `translateX(${(-k * width * out.dir).toFixed(1)}px)`;
    else {
      style.transform = `scale(${(1 + (out.kind === "mergulho" ? 1.5 : 0.35) * k).toFixed(4)})`;
      if (out.kind === "mergulho") style.filter = `blur(${(k * 14).toFixed(1)}px)`;
    }
  }
  return <AbsoluteFill style={style}>{children}</AbsoluteFill>;
};
