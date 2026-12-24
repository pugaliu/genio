// Curvas de movimento num lugar só: cada TIPO de elemento tem a sua, e todos os estilos usam daqui.
// Mudar a sensação do app inteiro = mudar uma linha deste arquivo. Nada de Easing.* solto nos estilos (npm run test:motion confere).
import { Easing, interpolate, spring as remotionSpring } from "remotion";

export const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

export const EASE = {
  /** elemento que chega: rápido no começo, assenta devagar */
  enter: Easing.out(Easing.cubic),
  /** elemento que vai embora: sai devagar e acelera */
  exit: Easing.in(Easing.cubic),
  /** texto e cartão que "pulam" para o lugar: passam um pouco e voltam */
  pop: Easing.out(Easing.back(1.5)),
  /** marca de impacto (alfinete do mapa, personagem que cresce): passa mais do ponto */
  impact: Easing.out(Easing.back(1.8)),
  /** deslocamento de A até B no meio da cena: acelera e freia */
  travel: Easing.inOut(Easing.cubic),
  /** câmera que assenta depois do corte */
  camera: Easing.out(Easing.cubic),
  /** câmera que parte para a cena seguinte */
  cameraOut: Easing.in(Easing.quad),
} as const;
export type EaseName = keyof typeof EASE;

/** Anda de `a` até `b` entre os quadros (ou segundos) `from` e `to`, parado antes e depois. */
export const ramp = (x: number, from: number, to: number, a = 0, b = 1, ease: EaseName = "enter") => interpolate(x, [from, Math.max(from + 1e-6, to)], [a, b], { ...clamp, easing: EASE[ease] });

/** Mola em segundos para o que é desenhado à mão (objetos do palitinho e do 3D): passa do tamanho e assenta. */
export const spring = (t: number) => (t <= 0 ? 0 : 1 - Math.exp(-7 * t) * Math.cos(13 * t));

/** Molas do Remotion por material: papel e adesivo quicam mais que um cartão. */
export const SPRINGS = {
  card: { damping: 13, stiffness: 140, mass: 0.8 },
  paper: { damping: 11, stiffness: 120, mass: 0.8 },
  sticker: { damping: 9, stiffness: 160, mass: 0.7 },
  bouncy: { damping: 7, stiffness: 140 },
  snappy: { damping: 12, stiffness: 170 },
} as const;
export const springOf = (frame: number, fps: number, kind: keyof typeof SPRINGS) => remotionSpring({ frame, fps, config: SPRINGS[kind] });
