// Busca de imagens livres: Pexels e Pixabay (se o dono tiver chave grátis), Wikimedia Commons e Openverse (sem chave).
// Cada resultado traz autor e licença (vão para credits.json e para a descrição do vídeo).
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { cleanAuthor } from "./metadata";
import { ffmpeg } from "./proc";
import { DATA_DIR } from "./paths";
import { getSetting, SETTING_KEYS } from "./settings";

const UA = "Genio/0.1 (personal video tool; non-commercial script)";
const CACHE_DIR = path.join(DATA_DIR, "cache", "image-search");
const CACHE_MS = 14 * 24 * 3600_000;

export type ImageCandidate = {
  provider: "pexels" | "pixabay" | "wikimedia" | "openverse";
  id: string;
  url: string; // arquivo para baixar
  width: number;
  height: number;
  title: string;
  author: string;
  license: string;
  licenseUrl: string;
  sourceUrl: string; // página da imagem
  thumb?: string; // versão pequena para mostrar na tela (editor de cenas)
};

const stripHtml = (s: string) =>
  s
    .replace(/<[^>]*>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const lastCall = new Map<string, number>();
const MIN_GAP_MS = 1_000; // no máximo 1 busca por segundo em cada site

async function getJson(url: string, headers: Record<string, string> = {}): Promise<unknown> {
  const host = new URL(url).host;
  for (let attempt = 1; ; attempt++) {
    const wait = (lastCall.get(host) ?? 0) + MIN_GAP_MS - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    lastCall.set(host, Date.now());
    const res = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json", ...headers }, signal: AbortSignal.timeout(25_000) });
    if (res.status === 429) {
      if (attempt >= 3) throw new RateLimitError(url);
      const retryAfter = Math.min(60, Number(res.headers.get("retry-after")) || 5 * attempt);
      await new Promise((r) => setTimeout(r, retryAfter * 1000));
      continue;
    }
    if (!res.ok) throw new Error(`HTTP ${res.status} em ${host}`);
    return res.json();
  }
}

export class RateLimitError extends Error {
  constructor(url: string) {
    super(`Limite de buscas atingido em ${new URL(url).host}`);
  }
}

function cached<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const file = path.join(CACHE_DIR, crypto.createHash("sha1").update(key).digest("hex") + ".json");
  try {
    const st = fs.statSync(file);
    if (Date.now() - st.mtimeMs < CACHE_MS) return Promise.resolve(JSON.parse(fs.readFileSync(file, "utf8")) as T);
  } catch {
    /* sem cache */
  }
  return fn().then((v) => {
    fs.mkdirSync(CACHE_DIR, { recursive: true });
    fs.writeFileSync(file, JSON.stringify(v), "utf8");
    return v;
  });
}

// ───────────────────────── provedores ─────────────────────────

async function pexels(q: string, key: string): Promise<ImageCandidate[]> {
  type R = { photos: { id: number; width: number; height: number; url: string; alt: string; photographer: string; src: { large2x: string; original: string; medium?: string } }[] };
  const data = (await getJson(`https://api.pexels.com/v1/search?query=${encodeURIComponent(q)}&orientation=landscape&per_page=15`, {
    Authorization: key,
  })) as R;
  return data.photos.map((p) => ({
    provider: "pexels",
    id: String(p.id),
    url: p.width > 2600 ? p.src.large2x : p.src.original,
    width: p.width,
    height: p.height,
    title: p.alt || q,
    author: p.photographer,
    license: "Pexels License",
    licenseUrl: "https://www.pexels.com/license/",
    sourceUrl: p.url,
    thumb: p.src.medium,
  }));
}

