// Etapa 7 — metadata: títulos, descrição (intro do Claude + link do produto + capítulos pelos tempos das cenas
// + créditos das imagens + hashtags) e tags. Grava metadata.json e preenche o vídeo na aba Upload.
// Fase 30 — títulos inteligentes, na MESMA chamada: o código junta antes (sem Claude) os títulos outliers do nicho,
// os meus títulos com mais CTR/views e os últimos 10 do canal; o Claude pensa em vários ângulos e devolve os 5 melhores
// em ordem; o código bloqueia repetição dos últimos títulos e aplica o estilo do molde (lib/titles.ts).
import path from "node:path";
import { z } from "zod";
import { runClaude } from "../../lib/claude";
import { documentaryTitleLines } from "../../lib/craft";
import { readDocLook } from "../../lib/docLook";
import { cleanTags, LIMITS, type Chapter } from "../../lib/metadata";
import { chaptersOf, composeDescription } from "../../lib/metadataCompose";
import { readThumbs } from "../../lib/thumbnails";
import { hintLines } from "../../lib/quality";
import { TITLE_ANGLES, type Template, type TitleStyle } from "../../lib/templateSchema";
import { angleLabel, angleStats, nicheOutlierTitles, ownTopTitles, pickTitles, recentChannelTitles, type TitleChoice, type TitleRejection } from "../../lib/titles";
import { ensureVideoRow, updateVideo } from "../../lib/videos";
import type { ScenesFile, VideoFormat } from "../../remotion/types";
import { exists, readJson, writeJson, type StepContext } from "../context";
import { languageLabel, type Research } from "./research";

const ANGLE_IDS = TITLE_ANGLES.map((a) => a.id) as [string, ...string[]];
const Angle = z.enum(ANGLE_IDS);

const ClaudeMeta = z.object({
  brainstorm: z.array(z.object({ title: z.string().trim().min(5).max(160), angle: Angle })).min(6).max(14),
  titles: z
    .array(z.object({ title: z.string().trim().min(5).max(160), angle: Angle, promise: z.string().trim().max(300) }))
    .min(3)
    .max(5),
  intro: z.string().trim().min(40).max(1500),
  tags: z.array(z.string().trim().min(2).max(60)).min(5).max(40),
  hashtags: z.array(z.string().trim().min(2).max(40)).max(5),
});

