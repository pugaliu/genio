// YouTube Data API v3 — só leitura pública, com CHAVE de API (sem OAuth). Usada apenas na aba Ideias.
// Cota grátis: 10.000 unidades/dia (zera à meia-noite do horário do Pacífico).
//   search.list = 100 unidades por chamada; videos.list e channels.list = 1 unidade por chamada (até 50 ids).
// Cada chamada soma no contador diário (settings → youtube_quota) para o dono ver o consumo.
import { getSetting, setSetting, SETTING_KEYS } from "./settings";

const API = "https://www.googleapis.com/youtube/v3";
export const DAILY_QUOTA = 10_000;
export const COST = { search: 100, videos: 1, channels: 1 } as const;

export class YouTubeApiError extends Error {
  constructor(
    message: string,
    public readonly reason: string | null = null,
    public readonly status = 0,
  ) {
    super(message);
    this.name = "YouTubeApiError";
  }
}

export function getApiKey(): string | null {
  return getSetting(SETTING_KEYS.youtubeKey)?.trim() || null;
}

// ───────────────────────── cota diária ─────────────────────────

/** Dia atual no fuso do Pacífico (quando a cota do Google zera), AAAA-MM-DD. */
export function quotaDay(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export function getQuotaUsed(): number {
  try {
    const q = JSON.parse(getSetting(SETTING_KEYS.youtubeQuota) ?? "null") as { day: string; units: number } | null;
    return q && q.day === quotaDay() ? q.units : 0;
  } catch {
    return 0;
  }
}

function addQuota(units: number) {
  setSetting(SETTING_KEYS.youtubeQuota, JSON.stringify({ day: quotaDay(), units: getQuotaUsed() + units }));
}

// ───────────────────────── chamada genérica ─────────────────────────

type ApiErrorBody = { error?: { message?: string; errors?: { reason?: string }[] } };

function friendlyError(status: number, reason: string | null, raw: string): string {
  switch (reason) {
    case "keyInvalid":
    case "badRequest":
      if (/API key not valid/i.test(raw)) return "Chave da YouTube Data API inválida. Confira se colou a chave inteira na Config.";
      break;
    case "accessNotConfigured":
    case "SERVICE_DISABLED":
      return "A YouTube Data API v3 não está ativada neste projeto do Google Cloud. Ative em “APIs e serviços → Biblioteca”.";
    case "quotaExceeded":
    case "dailyLimitExceeded":
      return "A cota grátis de hoje da YouTube Data API acabou (10.000 unidades). Ela volta à meia-noite do horário do Pacífico (≈ 4h–5h em Brasília). Buscas já feitas continuam no cache.";
    case "ipRefererBlocked":
    case "API_KEY_IP_ADDRESS_BLOCKED":
    case "API_KEY_HTTP_REFERRER_BLOCKED":
      return "A chave tem uma restrição de site/IP que bloqueia o Gênio. No Google Cloud, deixe “Restrições de aplicativo: Nenhuma” (mantenha só a restrição de API).";
    case "API_KEY_SERVICE_BLOCKED":
      return "A chave está restrita a outras APIs. No Google Cloud, em “Restrições de API”, marque “YouTube Data API v3”.";
  }
  if (status === 400 && /API key not valid/i.test(raw)) return "Chave da YouTube Data API inválida. Confira se colou a chave inteira na Config.";
  return `Erro da YouTube Data API (HTTP ${status}${reason ? `, ${reason}` : ""}): ${raw.slice(0, 200)}`;
}

async function call<T>(endpoint: keyof typeof COST, params: Record<string, string | number | undefined | null>, key = getApiKey()): Promise<T> {
  if (!key) throw new YouTubeApiError("Falta a chave da YouTube Data API. Cole a chave na aba Config.", "noKey");
  const url = new URL(`${API}/${endpoint}`);
  for (const [k, v] of Object.entries(params)) if (v != null && v !== "") url.searchParams.set(k, String(v));
  url.searchParams.set("key", key);

  let res: Response;
  try {
    res = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  } catch (e) {
    throw new YouTubeApiError(`Sem conexão com a YouTube Data API (${e instanceof Error ? e.message : String(e)}).`, "network");
  }
  addQuota(COST[endpoint]); // o Google cobra a unidade mesmo quando a chamada dá erro
  const text = await res.text();
  if (!res.ok) {
    let body: ApiErrorBody = {};
    try {
      body = JSON.parse(text);
    } catch {}
    const reason =
      body.error?.errors?.[0]?.reason ??
      // erros novos do Google vêm em details[].reason
      ((body.error as { details?: { reason?: string }[] } | undefined)?.details?.find((d) => d.reason)?.reason ?? null);
    throw new YouTubeApiError(friendlyError(res.status, reason, body.error?.message ?? text), reason, res.status);
  }
  return JSON.parse(text) as T;
}

// ───────────────────────── endpoints usados ─────────────────────────

export type SearchParams = {
  q: string;
  publishedAfter?: string | null; // ISO
  relevanceLanguage?: string | null; // ISO 639-1
  regionCode?: string | null; // ISO 3166-1 alpha-2
  order?: "viewCount" | "relevance" | "date";
  videoDuration?: "any" | "short" | "medium" | "long";
  maxResults?: number; // 1..50
};

type SearchResponse = { items?: { id?: { videoId?: string } }[] };

/** search.list (100 unidades): devolve só os ids de vídeo. */
export async function searchVideoIds(p: SearchParams): Promise<string[]> {
  const r = await call<SearchResponse>("search", {
    part: "snippet",
    type: "video",
    q: p.q,
    order: p.order ?? "viewCount",
    maxResults: Math.min(50, Math.max(1, p.maxResults ?? 50)),
    publishedAfter: p.publishedAfter,
    relevanceLanguage: p.relevanceLanguage,
    regionCode: p.regionCode,
    videoDuration: p.videoDuration ?? "any",
    safeSearch: "none",
  });
  return (r.items ?? []).map((i) => i.id?.videoId).filter((x): x is string => !!x);
}

export type VideoInfo = {
  id: string;
  title: string;
  description: string;
  channelId: string;
  channelTitle: string;
  publishedAt: string;
  thumbnailUrl: string | null;
  language: string | null; // defaultAudioLanguage ou defaultLanguage
  durationSec: number;
  views: number | null; // null quando o canal esconde
  likes: number | null;
  comments: number | null;
  liveBroadcast: boolean;
};

type Thumbs = Record<string, { url: string } | undefined>;
type VideosResponse = {
  items?: {
    id: string;
    snippet?: {
      title?: string;
      description?: string;
      channelId?: string;
      channelTitle?: string;
      publishedAt?: string;
      thumbnails?: Thumbs;
      defaultAudioLanguage?: string;
      defaultLanguage?: string;
      liveBroadcastContent?: string;
    };
    contentDetails?: { duration?: string };
    statistics?: { viewCount?: string; likeCount?: string; commentCount?: string };
  }[];
};

const num = (s: string | undefined) => (s == null ? null : Number(s));
const bestThumb = (t: Thumbs | undefined) => t?.maxres?.url ?? t?.standard?.url ?? t?.high?.url ?? t?.medium?.url ?? t?.default?.url ?? null;

/** Duração ISO 8601 do YouTube (PT1H2M3S, P1DT2H…) → segundos. */
export function parseIsoDuration(iso: string | undefined | null): number {
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?)?$/.exec(iso ?? "");
  if (!m) return 0;
  return Number(m[1] ?? 0) * 86400 + Number(m[2] ?? 0) * 3600 + Number(m[3] ?? 0) * 60 + Number(m[4] ?? 0);
}

