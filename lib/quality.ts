// Nota de qualidade com corte (Fase 27). Depois dos metadados, o Claude avalia o vídeo pronto — VENDO quadros do
// vídeo em grades (abertura + o vídeo todo) e a thumbnail, e lendo o roteiro, os tempos e o título — e dá nota 0–10
// por critério (gancho, ritmo, imagem × narração, dinamismo, voz, thumbnail, título). Abaixo da nota de corte do
// molde, o Gênio refaz só as partes fracas (até 2 vezes) com as correções que vieram NA MESMA resposta:
//   • gancho/ritmo/voz → reescreve as frases apontadas (a Voz refaz só o áudio delas; o Render só os pedaços que mudaram);
//   • imagem × narração / dinamismo → nova busca de imagem para as cenas apontadas (ou cenário/ação/humor no palitinho);
//   • thumbnail / título → refaz a etapa com a crítica no prompt.
// O resultado vira uma avaliação automática do molde (alimenta as regras aprendidas).
// Aqui fica o que não depende do worker (prompt, leitura dos arquivos, correções nos arquivos); a orquestração
// (refazer Voz/Render/Thumbnail/Metadados) fica em worker/steps/quality.ts.
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { runClaude } from "./claude";
import { download, isGoodShape, relevance, searchImages, type ImageCandidate } from "./images";
import { ffmpeg } from "./proc";
import { applyStick, isStickValue, RENDER_DERIVED, replaceImage, setNarrationInDir, VOICE_DERIVED, type StickPatch } from "./sceneEdit";
import { readThumbs, thumbsFile } from "./thumbnailStore";
import { makeContactSheet, SHEET_SIZE } from "./vision";
import { QUALITY_CRITERIA, type QualityCriterion, type QualityGate, type Template } from "./templateSchema";
import { PLACE_IDS } from "../remotion/stick/places/catalog";
import { STICK_ACTIONS, STICK_MOODS, STICK_SETTINGS, type ScenesFile, type VideoFormat } from "../remotion/types";

export { QUALITY_CRITERIA, type QualityCriterion };

// ───────────────────────── arquivos ─────────────────────────

export type Scores = Record<QualityCriterion, number | null>;
export type Needs = { voice: boolean; render: boolean; thumbnail: boolean; metadata: boolean };

export type QualityRound = {
  at: string;
  scores: Scores;
  notes: Partial<Record<QualityCriterion, string>>;
  summary: string;
  overall: number;
  weak: QualityCriterion[];
  lessons: string[];
  applied: string[]; // correções feitas depois desta avaliação (texto para o dono)
  needs: Needs | null; // o que precisa ser refeito por causa delas
  rebuilt: boolean;
  final: boolean; // esta é a avaliação que vale (não haverá outra)
};

export type QualityFile = {
  status: "running" | "done" | "skipped" | "requested";
  fix: boolean; // false = só avaliar ("Avaliar de novo" na aba Upload)
  cut: number;
  maxRetries: number;
  rounds: QualityRound[];
  passed: boolean | null;
  overall: number | null;
  calls: number;
  videoMtime: number | null; // vídeo avaliado (se mudar, a etapa avalia de novo)
  reason?: string;
  learned?: boolean;
};

export const qualityFile = (dir: string) => path.join(dir, "quality.json");
const hintsFile = (dir: string) => path.join(dir, "quality-hints.json");

function readJsonOr<T>(file: string, fallback: T): T {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8")) as T;
  } catch {
    return fallback;
  }
}
function writeJson(file: string, data: unknown) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), "utf8");
  fs.renameSync(tmp, file);
}

export function readQuality(dir: string): QualityFile | null {
  return readJsonOr<QualityFile | null>(qualityFile(dir), null);
}
export function writeQuality(dir: string, q: QualityFile) {
  writeJson(qualityFile(dir), q);
}
export function videoMtime(dir: string): number | null {
  try {
    return Math.round(fs.statSync(path.join(dir, "video.mp4")).mtimeMs);
  } catch {
    return null;
  }
}
export function newQuality(gate: QualityGate, fix: boolean): QualityFile {
  return { status: "running", fix, cut: gate.minScore, maxRetries: gate.maxRetries, rounds: [], passed: null, overall: null, calls: 0, videoMtime: null };
}

