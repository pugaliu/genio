// Fase 28 — thumbnails com contexto: antes de criar as thumbnails de um vídeo, o Claude olha as thumbnails dos
// vídeos OUTLIERS do mesmo nicho (as que já provaram que fazem clicar) e cria no mesmo padrão de sucesso, no
// estilo visual do canal e com as imagens do próprio vídeo. Inspiração, nunca cópia.
//
// De onde vêm as referências (sem gastar o Claude):
//   1) a ideia que originou o vídeo + as outras ideias da mesma caçada (aba Ideias), pela pontuação outlier;
//   2) ideias das caçadas usadas por outros vídeos do mesmo molde;
//   3) se ainda faltar, uma busca pelo nicho do molde na YouTube Data API (~102 unidades de cota, cache de 7 dias).
// As imagens são as miniaturas públicas do YouTube (i.ytimg.com/vi/<id>/mqdefault.jpg, 320x180, sem cota),
// guardadas em data/cache/thumb-refs/. A grade (R1…R12) vai junto na MESMA chamada que cria as thumbnails.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { getDb } from "./db";
import { applyMarket, fetchFromApi, getMarket, type Candidate } from "./ideas";
import { DATA_DIR } from "./paths";
import { makeContactSheet, SHEET_SIZE } from "./vision";
import { DAILY_QUOTA, getApiKey, getQuotaUsed } from "./youtube";

export const REF_MAX = SHEET_SIZE; // 12 = uma grade
export const REF_MIN = 4; // com menos que isso não vale a pena (o padrão não aparece)
export const REF_ENOUGH = 8; // com menos que isso no banco, completa com a busca pelo nicho
export const MIN_OUTLIER = 1.5; // views ≥ 1,5× a média do canal
const PER_CHANNEL = 2; // variedade: no máximo 2 thumbs do mesmo canal
const NICHE_CACHE_DAYS = 7;
const NICHE_QUOTA = 110; // 1 search.list (100) + videos/channels (2) com folga

export const REF_CACHE_DIR = () => path.join(DATA_DIR, "cache", "thumb-refs");

export type RefSource = "ideia" | "caçada" | "molde" | "nicho";

export type RefThumb = {
  videoId: string;
  title: string;
  channelTitle: string | null;
  views: number | null;
  score: number | null; // views ÷ média do canal
  source: RefSource;
};

type IdeaRefRow = { youtube_video_id: string; title: string; channel_title: string | null; channel_youtube_id: string | null; views: number | null; outlier_score: number | null };

const COLS = "youtube_video_id, title, channel_title, channel_youtube_id, views, outlier_score";

/** Junta listas em ordem, sem repetir vídeo, no máximo PER_CHANNEL por canal, priorizando os outliers. */
export function pickReferences(groups: { rows: IdeaRefRow[]; source: RefSource }[], max = REF_MAX, excludeVideoIds: string[] = []): RefThumb[] {
  const out: RefThumb[] = [];
  const seen = new Set(excludeVideoIds);
  const perChannel = new Map<string, number>();
  const take = (r: IdeaRefRow, source: RefSource) => {
    if (out.length >= max || seen.has(r.youtube_video_id)) return;
    const ch = r.channel_youtube_id ?? r.channel_title ?? r.youtube_video_id;
    if ((perChannel.get(ch) ?? 0) >= PER_CHANNEL) return;
    seen.add(r.youtube_video_id);
    perChannel.set(ch, (perChannel.get(ch) ?? 0) + 1);
    out.push({ videoId: r.youtube_video_id, title: r.title, channelTitle: r.channel_title, views: r.views, score: r.outlier_score, source });
  };
  // 1ª passada: só os outliers de verdade; 2ª: completa com o resto (ainda são os mais vistos da busca)
  for (const strict of [true, false])
    for (const g of groups)
      for (const r of g.rows) if (!strict || (r.outlier_score ?? 0) >= MIN_OUTLIER || g.source === "ideia") take(r, g.source);
  return out;
}