export type MetadataFile = {
  titles: string[];
  titleAngles?: string[]; // ângulo de cada título (mesma ordem)
  titleCandidates?: { chosen: TitleChoice[]; rejected: TitleRejection[]; recent: string[] }; // o que o filtro fez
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

/** Estilo de título efetivo (Shorts: no máximo 60 caracteres). */
export function effectiveTitleStyle(t: Template, format: VideoFormat): TitleStyle {
  return format === "short" ? { ...t.titleStyle, maxLength: Math.min(t.titleStyle.maxLength, 60) } : t.titleStyle;
}

export type MetaInput = { dir: string; template: Template; format: VideoFormat; jobId: number; ideaId: number | null };

/** Monta o prompt (com todo o contexto juntado sem Claude). Exportado para o teste de antes/depois. */
export function buildMetadataPrompt(inp: MetaInput): { prompt: string; recent: string[]; style: TitleStyle } {
  const t = inp.template;
  const scenesFile = readJson<ScenesFile>(path.join(inp.dir, "scenes.json"));
  let research: Research | null = null;
  try {
    research = readJson<Research>(path.join(inp.dir, "research.json"));
  } catch {}
  const chapters = chaptersOf(inp.dir);
  const thumbs = readThumbs(inp.dir)?.options.map((o) => o.text) ?? [];
  const hasProduct = !!(t.productName && t.productUrl);
  const style = effectiveTitleStyle(t, inp.format);

  // contexto de títulos — tudo sem Claude e sem cota
  const recent = recentChannelTitles({ templateId: t.id, channelId: t.channelId, excludeJobId: inp.jobId });
  const niche = nicheOutlierTitles({ dir: inp.dir, ideaId: inp.ideaId, templateId: t.id });
  const own = ownTopTitles({ templateId: t.id, channelId: t.channelId });
  const angles = angleStats({ templateId: t.id, channelId: t.channelId });
  const hook = scenesFile.scenes
    .slice(0, 3)
    .map((s) => s.narration)
    .join(" ")
    .slice(0, 500);

  const capsRule =
    style.caps === "nenhuma" ? "sem palavras em CAIXA ALTA" : style.caps === "uma-palavra" ? "no máximo UMA palavra em CAIXA ALTA (opcional)" : "pode usar CAIXA ALTA com moderação";
  const emojiRule = style.emojis === "um" ? "no máximo 1 emoji (opcional, no fim)" : "sem emojis";

  const prompt = [
    "Escreva os METADADOS de um vídeo do YouTube: títulos, texto de abertura da descrição e tags.",
    "Os TÍTULOS são o mais importante e precisam acertar de primeira (não haverá segunda chamada).",
    inp.format === "short" ? "É um YouTube SHORT (vertical, até 1 min): títulos curtos e diretos; intro de 1–2 frases." : "",
    "",
    "## Vídeo",
    `Título provisório do roteiro: ${scenesFile.title}`,
    research ? `Ângulo: ${research.angle}` : "",
    research ? `Resumo: ${research.summary.slice(0, 1200)}` : "",
    `Capítulos: ${chapters.map((c) => c.title).join(" | ")}`,
    `Gancho REAL (como o vídeo abre): “${hook}”`,
    thumbs.length ? `Textos das thumbnails (o título complementa, não repete): ${thumbs.map((x) => `“${x}”`).join(", ")}` : "",
    `Idioma: ${languageLabel(t.language)} (${t.language}) — tudo neste idioma (tags também).`,
    `Nicho: ${t.niche || "(não informado)"} · Público: ${t.audience || "(não informado)"} · Objetivo: ${t.goal || "(não informado)"}`,
    hasProduct ? `Produto do canal (o link entra sozinho depois; não escreva URL): ${t.productName} — ${t.productPitch}` : "",
    t.notes ? `Observações do dono: ${t.notes}` : "",
    "",
    "## Títulos que funcionaram no nicho (outliers: muito mais views que a média do próprio canal) — aprenda o PADRÃO, não copie",
    ...(niche.length ? niche.map((n, i) => `${i + 1}. “${n.title}”${n.score ? ` (${n.score.toFixed(1).replace(".", ",")}× a média)` : ""}`) : ["(nenhum ainda)"]),
    own.length ? "" : "",
    own.length ? "## Meus títulos que mais funcionaram (medido no Painel)" : "",
    ...own.map((o) => `- “${o.title}”${o.ctr != null ? ` — CTR ${o.ctr.toFixed(1).replace(".", ",")}%` : ""}${o.views != null ? ` — ${o.views} views` : ""}${o.angle && o.angle !== "manual" ? ` (ângulo ${angleLabel(o.angle)})` : ""}`),
    angles.metric && angles.stats.length >= 2
      ? `Ângulos medidos neste canal (do melhor ao pior, por ${angles.metric === "ctr" ? "CTR" : "views"}): ${angles.stats.map((s) => angleLabel(s.angle)).join(" > ")} — prefira os primeiros.`
      : "",
    "",
    "## Meus últimos títulos (NÃO repita a abertura, a estrutura “Algo: …” nem as palavras do começo de nenhum deles)",
    ...(recent.length ? recent.map((r) => `- “${r}”`) : ["(nenhum ainda)"]),
    "",
    "## Padrões que fazem clicar",
    ...TITLE_ANGLES.map((a) => `- ${a.id} = ${a.label}: ${a.hint}`),
    "",
    "## Regras dos títulos",
    `- Máximo ${style.maxLength} caracteres (ideal ${Math.min(45, style.maxLength - 10)}–${style.maxLength}); ${capsRule}; ${emojiRule}; sem os caracteres < >.`,
    "- A palavra que faz a pessoa reconhecer o assunto nas primeiras 4–5 palavras. Concreto e específico deste vídeo (lugar, objeto, hora, número, personagem), nunca genérico.",
    "- O vídeo PRECISA cumprir o título: nada de prometer o que não acontece, nada de clickbait enganoso nem de “você não vai acreditar”.",
    "- Não comece com o nome do canal, do narrador ou com fórmulas gastas; não use a mesma abertura dos meus últimos títulos.",
    ...(readDocLook(inp.dir) ? documentaryTitleLines() : []),
    "",
    "## Como responder",
    "- brainstorm: 10 títulos bem diferentes entre si, cobrindo pelo menos 5 ângulos (campo angle com o id do padrão).",
    "- Então descarte você mesmo os genéricos, os vagos, os que prometem demais e os parecidos com meus últimos títulos;",
    "  em titles devolva os 5 MELHORES, em ordem (o 1º é o que você postaria), cada um com angle e promise (o momento do vídeo que cumpre o título).",
    "- intro: 2 ou 3 parágrafos curtos (até ~600 caracteres) que resumem o que a pessoa vai descobrir, com a palavra-chave nas primeiras linhas. Sem links, sem lista de capítulos, sem hashtags.",
    "- tags: 12 a 25 tags de busca (do mais específico ao mais amplo), sem # e sem vírgulas dentro da tag.",
    "- hashtags: 3 hashtags curtas (sem o #).",
    ...hintLines(inp.dir, "title"), // Fase 27: refazendo por nota baixa
  ]
    .filter((l) => l !== "")
    .join("\n");
  return { prompt, recent, style };
}

/** A chamada única + filtro de títulos. Não grava nada (a etapa grava; o teste só compara). */
export async function generateMetadata(inp: MetaInput): Promise<MetadataFile> {
  const { prompt, recent, style } = buildMetadataPrompt(inp);
  const r = await runClaude({ prompt, schema: ClaudeMeta, purpose: "metadata", jobId: inp.jobId, timeoutMs: 5 * 60_000 });
  if (inp.format === "short" && !r.data.hashtags.some((h) => /^#?shorts$/i.test(h))) r.data.hashtags = ["Shorts", ...r.data.hashtags].slice(0, 5);
  // os 5 escolhidos pelo Claude primeiro, depois o resto do brainstorm (plano B do filtro)
  const cands = [...r.data.titles, ...r.data.brainstorm.map((b) => ({ ...b, promise: "" }))];
  const { chosen, rejected } = pickTitles(cands, recent, style, 3);
  const { description } = composeDescription(inp.dir, inp.template, r.data.intro, r.data.hashtags);
  return {
    titles: chosen.map((c) => c.title),
    titleAngles: chosen.map((c) => c.angle),
    titleCandidates: { chosen, rejected, recent },
    intro: r.data.intro,
    hashtags: r.data.hashtags,
    tags: cleanTags(r.data.tags),
    chapters: chaptersOf(inp.dir),
    description,
  };
}

export async function metadata(ctx: StepContext) {
  const out = path.join(ctx.dir, "metadata.json");
  if (exists(out)) {
    ctx.log("Metadados já prontos (retomando).");
    applyMetaToVideo(ctx, readJson<MetadataFile>(out));
    return;
  }
  ctx.log("Pedindo títulos (com os outliers do nicho e os últimos títulos do canal), descrição e tags ao Claude…");
  const m = await generateMetadata({ dir: ctx.dir, template: ctx.template, format: ctx.format, jobId: ctx.job.id, ideaId: ctx.job.ideaId });
  writeJson(out, m);
  applyMetaToVideo(ctx, m);
  const rej = m.titleCandidates?.rejected.length ?? 0;
  ctx.log(
    `Títulos: ${m.titles.map((x, i) => `“${x}” (${angleLabel(m.titleAngles?.[i] ?? "")})`).join(" / ")}` +
      `${rej ? ` · ${rej} descartado(s) por repetir/passar do tamanho` : ""} · ${m.chapters.length} capítulos · ${m.tags.length} tags · descrição com ${m.description.length} caracteres.`,
  );
  if (m.titles.length < 3) ctx.log(`Só ${m.titles.length} título(s) passaram no filtro (os outros repetiam títulos anteriores ou eram longos demais).`, "warn");
  void LIMITS;
}