/** "Avaliar de novo" (aba Upload): a etapa roda de novo só avaliando (sem refazer nada sozinha). */
export function requestReevaluation(dir: string) {
  writeJson(qualityFile(dir), { ...newQuality({ enabled: true, minScore: 7, maxRetries: 0 }, false), status: "requested" } satisfies QualityFile);
}

// Crítica da avaliação para as etapas Thumbnail/Metadados quando elas são refeitas por nota baixa.
export type QualityHints = { thumbnail?: string; title?: string; oldTitles?: string[]; oldThumbTexts?: string[] };
export function readHints(dir: string): QualityHints {
  return readJsonOr<QualityHints>(hintsFile(dir), {});
}
export function clearHints(dir: string) {
  fs.rmSync(hintsFile(dir), { force: true });
}
/** Linhas extras para o prompt da thumbnail/metadados (vazio quando não há crítica). */
export function hintLines(dir: string, kind: "thumbnail" | "title"): string[] {
  const h = readHints(dir);
  if (kind === "thumbnail" && h.thumbnail)
    return [
      "",
      "## Avaliação da versão anterior (faça MELHOR, diferente da anterior)",
      `Crítica: ${h.thumbnail}`,
      h.oldThumbTexts?.length ? `Textos que não funcionaram (não repita): ${h.oldThumbTexts.map((t) => `“${t}”`).join(", ")}` : "",
    ].filter(Boolean);
  if (kind === "title" && h.title)
    return [
      "",
      "## Avaliação da versão anterior (faça MELHOR, diferente da anterior)",
      `Crítica dos títulos: ${h.title}`,
      h.oldTitles?.length ? `Títulos que não funcionaram (não repita): ${h.oldTitles.map((t) => `“${t}”`).join(", ")}` : "",
    ].filter(Boolean);
  return [];
}

// ───────────────────────── notas ─────────────────────────

const clampScore = (n: number) => Math.round(Math.max(0, Math.min(10, n)) * 10) / 10;

export function overallOf(scores: Scores): number {
  const vals = Object.values(scores).filter((v): v is number => typeof v === "number");
  return vals.length ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10 : 0;
}
/** Critérios abaixo da nota de corte (cada critério precisa chegar nela). */
export function weakOf(scores: Scores, cut: number): QualityCriterion[] {
  return QUALITY_CRITERIA.map((c) => c.id).filter((id) => {
    const v = scores[id];
    return typeof v === "number" && v < cut;
  });
}
export const criterionLabel = (id: QualityCriterion) => QUALITY_CRITERIA.find((c) => c.id === id)?.label ?? id;

// ───────────────────────── resposta do Claude ─────────────────────────

const score = z.number();
const note = z.string().max(400);
export const EvalSchema = z.object({
  scores: z.object({ hook: score, pace: score, imageMatch: score, dynamism: score, voice: score, thumbnail: score.nullable(), title: score }),
  notes: z.object({ hook: note, pace: note, imageMatch: note, dynamism: note, voice: note, thumbnail: note, title: note }),
  summary: z.string().max(800),
  rewrites: z
    .array(z.object({ scene: z.string().max(10), narration: z.string().min(3).max(1500), pace: z.number().int().min(1).max(5).nullable(), why: z.string().max(300) }))
    .max(14),
  imageSwaps: z.array(z.object({ scene: z.string().max(10), query: z.string().min(2).max(120), why: z.string().max(300) })).max(10),
  stickChanges: z
    .array(z.object({ scene: z.string().max(10), setting: z.string().max(40), action: z.string().max(40), mood: z.string().max(40), why: z.string().max(300) }))
    .max(10),
  thumbnailAdvice: z.string().max(600),
  titleAdvice: z.string().max(600),
  lessons: z.array(z.string().min(3).max(240)).max(3),
});
export type Evaluation = z.infer<typeof EvalSchema>;

// ───────────────────────── o que o Claude recebe ─────────────────────────

type TimelineLite = { fps: number; durationSec: number; scenes: { id: string; startFrame: number; durationInFrames: number; audioSec: number }[] };
type VisualsLite = Record<string, { image: string; blur: string } | null>;
type CreditLite = { scenes: string[]; title: string; sourceUrl: string };

