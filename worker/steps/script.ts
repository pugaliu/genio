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
  CAST_HEADS,
  DRAWING_PLACES,
  DRAWING_SIZES,
  SHOTS,
  STICK_ACTIONS,
  STICK_MOODS,
  STICK_ODDS,
  STICK_PROPS,
  STICK_SETTINGS,
  STICK_LOOKS,
  STICK_THREATS,
  STICK_TIMES,
  VISUAL_TYPES,
  type Scene,
  type ScenesFile,
} from "../../remotion/types";
import { INSERT_KINDS, OUTFITS, WEAR_COLORS } from "../../remotion/stick/cine/look";
import { PLACE_IDS, WEATHERS } from "../../remotion/stick/places/catalog";
import { placeLines, placePatch } from "../../lib/backdrops";
import { cineCraftLines, cineOf, saveCine } from "../../lib/cineLook";
import { docLookOf, saveDocLook } from "../../lib/docLook";
import type { EditStyle } from "../../lib/templateSchema";
import { applyRate, clampPace, paceProfile } from "../../remotion/pace";
import { animationCraftLines, documentaryCraftLines, isStoryStyle, isUniversalStory, longCraftLines, noirCraftLines, revealLines, shortCraftLines, styleGuide, voiceCraftLines, weirdWorldLines } from "../../lib/craft";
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

// cor/enum inválidos num campo opcional não derrubam o roteiro
// (nada de .transform aqui: o schema vira JSON Schema para o Claude e transformações não têm como virar; o desenho usa só os primeiros)
const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const actor = z.object({ head: z.enum(CAST_HEADS).catch("bola"), color: hexColor.catch("#ff8a5c"), action: z.enum(STICK_ACTIONS).optional().catch(undefined) });

const soundId = z.string().trim().max(60);

const routeSpot = z.object({ name: z.string().trim().min(1).max(40), lat: z.number().min(-85).max(85), lon: z.number().min(-180).max(180) });
const wear = z.object({ outfit: z.enum(OUTFITS), color: z.enum(WEAR_COLORS) });

