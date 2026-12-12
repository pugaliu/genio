// Fase 30 — números de cada vídeo para aprender quais ângulos de título funcionam:
//  - views públicas pela YouTube Data API (1 unidade de cota por 50 vídeos; vídeo privado/agendado não aparece);
//  - impressões e CTR pela aba "Alcance" do vídeo no Studio (lido na leitura diária do Painel, lib/studio/analytics.ts).
// Depois de ler, updateTitleLearning (lib/titles.ts) reescreve a regra "📊 Títulos" de cada molde — sem Claude.
import { extractMetric } from "./analytics";
import { getDb } from "./db";
import { listTemplates } from "./templates";
import { saveVideoStat, updateTitleLearning } from "./titles";
import { getApiKey, getVideos } from "./youtube";

export const REACH = {
  impressions: /^(Impressões|Impressions)$/i,
  ctr: /^(Taxa de cliques de impressões|Taxa de cliques das impressões|Impressions click-through rate)$/i,
  views: /^(Visualizações|Views)$/i,
};

/** Lê impressões, CTR (%) e views do texto da aba Alcance do vídeo no Studio. */
export function parseReach(text: string, lang = "pt"): { impressions: number | null; ctr: number | null; views: number | null } {
  return {
    impressions: extractMetric(text, REACH.impressions, lang).value,
    ctr: extractMetric(text, REACH.ctr, lang).value,
    views: extractMetric(text, REACH.views, lang).value,
  };
}

export type ReachTarget = { videoId: number; youtubeVideoId: string; title: string | null };

/** Vídeos do canal que já estão no ar há 1+ dia (até 120 dias), os com leitura mais antiga primeiro. */
export function reachTargets(channelId: number, limit = 8): ReachTarget[] {
  return getDb()
    .prepare(
      `SELECT v.id AS videoId, v.youtube_video_id AS youtubeVideoId, v.title,
              (SELECT MAX(date) FROM video_stats s WHERE s.video_id = v.id AND s.ctr IS NOT NULL) AS last
         FROM videos v
        WHERE v.channel_id = ? AND v.youtube_video_id IS NOT NULL
          AND (v.status = 'published' OR (v.status = 'scheduled' AND v.scheduled_at IS NOT NULL AND v.scheduled_at < datetime('now', '-1 day')))
          AND (v.uploaded_at IS NULL OR v.uploaded_at > datetime('now', '-120 days'))
        GROUP BY v.youtube_video_id
        ORDER BY last IS NOT NULL, last ASC, v.id DESC
        LIMIT ?`,
    )
    .all(channelId, limit) as ReachTarget[];
}

/** Views públicas de todos os meus vídeos no ar (YouTube Data API). Devolve quantos foram lidos. */
export async function refreshPublicViews(): Promise<number> {
  if (!getApiKey()) return 0;
  const rows = getDb()
    .prepare("SELECT id, youtube_video_id FROM videos WHERE youtube_video_id IS NOT NULL AND status IN ('published', 'scheduled')")
    .all() as { id: number; youtube_video_id: string }[];
  if (!rows.length) return 0;
  const info = await getVideos([...new Set(rows.map((r) => r.youtube_video_id))]);
  const viewsOf = new Map(info.map((v) => [v.id, v.views]));
  let n = 0;
  for (const r of rows) {
    const views = viewsOf.get(r.youtube_video_id);
    if (views == null) continue; // privado/agendado: a API pública não mostra
    saveVideoStat(r.id, { views });
    n++;
  }
  return n;
}

/** Depois da leitura: atualiza a regra de títulos de cada molde ligado a um canal. */
export function relearnTitles(): string[] {
  const out: string[] = [];
  for (const t of listTemplates()) {
    const rule = updateTitleLearning(t.id);
    if (rule) out.push(`${t.name}: ${rule}`);
  }
  return out;
}
