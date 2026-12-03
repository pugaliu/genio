// Relógio dos estilos (Fase 24, FPS no molde). Todos os estilos foram desenhados contando quadros a 30 por segundo
// (ex.: "entra em 12 quadros"). Para o vídeo poder sair a 12, 24, 30 ou 60 qps sem mudar a velocidade das animações,
// os estilos usam estes dois ganchos no lugar dos do Remotion: o quadro vem sempre "na escala de 30 qps"
// (fracionário a 60 qps, pulando de 2,5 em 2,5 a 12 qps) e o fps informado é 30. A 30 qps nada muda.
import { useCurrentFrame as useRealFrame, useVideoConfig as useRealConfig } from "remotion";

export const BASE_FPS = 30;

/** Quadro atual na escala de 30 qps. */
export function useCurrentFrame(): number {
  const f = useRealFrame();
  const { fps } = useRealConfig();
  return fps === BASE_FPS ? f : (f * BASE_FPS) / fps;
}

/** Configuração do vídeo na escala de 30 qps (largura/altura reais). */
export function useVideoConfig(): ReturnType<typeof useRealConfig> {
  const c = useRealConfig();
  if (c.fps === BASE_FPS) return c;
  return { ...c, fps: BASE_FPS, durationInFrames: (c.durationInFrames * BASE_FPS) / c.fps };
}

/** Fator para converter quadros reais em quadros "de 30 qps". */
export const toBase = (fps: number) => BASE_FPS / fps;
