// Caçada de ideias (aba Ideias):
//   texto em linguagem natural → Claude converte em parâmetros → YouTube Data API busca →
//   pontuação outlier (views ÷ média do canal) → cards ordenados.
// Cache em duas camadas para poupar o limite do Pro e a cota da API:
//   1) mesmo texto (normalizado) → reaproveita os parâmetros já gerados pelo Claude (não chama o Claude);
//   2) mesmos parâmetros nas últimas CACHE_HOURS → reaproveita os resultados (não gasta cota).
import crypto from "node:crypto";
import { z } from "zod";
import { getDb } from "./db";
import { runClaude } from "./claude";
import { channelAverageViews, outlierScore, sortByOutlier } from "./outlier";
import { getSetting, setSetting, SETTING_KEYS } from "./settings";
import { COST, getApiKey, getChannels, getVideos, searchVideoIds, YouTubeApiError, type VideoInfo } from "./youtube";

export const CACHE_HOURS = 24;

// ───────────────────────── mercado (Fase 28) ─────────────────────────
// Por padrão a caçada prioriza conteúdo GRINGO (EUA e outros, em inglês): é lá que estão os outliers que ainda não
// chegaram ao público brasileiro. O dono pode trocar na aba Ideias; o que o pedido citar (idioma/país) sempre vence.

export const MARKET_IDS = ["gringo", "brasil", "mundo"] as const;
export type Market = (typeof MARKET_IDS)[number];
export const DEFAULT_MARKET: Market = "gringo";

export type MarketDef = {
  id: Market;
  label: string;
  hint: string;
  language: string; // idioma padrão dos vídeos (quando o pedido não diz)
  regions: string[]; // países usados na busca (um por termo, em rodízio)
  excludeCountries: string[]; // canais destes países ficam de fora
};

export const MARKETS: Record<Market, MarketDef> = {
  gringo: {
    id: "gringo",
    label: "🌎 Gringo",
    hint: "vídeos em inglês de canais dos EUA, Reino Unido, Canadá, Austrália e outros (sem canais do Brasil e de Portugal)",
    language: "en",
    regions: ["US", "GB", "CA", "AU"],
    excludeCountries: ["BR", "PT"],
  },
  brasil: { id: "brasil", label: "🇧🇷 Brasil", hint: "vídeos em português, buscando no Brasil", language: "pt", regions: ["BR"], excludeCountries: [] },
  mundo: { id: "mundo", label: "🗺️ Qualquer lugar", hint: "sem país; idioma do pedido (se não disser, inglês)", language: "en", regions: [], excludeCountries: [] },
};

export function isMarket(x: unknown): x is Market {
  return typeof x === "string" && (MARKET_IDS as readonly string[]).includes(x);
}

/** Mercado escolhido na aba Ideias (padrão: gringo). */
export function getMarket(): Market {
  const v = getSetting(SETTING_KEYS.ideasMarket);
  return isMarket(v) ? v : DEFAULT_MARKET;
}

export function setMarket(m: Market) {
  setSetting(SETTING_KEYS.ideasMarket, m);
}

// ───────────────────────── parâmetros (gerados pelo Claude) ─────────────────────────

/** O que o Claude devolve: idioma/país só quando o pedido cita (senão o mercado decide). */
export const ClaudeIdeaParamsSchema = z.object({
  queries: z
    .array(z.string().trim().min(2).max(100))
    .min(1)
    .max(3)
    .describe("1 a 3 termos de busca do YouTube, NO IDIOMA dos vídeos procurados, curtos (2–5 palavras), variando o ângulo do nicho"),
  language: z
    .string()
    .regex(/^[a-z]{2}$/)
    .nullable()
    .describe("idioma dos vídeos, ISO 639-1 (ex.: en, pt, es), SÓ se o pedido citar o idioma ou um país; senão null"),
  regionCode: z.string().regex(/^[A-Z]{2}$/).nullable().describe("país ISO 3166-1 (ex.: US, BR) só se o pedido citar um país; senão null"),
  publishedWithinDays: z.number().int().min(1).max(3650).nullable().describe("só vídeos publicados nos últimos N dias; null = qualquer data"),
  count: z.number().int().min(1).max(50).describe("quantas ideias mostrar"),
  minDurationMinutes: z.number().min(0).max(600).describe("duração mínima do vídeo em minutos"),
  maxDurationMinutes: z.number().min(1).max(600).nullable().describe("duração máxima em minutos; null = sem limite"),
  order: z.enum(["viewCount", "relevance"]).describe("viewCount = mais vistos primeiro (padrão); relevance = mais relevantes ao termo"),
  minViews: z.number().int().min(0).describe("mínimo de views do vídeo para entrar"),
  summary: z.string().trim().max(300).describe("resumo em português do que será buscado, 1 frase"),
});
export type ClaudeIdeaParams = z.infer<typeof ClaudeIdeaParamsSchema>;