/** Referências que já estão no banco (ideias das caçadas). Não gasta cota nem Claude. */
export function referencesFromDb(opts: { ideaId: number | null; templateId: number | null }, max = REF_MAX): RefThumb[] {
  const db = getDb();
  const groups: { rows: IdeaRefRow[]; source: RefSource }[] = [];
  let searchId: number | null = null;
  if (opts.ideaId) {
    const idea = db.prepare(`SELECT ${COLS}, search_id FROM ideas WHERE id = ?`).get(opts.ideaId) as (IdeaRefRow & { search_id: number | null }) | undefined;
    if (idea) {
      groups.push({ rows: [idea], source: "ideia" });
      searchId = idea.search_id;
      if (searchId)
        groups.push({
          rows: db
            .prepare(`SELECT ${COLS} FROM ideas WHERE search_id = ? AND status != 'discarded' ORDER BY outlier_score DESC NULLS LAST, views DESC LIMIT 60`)
            .all(searchId) as IdeaRefRow[],
          source: "caçada",
        });
    }
  }
  if (opts.templateId) {
    const searches = (
      db
        .prepare(
          `SELECT DISTINCT i.search_id AS id FROM jobs j JOIN ideas i ON i.id = j.idea_id
           WHERE j.template_id = ? AND i.search_id IS NOT NULL ORDER BY j.id DESC LIMIT 6`,
        )
        .all(opts.templateId) as { id: number }[]
    )
      .map((r) => r.id)
      .filter((id) => id !== searchId);
    if (searches.length)
      groups.push({
        rows: db
          .prepare(
            `SELECT ${COLS} FROM ideas WHERE search_id IN (${searches.map(() => "?").join(",")}) AND status != 'discarded'
             ORDER BY outlier_score DESC NULLS LAST, views DESC LIMIT 80`,
          )
          .all(...searches) as IdeaRefRow[],
        source: "molde",
      });
  }
  return pickReferences(groups, max);
}

type NicheCache = { at: string; key: string; refs: RefThumb[] };

/**
 * Busca outliers pelo nicho do molde na YouTube Data API (quando o banco não tem referências suficientes).
 * Cache de 7 dias por nicho+idioma+mercado. Sem chave ou sem cota: devolve [] (a thumbnail segue sem referências).
 */
export async function referencesFromNiche(
  t: { niche: string; language: string },
  opts: { log?: (m: string) => void; fetcher?: typeof fetchFromApi } = {},
): Promise<RefThumb[]> {
  const niche = t.niche.trim().slice(0, 100);
  if (niche.length < 3) return [];
  const market = getMarket();
  const key = crypto.createHash("sha1").update(JSON.stringify([niche.toLowerCase(), t.language, market])).digest("hex").slice(0, 16);
  const file = path.join(REF_CACHE_DIR(), `nicho-${key}.json`);
  try {
    const c = JSON.parse(fs.readFileSync(file, "utf8")) as NicheCache;
    if (Date.now() - new Date(c.at).getTime() < NICHE_CACHE_DAYS * 86400_000) return c.refs;
  } catch {}
  if (!opts.fetcher && !getApiKey()) return [];
  if (!opts.fetcher && getQuotaUsed() + NICHE_QUOTA > DAILY_QUOTA) {
    opts.log?.("Cota da YouTube Data API quase no fim hoje: thumbnails sem referências do nicho.");
    return [];
  }
  const params = applyMarket(
    {
      queries: [niche],
      language: t.language.slice(0, 2).toLowerCase(),
      regionCode: null,
      publishedWithinDays: 365,
      count: REF_MAX * 2,
      minDurationMinutes: 4,
      maxDurationMinutes: null,
      order: "viewCount",
      minViews: 10_000,
      summary: `referências de thumbnail: ${niche}`,
    },
    market,
  );
  const { candidates } = await (opts.fetcher ?? fetchFromApi)(params);
  const rows: IdeaRefRow[] = candidates.map((c: Candidate) => ({
    youtube_video_id: c.video.id,
    title: c.video.title,
    channel_title: c.video.channelTitle || null,
    channel_youtube_id: c.video.channelId || null,
    views: c.views,
    outlier_score: c.score,
  }));
  const refs = pickReferences([{ rows, source: "nicho" }]);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify({ at: new Date().toISOString(), key: niche, refs } satisfies NicheCache, null, 2));
  return refs;
}