async function pixabay(q: string, key: string): Promise<ImageCandidate[]> {
  type R = { hits: { id: number; pageURL: string; tags: string; largeImageURL: string; webformatURL?: string; imageWidth: number; imageHeight: number; user: string }[] };
  const data = (await getJson(
    `https://pixabay.com/api/?key=${encodeURIComponent(key)}&q=${encodeURIComponent(q)}&image_type=photo&orientation=horizontal&safesearch=true&per_page=20`,
  )) as R;
  return data.hits.map((h) => ({
    provider: "pixabay",
    id: String(h.id),
    url: h.largeImageURL,
    width: h.imageWidth,
    height: h.imageHeight,
    title: h.tags || q,
    author: h.user,
    license: "Pixabay Content License",
    licenseUrl: "https://pixabay.com/service/license-summary/",
    sourceUrl: h.pageURL,
    thumb: h.webformatURL,
  }));
}

const FREE_LICENSE = /^(cc0|cc[ -]by(-sa)?([ -]\d(\.\d)?)?.*|public domain|pd.*|attribution.*|no restrictions)$/i;

async function wikimedia(q: string): Promise<ImageCandidate[]> {
  type Page = {
    pageid: number;
    title: string;
    index?: number;
    imageinfo?: {
      thumburl?: string;
      thumbwidth?: number;
      thumbheight?: number;
      width: number;
      height: number;
      mime: string;
      descriptionurl: string;
      extmetadata?: Record<string, { value: string }>;
    }[];
  };
  const params = new URLSearchParams({
    action: "query",
    format: "json",
    generator: "search",
    gsrsearch: `${q} filetype:bitmap`,
    gsrnamespace: "6",
    gsrlimit: "20",
    prop: "imageinfo",
    iiprop: "url|size|mime|extmetadata",
    iiurlwidth: "1920",
    iiextmetadatafilter: "LicenseShortName|LicenseUrl|Artist|ObjectName|NonFree",
    origin: "*",
  });
  const data = (await getJson(`https://commons.wikimedia.org/w/api.php?${params}`)) as { query?: { pages?: Record<string, Page> } };
  const pages = Object.values(data.query?.pages ?? {}).sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
  const out: ImageCandidate[] = [];
  for (const p of pages) {
    const ii = p.imageinfo?.[0];
    if (!ii || !/^image\/(jpeg|png|webp)$/.test(ii.mime)) continue;
    const md = ii.extmetadata ?? {};
    if (md.NonFree?.value) continue;
    const license = stripHtml(md.LicenseShortName?.value ?? "");
    if (!FREE_LICENSE.test(license)) continue;
    out.push({
      provider: "wikimedia",
      id: String(p.pageid),
      url: ii.thumburl ?? ii.descriptionurl,
      width: ii.width,
      height: ii.height,
      title: stripHtml(md.ObjectName?.value ?? p.title.replace(/^File:/, "").replace(/\.[a-z]+$/i, "")).replace(/\s*label QS:[\s\S]*$/, ""),
      author: cleanAuthor(stripHtml(md.Artist?.value ?? "")) || "Wikimedia Commons",
      license,
      licenseUrl: md.LicenseUrl?.value ?? "",
      sourceUrl: ii.descriptionurl,
      thumb: ii.thumburl?.replace(/\/1920px-/, "/480px-"),
    });
  }
  return out;
}

async function openverse(q: string): Promise<ImageCandidate[]> {
  type R = {
    results: {
      id: string;
      title: string | null;
      url: string;
      width: number | null;
      height: number | null;
      creator: string | null;
      license: string;
      license_version: string | null;
      license_url: string;
      foreign_landing_url: string;
      filetype: string | null;
      thumbnail?: string | null;
    }[];
  };
  const params = new URLSearchParams({ q, license_type: "commercial,modification", page_size: "20", mature: "false" });
  const data = (await getJson(`https://api.openverse.org/v1/images/?${params}`)) as R;
  return data.results
    .filter((r) => !r.filetype || /^(jpg|jpeg|png|webp)$/i.test(r.filetype))
    .map((r) => ({
      provider: "openverse",
      id: r.id,
      url: r.url,
      width: r.width ?? 0,
      height: r.height ?? 0,
      title: stripHtml(r.title || "") || q,
      author: cleanAuthor(stripHtml(r.creator || "")) || "desconhecido",
      license: `${r.license.toUpperCase() === "CC0" || r.license === "pdm" ? r.license.toUpperCase() : `CC ${r.license.toUpperCase()}`}${r.license_version && r.license !== "pdm" ? ` ${r.license_version}` : ""}`,
      licenseUrl: r.license_url,
      sourceUrl: r.foreign_landing_url,
      thumb: r.thumbnail ?? undefined,
    }));
}