const SceneOutSchema = z.object({
  narration: z.string().trim().min(3).max(1200),
  // efeitos sonoros (Fase 25): id do som e a palavra da narração em que toca
  sfx: z.array(z.object({ id: soundId, word: opt(40) })).max(4).optional(),
  reveal: opt(40), // palavra que revela: antes dela, silêncio de verdade (lib/reveal.ts)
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
    lat: z.number().min(-85).max(85).optional().catch(undefined),
    lon: z.number().min(-180).max(180).optional().catch(undefined),
    stamp: opt(60),
    // documentário: texto grosso na tela, comparação na mesma escala e corte em camadas (valor errado some, não derruba)
    punch: opt(90).catch(undefined),
    punchWord: opt(30).catch(undefined),
    compare: z
      .array(z.object({ name: z.string().trim().min(1).max(60), value: opt(30), lat: z.number().min(-85).max(85).optional().catch(undefined), lon: z.number().min(-180).max(180).optional().catch(undefined) }))
      .min(2)
      .max(2)
      .optional()
      .catch(undefined),
    layers: z.array(z.object({ name: z.string().trim().min(1).max(60), depth: opt(30) })).min(2).max(6).optional().catch(undefined),
    route: z.object({ from: routeSpot, to: routeSpot }).optional().catch(undefined), // section: corte do terreno real entre dois lugares
    stick: z
      .object({
        setting: z.enum(PLACE_IDS), // lugar do catálogo (vira place + cenário simples na montagem)
        spot: opt(40),
        weather: z.enum(WEATHERS).optional().catch(undefined),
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
        odd: z.array(z.enum(STICK_ODDS)).max(4).optional().catch(undefined),
        shot: z.enum(SHOTS).optional().catch(undefined),
        // direção de cinema (lib/cineLook.ts); valor errado some, não derruba
        who: opt(30).catch(undefined),
        wear: wear.optional().catch(undefined),
        partner: z.object({ who: opt(30), look: z.enum(STICK_LOOKS), wear: wear.optional().catch(undefined), action: z.enum(STICK_ACTIONS).optional().catch(undefined) }).optional().catch(undefined),
        crowd: z.number().int().min(0).max(8).optional().catch(undefined),
        insert: z
          .object({ kind: z.enum(INSERT_KINDS), title: opt(60), lines: z.array(z.string().trim().max(60)).max(6).optional(), word: opt(40) })
          .optional()
          .catch(undefined),
        hero: actor.optional().catch(undefined),
        others: z.array(actor).max(6).optional().catch(undefined),
        // desenhos prontos pelo nome (lib/stickIcons.ts); cor inválida não derruba o roteiro
        items: z
          .array(
            z.object({
              name: z.string().trim().min(2).max(40),
              place: z.enum(DRAWING_PLACES),
              color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional().catch(undefined),
              size: z.enum(DRAWING_SIZES).optional(),
              word: opt(40), // entra quando esta palavra é dita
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

const STUDIO_WPM = 112; // as vozes do Estúdio respiram mais (medido num vídeo real de 374 palavras: 3 min 29 s com as pausas)

export function wordsPerMinute(rate: string, voiceId = ""): number {
  const pct = parseInt(rate, 10) || 0;
  return Math.round((voiceId.startsWith("studio:") ? STUDIO_WPM : BASE_WPM) * (1 + pct / 100));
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

/** O molde é de mundo fictício absurdo? (preset próprio ou dito com todas as letras no molde) */
export const isWeird = (t: { niche: string; notes: string; goal: string; editStyle: { preset: string } }) =>
  ["mundo-estranho", "mundo-3d"].includes(t.editStyle.preset) || /mundo fict[ií]cio|situa[çc][õo]es estranhas|absurd|surreal/i.test(`${t.niche} ${t.goal} ${t.notes}`);

export function styleGuidance(style: string, ctx?: StepContext): string {
  if (style === "aprendido" && ctx) {
    const info = learnedInfoForJob(ctx.dir, ctx.template.learnedStyleId);
    return learnedScriptHint(info.spec, info.name, info.description);
  }
  if (isStoryStyle(style)) {
    const in3d = style === "mundo3d";
    const universal = isUniversalStory(style);
    const cine = cineOf(style, ctx?.template.editStyle ?? { cine: "auto", preset: "" });
    return [
      in3d
        ? "Estilo visual: ANIMAÇÃO 3D de brinquedo, montada em código (personagens de corpo arredondado com cabeça de objeto, cenários simples, luz e sombra). TODAS as cenas são type \"stick\" e têm o campo stick:"
        : universal
          ? "Estilo visual: STICKERMAN NOIR, animação 2D desenhada em código, escura, com luz âmbar e UM vermelho. De 75% a 90% das cenas são type \"stick\" (com o campo stick). As outras são cartelas, quando a informação pede: text_card (frase-chave → heading), list (2 a 5 itens → heading + items), stat (número → statValue + statLabel), quote (citação real → quoteText + quoteAuthor) e map (lugar real → place, heading, lat, lon). Nunca duas cartelas seguidas, nunca stock_image. Campo stick:"
          : "Estilo visual: ANIMAÇÃO DE PALITINHO desenhada em código. TODAS as cenas são type \"stick\" e têm o campo stick:",
      ...(in3d
        ? [
            `- hero: o protagonista { head, color }. head = ${CAST_HEADS.join(", ")}; color = #rrggbb vivo do corpo. O MESMO hero em todas as cenas, a não ser que a história troque de personagem.`,
            "- others: até 3 coadjuvantes { head, color, action } que aparecem em volta. Dê cabeça e cor próprias a cada um e mantenha-as.",
            "- Quem AGE na frase é o hero daquela cena: se a voz fala do que outro morador faz, ele vira o hero (com a cabeça e a cor dele) e o protagonista vai para others.",
            `- shot: enquadramento (${SHOTS.join(", ")}). Mude a cada cena: 'geral' para mostrar o lugar, 'medio' para a ação, 'close' para reação e detalhe, 'baixo' para ameaça ou grandeza, 'alto' para solidão, 'orbita' para revelação. No gancho use medio ou close.`,
          ]
        : []),
      `- odd: OPCIONAL, 1 estranheza visual (${STICK_ODDS.join(", ")}). Só em mundos absurdos ou sonhos, quando a narração pedir: gigante/minusculo = tamanho do protagonista; clones = cópias dele; flutuando; cabeca_para_baixo = o mundo vira; chuva_de_coisas = o 1º desenho de items chove do céu; olhos_no_ceu; duas_luas; cabeca_solta; cores_trocadas; nas_alturas = ele paira no céu com o chão lá embaixo (use em TODA cena ao ar livre em que a voz diz que ele está no alto, voando ou subindo; nunca pés no chão).`,
      ...(in3d
        ? [`- setting (cenário): ${STICK_SETTINGS.join(", ")}.`]
        : [
            "- setting (o lugar que aparece atrás): escolha pelo que a FRASE diz, o mais exato possível (cozinha em vez de casa, laboratorio em vez de hospital). Se a frase é uma ideia sem lugar, use um lugar ligado ao assunto, não 'rua' nem 'casa' por hábito.",
            ...placeLines(),
            "- spot: nome curto e fixo de um lugar que VOLTA na história (ex.: 'casa da Marta', 'escritório do chefe'). Mesmo spot = mesmo lugar desenhado; casas de pessoas diferentes = spots diferentes. O Gênio já varia a decoração de um vídeo para o outro.",
            `- weather: OPCIONAL (${WEATHERS.join(", ")}), só quando o tempo importa na história.`,
          ]),
      `- action (o que o boneco faz NESSA cena): ${STICK_ACTIONS.join(", ")}.`,
      `- time (luz do dia): ${STICK_TIMES.join(", ")} — avance conforme a história; clock "HH:MM" coerente (ex.: 07:30) para o relógio na tela.`,
      universal ? "- zombies: quase sempre 0. Quando a frase fala de ameaça, medo ou perseguição, 1 ou 2 com threat vulto (uma sombra); zumbi só se o assunto for esse. A regra:" : "",
      "- zombies: 0 a 6 zumbis na cena (eles andam devagar até o boneco; em 'fugir' eles perseguem; em 'lutar' um está colado nele).",
      `- props: até 4 objetos (${STICK_PROPS.join(", ")}); ex.: taco aparece na mão, mochila nas costas, lanterna com feixe de luz à noite, carro no cenário ou dirigindo.`,
      `- mood (clima da cena): ${STICK_MOODS.join(", ")} (pânico treme a câmera, triste tem chuva, triunfo tem confete).`,
      "- say: OPCIONAL, uma fala curtíssima do boneco num balão (até 40 caracteres, ex.: 'Ah, não…'). Use em ~1 de cada 3 cenas, nunca repetindo a narração.",
      "- Varie as ações e cenários: a animação fica viva quando cada cena mostra algo diferente acontecendo, coerente com a narração.",
      "- searchTerms: use ['stick figure'] (não há fotos neste estilo).",
      `- threat: o que aparece no lugar dos zumbis (${STICK_THREATS.join(", ")}); a quantidade vem de 'zombies'. Em suspense rural prefira vulto, fantasma, lobo ou corvo.`,
      `- look: SEMPRE preencha com a aparência de quem AGE na cena (${STICK_LOOKS.join(", ")}). Se a frase fala da vizinha, quem aparece é ela, não o protagonista. Cada personagem mantém o mesmo look na história toda, e personagens importantes têm looks diferentes.`,
      ...(cine
        ? [
            `- shot: OPCIONAL, plano em que a cena abre (geral, medio, close). wear: outfit = ${OUTFITS.join(", ")}; color = ${WEAR_COLORS.join(", ")}.`,
            `- who, partner, crowd e insert { kind (${INSERT_KINDS.join(", ")}), title, lines, word }: ver "Direção de cinema".`,
          ]
        : []),
      "- label: etiqueta curta opcional antes do relógio (ex.: '1987', 'DIA 2', 'A LENDA').",
      ...(universal ? ["- narrator e flashback: não use neste estilo. clock e label: só quando a data ou a hora importam."] : [
      "- narrator: true = cena do NARRADOR (o Espantalho no milharal falando com o público; não mostra a ação). flashback: true = cena de lembrança contada pelo narrador (sépia, filme antigo).",
      "  Use narrator/flashback SOMENTE se as regras do molde pedirem um narrador; nesse caso, toda cena da história é flashback e o narrador aparece na abertura, nas viradas e no fim.",
      ]),
      "- Prefira a ação que MOSTRA o que a narração diz (cavar, rastelar, chorar, telefonar, empurrar…); a ferramenta de cada ação já aparece sozinha (pá, rastelo, telefone, violino). Evite repetir 'parado' e 'falar' em cenas seguidas.",
      "- items: até 3 DESENHOS PRONTOS por cena, de uma biblioteca com milhares de objetos, bichos e construções. Use em ~2 de cada 3 cenas, com o que a narração cita.",
      "  Cada um: name = substantivo concreto EM INGLÊS, 1 ou 2 palavras (ex.: 'tractor', 'oil lantern', 'cow', 'tombstone'; nunca ideias abstratas nem marcas);",
      `  place = ${DRAWING_PLACES.join(", ")} (na mão, no chão ao lado, ao fundo, no céu); color = #rrggbb natural do objeto, clara o bastante para aparecer (à noite, evite cores escuras); size = ${DRAWING_SIZES.join(", ")};`,
      "  word = a palavra da narração DESTA cena em que o objeto é citado, escrita igual: ele aparece na tela exatamente quando a voz diz (se a voz não cita, não preencha).",
      "- Ligue uma cena na outra: quando fizer sentido, repita nos items da cena seguinte o objeto que fechou a anterior (mesmo name e place). Ele continua na tela e a história emenda.",
      "  Se a frase gira em torno de um objeto que ele segura, place = 'mao' com action carregar, andar ou parado: ele precisa aparecer.",
      "  Tente items ANTES de pedir uma peça nova: newPieces só para o que não é um objeto/bicho comum.",
      ...(in3d ? ["- Neste estilo não use extra nem newPieces (não existem em 3D)."] : libraryPromptLines()),
    ].filter(Boolean).join("\n");
  }
  return styleGuide(style);
}

type RawVisual = z.infer<ReturnType<typeof blockSchema>>["chapters"][number]["scenes"][number]["visual"];
/** O roteiro escolhe o lugar no catálogo; a cena guarda o lugar exato e o cenário simples equivalente (3D, vídeos antigos). */
function withPlace({ stick, ...visual }: RawVisual, story: boolean): Scene["visual"] {
  if (!stick) return visual;
  return { ...visual, ...(story ? { type: "stick" as const } : {}), stick: { ...stick, ...placePatch(stick.setting)! } };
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
  const wpm = wordsPerMinute(applyRate(t.voiceRate, paceProfile(t.editStyle.pace).rateDelta), t.voiceId);
  const totalWords = Math.round(ctx.minutes * wpm);
  // em roteiros longos o Claude costuma escrever ~10% a menos do que o pedido; pedimos um pouco mais
  const wordsPerChapter = Math.round((totalWords * (ctx.minutes >= 5 ? 1.12 : 1)) / n);
  const blocks = planBlocks(n, ctx.minutes);
  const partsDir = path.join(ctx.dir, "script-parts");
  fs.mkdirSync(partsDir, { recursive: true });

  const story = isStoryStyle(ctx.style);
  const universal = isUniversalStory(ctx.style); // animado, mas o assunto pode ser real
  const fiction = story && !universal;
  const short = ctx.format === "short";
  const seconds = Math.round(ctx.minutes * 60);
  const cta = !short && t.scriptRules.subscribeCta ? momentPlacement(t.scriptRules.subscribeCtaMoment || "após o 1º capítulo", n) : null;
  const product = !short && t.productName && t.productPitch ? momentPlacement(t.productMoment || "no final do vídeo", n) : null;

  ctx.log(`Roteiro: ${n} capítulos, ~${totalWords} palavras (${wpm} palavras/min), em ${blocks.length} bloco(s).`);

  // a cara do canal fica guardada no vídeo: mexer no molde depois não muda o que já foi feito
  if (ctx.style === "documentario") saveDocLook(ctx.dir, docLookOf(t));
  const cine = cineOf(ctx.style, t.editStyle);
  saveCine(ctx.dir, cine);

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
      fiction
        ? `Escreva a narração de uma HISTÓRIA ANIMADA (${ctx.style === "mundo3d" ? "3D de brinquedo" : "boneco de palito"}) para ${short ? `um YouTube SHORT vertical de ~${seconds} segundos` : "o YouTube"}, em ${languageLabel(t.language)} (${t.language}).`
        : short
          ? `Escreva o roteiro de um YouTube SHORT vertical de ~${seconds} segundos, em ${languageLabel(t.language)} (${t.language}).`
          : `Escreva o roteiro de narração de um vídeo do YouTube, em ${languageLabel(t.language)} (${t.language}).`,
      blocks.length > 1 ? `Este é o BLOCO ${b + 1} de ${blocks.length}: escreva SOMENTE os capítulos ${chapters.map((c) => c + 1).join(", ")} (de ${n}).` : "",
      "",
      universal
        ? "O vídeo é uma ANIMAÇÃO 2D (sem fotos): cada frase precisa virar algo que se VÊ."
        : "",
      fiction ? "## História (siga este enredo; pode criar detalhes, diálogos e piadas)" : universal ? "## Pesquisa (assunto real: use só estes fatos, sem inventar números, falas ou nomes; ficção: siga o enredo)" : "## Pesquisa (use estes fatos; não invente números)",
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
      ...(short ? shortCraftLines(fiction, seconds) : longCraftLines(fiction)),
      ...(ctx.style === "documentario" ? documentaryCraftLines(short) : []),
      ...(story ? animationCraftLines() : []),
      ...(cine ? cineCraftLines(cine) : universal ? noirCraftLines() : []),
      ...(story && isWeird(t) ? weirdWorldLines() : []),
      ...editStyleLines(t.editStyle, fiction),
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
      ...voiceCraftLines(t.language),
      ...revealLines(short),
      short ? "" : "",
      "",
      "## Narração (vai para uma voz sintética)",
      "- Texto corrido e falado. Sem emojis, sem markdown, sem rubricas como [música] ou (pausa).",
      "- Não leia URLs. Números escritos de forma natural.",
      fiction
        ? "- Narrador contando a história com a voz e o tom pedidos no molde (sem indicação: 3ª pessoa, humor e tensão); cada cena é um acontecimento visível."
        : "- Não copie roteiros de outros canais. Tom humano, curioso, com transições entre as ideias.",
      "",
      "## Visual de cada cena",
      styleGuidance(ctx.style, ctx),
      ...(story
        ? []
        : [
            "- type: stock_image (foto que ilustra), text_card (frase/título curto na tela → heading), quote (citação real → quoteText + quoteAuthor),",
            ctx.style === "documentario" ? "  compare (dois tamanhos → compare) e section (corte em camadas → layers; ou o terreno real entre dois lugares → route)," : "  (compare, section, route e punch não existem neste estilo: não use),",
            "  list (2 a 5 itens curtos → heading + items), stat (número em destaque → statValue + statLabel), map (lugar → place + heading; e lat/lon quando souber).",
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
          ...(s.reveal ? { reveal: s.reveal } : {}),
          ...(s.productCta && product ? { productCta: true } : {}),
          ...(t.editStyle.soundEffects && s.sfx?.length ? { sfx: cleanSfx(s.sfx) } : {}),
          // história animada: a cena com "stick" é sempre do tipo stick
          visual: withPlace(s.visual, story),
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