/** Parâmetros finais da busca (Claude + mercado). É o que fica gravado em idea_searches.params_json. */
export const IdeaParamsSchema = ClaudeIdeaParamsSchema.omit({ language: true, regionCode: true }).extend({
  language: z.string().regex(/^[a-z]{2}$/),
  market: z.enum(MARKET_IDS),
  regions: z.array(z.string().regex(/^[A-Z]{2}$/)).max(6),
  excludeCountries: z.array(z.string().regex(/^[A-Z]{2}$/)).max(10),
});
export type IdeaParams = z.infer<typeof IdeaParamsSchema>;

export const DEFAULT_COUNT = 15;

/** Aplica o mercado ao que o Claude devolveu. O pedido vence: país citado → só ele; outro idioma → sem país nem exclusão. */
export function applyMarket(raw: ClaudeIdeaParams, market: Market): IdeaParams {
  const m = MARKETS[market];
  const { regionCode, language: rawLang, ...rest } = raw;
  const language = rawLang ?? m.language;
  const sameLang = language === m.language;
  return {
    ...rest,
    language,
    market,
    regions: regionCode ? [regionCode] : sameLang ? [...m.regions] : [],
    excludeCountries: regionCode || !sameLang ? [] : [...m.excludeCountries],
  };
}

/** Parâmetros gravados por versões antigas (antes do mercado) → formato atual. */
export function normalizeStoredParams(json: string): IdeaParams {
  const p = JSON.parse(json) as Partial<IdeaParams> & { regionCode?: string | null };
  const { regionCode, ...rest } = p;
  return {
    ...(rest as IdeaParams),
    market: isMarket(p.market) ? p.market : "mundo",
    regions: Array.isArray(p.regions) ? p.regions : regionCode ? [regionCode] : [],
    excludeCountries: Array.isArray(p.excludeCountries) ? p.excludeCountries : [],
  };
}

export function normalizeQueryText(text: string): string {
  return text.trim().replace(/\s+/g, " ").toLowerCase();
}

const LANG_NAMES: Record<string, string> = { en: "inglês", pt: "português", es: "espanhol", fr: "francês", de: "alemão", it: "italiano" };

export function paramsPrompt(text: string, today: string, market: Market = DEFAULT_MARKET): string {
  const m = MARKETS[market];
  const lang = `${LANG_NAMES[m.language] ?? m.language} (${m.language})`;
  return [
    "Converta o pedido abaixo em parâmetros de busca da YouTube Data API v3 para achar vídeos de referência (ideias outliers) de um nicho.",
    `Hoje é ${today}.`,
    `O dono escolheu caçar em: ${m.label.replace(/^\S+\s/, "")} — ${m.hint}. Se o pedido não citar idioma, os vídeos procurados são em ${lang}.`,
    "",
    "Regras:",
    `- queries: termos que o PÚBLICO dos vídeos digitaria no YouTube, escritos no idioma dos vídeos (o do pedido ou, se não citar, ${lang}). Ex.: pedido em português para vídeos em inglês → termos em inglês.`,
    "  Use 1 termo se o nicho é bem específico; até 3 variações (sub-temas diferentes do nicho) se for amplo. Cada termo custa cota, então não repita sentidos.",
    "- language: SÓ se o pedido citar o idioma (\"em português\", \"em espanhol\"…) ou um país; senão null (o Gênio usa o idioma do mercado escolhido).",
    "- regionCode: SÓ se o pedido citar um país; senão null.",
    "- publishedWithinDays: converta \"últimos 30 dias\", \"este ano\", \"últimos 6 meses\" etc. em dias. Se não disser, use 365.",
    `- count: quantas ideias o dono pediu. Se não disser, use ${DEFAULT_COUNT}.`,
    "- O canal faz vídeos LONGOS: minDurationMinutes padrão 8 (nunca traga Shorts). maxDurationMinutes padrão null. Respeite se o pedido disser outra duração.",
    "- minViews padrão 10000; diminua (ex.: 1000) para nichos muito pequenos ou períodos curtos (≤ 14 dias).",
    "- order padrão viewCount.",
    "",
    `Pedido do dono: ${text}`,
  ].join("\n");
}