// ───────────────────────── busca combinada ─────────────────────────

const disabled = new Set<string>(); // provedores que bateram limite nesta execução

export type SearchLog = (msg: string) => void;

/** Busca candidatos em todos os provedores disponíveis, na ordem de preferência (com cache em disco). */
export async function searchImages(query: string, log?: SearchLog): Promise<ImageCandidate[]> {
  const pexelsKey = getSetting(SETTING_KEYS.pexelsKey);
  const pixabayKey = getSetting(SETTING_KEYS.pixabayKey);
  const providers: [string, () => Promise<ImageCandidate[]>][] = [];
  if (pexelsKey) providers.push(["pexels", () => pexels(query, pexelsKey)]);
  if (pixabayKey) providers.push(["pixabay", () => pixabay(query, pixabayKey)]);
  providers.push(["wikimedia", () => wikimedia(query)], ["openverse", () => openverse(query)]);

  const all: ImageCandidate[] = [];
  for (const [name, fn] of providers) {
    if (disabled.has(name)) continue;
    try {
      const found = await cached(`${name}|${query}`, fn);
      all.push(...found);
      if (found.filter(isGoodShape).length >= 3) break; // já tem opção boa: poupa as outras APIs
    } catch (e) {
      if (e instanceof RateLimitError) disabled.add(name);
      log?.(`Busca de imagem em ${name} falhou: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  return all;
}

const STOP = new Set(["the", "and", "with", "for", "from", "of", "in", "on", "a", "an", "at", "to", "by", "old", "close", "up"]);
const words = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 2 && !STOP.has(w));

/** Quanto o título da imagem tem a ver com a busca (0..1). Pexels/Pixabay já buscam por tags: valem 1. */
export function relevance(c: ImageCandidate, query: string): number {
  if (c.provider === "pexels" || c.provider === "pixabay") return 1;
  const q = words(query);
  if (!q.length) return 1;
  const title = new Set(words(c.title));
  const stem = (w: string) => w.replace(/(es|s)$/, "");
  const titleStems = new Set([...title].map(stem));
  return q.filter((w) => title.has(w) || titleStems.has(stem(w))).length / q.length;
}

/** Imagem grande e deitada (boa para 16:9). */
export function isGoodShape(c: ImageCandidate): boolean {
  if (!c.width || !c.height) return true; // tamanho desconhecido: confere depois de baixar
  return c.width >= 1000 && c.width / c.height >= 1.2;
}

/** Baixa um arquivo (até 30 MB). */
export async function download(url: string, dest: string): Promise<void> {
  const res = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(60_000), redirect: "follow" });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const len = Number(res.headers.get("content-length") ?? 0);
  if (len > 30 * 1024 * 1024) throw new Error("arquivo grande demais");
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > 30 * 1024 * 1024) throw new Error("arquivo grande demais");
  if (buf.length < 5_000) throw new Error("arquivo pequeno demais");
  fs.writeFileSync(dest, buf);
}

/** Normaliza uma imagem baixada/enviada: JPG até 2400 px + versão desfocada (fundo de cartões de texto). */
export async function normalizeImage(src: string, jpg: string, blur: string, signal?: AbortSignal) {
  await ffmpeg(["-i", src, "-frames:v", "1", "-vf", "scale='min(2400,iw)':-2:flags=lanczos,format=yuvj420p", "-q:v", "3", jpg], { signal, timeoutMs: 120_000 });
  await ffmpeg(["-i", jpg, "-frames:v", "1", "-vf", "scale=960:-2,boxblur=24:3,eq=brightness=-0.08", "-q:v", "5", blur], { signal, timeoutMs: 120_000 });
}
