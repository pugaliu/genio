// Metadados do vídeo para o YouTube: capítulos (a partir dos tempos das cenas), descrição montada em blocos,
// créditos das imagens e limpeza de títulos/tags dentro dos limites do YouTube. Funções puras (testáveis).

export const LIMITS = { title: 100, description: 5000, tagsTotal: 500, tag: 100 } as const;

type Labels = { chapters: string; credits: string; product: string; license: string; source: string; more: string };
const LABELS: Record<string, Labels> = {
  pt: { chapters: "Capítulos", credits: "Créditos das imagens", product: "Conheça", license: "licença", source: "fonte", more: "e outras imagens de domínio público/licença livre" },
  en: { chapters: "Chapters", credits: "Image credits", product: "Check out", license: "license", source: "source", more: "and other public-domain/freely licensed images" },
  es: { chapters: "Capítulos", credits: "Créditos de las imágenes", product: "Conoce", license: "licencia", source: "fuente", more: "y otras imágenes de dominio público/licencia libre" },
  fr: { chapters: "Chapitres", credits: "Crédits des images", product: "Découvrez", license: "licence", source: "source", more: "et d’autres images libres de droits" },
  de: { chapters: "Kapitel", credits: "Bildnachweise", product: "Mehr dazu", license: "Lizenz", source: "Quelle", more: "und weitere frei lizenzierte Bilder" },
  it: { chapters: "Capitoli", credits: "Crediti delle immagini", product: "Scopri", license: "licenza", source: "fonte", more: "e altre immagini di pubblico dominio/licenza libera" },
};
export const labelsFor = (language: string): Labels => LABELS[language.slice(0, 2).toLowerCase()] ?? LABELS.en;

/** YouTube não aceita < e > em título/descrição/tags. */
export const stripAngles = (s: string) => s.replace(/[<>]/g, "");