export type Downloader = (url: string) => Promise<Buffer | null>;

const defaultDownloader: Downloader = async (url) => {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(20_000) });
    if (!r.ok || !(r.headers.get("content-type") ?? "").startsWith("image/")) return null;
    return Buffer.from(await r.arrayBuffer());
  } catch {
    return null;
  }
};

/** Baixa (com cache) a miniatura pública 320x180 de cada referência. Devolve só as que deram certo. */
export async function downloadRefThumbs(refs: RefThumb[], download: Downloader = defaultDownloader): Promise<{ ref: RefThumb; file: string }[]> {
  const dir = REF_CACHE_DIR();
  fs.mkdirSync(dir, { recursive: true });
  const out: { ref: RefThumb; file: string }[] = [];
  for (const ref of refs) {
    if (!/^[\w-]{6,20}$/.test(ref.videoId)) continue;
    const file = path.join(dir, `${ref.videoId}.jpg`);
    if (!fs.existsSync(file) || fs.statSync(file).size < 1000) {
      const buf = await download(`https://i.ytimg.com/vi/${ref.videoId}/mqdefault.jpg`);
      if (!buf || buf.length < 1000) continue; // vídeo apagado/privado: o YouTube devolve um cinza de ~1 KB
      fs.writeFileSync(file, buf);
    }
    out.push({ ref, file });
  }
  return out;
}

export type RefsFile = { at: string; refs: RefThumb[]; sheet: string | null; pattern?: string };

const compact = new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 1 });