const mmss = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, "0")}`;
const clip = (s: string, n: number) => {
  const t = s.replace(/\s+/g, " ").trim();
  return t.length > n ? `${t.slice(0, n)}…` : t;
};

export type FrameShot = { n: number; sec: number; scene: string | null; file: string };
export type EvalMaterial = {
  sheets: string[]; // grades de quadros do vídeo
  thumbnail: string | null; // thumbnail escolhida (1ª)
  frames: FrameShot[];
  stats: string[];
  sceneLines: string[];
  titles: string[];
  thumbTexts: string[];
  isStick: boolean;
  hasPlaces: boolean; // os cenários vêm do catálogo de lugares
  sceneIds: Set<string>;
};

/** Momentos dos quadros: abertura (gancho) e o vídeo todo. Shorts: uma grade só. */
export function frameTimes(durationSec: number, format: VideoFormat): number[][] {
  const even = (a: number, b: number, n: number) => Array.from({ length: n }, (_, i) => Math.round((a + ((b - a) * (i + 0.5)) / n) * 10) / 10);
  if (format === "short" || durationSec <= 90) return [even(0, durationSec, SHEET_SIZE)];
  return [even(0, Math.min(45, durationSec * 0.25), SHEET_SIZE), even(0, durationSec, SHEET_SIZE)];
}

/** Junta tudo que o Claude vai ver/ler: quadros do vídeo em grades, thumbnail, roteiro com tempos, números. */
export async function buildMaterial(dir: string, t: Template, format: VideoFormat, style: string, signal?: AbortSignal): Promise<EvalMaterial> {
  const scenesFile = readJsonOr<ScenesFile | null>(path.join(dir, "scenes.json"), null);
  const tl = readJsonOr<TimelineLite | null>(path.join(dir, "timeline.json"), null);
  const video = path.join(dir, "video.mp4");
  if (!scenesFile || !tl || !fs.existsSync(video)) throw new Error("Falta o roteiro, a linha do tempo ou o vídeo para avaliar.");
  const visuals = readJsonOr<VisualsLite>(path.join(dir, "visuals.json"), {});
  const credits = readJsonOr<CreditLite[]>(path.join(dir, "credits.json"), []);
  const meta = readJsonOr<{ titles?: string[] } | null>(path.join(dir, "metadata.json"), null);
  const thumbs = readThumbs(dir);
  const scenes = scenesFile.scenes;
  const timing = new Map(tl.scenes.map((s) => [s.id, { start: s.startFrame / tl.fps, dur: s.durationInFrames / tl.fps, audio: s.audioSec }]));
  const sceneAt = (sec: number) => {
    let id: string | null = null;
    for (const s of tl.scenes) if (s.startFrame / tl.fps <= sec) id = s.id;
    return id;
  };
  const isStick = scenes.some((s) => s.visual.type === "stick");

  // quadros do vídeo
  const qDir = path.join(dir, "quality");
  fs.rmSync(qDir, { recursive: true, force: true });
  fs.mkdirSync(qDir, { recursive: true });
  const frames: FrameShot[] = [];
  const sheets: string[] = [];
  const groups = frameTimes(tl.durationSec, format);
  for (let g = 0; g < groups.length; g++) {
    const items: { file: string; label: string }[] = [];
    for (const sec of groups[g]) {
      const n = frames.length + 1;
      const file = path.join(qDir, `f${String(n).padStart(2, "0")}.jpg`);
      await ffmpeg(["-ss", Math.max(0, Math.min(sec, tl.durationSec - 0.2)).toFixed(2), "-i", video, "-frames:v", "1", "-vf", "scale=640:-2", "-q:v", "4", file], {
        signal,
        timeoutMs: 60_000,
      });
      frames.push({ n, sec, scene: sceneAt(sec), file });
      items.push({ file, label: String(n) });
    }
    const sheet = path.join(qDir, `quadros-${g + 1}.jpg`);
    await makeContactSheet(items, sheet, signal);
    sheets.push(sheet);
  }

  // números (o Claude não ouve o áudio: julga a voz pelo texto e pelos tempos)
  const words = scenes.reduce((a, s) => a + s.narration.split(/\s+/).filter(Boolean).length, 0);
  const speech = tl.scenes.reduce((a, s) => a + s.audioSec, 0);
  const durs = tl.scenes.map((s) => s.durationInFrames / tl.fps);
  const withImg = scenes.filter((s) => visuals[s.id]);
  const distinct = new Set(withImg.map((s) => visuals[s.id]!.image)).size;
  let repeats = 0;
  for (let i = 1; i < scenes.length; i++) {
    const a = visuals[scenes[i - 1].id]?.image;
    if (a && a === visuals[scenes[i].id]?.image) repeats++;
  }
  const longest = Math.max(...durs);
  const longestSentence = Math.max(...scenes.flatMap((s) => s.narration.split(/[.!?…]+/).map((x) => x.split(/\s+/).filter(Boolean).length)));
  const e = t.editStyle;
  const stats = [
    `Formato: ${format === "short" ? "Short vertical" : "vídeo longo 16:9"} · duração ${mmss(tl.durationSec)} · ${scenes.length} cenas (média ${(tl.durationSec / scenes.length).toFixed(1)} s, a mais longa ${longest.toFixed(1)} s)`,
    `Estilo visual: ${style} · ritmo base ${e.pace} de 5 · transição ${e.transition} · zoom ${e.zoom} · legenda queimada: ${t.burnSubtitles || format === "short" ? "sim" : "não"}`,
    isStick
      ? "Imagens: animação de boneco de palito desenhada em código (cada cena tem cenário/ação/humor)"
      : `Imagens: ${withImg.length} cenas com foto, ${distinct} fotos diferentes, ${repeats} trocas de cena que repetem a mesma foto`,
    `Voz: ${t.voiceId} (velocidade ${t.voiceRate}) · ${Math.round(words / Math.max(1, speech / 60))} palavras por minuto de fala · frase mais longa: ${longestSentence} palavras · ${Math.round(tl.durationSec - speech)} s sem fala no total`,
  ];

  // roteiro com tempos (tudo nos primeiros 60 s; depois resumido; vídeos enormes: amostra espalhada)
  const creditTitle = new Map<string, string>();
  for (const c of credits) for (const s of c.scenes) creditTitle.set(s, c.title);
  const MAX_LINES = 160;
  let picked = scenes.map((s, i) => i);
  if (scenes.length > MAX_LINES) {
    const head = picked.slice(0, 20);
    const rest = picked.slice(20);
    const step = rest.length / (MAX_LINES - 20);
    picked = [...head, ...Array.from({ length: MAX_LINES - 20 }, (_, i) => rest[Math.floor(i * step)])];
  }
  const sceneLines = picked.map((i) => {
    const s = scenes[i];
    const tm = timing.get(s.id);
    const start = tm?.start ?? 0;
    const vis = s.visual.stick
      ? `palitinho: ${s.visual.stick.place ?? s.visual.stick.setting}/${s.visual.stick.action}/${s.visual.stick.mood}`
      : visuals[s.id]
        ? `foto: ${clip(creditTitle.get(s.id) ?? s.visual.searchTerms.join(", "), 50)}`
        : s.visual.type;
    const text = start < 60 ? clip(s.narration, 600) : clip(s.narration, 140);
    return `${s.id} [${mmss(start)}, ${(tm?.dur ?? 0).toFixed(1)} s${s.pace ? `, ritmo ${s.pace}` : ""}, ${vis}] ${text}`;
  });
  if (scenes.length > MAX_LINES) sceneLines.push(`(… roteiro resumido: ${scenes.length} cenas no total; só as listadas podem ser corrigidas)`);

  const thumbFile = format === "short" ? null : (thumbs?.options[0] ? path.join(dir, thumbs.options[0].file) : null);
  return {
    sheets,
    thumbnail: thumbFile && fs.existsSync(thumbFile) ? thumbFile : null,
    frames,
    stats,
    sceneLines,
    titles: meta?.titles ?? [],
    thumbTexts: thumbs?.options.map((o) => o.text) ?? [],
    isStick,
    hasPlaces: scenes.some((s) => s.visual.stick?.place),
    sceneIds: new Set(picked.map((i) => scenes[i].id)),
  };
}

export function buildPrompt(opts: {
  topic: string;
  t: Template;
  format: VideoFormat;
  material: EvalMaterial;
  cut: number;
  fix: boolean;
  previous: QualityRound[];
}): string {
  const { t, material: m, cut, format } = opts;
  const hasThumb = !!m.thumbnail;
  const imgList = [
    ...m.sheets.map((_, i) => `imagem ${i + 1}: grade de quadros do vídeo (${i === 0 && m.sheets.length > 1 ? "ABERTURA, primeiros segundos" : "o vídeo todo, do começo ao fim"})`),
    ...(hasThumb ? [`imagem ${m.sheets.length + 1}: a THUMBNAIL escolhida`] : []),
  ];
  const prev = opts.previous.at(-1);
  return [
    "Você é um editor-chefe exigente de um canal do YouTube. Avalie este vídeo JÁ PRONTO, produzido automaticamente (roteiro → voz sintética → cenas → render).",
    `Tema: ${opts.topic}`,
    `Canal: ${t.name} · nicho: ${t.niche || "-"} · público: ${t.audience || "-"} · idioma: ${t.language}`,
    "",
    "## Imagens anexadas",
    ...imgList,
    "Cada quadro tem um NÚMERO no canto; o momento de cada um:",
    ...m.frames.map((f) => `${f.n}: ${mmss(f.sec)}${f.scene ? ` (cena ${f.scene})` : ""}`),
    "",
    "## Números do vídeo",
    ...m.stats.map((s) => `- ${s}`),
    "",
    format === "short" ? "## Título" : "## Títulos (o 1º é o escolhido)",
    ...(m.titles.length ? m.titles.map((x, i) => `${i + 1}. ${x}`) : ["(sem título ainda)"]),
    hasThumb && m.thumbTexts.length ? `Texto da thumbnail: “${m.thumbTexts[0]}”` : "",
    "",
    "## Roteiro (id da cena [início, duração, imagem] narração)",
    ...m.sceneLines,
    "",
    prev
      ? [
          "## Avaliação anterior e o que já foi corrigido",
          `Notas: ${QUALITY_CRITERIA.map((c) => `${c.label} ${prev.scores[c.id] ?? "-"}`).join(" · ")}`,
          `Corrigido: ${prev.applied.join("; ") || "nada"}`,
          "Avalie de novo com o mesmo rigor (não suba a nota só porque mudou; suba se ficou melhor de verdade).",
          "",
        ].join("\n")
      : "",
    "## Como dar as notas (0 a 10, com uma casa decimal se quiser)",
    "10 = nível de canal grande; 8 = muito bom; 7 = bom, publicável; 5 = fraco; abaixo de 4 = problema sério. Seja honesto e exigente.",
    ...QUALITY_CRITERIA.map((c) => `- ${c.id} (${c.label}): ${c.hint}`),
    hasThumb ? "" : "- thumbnail: null (Short ou vídeo sem thumbnail).",
    "- notes: para cada critério, até 2 frases em português dizendo o que está bom/ruim (cite cenas pelo id). thumbnail sem nota = \"\".",
    "- summary: 2–3 frases com o veredito geral, em português.",
    "- lessons: até 3 lições GERAIS e curtas para os próximos vídeos deste canal (ex.: 'Abrir com a revelação mais surpreendente, não com contexto'). Vazio se nada novo.",
    "",
    opts.fix
      ? [
          `## Correções (nota de corte do dono: ${cut}). SÓ para critérios abaixo de ${cut}; nos outros, listas vazias e conselhos "".`,
          "- rewrites: novas narrações para cenas do roteiro (ids listados acima), no idioma do vídeo, mesmos fatos, sem inventar nada:",
          "  gancho fraco → reescreva as 1–3 primeiras cenas (comece forte: pergunta, revelação, perigo ou promessa concreta);",
          "  ritmo fraco → encurte/aperte as cenas que enrolam (pace 4–5 nos trechos que devem acelerar, 2 nos de respiro; null = mantém);",
          "  voz fraca → reescreva frases longas/difíceis de falar (frases curtas, naturais, sem siglas confusas). Máximo 14 cenas.",
          m.isStick
            ? `- stickChanges (imagem × narração ou dinamismo fracos): cenas de palitinho com outro cenário/ação/humor que combine mais e dê movimento. Valores válidos — setting: ${(m.hasPlaces ? PLACE_IDS : STICK_SETTINGS).join(", ")}; action: ${STICK_ACTIONS.join(", ")}; mood: ${STICK_MOODS.join(", ")} ("" = mantém). imageSwaps = [].`
            : "- imageSwaps (imagem × narração ou dinamismo fracos): cenas cuja foto não combina ou que repetem a mesma foto tempo demais, com uma busca NOVA e concreta em inglês para bancos de imagem (ex.: 'medieval castle siege painting'). Máximo 10. stickChanges = [].",
          hasThumb ? "- thumbnailAdvice: se a thumbnail estiver abaixo do corte, o que a próxima deve fazer diferente (texto, imagem, contraste); senão \"\"." : "- thumbnailAdvice: \"\".",
          "- titleAdvice: se o título estiver abaixo do corte, o que os próximos títulos devem fazer diferente; senão \"\".",
        ].join("\n")
      : "## Só avaliação: rewrites, imageSwaps e stickChanges vazios; thumbnailAdvice e titleAdvice \"\".",
  ]
    .filter((l) => l !== "")
    .join("\n");
}

