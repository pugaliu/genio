// Etapa 1 — research: o Claude (com web) entende o tema e define um ÂNGULO ORIGINAL + esqueleto de capítulos.
import path from "node:path";
import { z } from "zod";
import { runClaude } from "../../lib/claude";
import { getDb } from "../../lib/db";
import { LANGUAGES } from "../../lib/templates";
import { exists, writeJson, type StepContext } from "../context";

export const ResearchSchema = z.object({
  workingTitle: z.string().trim().min(3).max(150),
  angle: z.string().trim().min(10).max(1500),
  summary: z.string().trim().min(10).max(3000),
  keyFacts: z
    .array(z.object({ fact: z.string().trim().min(3).max(600), source: z.string().trim().max(300) }))
    .min(3)
    .max(30),
  chapters: z
    .array(
      z.object({
        title: z.string().trim().min(2).max(120),
        goal: z.string().trim().max(600),
        points: z.array(z.string().trim().max(400)).min(1).max(10),
      }),
    )
    .min(2)
    .max(30),
  visualThemes: z.array(z.string().trim().max(120)).max(20),
});
export type Research = z.infer<typeof ResearchSchema>;

/** Quantos capítulos para a duração pedida. */
export function chapterCount(minutes: number): number {
  if (minutes <= 4) return 3;
  return Math.max(4, Math.min(24, Math.round(minutes / 2.2)));
}

export const languageLabel = (code: string) => LANGUAGES.find((l) => l.code === code)?.label ?? code;

type IdeaRow = { title: string; description: string | null; channel_title: string | null; views: number | null; youtube_video_id: string };

export function describeSource(ctx: StepContext): string {
  const { job } = ctx;
  const lines: string[] = [];
  if (job.ideaId) {
    const idea = getDb()
      .prepare("SELECT title, description, channel_title, views, youtube_video_id FROM ideas WHERE id = ?")
      .get(job.ideaId) as IdeaRow | undefined;
    if (idea) {
      lines.push(`Vídeo de referência (que fez sucesso): “${idea.title}”`);
      if (idea.channel_title) lines.push(`Canal: ${idea.channel_title}${idea.views ? ` — ${idea.views.toLocaleString("pt-BR")} views` : ""}`);
      lines.push(`Link: https://www.youtube.com/watch?v=${idea.youtube_video_id}`);
      if (idea.description) lines.push(`Descrição do vídeo de referência: ${idea.description.slice(0, 1500)}`);
    }
  }
  if (job.topic) lines.push(`Tema pedido pelo dono: ${job.topic}`);
  return lines.join("\n");
}

export async function research(ctx: StepContext) {
  const out = path.join(ctx.dir, "research.json");
  if (exists(out)) {
    ctx.log("Pesquisa já feita (retomando).");
    return;
  }
  const t = ctx.template;
  const n = chapterCount(ctx.minutes);
  const prompt = [
    "Você vai pesquisar um tema para um vídeo do YouTube e definir um ângulo ORIGINAL.",
    "",
    "## Fonte da ideia",
    describeSource(ctx),
    "",
    "## Canal",
    `Nicho: ${t.niche || "(não informado)"}`,
    `Idioma do vídeo: ${languageLabel(t.language)} (${t.language})`,
    `Público: ${t.audience || "(não informado)"}`,
    `Objetivo do canal: ${t.goal || "(não informado)"}`,
    `Duração-alvo: ${ctx.minutes} minutos`,
    t.notes ? `Observações do dono: ${t.notes}` : "",
    "",
    "## O que fazer",
    "1. Use a busca na web para entender o tema: fatos verificáveis, números, histórias, curiosidades, contexto.",
    "2. Se houver vídeo de referência, entenda POR QUE ele fez sucesso (promessa do título, curiosidade), mas NÃO copie o roteiro nem a estrutura dele.",
    "3. Defina um ângulo original e interessante para o nosso vídeo (o que vamos prometer e entregar de diferente).",
    `4. Monte um esqueleto com exatamente ${n} capítulos (o 1º abre com um gancho forte; o último fecha o vídeo).`,
    "5. Liste fatos-chave com a fonte (site/livro) de cada um. Nada inventado.",
    "",
    "## Formato",
    `- workingTitle, angle, summary, chapters (title/goal/points) no idioma do vídeo (${t.language}).`,
    "- keyFacts: fatos verificáveis (no idioma do vídeo) e a fonte de cada um.",
    "- visualThemes: tipos de imagem que ilustram bem o tema, em INGLÊS (ex.: 'ancient roman aqueduct', 'oil painting close-up').",
  ]
    .filter((l) => l !== "")
    .join("\n");

  ctx.log(`Pesquisando o tema com o Claude (web), ${n} capítulos…`);
  const r = await runClaude({ prompt, schema: ResearchSchema, allowWeb: true, purpose: "research", jobId: ctx.job.id, timeoutMs: 15 * 60_000 });
  writeJson(out, r.data);
  ctx.log(`Ângulo: ${r.data.angle.slice(0, 200)} (${Math.round(r.durationMs / 1000)} s)`);
}
