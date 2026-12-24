// Etapa 2 — script: roteiro dividido em cenas (scenes.json). Vídeos longos são gerados em blocos de capítulos,
// cada bloco salvo em script-parts/ (se parar no meio, retoma do bloco que falta).
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { learnedScriptHint } from "../../remotion/learned";
import { runClaude } from "../../lib/claude";
import { updateJob } from "../../lib/jobs";
import { learnedInfoForJob } from "../../lib/learnedStyles";
import {
  DRAWING_PLACES,
  DRAWING_SIZES,
  STICK_ACTIONS,
  STICK_MOODS,
  STICK_PROPS,
  STICK_SETTINGS,
  STICK_LOOKS,
  STICK_THREATS,
  STICK_TIMES,
  VISUAL_TYPES,
  type Scene,
  type ScenesFile,
} from "../../remotion/types";
import type { EditStyle } from "../../lib/templateSchema";
import { applyRate, clampPace, paceProfile } from "../../remotion/pace";
import { exists, readJson, writeJson, type StepContext } from "../context";
import { languageLabel, type Research } from "./research";
import { getPiece, libraryPromptLines, MAX_NEW_PIECES, PIECE_ID_RE } from "../../lib/stickLibrary";
import { extraIds, PIECE_KINDS } from "../../remotion/stick/pieces";
import { MAX_NEW_SOUNDS, MAX_SFX_PER_SCENE, musicMoodPromptLines, slugifySound, SOUND_ID_RE, soundPromptLines } from "../../lib/soundLibrary";
import { SOUND_MOOD_IDS } from "../../lib/soundCatalog";

const BASE_WPM = 150; // palavras por minuto da voz neural com velocidade +0%
const MAX_BLOCK_MINUTES = 7; // cada chamada ao Claude escreve no máximo ~7 min de narração

const opt = (max: number) => z.string().trim().max(max).optional();
const pieceId = z.string().trim().toLowerCase().regex(PIECE_ID_RE, "id curto em minúsculas com hífen (ex.: cemiterio)");

const soundId = z.string().trim().max(60);

const SceneOutSchema = z.object({
  narration: z.string().trim().min(3).max(1200),
  // efeitos sonoros (Fase 25): id do som e a palavra da narração em que toca
  sfx: z.array(z.object({ id: soundId, word: opt(40) })).max(4).optional(),
  pace: z.number().int().min(1).max(5).optional(), // ritmo deste trecho (Fase 23); sem = o do molde
  productCta: z.boolean().optional(), // Fase 13: a cena da chamada do produto (ganha o cartão animado na tela)
  visual: z.object({
    type: z.enum(VISUAL_TYPES),
    searchTerms: z.array(z.string().trim().min(2).max(80)).min(1).max(4),
    heading: opt(120),
    items: z.array(z.string().trim().max(120)).max(6).optional(),
    quoteText: opt(400),
    quoteAuthor: opt(120),
    statValue: opt(40),
    statLabel: opt(160),
    place: opt(120),
    stick: z
      .object({
        setting: z.enum(STICK_SETTINGS),
        action: z.enum(STICK_ACTIONS),
        time: z.enum(STICK_TIMES),
        zombies: z.number().int().min(0).max(6),
        props: z.array(z.enum(STICK_PROPS)).max(4),
        mood: z.enum(STICK_MOODS),
        say: opt(48),
        label: opt(20),
        threat: z.enum(STICK_THREATS).optional(),
        look: z.enum(STICK_LOOKS).optional(),
        narrator: z.boolean().optional(),
        flashback: z.boolean().optional(),
        clock: z.string().trim().regex(/^\d{2}:\d{2}$/).optional(),
        // desenhos prontos pelo nome (lib/stickIcons.ts); cor inválida não derruba o roteiro
        items: z
          .array(
            z.object({
              name: z.string().trim().min(2).max(40),
              place: z.enum(DRAWING_PLACES),
              color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional().catch(undefined),
              size: z.enum(DRAWING_SIZES).optional(),
            }),
          )
          .max(3)
          .optional(),
        // biblioteca do palitinho (Fase 24): peças extras pelo id (as prontas acima são o plano B)
        extra: z
          .object({
            setting: pieceId.optional(),
            action: pieceId.optional(),
            threat: pieceId.optional(),
            companion: pieceId.optional(),
            props: z.array(pieceId).max(3).optional(),
          })
          .optional(),
      })
      .optional(),
  }),
});