// ───────────────────────── avaliação ─────────────────────────

export type Ask = <T>(opts: { prompt: string; images: string[]; schema: z.ZodType<T>; purpose: string }) => Promise<T>;

export async function evaluate(opts: {
  dir: string;
  t: Template;
  format: VideoFormat;
  style: string;
  topic: string;
  cut: number;
  fix: boolean;
  previous: QualityRound[];
  jobId?: number | null;
  signal?: AbortSignal;
  ask?: Ask;
}): Promise<{ round: QualityRound; ev: Evaluation; material: EvalMaterial }> {
  const material = await buildMaterial(opts.dir, opts.t, opts.format, opts.style, opts.signal);
  const prompt = buildPrompt({ topic: opts.topic, t: opts.t, format: opts.format, material, cut: opts.cut, fix: opts.fix, previous: opts.previous });
  const images = [...material.sheets, ...(material.thumbnail ? [material.thumbnail] : [])];
  const ev = opts.ask
    ? await opts.ask({ prompt, images, schema: EvalSchema, purpose: "quality" })
    : (await runClaude({ prompt, images, schema: EvalSchema, purpose: "quality", jobId: opts.jobId ?? null, timeoutMs: 6 * 60_000 })).data;
  const scores: Scores = {
    hook: clampScore(ev.scores.hook),
    pace: clampScore(ev.scores.pace),
    imageMatch: clampScore(ev.scores.imageMatch),
    dynamism: clampScore(ev.scores.dynamism),
    voice: clampScore(ev.scores.voice),
    thumbnail: material.thumbnail && ev.scores.thumbnail != null ? clampScore(ev.scores.thumbnail) : null,
    title: clampScore(ev.scores.title),
  };
  const notes: QualityRound["notes"] = {};
  for (const c of QUALITY_CRITERIA) if (ev.notes[c.id]?.trim() && scores[c.id] != null) notes[c.id] = ev.notes[c.id].trim();
  const round: QualityRound = {
    at: new Date().toISOString(),
    scores,
    notes,
    summary: ev.summary.trim(),
    overall: overallOf(scores),
    weak: weakOf(scores, opts.cut),
    lessons: ev.lessons.map((l) => l.trim()).filter(Boolean),
    applied: [],
    needs: null,
    rebuilt: false,
    final: false,
  };
  return { round, ev, material };
}

