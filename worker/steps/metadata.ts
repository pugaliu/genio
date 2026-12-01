// Etapa 7 — metadata: 3 títulos, descrição (intro do Claude + link do produto + capítulos pelos tempos das cenas
// + créditos das imagens + hashtags) e tags. Grava metadata.json e preenche o vídeo na aba Upload.
import path from "node:path";
import { z } from "zod";
import { runClaude } from "../../lib/claude";
import { buildChapters, buildDescription, cleanTags, cleanTitle, LIMITS, type Chapter } from "../../lib/metadata";
import { readThumbs } from "../../lib/thumbnails";
import { ensureVideoRow, updateVideo } from "../../lib/videos";
import type { ScenesFile } from "../../remotion/types";
import { exists, readJson, writeJson, type StepContext } from "../context";
import { languageLabel, type Research } from "./research";
import type { Credit } from "./visuals";
import type { Timeline } from "./voice";

const ClaudeMeta = z.object({
  titles: z.array(z.string().trim().min(5).max(120)).min(3).max(5),
  intro: z.string().trim().min(40).max(1500),
  tags: z.array(z.string().trim().min(2).max(60)).min(5).max(40),
  hashtags: z.array(z.string().trim().min(2).max(40)).max(5),
});

export type MetadataFile = {
  titles: string[];
  intro: string;
  hashtags: string[];
  tags: string[];
  chapters: Chapter[];
  description: string;
};

export function applyMetaToVideo(ctx: StepContext, m: MetadataFile) {
  const vid = ensureVideoRow(ctx.job.id, ctx.template.channelId);
  updateVideo(vid, { title: m.titles[0], titleOptions: m.titles, description: m.description, tags: m.tags });
}

/** Capítulos a partir de scenes.json + timeline.json. */
export function chaptersOf(dir: string): Chapter[] {
  const scenes = readJson<ScenesFile>(path.join(dir, "scenes.json"));
  const tl = readJson<Timeline>(path.join(dir, "timeline.json"));
  const starts = new Map(tl.scenes.map((s) => [s.id, s.startFrame / tl.fps]));
  return buildChapters(scenes.scenes, starts, tl.durationSec);
}

export async function metadata(ctx: StepContext) {
  const out = path.join(ctx.dir, "metadata.json");
  if (exists(out)) {
    ctx.log("Metadados já prontos (retomando).");
    applyMetaToVideo(ctx, readJson<MetadataFile>(out));
    return;
  }
  const t = ctx.template;
  const scenesFile = readJson<ScenesFile>(path.join(ctx.dir, "scenes.json"));
  let research: Research | null = null;
  try {
    research = readJson<Research>(path.join(ctx.dir, "research.json"));
  } catch {}
  const chapters = chaptersOf(ctx.dir);
  const credits = exists(path.join(ctx.dir, "credits.json")) ? readJson<Credit[]>(path.join(ctx.dir, "credits.json")) : [];
  const thumbs = readThumbs(ctx.dir)?.options.map((o) => o.text) ?? [];
  const hasProduct = !!(t.productName && t.productUrl);

  const prompt = [
    "Escreva os METADADOS de um vídeo do YouTube (títulos, texto de abertura da descrição e tags).",
    "",
    "## Vídeo",
    `Título provisório: ${scenesFile.title}`,
    research ? `Ângulo: ${research.angle}` : "",
    research ? `Resumo: ${research.summary.slice(0, 1200)}` : "",
    `Capítulos: ${chapters.map((c) => c.title).join(" | ")}`,
    thumbs.length ? `Textos das thumbnails: ${thumbs.map((x) => `“${x}”`).join(", ")}` : "",
    `Idioma: ${languageLabel(t.language)} (${t.language}) — tudo neste idioma (tags também).`,
    `Nicho: ${t.niche || "(não informado)"} · Público: ${t.audience || "(não informado)"} · Objetivo: ${t.goal || "(não informado)"}`,
    hasProduct ? `Produto do canal (o link entra sozinho depois; não escreva URL): ${t.productName} — ${t.productPitch}` : "",
    t.notes ? `Observações do dono: ${t.notes}` : "",
    "",
    "## Regras",
    `- titles: 3 opções diferentes de título (máx. ${LIMITS.title} caracteres, ideal 45–70), que gerem curiosidade sem enganar; a palavra-chave principal no começo; podem complementar o texto da thumbnail, sem repeti-lo. Sem emojis, sem CAIXA ALTA inteira, sem os caracteres < >.`,
    "- intro: 2 ou 3 parágrafos curtos (até ~600 caracteres no total) que resumem o que a pessoa vai descobrir, com a palavra-chave nas primeiras linhas. Sem links, sem lista de capítulos, sem hashtags (eu acrescento depois).",
    "- tags: 12 a 25 tags de busca (do mais específico ao mais amplo), sem # e sem vírgulas dentro da tag.",
    "- hashtags: 3 hashtags curtas (sem o #).",
  ]
    .filter((l) => l !== "")
    .join("\n");

  ctx.log("Pedindo títulos, descrição e tags ao Claude…");
  const r = await runClaude({ prompt, schema: ClaudeMeta, purpose: "metadata", jobId: ctx.job.id, timeoutMs: 5 * 60_000 });
  const titles = [...new Set(r.data.titles.map(cleanTitle))].slice(0, 3);
  const description = buildDescription({
    language: t.language,
    intro: r.data.intro,
    chapters,
    product: hasProduct ? { name: t.productName, url: t.productUrl, pitch: t.productPitch } : null,
    credits,
    hashtags: r.data.hashtags,
  });
  const m: MetadataFile = {
    titles,
    intro: r.data.intro,
    hashtags: r.data.hashtags,
    tags: cleanTags(r.data.tags),
    chapters,
    description,
  };
  writeJson(out, m);
  applyMetaToVideo(ctx, m);
  ctx.log(`Títulos: ${titles.map((x) => `“${x}”`).join(" / ")} · ${chapters.length} capítulos · ${m.tags.length} tags · descrição com ${description.length} caracteres.`);
}