export function blockSchema(chapterCount: number) {
  return z.object({
    title: z.string().trim().min(3).max(120),
    // palitinho (Fase 24): peças que ainda não existem, descritas uma vez (o Claude cria na etapa Imagens)
    newPieces: z.array(z.object({ id: pieceId, kind: z.enum(PIECE_KINDS), description: z.string().trim().min(3).max(400) })).max(MAX_NEW_PIECES).optional(),
    // efeitos sonoros (Fase 25): sons novos descritos uma vez e o clima da trilha
    newSounds: z.array(z.object({ id: soundId, mood: z.enum(SOUND_MOOD_IDS), description: z.string().trim().min(3).max(300) })).max(6).optional(),
    musicMood: z.enum(SOUND_MOOD_IDS).optional(),
    chapters: z
      .array(
        z.object({
          title: z.string().trim().min(2).max(120),
          // Fase 21: clima da trilha neste capítulo (o render troca de música com transição quando o clima muda)
          musicMood: z.enum(SOUND_MOOD_IDS).optional(),
          scenes: z.array(SceneOutSchema).min(1).max(120),
        }),
      )
      .length(chapterCount, `Devolva exatamente ${chapterCount} capítulo(s).`),
  });
}
type BlockOut = z.infer<ReturnType<typeof blockSchema>>;

export function wordsPerMinute(rate: string): number {
  const pct = parseInt(rate, 10) || 0;
  return Math.round(BASE_WPM * (1 + pct / 100));
}

export const countWords = (s: string) => s.split(/\s+/).filter(Boolean).length;

/** Traduz o "momento" escrito no molde para um capítulo (0-based) e início/fim. */
export function momentPlacement(moment: string, n: number): { chapter: number; where: "start" | "end" } | null {
  const m = moment.toLowerCase();
  if (!m.trim()) return null;
  if (/gancho|in[ií]cio|come[çc]o|primeiros|hook|beginning|start/.test(m)) return { chapter: 0, where: "end" };
  const nth = m.match(/(\d+)\s*[ºo°ª]?\s*(cap|chap)/);
  if (nth) return { chapter: Math.min(n - 1, Math.max(0, parseInt(nth[1], 10) - 1)), where: "end" };
  if (/meio|metade|middle|half/.test(m)) return { chapter: Math.max(0, Math.floor(n / 2) - 1), where: "end" };
  if (/antes da conclus|antes do fim|before the (end|conclusion)/.test(m)) return { chapter: Math.max(0, n - 2), where: "end" };
  if (/final|fim|end|conclus/.test(m)) return { chapter: n - 1, where: "end" };
  return { chapter: Math.max(0, Math.floor(n / 2) - 1), where: "end" };
}

