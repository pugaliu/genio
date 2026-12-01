// Pontuação outlier: quantas vezes o vídeo superou a média de views por vídeo do próprio canal.
//   score = views do vídeo ÷ (views totais do canal ÷ nº de vídeos do canal)
// Ex.: canal com média de 10 mil views por vídeo e um vídeo com 250 mil → 25×.

/** Média de views por vídeo do canal (null se o canal não tem dados suficientes). */
export function channelAverageViews(channelViews: number, channelVideoCount: number): number | null {
  if (!(channelVideoCount > 0) || !(channelViews > 0)) return null;
  return channelViews / channelVideoCount;
}

/** Pontuação outlier (null se faltar dado). Arredondada em 2 casas. */
export function outlierScore(videoViews: number | null, channelAvg: number | null): number | null {
  if (videoViews == null || channelAvg == null || channelAvg <= 0) return null;
  return Math.round((videoViews / channelAvg) * 100) / 100;
}

/** Ordena do maior para o menor; sem pontuação vai para o fim (desempate: mais views). */
export function sortByOutlier<T extends { score: number | null; views: number | null }>(items: T[]): T[] {
  return [...items].sort((a, b) => (b.score ?? -1) - (a.score ?? -1) || (b.views ?? 0) - (a.views ?? 0));
}