/** Pega parâmetros do cache (mesmo texto e mercado) ou pede ao Claude. */
export async function resolveParams(
  text: string,
  opts: { force?: boolean; market?: Market; legacyOk?: boolean } = {},
): Promise<{ params: IdeaParams; raw: ClaudeIdeaParams; fromCache: boolean }> {
  const norm = normalizeQueryText(text);
  const market = opts.market ?? getMarket();
  if (!opts.force) {
    const db = getDb();
    const row = db
      .prepare("SELECT claude_params_json FROM idea_searches WHERE query_text = ? AND market = ? AND claude_params_json IS NOT NULL ORDER BY id DESC LIMIT 1")
      .get(norm, market) as { claude_params_json: string } | undefined;
    let cached = row ? ClaudeIdeaParamsSchema.safeParse(JSON.parse(row.claude_params_json)) : null;
    if (!cached?.success && opts.legacyOk) {
      // busca feita antes do mercado existir: "Atualizar" reaproveita os parâmetros antigos (sem Claude)
      const old = db.prepare("SELECT params_json FROM idea_searches WHERE query_text = ? AND market IS NULL ORDER BY id DESC LIMIT 1").get(norm) as
        | { params_json: string }
        | undefined;
      cached = old ? ClaudeIdeaParamsSchema.safeParse(JSON.parse(old.params_json)) : null;
    }
    if (cached?.success) return { params: applyMarket(cached.data, market), raw: cached.data, fromCache: true };
  }
  const today = new Date().toISOString().slice(0, 10);
  const r = await runClaude({ prompt: paramsPrompt(text, today, market), schema: ClaudeIdeaParamsSchema, purpose: "ideas-params" });
  return { params: applyMarket(r.data, market), raw: r.data, fromCache: false };
}

/** Hash dos parâmetros que mudam o resultado (o resumo não entra). */
export function paramsHash(p: IdeaParams): string {
  const key = {
    queries: p.queries.map((q) => q.toLowerCase()),
    language: p.language,
    regions: p.regions,
    excludeCountries: p.excludeCountries,
    publishedWithinDays: p.publishedWithinDays,
    count: p.count,
    minDurationMinutes: p.minDurationMinutes,
    maxDurationMinutes: p.maxDurationMinutes,
    order: p.order,
    minViews: p.minViews,
  };
  return crypto.createHash("sha1").update(JSON.stringify(key)).digest("hex");
}

// ───────────────────────── tipos de saída ─────────────────────────

export type IdeaStatus = "new" | "queued" | "discarded";

export type IdeaCard = {
  id: number;
  youtubeVideoId: string;
  url: string;
  title: string;
  thumbnailUrl: string | null;
  channelId: string | null;
  channelTitle: string | null;
  channelCountry: string | null;
  channelSubscribers: number | null;
  channelAvgViews: number | null;
  channelVideoCount: number | null;
  views: number | null;
  score: number | null;
  durationSec: number | null;
  language: string | null;
  publishedAt: string | null;
  status: IdeaStatus;
};

export type SearchInfo = {
  id: number;
  queryText: string;
  params: IdeaParams;
  quotaUnits: number;
  createdAt: string; // ISO
  expiresAt: string | null;
  expired: boolean;
  resultCount: number;
};

export type HuntResult = {
  search: SearchInfo;
  ideas: IdeaCard[];
  fromCache: { params: boolean; results: boolean };
  stats?: { candidates: number; filtered: number };
};