// ───────────────────────── correções ─────────────────────────

/** Quais correções da resposta valem (só as dos critérios fracos, só cenas que existem). */
export function planFixes(ev: Evaluation, weak: QualityCriterion[], material: Pick<EvalMaterial, "isStick" | "sceneIds" | "thumbnail">) {
  const w = new Set(weak);
  const known = (id: string) => material.sceneIds.has(id);
  const seen = new Set<string>();
  const once = (id: string) => !seen.has(id) && !!seen.add(id);
  const rewrites = w.has("hook") || w.has("pace") || w.has("voice") ? ev.rewrites.filter((r) => known(r.scene) && r.narration.trim() && once(`r${r.scene}`)).slice(0, 14) : [];
  const visualWeak = w.has("imageMatch") || w.has("dynamism");
  const imageSwaps = visualWeak && !material.isStick ? ev.imageSwaps.filter((s) => known(s.scene) && once(`i${s.scene}`)).slice(0, 10) : [];
  const stickChanges = visualWeak && material.isStick ? ev.stickChanges.filter((s) => known(s.scene) && once(`k${s.scene}`)).slice(0, 10) : [];
  const thumbnail = w.has("thumbnail") && !!material.thumbnail;
  const title = w.has("title");
  return { rewrites, imageSwaps, stickChanges, thumbnail, thumbnailAdvice: ev.thumbnailAdvice.trim(), title, titleAdvice: ev.titleAdvice.trim() };
}
export type FixPlan = ReturnType<typeof planFixes>;