export function cleanTitle(s: string): string {
  const t = stripAngles(s).replace(/\s+/g, " ").trim();
  if (t.length <= LIMITS.title) return t;
  const cut = t.slice(0, LIMITS.title - 1);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), 60)).trim()}…`;
}

/** 0:00, 4:05, 1:02:03 */
export function fmtTimestamp(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

export type Chapter = { start: number; title: string };

/**
 * Capítulos a partir das cenas (início de cada chapterIndex). Regras do YouTube: o primeiro em 0:00,
 * cada capítulo com pelo menos 10 s, em ordem crescente. Capítulos curtos demais são juntados ao anterior.
 */
export function buildChapters(
  scenes: { id: string; chapterIndex: number; chapterTitle: string }[],
  starts: Map<string, number>, // id da cena → início em segundos
  durationSec: number,
): Chapter[] {
  const raw: Chapter[] = [];
  let last = -1;
  for (const s of scenes) {
    if (s.chapterIndex === last) continue;
    last = s.chapterIndex;
    const start = starts.get(s.id);
    if (start == null) continue;
    raw.push({ start: Math.floor(start), title: cleanTitle(s.chapterTitle).replace(/^\d+[:.)]\s*/, "") });
  }
  if (!raw.length) return [];
  raw[0].start = 0;
  const out: Chapter[] = [];
  for (const c of raw) {
    const prev = out[out.length - 1];
    if (prev && c.start - prev.start < 10) continue; // muito perto do anterior
    out.push(c);
  }
  // o último também precisa de 10 s até o fim
  while (out.length > 1 && durationSec - out[out.length - 1].start < 10) out.pop();
  return out;
}

/** Limpa o autor vindo do Wikimedia/Openverse (às vezes vem com o texto da licença inteiro, ou repetido). */
export function cleanAuthor(raw: string): string {
  let a = raw.replace(/\s+/g, " ").trim();
  const cut = a.search(/\s(Camera location|Licensing|This file is licensed|View this and other|You are free)|https?:\/\//i);
  if (cut > 0) a = a.slice(0, cut).trim();
  const half = a.length / 2;
  if (Number.isInteger(half) && a.slice(0, half) === a.slice(half)) a = a.slice(0, half);
  if (a.length > 80) a = `${a.slice(0, 80).replace(/\s+\S*$/, "")}…`;
  return a.replace(/[\s,;·(\[-]+$/, "");
}

/** Licenças que pedem atribuição (CC BY, CC BY-SA…); domínio público/CC0 não pedem. */
const needsAttribution = (license: string) => /\bBY\b/i.test(license);

export type CreditItem = { title: string; author: string; license: string; licenseUrl: string; sourceUrl: string };

type CreditMode = "full" | "medium" | "mixed" | "short";

function creditsBlock(credits: CreditItem[], L: Labels, mode: CreditMode): string {
  const seen = new Set<string>();
  const lines: string[] = [];
  // nos modos compactos, quem exige atribuição vem primeiro (e, no "mixed", mantém o link da fonte)
  const ordered = mode === "full" || mode === "medium" ? credits : [...credits].sort((a, b) => Number(needsAttribution(b.license)) - Number(needsAttribution(a.license)));
  for (const c of ordered) {
    const author = cleanAuthor(c.author) || "?";
    const title = c.title.replace(/\s+/g, " ").trim();
    const m = mode === "mixed" ? (needsAttribution(c.license) ? "medium" : "short") : mode;
    let line: string;
    if (m === "full") line = `• ${title ? `“${title}” — ` : ""}${author} — ${c.license}${c.licenseUrl ? ` (${c.licenseUrl})` : ""}${c.sourceUrl ? ` — ${c.sourceUrl}` : ""}`;
    else if (m === "medium") line = `• ${author} — ${c.license}${c.sourceUrl ? ` — ${c.sourceUrl}` : ""}`;
    else line = `• ${author} (${c.license})`;
    line = stripAngles(line);
    if (seen.has(line)) continue;
    seen.add(line);
    lines.push(line);
  }
  return `${L.credits}:\n${lines.join("\n")}`;
}

export type DescriptionInput = {
  language: string;
  intro: string; // texto do Claude (2–3 parágrafos curtos)
  chapters: Chapter[];
  product?: { name: string; url: string; pitch: string } | null;
  credits: CreditItem[];
  hashtags: string[];
};

/** Monta a descrição: intro, produto, capítulos, créditos e hashtags — e encolhe os créditos se passar de 5000 caracteres. */
export function buildDescription(d: DescriptionInput): string {
  const L = labelsFor(d.language);
  // o Claude às vezes devolve "\n" literal em vez de quebra de linha
  const intro = d.intro
    .replace(/(\\r)?\\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  const parts: string[] = [stripAngles(intro)];
  if (d.product && d.product.url) {
    const pitch = stripAngles(d.product.pitch.trim());
    parts.push(`${pitch ? `${pitch}\n` : ""}👉 ${stripAngles(d.product.name.trim()) || L.product}: ${d.product.url}`);
  }
  if (d.chapters.length >= 2) parts.push(`${L.chapters}:\n${d.chapters.map((c) => `${fmtTimestamp(c.start)} ${c.title}`).join("\n")}`);
  const tags = d.hashtags
    .map((h) => `#${h.replace(/^#+/, "").replace(/[^\p{L}\p{N}_]/gu, "")}`)
    .filter((h) => h.length > 1)
    .slice(0, 5)
    .join(" ");
  const head = parts.join("\n\n");
  const tail = tags ? `\n\n${tags}` : "";
  if (!d.credits.length) return (head + tail).slice(0, LIMITS.description);
  for (const mode of ["full", "medium", "mixed", "short"] as const) {
    const text = `${head}\n\n${creditsBlock(d.credits, L, mode)}${tail}`;
    if (text.length <= LIMITS.description) return text;
  }
  // ainda grande demais: corta a lista de créditos e avisa que há mais
  const block = creditsBlock(d.credits, L, "short").split("\n");
  const suffix = `\n• … ${L.more}`;
  while (block.length > 2 && `${head}\n\n${block.join("\n")}${suffix}${tail}`.length > LIMITS.description) block.pop();
  return `${head}\n\n${block.join("\n")}${suffix}${tail}`.slice(0, LIMITS.description);
}

/** Tags sem repetição, sem vírgula/<>, dentro dos 500 caracteres do YouTube (tags com espaço contam as aspas). */
export function cleanTags(tags: string[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  let total = 0;
  for (const t0 of tags) {
    const t = stripAngles(t0).replace(/[,#"]/g, " ").replace(/\s+/g, " ").trim().slice(0, LIMITS.tag);
    if (t.length < 2) continue;
    const key = t.toLowerCase();
    if (seen.has(key)) continue;
    const cost = t.length + (t.includes(" ") ? 2 : 0) + (out.length ? 1 : 0);
    if (total + cost > LIMITS.tagsTotal) continue;
    seen.add(key);
    out.push(t);
    total += cost;
  }
  return out;
}

export const tagsLength = (tags: string[]) => tags.reduce((n, t, i) => n + t.length + (t.includes(" ") ? 2 : 0) + (i ? 1 : 0), 0);