type IdeaRow = {
  id: number;
  youtube_video_id: string;
  title: string;
  thumbnail_url: string | null;
  channel_youtube_id: string | null;
  channel_title: string | null;
  channel_country: string | null;
  channel_subscribers: number | null;
  channel_avg_views: number | null;
  channel_video_count: number | null;
  views: number | null;
  outlier_score: number | null;
  duration_sec: number | null;
  language: string | null;
  published_at: string | null;
  status: IdeaStatus;
};

function toCard(r: IdeaRow): IdeaCard {
  return {
    id: r.id,
    youtubeVideoId: r.youtube_video_id,
    url: `https://www.youtube.com/watch?v=${r.youtube_video_id}`,
    title: r.title,
    thumbnailUrl: r.thumbnail_url,
    channelId: r.channel_youtube_id,
    channelTitle: r.channel_title,
    channelCountry: r.channel_country ?? null,
    channelSubscribers: r.channel_subscribers,
    channelAvgViews: r.channel_avg_views,
    channelVideoCount: r.channel_video_count,
    views: r.views,
    score: r.outlier_score,
    durationSec: r.duration_sec,
    language: r.language,
    publishedAt: r.published_at,
    status: r.status,
  };
}

type SearchRow = {
  id: number;
  query_text: string;
  params_json: string;
  params_hash: string;
  results_json: string | null;
  quota_units: number;
  created_at: string;
  expires_at: string | null;
};

const sqlToIso = (s: string) => (s.includes("T") ? s : `${s.replace(" ", "T")}Z`);

function toSearchInfo(r: SearchRow): SearchInfo {
  const ids = JSON.parse(r.results_json ?? "[]") as number[];
  return {
    id: r.id,
    queryText: r.query_text,
    params: normalizeStoredParams(r.params_json),
    quotaUnits: r.quota_units,
    createdAt: sqlToIso(r.created_at),
    expiresAt: r.expires_at,
    expired: !r.expires_at || new Date(r.expires_at).getTime() <= Date.now(),
    resultCount: ids.length,
  };
}

function cardsFor(ids: number[]): IdeaCard[] {
  if (!ids.length) return [];
  const rows = getDb()
    .prepare(`SELECT * FROM ideas WHERE id IN (${ids.map(() => "?").join(",")})`)
    .all(...ids) as IdeaRow[];
  const byId = new Map(rows.map((r) => [r.id, r]));
  // mantém a ordem gravada na busca (já ordenada pela pontuação)
  return ids.map((id) => byId.get(id)).filter((r): r is IdeaRow => !!r).map(toCard);
}

// ───────────────────────── caçada ─────────────────────────

export type Candidate = {
  video: VideoInfo;
  channelAvg: number | null;
  subscribers: number | null;
  channelVideoCount: number | null;
  channelCountry: string | null;
  score: number | null;
  views: number | null;
};

/** Mercado gringo: tira canais que declaram país excluído (Brasil/Portugal). País não informado fica. */
export function filterByCountry<T extends { channelCountry: string | null }>(list: T[], exclude: string[]): T[] {
  if (!exclude.length) return list;
  return list.filter((c) => !c.channelCountry || !exclude.includes(c.channelCountry));
}

/** País usado no i-ésimo termo de busca (rodízio entre os países do mercado). */
export function regionFor(p: Pick<IdeaParams, "regions">, i: number): string | null {
  return p.regions.length ? p.regions[i % p.regions.length] : null;
}

/** Filtros aplicados aos vídeos que a API devolveu (função pura, testável). */
export function filterCandidates(videos: VideoInfo[], p: IdeaParams): VideoInfo[] {
  const minSec = p.minDurationMinutes * 60;
  const maxSec = p.maxDurationMinutes ? p.maxDurationMinutes * 60 : Infinity;
  return videos.filter((v) => {
    if (v.liveBroadcast) return false;
    if (v.durationSec < minSec || v.durationSec > maxSec) return false;
    if (v.views == null || v.views < p.minViews) return false;
    // relevanceLanguage não é estrito: descarta quando o vídeo declara outro idioma
    if (v.language && v.language.slice(0, 2).toLowerCase() !== p.language) return false;
    return true;
  });
}