function chunks<T>(arr: T[], n: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n));
  return out;
}

/** videos.list (1 unidade por 50 ids). */
export async function getVideos(ids: string[]): Promise<VideoInfo[]> {
  const out: VideoInfo[] = [];
  for (const batch of chunks([...new Set(ids)], 50)) {
    const r = await call<VideosResponse>("videos", { part: "snippet,contentDetails,statistics", id: batch.join(","), maxResults: 50 });
    for (const v of r.items ?? []) {
      const s = v.snippet ?? {};
      out.push({
        id: v.id,
        title: s.title ?? "",
        description: s.description ?? "",
        channelId: s.channelId ?? "",
        channelTitle: s.channelTitle ?? "",
        publishedAt: s.publishedAt ?? "",
        thumbnailUrl: bestThumb(s.thumbnails),
        language: s.defaultAudioLanguage ?? s.defaultLanguage ?? null,
        durationSec: parseIsoDuration(v.contentDetails?.duration),
        views: num(v.statistics?.viewCount),
        likes: num(v.statistics?.likeCount),
        comments: num(v.statistics?.commentCount),
        liveBroadcast: !!s.liveBroadcastContent && s.liveBroadcastContent !== "none",
      });
    }
  }
  return out;
}

export type ChannelInfo = {
  id: string;
  title: string;
  thumbnailUrl: string | null;
  subscribers: number | null; // null quando o canal esconde
  views: number;
  videoCount: number;
  country: string | null; // país declarado pelo canal (ISO 3166-1), quando informado
};

type ChannelsResponse = {
  items?: {
    id: string;
    snippet?: { title?: string; thumbnails?: Thumbs; country?: string };
    statistics?: { viewCount?: string; subscriberCount?: string; hiddenSubscriberCount?: boolean; videoCount?: string };
  }[];
};

/** channels.list (1 unidade por 50 ids). */
export async function getChannels(ids: string[]): Promise<Map<string, ChannelInfo>> {
  const out = new Map<string, ChannelInfo>();
  for (const batch of chunks([...new Set(ids.filter(Boolean))], 50)) {
    const r = await call<ChannelsResponse>("channels", { part: "snippet,statistics", id: batch.join(","), maxResults: 50 });
    for (const c of r.items ?? []) {
      const st = c.statistics ?? {};
      out.set(c.id, {
        id: c.id,
        title: c.snippet?.title ?? "",
        thumbnailUrl: bestThumb(c.snippet?.thumbnails),
        subscribers: st.hiddenSubscriberCount ? null : num(st.subscriberCount),
        views: Number(st.viewCount ?? 0),
        videoCount: Number(st.videoCount ?? 0),
        country: c.snippet?.country?.toUpperCase() || null,
      });
    }
  }
  return out;
}

/** Testa uma chave gastando 1 unidade (videos.list de um vídeo público conhecido). */
export async function testApiKey(key: string): Promise<void> {
  await call<VideosResponse>("videos", { part: "id", id: "jNQXAC9IVRw" }, key.trim());
}