/** Linhas do prompt da thumbnail: a lista das referências (com o rótulo da grade) e as regras de inspiração. */
export function referencePromptLines(refs: RefThumb[], grid = "a 2ª grade anexada"): string[] {
  if (!refs.length) return [];
  return [
    `## Thumbnails de SUCESSO do nicho (referências) — VEJA ${grid} (R1, R2…)`,
    "São vídeos outliers de outros canais do mesmo nicho (views muito acima da média do próprio canal): o padrão visual delas já provou que faz clicar.",
    ...refs.map(
      (r, i) =>
        `- R${i + 1}: “${r.title.slice(0, 100)}”${r.score != null ? ` — ${r.score >= 10 ? Math.round(r.score) : r.score.toFixed(1)}× a média do canal` : ""}${r.views != null ? `, ${compact.format(r.views)} views` : ""}`,
    ),
    "",
    "## Como usar as referências",
    "- ANTES de criar, analise as referências e escreva em referencePattern (até 4 frases, em português) o padrão que se repete nas de sucesso: quantas palavras, tipo de gancho do texto (pergunta, número, segredo, contraste, alerta), emoção, close de rosto ou objeto único, contraste e cores, onde fica o texto, setas/comparação/números grandes.",
    "- Crie as opções no MESMO PADRÃO de sucesso, mas no estilo DESTE canal (preset e observações do molde) e com as imagens DESTE vídeo (escolhidas pelo id da cena, nunca R1/R2…).",
    "- Inspiração, NUNCA cópia: não repita textos, frases ou títulos das referências, nem a composição idêntica, personagens, logos, marcas ou rostos delas (risco de strike de direitos autorais e de “conteúdo reutilizado”).",
  ];
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();

/** O texto da thumbnail copia um pedaço (≥ 3 palavras) do título de uma referência? */
export function copiesReference(text: string, refs: RefThumb[]): RefThumb | null {
  const t = norm(text);
  if (t.split(" ").length < 3) return null;
  return refs.find((r) => ` ${norm(r.title)} `.includes(` ${t} `)) ?? null;
}

/**
 * Monta as referências de um job: lista (banco → nicho), baixa as miniaturas e grava `thumbnails/referencias.jpg`
 * + `thumbnails/referencias.json`. Retomável: se os dois arquivos existem, reaproveita. Nunca lança erro (sem
 * referências a thumbnail segue como antes).
 */
export async function prepareReferences(
  dir: string,
  input: { ideaId: number | null; templateId: number | null; niche: string; language: string },
  opts: { log?: (m: string, level?: "info" | "warn") => void; signal?: AbortSignal; download?: Downloader; fetcher?: typeof fetchFromApi } = {},
): Promise<{ sheet: string; refs: RefThumb[] } | null> {
  const log = opts.log ?? (() => {});
  const jsonFile = path.join(dir, "thumbnails", "referencias.json");
  const sheet = path.join(dir, "thumbnails", "referencias.jpg");
  try {
    const prev = JSON.parse(fs.readFileSync(jsonFile, "utf8")) as RefsFile;
    if (prev.sheet && fs.existsSync(sheet) && prev.refs.length) return { sheet, refs: prev.refs };
  } catch {}
  try {
    let refs = referencesFromDb({ ideaId: input.ideaId, templateId: input.templateId });
    if (refs.length < REF_ENOUGH) {
      try {
        const more = await referencesFromNiche({ niche: input.niche, language: input.language }, { log, fetcher: opts.fetcher });
        const have = new Set(refs.map((r) => r.videoId));
        refs = [...refs, ...more.filter((r) => !have.has(r.videoId))].slice(0, REF_MAX);
      } catch (e) {
        log(`Não consegui buscar thumbnails de referência do nicho (${e instanceof Error ? e.message : String(e)}).`, "warn");
      }
    }
    const got = await downloadRefThumbs(refs, opts.download);
    if (got.length < REF_MIN) {
      log(
        got.length
          ? `Só ${got.length} thumbnail(s) de referência do nicho: crio sem referências (cace ideias do nicho na aba Ideias para o Claude aprender o padrão).`
          : "Sem thumbnails de referência do nicho (cace ideias do nicho na aba Ideias para o Claude aprender o padrão de sucesso).",
      );
      return null;
    }
    await makeContactSheet(
      got.map((g, i) => ({ file: g.file, label: `R${i + 1}` })),
      sheet,
      opts.signal,
    );
    const used = got.map((g) => g.ref);
    fs.writeFileSync(jsonFile, JSON.stringify({ at: new Date().toISOString(), refs: used, sheet: "thumbnails/referencias.jpg" } satisfies RefsFile, null, 2));
    return { sheet, refs: used };
  } catch (e) {
    if (opts.signal?.aborted) throw e;
    log(`Não consegui montar as referências de thumbnail (${e instanceof Error ? e.message : String(e)}); sigo sem elas.`, "warn");
    return null;
  }
}

/** Guarda o padrão que o Claude enxergou (para o dono ler e para retomar). */
export function saveReferencePattern(dir: string, pattern: string) {
  const jsonFile = path.join(dir, "thumbnails", "referencias.json");
  try {
    const prev = JSON.parse(fs.readFileSync(jsonFile, "utf8")) as RefsFile;
    fs.writeFileSync(jsonFile, JSON.stringify({ ...prev, pattern }, null, 2));
  } catch {}
}

export function readReferences(dir: string): RefsFile | null {
  try {
    return JSON.parse(fs.readFileSync(path.join(dir, "thumbnails", "referencias.json"), "utf8")) as RefsFile;
  } catch {
    return null;
  }
}