/** Busca na API (gasta cota), calcula a pontuação e devolve os melhores `count`. Também usada pelas referências de thumbnail. */
export async function fetchFromApi(p: IdeaParams): Promise<{ candidates: Candidate[]; quotaUnits: number; total: number }> {
  let quota = 0;
  const publishedAfter = p.publishedWithinDays ? new Date(Date.now() - p.publishedWithinDays * 86400_000).toISOString() : null;
  // ≥ 20 min: o filtro "long" da busca já corta o que não serve; abaixo disso filtramos depois pela duração real
  const videoDuration = p.minDurationMinutes >= 20 ? "long" : p.maxDurationMinutes != null && p.maxDurationMinutes <= 4 ? "short" : "any";

  const ids = new Set<string>();
  for (const [i, q] of p.queries.entries()) {
    const found = await searchVideoIds({ q, publishedAfter, relevanceLanguage: p.language, regionCode: regionFor(p, i), order: p.order, videoDuration, maxResults: 50 });
    quota += COST.search;
    found.forEach((id) => ids.add(id));
  }

  const videos = await getVideos([...ids]);
  quota += Math.ceil(ids.size / 50) * COST.videos;
  const kept = filterCandidates(videos, p);

  const channelIds = [...new Set(kept.map((v) => v.channelId))];
  const channels = await getChannels(channelIds);
  quota += Math.ceil(channelIds.length / 50) * COST.channels;

  const all = kept.map((v): Candidate => {
    const ch = channels.get(v.channelId);
    const avg = ch ? channelAverageViews(ch.views, ch.videoCount) : null;
    return {
      video: v,
      channelAvg: avg,
      subscribers: ch?.subscribers ?? null,
      channelVideoCount: ch?.videoCount ?? null,
      channelCountry: ch?.country ?? null,
      score: outlierScore(v.views, avg),
      views: v.views,
    };
  });
  const candidates = filterByCountry(all, p.excludeCountries);
  return { candidates: sortByOutlier(candidates).slice(0, p.count), quotaUnits: quota, total: videos.length };
}

/** Grava/atualiza as ideias (mantém o status: na fila/descartada) e devolve os ids do banco na mesma ordem. */
function upsertIdeas(searchId: number, list: Candidate[], language: string): number[] {
  const db = getDb();
  const up = db.prepare(`
    INSERT INTO ideas (search_id, youtube_video_id, title, description, thumbnail_url, channel_youtube_id, channel_title, channel_country,
                       channel_subscribers, channel_avg_views, channel_video_count, views, outlier_score, language,
                       published_at, duration_sec, updated_at)
    VALUES (@searchId, @vid, @title, @description, @thumb, @channelId, @channelTitle, @country, @subs, @avg, @vcount, @views, @score,
            @language, @publishedAt, @duration, datetime('now'))
    ON CONFLICT(youtube_video_id) DO UPDATE SET
      title = excluded.title, description = excluded.description, thumbnail_url = excluded.thumbnail_url,
      channel_title = excluded.channel_title, channel_country = COALESCE(excluded.channel_country, ideas.channel_country), channel_subscribers = excluded.channel_subscribers,
      channel_avg_views = excluded.channel_avg_views, channel_video_count = excluded.channel_video_count,
      views = excluded.views, outlier_score = excluded.outlier_score, duration_sec = excluded.duration_sec,
      language = COALESCE(excluded.language, ideas.language), updated_at = excluded.updated_at
  `);
  const getId = db.prepare("SELECT id FROM ideas WHERE youtube_video_id = ?");
  return db.transaction(() =>
    list.map((c) => {
      const v = c.video;
      up.run({
        searchId,
        vid: v.id,
        title: v.title,
        description: v.description.slice(0, 5000),
        thumb: v.thumbnailUrl,
        channelId: v.channelId || null,
        channelTitle: v.channelTitle || null,
        country: c.channelCountry,
        subs: c.subscribers,
        avg: c.channelAvg,
        vcount: c.channelVideoCount,
        views: c.views,
        score: c.score,
        language: v.language ?? language,
        publishedAt: v.publishedAt || null,
        duration: Math.round(v.durationSec),
      });
      return (getId.get(v.id) as { id: number }).id;
    }),
  )();
}

/**
 * A caçada completa. `refresh` ignora o cache de RESULTADOS (gasta cota de novo, views atualizadas);
 * os parâmetros do mesmo texto continuam vindo do cache (não gasta o Claude de novo).
 */