export function needsOf(p: FixPlan): Needs {
  const visual = p.imageSwaps.length > 0 || p.stickChanges.length > 0;
  return { voice: p.rewrites.length > 0, render: p.rewrites.length > 0 || visual, thumbnail: p.thumbnail, metadata: p.title };
}
export const hasWork = (n: Needs) => n.voice || n.render || n.thumbnail || n.metadata;

/**
 * Apaga primeiro o que vai ser refeito (assim, se o worker parar no meio, a retomada refaz tudo certo) e
 * grava a crítica para as etapas Thumbnail/Metadados.
 */
export function clearForRebuild(dir: string, needs: Needs, plan: FixPlan) {
  const rm = (rel: string) => fs.rmSync(path.join(dir, rel), { recursive: true, force: true });
  if (needs.voice) VOICE_DERIVED.forEach(rm);
  if (needs.render) RENDER_DERIVED.forEach(rm);
  const hints: QualityHints = {};
  if (needs.thumbnail) {
    hints.thumbnail = plan.thumbnailAdvice || "a thumbnail anterior ficou fraca: texto mais forte e curto, imagem mais chamativa e contraste maior";
    hints.oldThumbTexts = readThumbs(dir)?.options.map((o) => o.text) ?? [];
    fs.rmSync(thumbsFile(dir), { force: true });
    rm("thumbnails");
    rm(path.join("images", "frames.json")); // palitinho: quadros novos do vídeo refeito
  }
  if (needs.metadata) {
    hints.title = plan.titleAdvice || "os títulos anteriores ficaram fracos: mais curiosidade, palavra-chave no começo";
    hints.oldTitles = readJsonOr<{ titles?: string[] }>(path.join(dir, "metadata.json"), {}).titles ?? [];
    rm("metadata.json");
  }
  if (needs.thumbnail || needs.metadata) writeJson(hintsFile(dir), hints);
}