/** Marcas de efeito da cena: ids normalizados, no máximo 2, sem repetir. */
export function cleanSfx(list: { id: string; word?: string }[]): { id: string; word?: string }[] {
  const out: { id: string; word?: string }[] = [];
  for (const x of list) {
    const id = slugifySound(x.id);
    if (!SOUND_ID_RE.test(id) || out.some((o) => o.id === id)) continue;
    const word = x.word?.replace(/[^\p{L}\p{N}'-]/gu, "").trim();
    out.push({ id, ...(word ? { word } : {}) });
    if (out.length >= MAX_SFX_PER_SCENE) break;
  }
  return out;
}

/** Agrupa capítulos em blocos de até MAX_BLOCK_MINUTES. */
export function planBlocks(n: number, minutes: number): number[][] {
  const perChapter = minutes / n;
  const perBlock = Math.max(1, Math.floor(MAX_BLOCK_MINUTES / perChapter));
  const blocks: number[][] = [];
  for (let i = 0; i < n; i += perBlock) blocks.push(Array.from({ length: Math.min(perBlock, n - i) }, (_, k) => i + k));
  return blocks;
}

/** Tamanho das cenas conforme o ritmo (1 a 5) do molde, e como marcar o ritmo de cada trecho. */
export function sceneSizeLine(pace: EditStyle["pace"], story: boolean): string {
  const unit = story ? "um acontecimento por cena" : "uma ideia por cena";
  const p = paceProfile(pace);
  const [a, b] = story ? p.storyWords : p.words;
  const secs = (w: number) => Math.max(2, Math.round(w / 2.6));
  return `Cada cena: ${a} a ${b} palavras (${unit}, ~${secs(a)} a ${secs(b)} segundos) — ritmo ${p.label.replace(/^\d · /, "").toLowerCase()} (nível ${p.level} de 5).`;
}

/** Instruções para o roteiro marcar o ritmo de cada cena em volta do nível base do molde. */
export function paceMarkLines(pace: EditStyle["pace"], short: boolean): string[] {
  const base = clampPace(pace);
  const lo = clampPace(base - 2);
  const hi = clampPace(base + (short ? 1 : 2));
  return [
    "",
    "## Ritmo de cada trecho (campo pace, 1 a 5)",
    `- O ritmo base deste canal é ${base} de 5 (1 = bem calmo, 5 = frenético). Em CADA cena, preencha pace com o ritmo daquele trecho, entre ${lo} e ${hi}.`,
    "- Acelere (pace maior, cenas mais curtas, frases mais curtas e diretas) no gancho, nas revelações, no perigo e no CLÍMAX.",
    "- Desacelere (pace menor, cenas mais longas) em reflexões, explicações calmas, emoção e no fecho, para dar respiro.",
    `- Na maior parte do vídeo fique no ${base}; a variação é o que dá vida: o Gênio muda a velocidade e o tom da voz, as transições, as animações e os efeitos sonoros conforme o pace.`,
  ];
}

/** O "estilo de edição" do molde: mistura de texto/imagem, regras do dono e regras aprendidas com as avaliações. */
function editStyleLines(e: EditStyle, story: boolean): string[] {
  const mix =
    e.textMix === "muito"
      ? "Mistura visual: muito texto na tela — use text_card, list e stat em boa parte das cenas (estilo aula)."
      : e.textMix === "pouco"
        ? "Mistura visual: pouco texto na tela — quase só imagens; text_card/list/stat só em momentos-chave."
        : "Mistura visual: equilibrada — imagens com títulos, listas e números de vez em quando.";
  return [
    "",
    "## Estilo de edição deste molde (siga à risca)",
    story ? "" : `- ${mix}`,
    e.rules ? `- Regras do dono: ${e.rules}` : "",
    ...(e.learned.length ? ["- Aprendido com as avaliações dos vídeos anteriores deste molde (prioridade alta):", ...e.learned.map((l) => `  • ${l}`)] : []),
  ];
}

export function styleGuidance(style: string, ctx?: StepContext): string {
  if (style === "aprendido" && ctx) {
    const info = learnedInfoForJob(ctx.dir, ctx.template.learnedStyleId);
    return learnedScriptHint(info.spec, info.name, info.description);
  }
  if (style === "sticker")
    return "Estilo visual: adesivos (fotos recortadas como adesivo, títulos em letras gordas, listas em pílulas, números dentro de uma estrela). Use stock_image em ~55% das cenas; text_card curtos e de impacto (2–6 palavras), list e stat com frequência.";
  if (style === "quadro")
    return "Estilo visual: animação quadro a quadro desenhada à mão (fotos viram desenho a lápis, texto escrito à mão, ✓ riscado nas listas). Use stock_image em ~50% das cenas; text_card, list e quote com frases curtas (escritas à mão ficam melhores curtas).";
  if (style === "cartoon30")
    return "Estilo visual: desenho animado dos anos 30 em preto e branco (película antiga, cartelas de cinema mudo). Use stock_image em ~55% das cenas (fotos ficam P&B); text_card, quote e list viram cartelas art déco — títulos curtos e expressivos.";
  if (style === "aurora")
    return "Estilo visual: aurora glass (cartões de vidro fosco sobre luzes de aurora, números em anéis). Use stock_image em ~45% das cenas; stat (números com % rendem bem no anel), list e text_card limpos e objetivos.";
  if (style === "palitinho")
    return [
      "Estilo visual: ANIMAÇÃO DE PALITINHO desenhada em código. TODAS as cenas são type \"stick\" e têm o campo stick:",
      `- setting (cenário): ${STICK_SETTINGS.join(", ")}.`,
      `- action (o que o boneco faz NESSA cena): ${STICK_ACTIONS.join(", ")}.`,
      `- time (luz do dia): ${STICK_TIMES.join(", ")} — avance conforme a história; clock "HH:MM" coerente (ex.: 07:30) para o relógio na tela.`,
      "- zombies: 0 a 6 zumbis na cena (eles andam devagar até o boneco; em 'fugir' eles perseguem; em 'lutar' um está colado nele).",
      `- props: até 4 objetos (${STICK_PROPS.join(", ")}); ex.: taco aparece na mão, mochila nas costas, lanterna com feixe de luz à noite, carro no cenário ou dirigindo.`,
      `- mood (clima da cena): ${STICK_MOODS.join(", ")} (pânico treme a câmera, triste tem chuva, triunfo tem confete).`,
      "- say: OPCIONAL, uma fala curtíssima do boneco num balão (até 40 caracteres, ex.: 'Ah, não…'). Use em ~1 de cada 3 cenas, nunca repetindo a narração.",
      "- Varie as ações e cenários: a animação fica viva quando cada cena mostra algo diferente acontecendo, coerente com a narração.",
      "- searchTerms: use ['stick figure'] (não há fotos neste estilo).",
      `- threat: o que aparece no lugar dos zumbis (${STICK_THREATS.join(", ")}); a quantidade vem de 'zombies'. Em suspense rural prefira vulto, fantasma, lobo ou corvo.`,
      `- look: aparência do protagonista da cena (${STICK_LOOKS.join(", ")}); mantenha o mesmo personagem com o mesmo look ao longo da história.`,
      "- label: etiqueta curta opcional antes do relógio (ex.: '1987', 'DIA 2', 'A LENDA').",
      "- narrator: true = cena do NARRADOR (o Espantalho no milharal falando com o público; não mostra a ação). flashback: true = cena de lembrança contada pelo narrador (sépia, filme antigo).",
      "  Use narrator/flashback SOMENTE se as regras do molde pedirem um narrador; nesse caso, toda cena da história é flashback e o narrador aparece na abertura, nas viradas e no fim.",
      "- Prefira a ação que MOSTRA o que a narração diz (cavar, rastelar, chorar, telefonar, empurrar…); a ferramenta de cada ação já aparece sozinha (pá, rastelo, telefone, violino). Evite repetir 'parado' e 'falar' em cenas seguidas.",
      "- items: até 3 DESENHOS PRONTOS por cena, de uma biblioteca com milhares de objetos, bichos e construções. Use em ~2 de cada 3 cenas, com o que a narração cita.",
      "  Cada um: name = substantivo concreto EM INGLÊS, 1 ou 2 palavras (ex.: 'tractor', 'oil lantern', 'cow', 'tombstone'; nunca ideias abstratas nem marcas);",
      `  place = ${DRAWING_PLACES.join(", ")} (na mão, no chão ao lado, ao fundo, no céu); color = #rrggbb natural do objeto, clara o bastante para aparecer (à noite, evite cores escuras); size = ${DRAWING_SIZES.join(", ")}.`,
      "  Tente items ANTES de pedir uma peça nova: newPieces só para o que não é um objeto/bicho comum.",
      ...libraryPromptLines(),
    ].join("\n");
  if (style === "colagem" || style === "popup")
    return `Estilo visual: ${style === "colagem" ? "colagem/scrapbook (fotos polaroide, recortes, post-its)" : "livro pop-up (ilustração que levanta da página)"}. Use stock_image em ~60% das cenas; text_card, list, quote e stat para dar ritmo.`;
  if (style === "pixel")
    return "Estilo visual: pixel art / videogame 8-bit (fotos pixeladas, caixas de diálogo). Use stock_image em ~50% das cenas; text_card, list (vira menu) e stat (vira barra de energia) com frequência.";
  if (style === "keynote")
    return "Estilo visual: slides limpos. Use bastante list, stat e text_card (títulos curtos e fortes), com stock_image em ~40% das cenas.";
  if (style === "terminal")
    return "Estilo visual: terminal/texto digitado. Use text_card, list, stat e quote com frequência; stock_image em ~30% das cenas.";
  return "Estilo visual: documentário. Use stock_image na maioria das cenas (~65%); text_card, quote, list, stat e map de vez em quando para dar ritmo.";
}

export async function script(ctx: StepContext) {
  const out = path.join(ctx.dir, "scenes.json");
  if (exists(out)) {
    ctx.log("Roteiro já pronto (retomando).");
    return;
  }
  const research = readJson<Research>(path.join(ctx.dir, "research.json"));
  const t = ctx.template;
  const n = research.chapters.length;
  // o ritmo do molde também acelera/desacelera a voz (Fase 23): o tamanho do roteiro acompanha
  const wpm = wordsPerMinute(applyRate(t.voiceRate, paceProfile(t.editStyle.pace).rateDelta));
  const totalWords = Math.round(ctx.minutes * wpm);
  // em roteiros longos o Claude costuma escrever ~10% a menos do que o pedido; pedimos um pouco mais
  const wordsPerChapter = Math.round((totalWords * (ctx.minutes >= 5 ? 1.12 : 1)) / n);
  const blocks = planBlocks(n, ctx.minutes);
  const partsDir = path.join(ctx.dir, "script-parts");
  fs.mkdirSync(partsDir, { recursive: true });

  const story = ctx.style === "palitinho";
  const short = ctx.format === "short";
  const seconds = Math.round(ctx.minutes * 60);
  const cta = !short && t.scriptRules.subscribeCta ? momentPlacement(t.scriptRules.subscribeCtaMoment || "após o 1º capítulo", n) : null;
  const product = !short && t.productName && t.productPitch ? momentPlacement(t.productMoment || "no final do vídeo", n) : null;

  ctx.log(`Roteiro: ${n} capítulos, ~${totalWords} palavras (${wpm} palavras/min), em ${blocks.length} bloco(s).`);

  const parts: BlockOut[] = [];
  for (let b = 0; b < blocks.length; b++) {
    ctx.checkCancelled();
    const partFile = path.join(partsDir, `part-${String(b + 1).padStart(2, "0")}.json`);
    if (exists(partFile)) {
      parts.push(readJson<BlockOut>(partFile));
      continue;
    }
    const chapters = blocks[b];
    const prevScenes = parts.flatMap((p) => p.chapters.flatMap((c) => c.scenes)).slice(-3);
    const specials: string[] = [];
    for (const ci of chapters) {
      if (cta && cta.chapter === ci)
        specials.push(
          `- No ${cta.where === "end" ? "FIM" : "INÍCIO"} do capítulo ${ci + 1}, inclua uma cena curta com o pedido de inscrição, baseado nesta frase: “${t.scriptRules.subscribeCta}”.`,
        );
      if (product && product.chapter === ci)
        specials.push(
          `- No ${product.where === "end" ? "FIM" : "INÍCIO"} do capítulo ${ci + 1}, inclua uma cena com a chamada do produto “${t.productName}”, baseada em: “${t.productPitch}”. Diga que o link está na descrição (não leia a URL). Marque ESSA cena com "productCta": true (só ela).`,
        );
    }

    const prompt = [
      story
        ? `Escreva a narração de uma HISTÓRIA ANIMADA (boneco de palito) para o YouTube, em ${languageLabel(t.language)} (${t.language}).`
        : short
          ? `Escreva o roteiro de um YouTube SHORT vertical de ~${seconds} segundos, em ${languageLabel(t.language)} (${t.language}).`
          : `Escreva o roteiro de narração de um vídeo do YouTube, em ${languageLabel(t.language)} (${t.language}).`,
      blocks.length > 1 ? `Este é o BLOCO ${b + 1} de ${blocks.length}: escreva SOMENTE os capítulos ${chapters.map((c) => c + 1).join(", ")} (de ${n}).` : "",
      "",
      story ? "## História (siga este enredo; pode criar detalhes, diálogos e piadas)" : "## Pesquisa (use estes fatos; não invente números)",
      `Título provisório: ${research.workingTitle}`,
      `Ângulo: ${research.angle}`,
      `Resumo: ${research.summary}`,
      "Fatos-chave:",
      ...research.keyFacts.map((f) => `- ${f.fact}`),
      "",
      "## Esqueleto completo (para contexto)",
      ...research.chapters.map((c, i) => `${i + 1}. ${c.title}${chapters.includes(i) ? "  ← ESCREVER AGORA" : ""}`),
      "",
      "## Capítulos deste bloco",
      ...chapters.map((ci) => {
        const c = research.chapters[ci];
        return `### Capítulo ${ci + 1}: ${c.title}\nObjetivo: ${c.goal}\nPontos:\n${c.points.map((p) => `- ${p}`).join("\n")}`;
      }),
      "",
      "## Regras do canal",
      `Público: ${t.audience || "geral"}. Objetivo: ${t.goal || "informar e entreter"}.`,
      chapters.includes(0) ? `Gancho (abertura do capítulo 1): ${t.scriptRules.hook || "abra com uma pergunta ou fato surpreendente nos primeiros 15 segundos; nada de 'olá, pessoal'."}` : "",
      t.scriptRules.structure ? `Estrutura/ritmo: ${t.scriptRules.structure}` : "",
      t.notes ? `Observações do dono: ${t.notes}` : "",
      ...specials,
      ...editStyleLines(t.editStyle, story),
      chapters.includes(n - 1) ? "- O último capítulo fecha o vídeo com uma conclusão forte (sem 'é isso, pessoal')." : "",
      prevScenes.length ? `\nO bloco anterior terminou assim (continue naturalmente, sem repetir):\n${prevScenes.map((s) => `“${s.narration}”`).join("\n")}` : "",
      "",
      "## Tamanho",
      short
        ? `O Short INTEIRO: NO MÁXIMO ${totalWords} palavras (~${seconds} s), em ${Math.max(4, Math.round(seconds / 6))} a ${Math.max(5, Math.round(seconds / 4.5))} cenas. Cada cena: 6 a 14 palavras (~3 a 5 segundos), ritmo rápido. Passar do tamanho estraga o Short.`
        : `Cada capítulo: cerca de ${wordsPerChapter} palavras de narração no total (somando as cenas). Isso é importante: o vídeo precisa ter ~${ctx.minutes} min.`,
      short ? "" : sceneSizeLine(t.editStyle.pace, story),
      ...paceMarkLines(short ? clampPace(Math.max(4, t.editStyle.pace)) : t.editStyle.pace, short),
      ...(t.editStyle.soundEffects ? soundPromptLines(short ? Math.max(4, t.editStyle.pace) : t.editStyle.pace, short) : []),
      ...musicMoodPromptLines(t.editStyle, short),
      short ? "- SHORT: a primeira frase é o gancho (prende em 1–2 segundos, sem 'olá'); uma ideia só; termina com virada ou frase de impacto que dá vontade de rever." : "",
      "",
      "## Narração (vai para uma voz sintética)",
      "- Texto corrido e falado, frases curtas e claras. Sem emojis, sem markdown, sem rubricas como [música] ou (pausa).",
      "- Não leia URLs. Números escritos de forma natural.",
      story
        ? "- Narrador em 3ª pessoa contando a história com humor e tensão (como um bom contador de histórias); cada cena é um acontecimento visível."
        : "- Não copie roteiros de outros canais. Tom humano, curioso, com transições entre as ideias.",
      "",
      "## Visual de cada cena",
      styleGuidance(ctx.style, ctx),
      ...(story
        ? []
        : [
            "- type: stock_image (foto que ilustra), text_card (frase/título curto na tela → heading), quote (citação real → quoteText + quoteAuthor),",
            "  list (2 a 5 itens curtos → heading + items), stat (número em destaque → statValue + statLabel), map (lugar → place + heading).",
            "- searchTerms: SEMPRE 2 ou 3 buscas curtas em INGLÊS (2 a 4 palavras, coisas concretas e fotografáveis) para achar uma imagem de fundo",
            "  em bancos de imagens livres (Wikimedia Commons/Openverse). Ex.: 'medieval castle ruins', 'honey bee flower'. Evite termos abstratos.",
            "- heading/items/quoteText/statLabel/place no idioma do vídeo, curtos (cabem na tela).",
          ]),
      "",
      `Devolva: title (um bom título para o vídeo, no idioma do vídeo) e chapters (${chapters.length}, na ordem, cada um com title e scenes).`,
    ]
      .filter((l) => l !== "")
      .join("\n");

    ctx.log(`Escrevendo bloco ${b + 1}/${blocks.length} (capítulos ${chapters.map((c) => c + 1).join(", ")})…`);
    let r = await runClaude({
      prompt,
      schema: blockSchema(chapters.length),
      purpose: "script",
      jobId: ctx.job.id,
      timeoutMs: 15 * 60_000,
    });
    const countBlock = (d: BlockOut) => d.chapters.reduce((a, c) => a + c.scenes.reduce((x, s) => x + countWords(s.narration), 0), 0);
    // Short passou muito do tamanho: pede UMA versão mais curta (o Short precisa caber no tempo)
    if (short && countBlock(r.data) > totalWords * 1.25) {
      ctx.log(`Short ficou com ${countBlock(r.data)} palavras (alvo ~${totalWords}); pedindo uma versão mais curta…`, "warn");
      r = await runClaude({
        prompt: `${prompt}\n\nATENÇÃO: uma versão anterior saiu com ${countBlock(r.data)} palavras e ${r.data.chapters.reduce((a, c) => a + c.scenes.length, 0)} cenas — LONGA DEMAIS. Escreva no MÁXIMO ${totalWords} palavras no total, em no máximo ${Math.max(4, Math.round(seconds / 5))} cenas. Mantenha o gancho e o final forte; corte o resto.`,
        schema: blockSchema(chapters.length),
        purpose: "script",
        jobId: ctx.job.id,
        timeoutMs: 15 * 60_000,
      });
    }
    const words = countBlock(r.data);
    ctx.log(`Bloco ${b + 1}: ${r.data.chapters.reduce((a, c) => a + c.scenes.length, 0)} cenas, ${words} palavras (${Math.round(r.durationMs / 1000)} s).`);
    writeJson(partFile, r.data);
    parts.push(r.data);
    ctx.progress((b + 1) / blocks.length);
  }

  // Junta os blocos no scenes.json
  const scenes: Scene[] = [];
  const chapters: ScenesFile["chapters"] = [];
  const fixedMood = t.editStyle.musicMood !== "auto";
  for (const p of parts) {
    for (const c of p.chapters) {
      const ci = chapters.length;
      chapters.push({ title: c.title, ...(c.musicMood && !fixedMood && !short ? { musicMood: c.musicMood } : {}) });
      for (const s of c.scenes) {
        scenes.push({
          id: `s${String(scenes.length + 1).padStart(3, "0")}`,
          chapterIndex: ci,
          chapterTitle: c.title,
          narration: s.narration.replace(/\s+/g, " ").trim(),
          ...(s.pace ? { pace: clampPace(s.pace) } : {}),
          ...(s.productCta && product ? { productCta: true } : {}),
          ...(t.editStyle.soundEffects && s.sfx?.length ? { sfx: cleanSfx(s.sfx) } : {}),
          // história animada: a cena com "stick" é sempre do tipo stick
          visual: story && s.visual.stick ? { ...s.visual, type: "stick" } : s.visual,
        });
      }
    }
  }
  // pedidos de peças novas da biblioteca (palitinho): um por id, só os que alguma cena usa
  const usedIds = new Set(scenes.flatMap((s) => (s.visual.stick ? extraIds(s.visual.stick.extra) : [])));
  const stickRequests = [...new Map(parts.flatMap((p) => p.newPieces ?? []).filter((r) => usedIds.has(r.id)).map((r) => [r.id, r] as const)).values()].slice(0, MAX_NEW_PIECES);
  // id usado sem peça nem pedido: tira (a cena fica com o pronto)
  const known = new Set([...stickRequests.map((r) => r.id), ...[...usedIds].filter((id) => getPiece(id))]);
  for (const s of scenes) {
    const st = s.visual.stick;
    if (!st?.extra) continue;
    const e = st.extra;
    const keep = (id: string | undefined) => (id && known.has(id) ? id : undefined);
    const extra = { setting: keep(e.setting), action: keep(e.action), threat: keep(e.threat), companion: keep(e.companion), props: e.props?.filter((id) => known.has(id)) };
    const clean = Object.fromEntries(Object.entries(extra).filter(([, v]) => (Array.isArray(v) ? v.length : v)));
    if (Object.keys(clean).length) st.extra = clean;
    else delete st.extra;
  }
  // sons novos pedidos (Fase 25): um por id, só os que alguma cena usa
  const usedSounds = new Set(scenes.flatMap((s) => (s.sfx ?? []).map((x) => x.id)));
  const soundRequests = [
    ...new Map(parts.flatMap((p) => p.newSounds ?? []).map((r) => ({ ...r, id: slugifySound(r.id) })).filter((r) => usedSounds.has(r.id)).map((r) => [r.id, r] as const)).values(),
  ].slice(0, MAX_NEW_SOUNDS);
  const musicMood = parts.find((p) => p.musicMood)?.musicMood ?? parts.flatMap((p) => p.chapters).find((c) => c.musicMood)?.musicMood;
  const file: ScenesFile = {
    title: parts[0].title,
    language: t.language,
    chapters,
    scenes,
    ...(stickRequests.length ? { stickRequests } : {}),
    ...(musicMood ? { musicMood } : {}),
    ...(soundRequests.length ? { soundRequests } : {}),
  };
  writeJson(out, file);
  updateJob(ctx.job.id, { title: file.title });
  const words = scenes.reduce((a, s) => a + countWords(s.narration), 0);
  ctx.log(`Roteiro pronto: “${file.title}” — ${scenes.length} cenas, ${words} palavras (~${(words / wpm).toFixed(1)} min).`);
  if (words < totalWords * 0.7) ctx.log(`Roteiro ficou mais curto que o pedido (${words} de ~${totalWords} palavras).`, "warn");
}