export async function huntIdeas(text: string, opts: { refresh?: boolean; market?: Market } = {}): Promise<HuntResult> {
  const queryText = normalizeQueryText(text);
  if (queryText.length < 3) throw new Error("Escreva o que você quer caçar (ex.: “cace 15 ideias do nicho aquarismo, em inglês”).");
  if (!getApiKey()) throw new YouTubeApiError("Falta a chave da YouTube Data API. Cole a chave na aba Config.", "noKey");
  const db = getDb();
  const market = opts.market ?? getMarket();
  const { params, raw, fromCache: paramsCached } = await resolveParams(text, { market, legacyOk: opts.refresh });
  const hash = paramsHash(params);

  const existing = db.prepare("SELECT * FROM idea_searches WHERE params_hash = ?").get(hash) as SearchRow | undefined;
  if (existing && !opts.refresh && existing.results_json && existing.expires_at && new Date(existing.expires_at).getTime() > Date.now()) {
    // outro texto pode ter chegado aos mesmos parâmetros: guarda este texto também (para pular o Claude da próxima vez)
    db.prepare("UPDATE idea_searches SET query_text = ?, market = ?, claude_params_json = ? WHERE id = ?").run(queryText, market, JSON.stringify(raw), existing.id);
    const row = db.prepare("SELECT * FROM idea_searches WHERE id = ?").get(existing.id) as SearchRow;
    return { search: toSearchInfo(row), ideas: cardsFor(JSON.parse(row.results_json!)), fromCache: { params: paramsCached, results: true } };
  }

  const { candidates, quotaUnits, total } = await fetchFromApi(params);
  const expiresAt = new Date(Date.now() + CACHE_HOURS * 3600_000).toISOString();
  const searchId = existing
    ? (db
        .prepare(
          "UPDATE idea_searches SET query_text = ?, params_json = ?, market = ?, claude_params_json = ?, quota_units = quota_units + ?, created_at = datetime('now'), expires_at = ? WHERE id = ? RETURNING id",
        )
        .get(queryText, JSON.stringify(params), market, JSON.stringify(raw), quotaUnits, expiresAt, existing.id) as { id: number }).id
    : Number(
        db
          .prepare("INSERT INTO idea_searches (query_text, params_json, params_hash, market, claude_params_json, quota_units, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
          .run(queryText, JSON.stringify(params), hash, market, JSON.stringify(raw), quotaUnits, expiresAt).lastInsertRowid,
      );
  const ideaIds = upsertIdeas(searchId, candidates, params.language);
  db.prepare("UPDATE idea_searches SET results_json = ? WHERE id = ?").run(JSON.stringify(ideaIds), searchId);
  const row = db.prepare("SELECT * FROM idea_searches WHERE id = ?").get(searchId) as SearchRow;
  return {
    search: toSearchInfo(row),
    ideas: cardsFor(ideaIds),
    fromCache: { params: paramsCached, results: false },
    stats: { candidates: total, filtered: candidates.length },
  };
}

// ───────────────────────── leitura / ações ─────────────────────────

export function getSearch(id: number): HuntResult | null {
  const row = getDb().prepare("SELECT * FROM idea_searches WHERE id = ?").get(id) as SearchRow | undefined;
  if (!row) return null;
  return { search: toSearchInfo(row), ideas: cardsFor(JSON.parse(row.results_json ?? "[]")), fromCache: { params: true, results: true } };
}

export function listRecentSearches(limit = 12): SearchInfo[] {
  return (getDb().prepare("SELECT * FROM idea_searches WHERE results_json IS NOT NULL ORDER BY created_at DESC, id DESC LIMIT ?").all(limit) as SearchRow[]).map(
    toSearchInfo,
  );
}

export function deleteSearch(id: number): boolean {
  return getDb().prepare("DELETE FROM idea_searches WHERE id = ?").run(id).changes > 0;
}

export function getIdea(id: number): IdeaCard | null {
  const r = getDb().prepare("SELECT * FROM ideas WHERE id = ?").get(id) as IdeaRow | undefined;
  return r ? toCard(r) : null;
}

export function setIdeaStatus(id: number, status: IdeaStatus): IdeaCard | null {
  getDb().prepare("UPDATE ideas SET status = ? WHERE id = ?").run(status, id);
  return getIdea(id);
}