export type FixDeps = {
  search?: (query: string) => Promise<ImageCandidate[]>;
  fetchImage?: (url: string, dest: string) => Promise<void>;
  log?: (m: string, level?: "info" | "warn" | "error") => void;
  checkCancelled?: () => void;
};

/** Aplica as correções nos arquivos do job. Cada correção que falhar só gera aviso. Devolve o resumo para o dono. */
export async function applyFixes(dir: string, plan: FixPlan, deps: FixDeps = {}): Promise<string[]> {
  const log = deps.log ?? (() => {});
  const done: string[] = [];
  const scenesPath = path.join(dir, "scenes.json");
  const idx = (id: string) => readJsonOr<ScenesFile>(scenesPath, { scenes: [] } as unknown as ScenesFile).scenes.findIndex((s) => s.id === id);

  for (const r of plan.rewrites) {
    deps.checkCancelled?.();
    try {
      const i = setNarrationInDir(dir, r.scene, r.narration, r.pace ?? undefined);
      if (i >= 0) done.push(`cena ${i + 1} reescrita${r.why ? ` (${clip(r.why, 80)})` : ""}`);
    } catch (e) {
      log(`Não consegui reescrever a cena ${r.scene}: ${e instanceof Error ? e.message : String(e)}`, "warn");
    }
  }

  if (plan.stickChanges.length) {
    for (const k of plan.stickChanges) {
      const file = readJsonOr<ScenesFile | null>(scenesPath, null);
      const i = file ? file.scenes.findIndex((s) => s.id === k.scene) : -1;
      if (!file || i < 0) continue;
      const patch: StickPatch = {};
      if (k.setting && isStickValue.setting(k.setting)) patch.setting = k.setting;
      if (k.action && isStickValue.action(k.action)) patch.action = k.action as StickPatch["action"];
      if (k.mood && isStickValue.mood(k.mood)) patch.mood = k.mood as StickPatch["mood"];
      const what = applyStick(dir, file, i, patch);
      if (what) done.push(`cena ${i + 1}: ${what}`);
    }
  }

  if (plan.imageSwaps.length) {
    const search = deps.search ?? ((q: string) => searchImages(q, (m) => log(m, "warn")));
    const fetchImage = deps.fetchImage ?? download;
    const credits = readJsonOr<CreditLite[]>(path.join(dir, "credits.json"), []);
    const used = new Set(credits.map((c) => c.sourceUrl));
    for (const s of plan.imageSwaps) {
      deps.checkCancelled?.();
      const i = idx(s.scene);
      const visuals = readJsonOr<VisualsLite>(path.join(dir, "visuals.json"), {});
      if (i < 0 || !(s.scene in visuals)) continue;
      let ok = false;
      try {
        const cands = (await search(s.query))
          .filter((c) => !used.has(c.sourceUrl) && (!c.width || c.width >= 800))
          .map((c) => ({ c, score: relevance(c, s.query) + (isGoodShape(c) ? 0.5 : 0) }))
          .sort((a, b) => b.score - a.score)
          .map((x) => x.c)
          .slice(0, 3);
        for (const c of cands) {
          const tmp = path.join(dir, "images", `${s.scene}.quality.bin`);
          fs.mkdirSync(path.dirname(tmp), { recursive: true });
          try {
            await fetchImage(c.url, tmp);
            await replaceImage(dir, s.scene, tmp, { title: c.title, author: c.author, license: c.license, licenseUrl: c.licenseUrl, sourceUrl: c.sourceUrl, provider: c.provider });
            used.add(c.sourceUrl);
            done.push(`cena ${i + 1}: imagem nova (“${clip(s.query, 50)}”)`);
            ok = true;
            break;
          } catch (e) {
            log(`Imagem de ${c.provider} não serviu para a cena ${s.scene}: ${e instanceof Error ? e.message : String(e)}`, "warn");
          } finally {
            fs.rmSync(tmp, { force: true });
          }
        }
      } catch (e) {
        log(`Busca de imagem para a cena ${s.scene} falhou: ${e instanceof Error ? e.message : String(e)}`, "warn");
      }
      if (!ok) log(`Nenhuma imagem nova serviu para a cena ${s.scene} (“${s.query}”); fica a atual.`, "warn");
    }
  }

  if (plan.thumbnail) done.push("thumbnail refeita com a crítica");
  if (plan.title) done.push("títulos refeitos com a crítica");
  return done;
}

/** Texto curto da avaliação final para o aprendizado do molde. */
export function feedbackComment(q: QualityFile): string {
  const last = q.rounds.at(-1);
  if (!last) return "";
  const scores = QUALITY_CRITERIA.filter((c) => last.scores[c.id] != null).map((c) => `${c.label} ${last.scores[c.id]}`);
  const weak = last.weak.map((c) => `${criterionLabel(c)}: ${last.notes[c] ?? "abaixo do corte"}`);
  const fixed = q.rounds.flatMap((r) => r.applied);
  const lessons = [...new Set(q.rounds.flatMap((r) => r.lessons))];
  return [
    `nota ${last.overall}/10 (corte ${q.cut}) — ${scores.join(", ")}.`,
    weak.length ? `Ainda fraco: ${weak.join(" | ")}.` : "",
    q.rounds[0]?.weak.length ? `Na 1ª avaliação estava fraco: ${q.rounds[0].weak.map(criterionLabel).join(", ")}.` : "",
    fixed.length ? `Corrigido automaticamente: ${fixed.slice(0, 6).join("; ")}.` : "",
    lessons.length ? `Lições: ${lessons.join(" | ")}` : "",
  ]
    .filter(Boolean)
    .join(" ");
}
