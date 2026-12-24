// Etapa 1 — research: o Claude (com web) entende o tema e define um ÂNGULO ORIGINAL + esqueleto de capítulos.
import path from "node:path";
import { z } from "zod";
import { runClaude } from "../../lib/claude";
import { getDb } from "../../lib/db";
import { LANGUAGES } from "../../lib/templates";
import { animationCraftLines, isStoryStyle, isUniversalStory, shortCraftLines, weirdWorldLines } from "../../lib/craft";
import { PLACE_IDS } from "../../remotion/stick/places/catalog";
import { STICK_ACTIONS, STICK_ODDS, STICK_SETTINGS } from "../../remotion/types";
import { isWeird } from "./script";
import { exists, writeJson, type StepContext } from "../context";
import { prepareClip } from "./clip";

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
  // Short recortado de um vídeo longo: escolhe o trecho (não pesquisa de novo)
  if (ctx.job.sourceJobId) {
    await prepareClip(ctx);
    return;
  }
  const t = ctx.template;
  const short = ctx.format === "short";
  const n = short ? 2 : chapterCount(ctx.minutes);
  const duration = short ? `${Math.round(ctx.minutes * 60)} segundos (YouTube Short vertical)` : `${ctx.minutes} minutos`;

  // Animação de palitinho = HISTÓRIA de ficção (sem web): enredo com começo, meio e fim
  if (isStoryStyle(ctx.style) && !isUniversalStory(ctx.style)) {
    const in3d = ctx.style === "mundo3d";
    const weird = isWeird(t);
    const prompt = [
      `Você vai criar uma HISTÓRIA ORIGINAL (ficção) para ${in3d ? "uma animação 3D de brinquedo" : "uma animação de boneco de palito"} no YouTube${short ? " (SHORT vertical: uma situação só, do primeiro ao último segundo)" : ""}.`,
      in3d
        ? "Os personagens têm corpo arredondado e cabeça de objeto (tv, lâmpada, peixe, nuvem, olho, vela, relógio, aquário…). Escolha UM protagonista marcante e no máximo 3 coadjuvantes, com nome, cabeça e cor fixos."
        : "Os personagens são bonecos de palito. Escolha o protagonista que ESTA história pede (idade, jeito e profissão; com nome se ajudar) e uma aparência fixa para ele: homem, mulher, jovem de boné, pessoa de chapéu de palha, menina ou idoso. Não existe herói fixo do canal: varie de um vídeo para outro, a não ser que o pedido ou o molde tragam personagens próprios.",
      "",
      "## Pedido",
      describeSource(ctx),
      "",
      "## Canal",
      `Nicho: ${t.niche || "histórias animadas"}`,
      `Idioma: ${languageLabel(t.language)} (${t.language})`,
      `Público: ${t.audience || "geral"}`,
      `Duração-alvo: ${duration}`,
      t.notes ? `Observações do dono: ${t.notes}` : "",
      "",
      t.editStyle.rules ? `Regras de edição/narração do molde (obrigatórias): ${t.editStyle.rules}` : "",
      t.scriptRules.hook ? `Gancho do molde: ${t.scriptRules.hook}` : "",
      "",
      "## O que fazer",
      "0. Se houver vídeo de referência, ADAPTE a história dele (não copie): mantenha o que a fez funcionar (o mistério, as viradas) e recrie no mundo e no tom deste canal.",
      short
        ? `1. Uma situação contada em exatamente ${n} partes: a 1ª já começa com ela acontecendo e piora; a 2ª piora mais e vira na última frase.`
        : `1. Enredo com começo, meio e fim em exatamente ${n} partes (capítulos), com tensão crescente, viradas, humor leve e um final que fecha a história.`,
      `2. O mundo é desenhado em código com estes lugares: ${(ctx.style === "mundo3d" ? STICK_SETTINGS : PLACE_IDS).join(", ")}.`,
      "   Ameaças possíveis: zumbi, vulto, fantasma, lobo, corvo. Aparências das pessoas: homem, mulher, jovem de boné, chapéu de palha, menina, idoso. Pode haver um NARRADOR (o Espantalho) se as regras do molde pedirem.",
      `   E estas ações do boneco: ${STICK_ACTIONS.join(", ")}.`,
      "   Milhares de objetos, bichos e construções comuns também podem aparecer (na mão, no chão, ao fundo ou no céu).",
      weird ? `   Estranhezas que a imagem consegue mostrar: ${STICK_ODDS.join(", ")}.` : "",
      weird ? "" : "   Planeje a história para caber nisso (zumbis, objetos como taco, mochila, lanterna, comida, carro, rádio, tábuas, mapa, garrafa, chave).",
      "3. Se a história se passa num dia, avance o relógio (manhã → tarde → noite) ao longo das partes.",
      ...(short ? shortCraftLines(true, Math.round(ctx.minutes * 60)) : []),
      ...animationCraftLines(),
      ...(weird ? weirdWorldLines() : []),
      "",
      "## Formato",
      `- workingTitle (título chamativo), angle (a premissa em 1–2 frases), summary (a história resumida), chapters (title/goal/points = acontecimentos), em ${t.language}.`,
      "- keyFacts: as 'regras' do mundo e os momentos-chave da história (fact) — source: \"roteiro original\".",
      "- visualThemes: cenários usados, em inglês (ex.: 'city street', 'supermarket').",
    ]
      .filter((l) => l !== "")
      .join("\n");
    ctx.log(`Criando a história com o Claude (${n} partes)…`);
    const r = await runClaude({ prompt, schema: ResearchSchema, purpose: "research", jobId: ctx.job.id, timeoutMs: 10 * 60_000 });
    writeJson(out, r.data);
    ctx.log(`Premissa: ${r.data.angle.slice(0, 200)} (${Math.round(r.durationMs / 1000)} s)`);
    return;
  }

  const prompt = [
    "Você vai pesquisar um tema para um vídeo do YouTube e definir um ângulo ORIGINAL.",
    short ? "É um YouTube SHORT (vertical, curto): UMA ideia forte, um fato surpreendente ou uma curiosidade que se explica em poucos segundos." : "",
    "",
    "## Fonte da ideia",
    describeSource(ctx),
    "",
    "## Canal",
    `Nicho: ${t.niche || "(não informado)"}`,
    `Idioma do vídeo: ${languageLabel(t.language)} (${t.language})`,
    `Público: ${t.audience || "(não informado)"}`,
    `Objetivo do canal: ${t.goal || "(não informado)"}`,
    `Duração-alvo: ${duration}`,
    t.notes ? `Observações do dono: ${t.notes}` : "",
    "",
    "## O que fazer",
    isUniversalStory(ctx.style)
      ? "0. Este molde é de ANIMAÇÃO 2D para qualquer assunto (sem fotos). Se o pedido for sobre algo REAL, siga os passos abaixo com fatos verificados. Se for claramente uma história de FICÇÃO, crie um enredo original (começo, viradas e fim), dispense a busca, use os acontecimentos como points e, em keyFacts, as regras e momentos-chave com source \"roteiro original\". Nunca apresente invenção como fato. Nos points, prefira gente fazendo coisas: é o que se anima."
      : "",
    "1. Use a busca na web para entender o tema: fatos verificáveis, números, histórias, curiosidades, contexto.",
    "2. Se houver vídeo de referência, entenda POR QUE ele fez sucesso (promessa do título, curiosidade), mas NÃO copie o roteiro nem a estrutura dele.",
    "3. Defina um ângulo original e interessante para o nosso vídeo (o que vamos prometer e entregar de diferente).",
    `4. Monte um esqueleto com exatamente ${n} capítulos (o 1º abre com um gancho forte; o último fecha o vídeo).`,
    "5. Liste fatos-chave com a fonte (site/livro) de cada um. Nada inventado.",
    short ? "" : "6. O 1º capítulo começa dentro de um instante concreto (data, lugar, alguém fazendo algo). Guarde a maior virada para perto de dois terços. Cada capítulo muda algo e puxa o próximo.",
    short ? "" : "7. Vá além de resumir fontes: compare versões, explique o porquê, ache o detalhe humano que os outros vídeos pulam.",
    ctx.style === "documentario" ? "8. Documentário: nos points e keyFacts, anote datas, lugares, pessoas e MEDIDAS exatas (o roteiro usa em globo, selos, comparações de tamanho e cortes em camadas). Procure: (a) dois fatos confirmados que parecem não combinar entre si, para a pergunta do vídeo; (b) pelo menos uma cena real por capítulo, com ano, lugar e quantas pessoas; (c) algo do dia a dia que qualquer um reconhece, para abrir. Cada fato com o link da fonte." : "",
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
