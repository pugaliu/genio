// Editor de cenas (aba Upload): mexe nos arquivos de um job pronto — trocar a imagem de uma cena, tirar a cena,
// editar a frase (só o áudio dela é refeito), mudar cenário/ação/humor do palitinho — e depois
// "Renderizar de novo" recoloca o job na fila refazendo só o necessário:
//   • frase editada / cena tirada → a etapa Voz gera de novo só o áudio que falta e refaz a linha do tempo;
//   • qualquer mudança → o Render refaz só os pedaços de 2 min que mudaram (hash por pedaço em render/parts.json);
//   • thumbnail e títulos ficam; a descrição é remontada sem Claude (capítulos e créditos novos).
// Nada aqui chama o Claude.
import { placePatch, readBackdrops, rerollBackdrop } from "./backdrops";
import { PLACES } from "../remotion/stick/places/catalog";
import fs from "node:fs";
import path from "node:path";
import { getDb } from "./db";
import { download, normalizeImage, searchImages, type ImageCandidate } from "./images";
import { addJobLog, effectiveSettings, getJob, jobDir, STEPS, updateJob, type Job, type StepId } from "./jobs";
import { ffmpeg, mediaSize } from "./proc";
import { PROBLEM_LABELS, readReview, type ReviewItem } from "./imageReview";
import { readThumbs } from "./thumbnailStore";
import {
  SHOTS,
  STICK_ACTIONS,
  STICK_MOODS,
  STICK_ODDS,
  STICK_SETTINGS,
  type Scene,
  type Shot,
  type StickOdd,
  type ScenesFile,
  type StickScene,
} from "../remotion/types";

// ───────────────────────── arquivos ─────────────────────────

type Credit = {
  scenes: string[];
  file: string;
  title: string;
  author: string;
  license: string;
  licenseUrl: string;
  sourceUrl: string;
  provider: string;
};
type VisualsFile = Record<string, { image: string; blur: string } | null>;
type TimelineLite = { fps: number; totalFrames: number; durationSec: number; scenes: { id: string; startFrame: number; durationInFrames: number; audioSec: number; audioFile: string }[] };

/** O que mudou desde o último render (data/jobs/<id>/scene-edits.json). */
export type SceneEditState = {
  needsVoice: boolean; // frase editada ou cena tirada: refaz a linha do tempo (e o áudio só do que mudou)
  needsRender: boolean;
  editedScenes: string[]; // cenas mexidas (marcadas na tela)
  changes: string[]; // resumo legível do que foi feito
};

const EMPTY_STATE: SceneEditState = { needsVoice: false, needsRender: false, editedScenes: [], changes: [] };

function readJson<T>(file: string): T {
  return JSON.parse(fs.readFileSync(file, "utf8")) as T;
}
function readJsonOr<T>(file: string, fallback: T): T {
  try {
    return readJson<T>(file);
  } catch {
    return fallback;
  }
}
function writeJson(file: string, data: unknown) {
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), "utf8");
  fs.renameSync(tmp, file);
}

const stateFile = (dir: string) => path.join(dir, "scene-edits.json");
export function readEditState(dir: string): SceneEditState {
  return { ...EMPTY_STATE, ...readJsonOr<Partial<SceneEditState>>(stateFile(dir), {}) };
}
function markEdited(dir: string, sceneId: string, change: string, opts: { voice?: boolean; removed?: boolean }) {
  const st = readEditState(dir);
  st.needsRender = true;
  if (opts.voice) st.needsVoice = true;
  if (opts.removed) st.editedScenes = st.editedScenes.filter((s) => s !== sceneId);
  else if (!st.editedScenes.includes(sceneId)) st.editedScenes.push(sceneId);
  st.changes = [...st.changes, change].slice(-50);
  writeJson(stateFile(dir), st);
}

// ───────────────────────── validações ─────────────────────────

export class SceneEditError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

const SCENE_ID = /^s\d{3,4}$/;

/** Job pronto e parado: só aí dá para mexer nos arquivos. */
function editableJob(jobId: number): { job: Job; dir: string } {
  const job = getJob(jobId);
  if (!job) throw new SceneEditError("Job não encontrado.", 404);
  if (job.status !== "ready") throw new SceneEditError("O vídeo está sendo produzido/renderizado agora; espere terminar para editar as cenas.", 409);
  const dir = jobDir(jobId);
  if (!fs.existsSync(path.join(dir, "scenes.json"))) throw new SceneEditError("Este vídeo não tem roteiro em cenas.", 409);
  return { job, dir };
}

function loadScene(dir: string, sceneId: string): { file: ScenesFile; scene: Scene; index: number } {
  if (!SCENE_ID.test(sceneId)) throw new SceneEditError("Cena inválida.");
  const file = readJson<ScenesFile>(path.join(dir, "scenes.json"));
  const index = file.scenes.findIndex((s) => s.id === sceneId);
  if (index < 0) throw new SceneEditError("Cena não encontrada.", 404);
  return { file, scene: file.scenes[index], index };
}

// ───────────────────────── leitura (tela) ─────────────────────────

export type SceneView = {
  id: string;
  index: number;
  chapterIndex: number;
  chapterTitle: string;
  narration: string;
  visualType: Scene["visual"]["type"];
  searchTerms: string[];
  heading: string | null;
  start: number | null; // segundos no vídeo atual
  duration: number | null;
  image: string | null; // relativo ao job (images/sNNN.jpg)
  imageVersion: number; // mtime (para a tela não mostrar a imagem antiga do cache)
  credit: { title: string; author: string; license: string; provider: string; sourceUrl: string } | null;
  stick: StickScene | null;
  backdrop: string | null; // variação do cenário escolhida (nome)
  edited: boolean;
  audio: string | null; // relativo ao job (para ouvir a fala atual)
  review: string | null; // o que a revisão do Claude (Fase 11) disse/fez com a imagem desta cena
};

export type SceneEditorData = {
  scenes: SceneView[];
  state: SceneEditState;
  jobStatus: Job["status"];
  style: string | null;
  format: Job["format"];
  stickOptions: { settings: { id: string; label: string; group: string }[]; varied: boolean; actions: readonly string[]; moods: readonly string[]; odds: readonly string[]; shots: readonly string[] | null };
  imageReview: "done" | "pending" | null; // o Claude já olhou as imagens?
};

export function getSceneEditor(jobId: number): SceneEditorData {
  const job = getJob(jobId);
  if (!job) throw new SceneEditError("Job não encontrado.", 404);
  const dir = jobDir(jobId);
  const scenesPath = path.join(dir, "scenes.json");
  if (!fs.existsSync(scenesPath)) throw new SceneEditError("Este vídeo não tem roteiro em cenas.", 409);
  const file = readJson<ScenesFile>(scenesPath);
  const visuals = readJsonOr<VisualsFile>(path.join(dir, "visuals.json"), {});
  const credits = readJsonOr<Credit[]>(path.join(dir, "credits.json"), []);
  const timeline = readJsonOr<TimelineLite | null>(path.join(dir, "timeline.json"), null);
  const tl = new Map((timeline?.scenes ?? []).map((t) => [t.id, t]));
  const state = readEditState(dir);
  const review = readReview(dir);
  const reviewOf = new Map<string, ReviewItem>();
  if (review?.status === "done") for (const it of Object.values(review.items)) for (const sid of it.scenes) reviewOf.set(sid, it);
  const reviewText = (it: ReviewItem | undefined): string | null => {
    if (!it) return null;
    const why = PROBLEM_LABELS[it.problem];
    if (it.action === "replaced") return `Claude reprovou a imagem anterior (${why}) e trocou por esta.`;
    if (it.action === "neighbor") return `Claude reprovou a imagem desta cena (${why}); ela repete a imagem vizinha.`;
    if (it.action === "kept") return `Claude achou um problema nesta imagem (${why}), mas não havia opção melhor.`;
    if (it.action === "removed") return `Claude reprovou a imagem desta cena (${why}) e não achou outra.`;
    return it.ok ? "Imagem aprovada pelo Claude." : null;
  };
  const backdrops = effectiveSettings(job).style === "mundo3d" ? null : readBackdrops(dir);
  const backdropName = (t: string) => t.replaceAll("_", " ");
  const scenes = file.scenes.map((s, index): SceneView => {
    const v = visuals[s.id] ?? null;
    let imageVersion = 0;
    if (v) {
      try {
        imageVersion = Math.round(fs.statSync(path.join(dir, v.image)).mtimeMs);
      } catch {
        /* imagem sumiu */
      }
    }
    const c = credits.find((x) => x.scenes.includes(s.id));
    const t = tl.get(s.id);
    const audio = ["mp3", "wav"].map((e) => `audio/${s.id}.${e}`).find((rel) => fs.existsSync(path.join(dir, rel))) ?? null;
    return {
      id: s.id,
      index,
      chapterIndex: s.chapterIndex,
      chapterTitle: s.chapterTitle,
      narration: s.narration,
      visualType: s.visual.type,
      searchTerms: s.visual.searchTerms ?? [],
      heading: s.visual.heading ?? s.visual.quoteText ?? s.visual.statValue ?? null,
      start: t && timeline ? t.startFrame / timeline.fps : null,
      duration: t && timeline ? t.durationInFrames / timeline.fps : null,
      image: v && imageVersion ? v.image : null,
      imageVersion,
      credit: c ? { title: c.title, author: c.author, license: c.license, provider: c.provider, sourceUrl: c.sourceUrl } : null,
      stick: s.visual.type === "stick" ? (s.visual.stick ?? null) : null,
      backdrop: backdrops?.scenes[s.id] ? backdropName(backdrops.scenes[s.id].backdrop.theme) : null,
      edited: state.editedScenes.includes(s.id),
      audio,
      review: state.editedScenes.includes(s.id) ? null : reviewText(reviewOf.get(s.id)),
    };
  });
  return {
    scenes,
    state,
    jobStatus: job.status,
    style: effectiveSettings(job).style,
    format: job.format,
    stickOptions: { settings: PLACES.filter((p) => backdrops || (STICK_SETTINGS as readonly string[]).includes(p.id)).map(({ id, label, group }) => ({ id, label, group })), varied: !!backdrops, actions: STICK_ACTIONS, moods: STICK_MOODS, odds: STICK_ODDS, shots: effectiveSettings(job).style === "mundo3d" ? SHOTS : null },
    imageReview: review?.status ?? null,
  };
}

// ───────────────────────── frase ─────────────────────────

/** Edita a narração de uma cena: apaga só o áudio dela (a etapa Voz gera de novo no próximo render). */
export function editNarration(jobId: number, sceneId: string, text: string) {
  const { dir } = editableJob(jobId);
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) throw new SceneEditError("A frase não pode ficar vazia (para tirar a cena, use “Tirar cena”).");
  if (clean.length > 3000) throw new SceneEditError("Frase longa demais (máx. 3000 caracteres).");
  const index = setNarrationInDir(dir, sceneId, clean);
  if (index < 0) return;
  markEdited(dir, sceneId, `Cena ${index + 1}: frase editada`, { voice: true });
}

/**
 * Troca a frase de uma cena direto na pasta do job e apaga só o áudio dela (a etapa Voz refaz).
 * Sem checar o status do job: usado também pela nota de qualidade (Fase 27) no meio da produção.
 * Devolve o índice da cena ou -1 se nada mudou.
 */
export function setNarrationInDir(dir: string, sceneId: string, text: string, pace?: number): number {
  const clean = text.replace(/\s+/g, " ").trim();
  const { file, scene, index } = loadScene(dir, sceneId);
  const newPace = pace && pace >= 1 && pace <= 5 ? Math.round(pace) : scene.pace;
  if (!clean || (scene.narration === clean && newPace === scene.pace)) return -1;
  file.scenes[index] = { ...scene, narration: clean, ...(newPace ? { pace: newPace } : {}) };
  writeJson(path.join(dir, "scenes.json"), file);
  if (scene.narration !== clean || newPace !== scene.pace) {
    for (const name of [`${sceneId}.mp3`, `${sceneId}.wav`, `${sceneId}.words.json`, path.join("wav", `${sceneId}.wav`)]) {
      fs.rmSync(path.join(dir, "audio", name), { force: true });
    }
    // fps diferente de 30 (Fase 24): o pedaço de áudio da cena tem o fps no nome
    try {
      for (const f of fs.readdirSync(path.join(dir, "audio", "wav"))) if (f.startsWith(`${sceneId}-`) && f.endsWith("qps.wav")) fs.rmSync(path.join(dir, "audio", "wav", f), { force: true });
    } catch {
      /* sem pasta wav */
    }
  }
  return index;
}

// ───────────────────────── tirar a cena ─────────────────────────

/** Tira a cena do vídeo (o áudio e a imagem dela ficam no disco, só não entram mais). */
export function deleteScene(jobId: number, sceneId: string) {
  const { dir } = editableJob(jobId);
  const { file, index } = loadScene(dir, sceneId);
  if (file.scenes.length <= 1) throw new SceneEditError("O vídeo precisa de pelo menos uma cena.");
  file.scenes.splice(index, 1);
  writeJson(path.join(dir, "scenes.json"), file);

  // créditos: a imagem só continua creditada se outra cena (ou uma thumbnail) ainda usa
  const thumbScenes = new Set((readThumbs(dir)?.options ?? []).flatMap((o) => [o.imageScene, o.image2Scene]).filter((x): x is string => !!x));
  const creditsPath = path.join(dir, "credits.json");
  if (fs.existsSync(creditsPath)) {
    const credits = readJson<Credit[]>(creditsPath);
    for (const c of credits) if (!thumbScenes.has(sceneId)) c.scenes = c.scenes.filter((s) => s !== sceneId);
    writeJson(creditsPath, credits.filter((c) => c.scenes.length));
  }
  markEdited(dir, sceneId, `Cena ${index + 1} tirada`, { voice: true, removed: true });
}

// ───────────────────────── palitinho ─────────────────────────

export type StickPatch = Partial<Pick<StickScene, "action" | "mood">> & {
  setting?: string; // cenário simples ou lugar do catálogo (remotion/stick/places/catalog.ts)
  odd?: StickOdd | ""; // estranheza da cena ("" = nenhuma)
  shot?: Shot | ""; // 3D: enquadramento ("" = automático)
};

/** Troca cenário/ação/humor de uma cena do palitinho (só o render muda). */
export function editStick(jobId: number, sceneId: string, patch: StickPatch) {
  const { dir } = editableJob(jobId);
  const { file, scene, index } = loadScene(dir, sceneId);
  if (scene.visual.type !== "stick" || !scene.visual.stick) throw new SceneEditError("Esta cena não é de palitinho.");
  if (patch.setting && !isStickValue.setting(patch.setting)) throw new SceneEditError("Cenário inválido.");
  if (patch.action && !(STICK_ACTIONS as readonly string[]).includes(patch.action)) throw new SceneEditError("Ação inválida.");
  if (patch.mood && !(STICK_MOODS as readonly string[]).includes(patch.mood)) throw new SceneEditError("Humor inválido.");
  if (patch.odd && !(STICK_ODDS as readonly string[]).includes(patch.odd)) throw new SceneEditError("Estranheza inválida.");
  if (patch.shot && !(SHOTS as readonly string[]).includes(patch.shot)) throw new SceneEditError("Enquadramento inválido.");
  const changed = applyStick(dir, file, index, patch);
  if (!changed) return;
  markEdited(dir, sceneId, `Cena ${index + 1}: ${changed}`, {});
}

/** "Outro cenário": mesmo lugar, outra variação, só nesta cena. */
export function rerollScene(jobId: number, sceneId: string) {
  const { dir } = editableJob(jobId);
  const { scene, index } = loadScene(dir, sceneId);
  const b = rerollBackdrop(dir, scene);
  if (!b) throw new SceneEditError("Esta cena não tem cenário variável (vídeo feito antes desta função).");
  markEdited(dir, sceneId, `Cena ${index + 1}: outro cenário (${b.theme.replaceAll("_", " ")})`, {});
}

/** Aplica cenário/ação/humor (já validados) e grava; devolve o resumo da mudança ou null. Também usado pela Fase 27. */
export function applyStick(dir: string, file: ScenesFile, index: number, patch: StickPatch): string | null {
  const scene = file.scenes[index];
  if (scene.visual.type !== "stick" || !scene.visual.stick) return null;
  const before = scene.visual.stick;
  // o lugar escolhido vira cenário simples + lugar exato; o nome do lugar e o tempo eram do cenário antigo
  const place = patch.setting ? placePatch(patch.setting) : null;
  const moved = !!place && (place.place !== (before.place ?? before.setting) || place.setting !== before.setting);
  const after: StickScene = {
    ...before,
    ...(moved ? place : {}),
    action: patch.action ?? before.action,
    mood: patch.mood ?? before.mood,
  };
  if (moved) {
    delete after.spot;
    delete after.weather;
  }
  if (patch.odd !== undefined) after.odd = patch.odd ? [patch.odd] : undefined;
  if (patch.shot !== undefined) after.shot = patch.shot || undefined;
  const oddChanged = patch.odd !== undefined && (after.odd ?? []).join() !== (before.odd ?? []).join();
  const shotChanged = after.shot !== before.shot;
  if (!moved && after.action === before.action && after.mood === before.mood && !oddChanged && !shotChanged) return null;
  // peça nova da biblioteca (Fase 24) no lugar do cenário/ação: escolher um pronto no editor tira a peça
  if (before.extra) {
    const extra = { ...before.extra };
    if (moved) delete extra.setting;
    if (after.action !== before.action) delete extra.action;
    after.extra = extra;
  }
  file.scenes[index] = { ...scene, visual: { ...scene.visual, stick: after } };
  writeJson(path.join(dir, "scenes.json"), file);
  return [
    moved ? `cenário ${after.place}` : "",
    after.action !== before.action ? `ação ${after.action}` : "",
    after.mood !== before.mood ? `humor ${after.mood}` : "",
    oddChanged ? `estranheza ${after.odd?.[0] ?? "nenhuma"}` : "",
    shotChanged ? `câmera ${after.shot ?? "automática"}` : "",
  ]
    .filter(Boolean)
    .join(", ");
}

export const isStickValue = {
  setting: (v: string) => !!placePatch(v),
  action: (v: string) => (STICK_ACTIONS as readonly string[]).includes(v),
  mood: (v: string) => (STICK_MOODS as readonly string[]).includes(v),
};

// ───────────────────────── imagem ─────────────────────────

export type SceneImageOption = Pick<ImageCandidate, "provider" | "id" | "title" | "author" | "license" | "width" | "height" | "sourceUrl"> & { thumb: string };

/** Nova busca de imagens para uma cena (mesmos sites e cache do pipeline). */
export async function searchSceneImages(jobId: number, sceneId: string, query: string): Promise<SceneImageOption[]> {
  const job = getJob(jobId);
  if (!job) throw new SceneEditError("Job não encontrado.", 404);
  const q = query.replace(/\s+/g, " ").trim().slice(0, 120);
  if (!q) throw new SceneEditError("Escreva o que buscar.");
  const dir = jobDir(jobId);
  const credits = readJsonOr<Credit[]>(path.join(dir, "credits.json"), []);
  const usedElsewhere = new Set(credits.filter((c) => !c.scenes.includes(sceneId)).map((c) => c.sourceUrl));
  const warnings: string[] = [];
  const cands = await searchImages(q, (m) => warnings.push(m));
  const seen = new Set<string>();
  const out = cands
    .filter((c) => {
      const k = `${c.provider}|${c.id}`;
      if (seen.has(k) || usedElsewhere.has(c.sourceUrl)) return false;
      seen.add(k);
      return !c.width || c.width >= 800;
    })
    .slice(0, 24)
    .map((c) => ({ provider: c.provider, id: c.id, title: c.title, author: c.author, license: c.license, width: c.width, height: c.height, sourceUrl: c.sourceUrl, thumb: c.thumb ?? c.url }));
  if (!out.length && warnings.length) throw new SceneEditError(warnings[0], 502);
  return out;
}

const busy = new Set<number>(); // uma troca de imagem por job de cada vez

/**
 * Grava a nova imagem da cena em images/<cena>.jpg. Se outras cenas repetiam a imagem antiga (mesmo arquivo),
 * elas ganham uma cópia própria antes — só a cena escolhida muda.
 */
export async function replaceImage(dir: string, sceneId: string, src: string, credit: Omit<Credit, "scenes" | "file"> | null) {
  const imgDir = path.join(dir, "images");
  fs.mkdirSync(imgDir, { recursive: true });
  const rel = `images/${sceneId}.jpg`;
  const relBlur = `images/${sceneId}-blur.jpg`;
  const visualsPath = path.join(dir, "visuals.json");
  const visuals = readJsonOr<VisualsFile>(visualsPath, {});
  const creditsPath = path.join(dir, "credits.json");
  const credits = readJsonOr<Credit[]>(creditsPath, []);

  // normaliza primeiro num arquivo temporário (se falhar, nada muda)
  const tmpJpg = path.join(imgDir, `${sceneId}.new.jpg`);
  const tmpBlur = path.join(imgDir, `${sceneId}-blur.new.jpg`);
  try {
    await normalizeImage(src, tmpJpg, tmpBlur);
    const size = await mediaSize(tmpJpg);
    if (!size) throw new SceneEditError("Não consegui ler esta imagem (use JPG, PNG ou WEBP).");

    // outras cenas que mostram o arquivo images/<cena>.jpg: ganham cópia própria
    for (const [other, v] of Object.entries(visuals)) {
      if (other === sceneId || !v || v.image !== rel || !SCENE_ID.test(other)) continue;
      const own = `images/${other}.jpg`;
      const ownBlur = `images/${other}-blur.jpg`;
      fs.copyFileSync(path.join(dir, rel), path.join(dir, own));
      if (fs.existsSync(path.join(dir, relBlur))) fs.copyFileSync(path.join(dir, relBlur), path.join(dir, ownBlur));
      visuals[other] = { image: own, blur: ownBlur };
      for (const c of credits) if (c.file === rel && c.scenes.includes(other)) c.file = own;
    }
    fs.renameSync(tmpJpg, path.join(dir, rel));
    fs.renameSync(tmpBlur, path.join(dir, relBlur));
  } finally {
    fs.rmSync(tmpJpg, { force: true });
    fs.rmSync(tmpBlur, { force: true });
  }
  visuals[sceneId] = { image: rel, blur: relBlur };

  // créditos: a cena sai do crédito antigo (que some se ninguém mais usa) e entra no novo
  const thumbScenes = new Set((readThumbs(dir)?.options ?? []).flatMap((o) => [o.imageScene, o.image2Scene]).filter((x): x is string => !!x));
  for (const c of credits) {
    if (!c.scenes.includes(sceneId)) continue;
    c.scenes = c.scenes.filter((s) => s !== sceneId);
    // a thumbnail já renderizada pode usar a imagem antiga: mantém o crédito dela
    if (thumbScenes.has(sceneId) && !c.scenes.length) c.scenes = [`thumb-${sceneId}`];
    if (c.file === rel && c.scenes.length && SCENE_ID.test(c.scenes[0])) c.file = `images/${c.scenes[0]}.jpg`;
  }
  const kept = credits.filter((c) => c.scenes.length);
  if (credit) {
    const same = kept.find((c) => c.sourceUrl === credit.sourceUrl);
    if (same) same.scenes.push(sceneId);
    else kept.push({ ...credit, scenes: [sceneId], file: rel });
  }
  writeJson(creditsPath, kept);
  writeJson(visualsPath, visuals);
}

/** Usa uma das imagens da busca (o servidor busca de novo pelo cache, não confia na URL vinda da tela). */
export async function setSceneImageFromSearch(jobId: number, sceneId: string, query: string, provider: string, imageId: string) {
  const { dir } = editableJob(jobId);
  const { scene, index } = loadScene(dir, sceneId);
  if (scene.visual.type === "stick") throw new SceneEditError("Cenas de palitinho são desenhadas em código (troque cenário/ação/humor).");
  const cands = await searchImages(query.replace(/\s+/g, " ").trim().slice(0, 120));
  const c = cands.find((x) => x.provider === provider && x.id === imageId);
  if (!c) throw new SceneEditError("Essa imagem não está mais na busca; busque de novo.", 404);
  if (busy.has(jobId)) throw new SceneEditError("Já estou trocando uma imagem deste vídeo; espere um pouco.", 409);
  busy.add(jobId);
  const tmp = path.join(dir, "images", `${sceneId}.download.bin`);
  try {
    fs.mkdirSync(path.dirname(tmp), { recursive: true });
    try {
      await download(c.url, tmp);
    } catch (e) {
      throw new SceneEditError(`Não consegui baixar a imagem (${e instanceof Error ? e.message : String(e)}). Tente outra.`, 502);
    }
    await replaceImage(dir, sceneId, tmp, {
      title: c.title,
      author: c.author,
      license: c.license,
      licenseUrl: c.licenseUrl,
      sourceUrl: c.sourceUrl,
      provider: c.provider,
    });
  } finally {
    busy.delete(jobId);
    fs.rmSync(tmp, { force: true });
  }
  markEdited(dir, sceneId, `Cena ${index + 1}: nova imagem (${c.provider})`, {});
}

/** Imagem enviada pelo dono (sem crédito: é dele). */
export async function setSceneImageFromUpload(jobId: number, sceneId: string, bytes: Buffer, originalName: string) {
  const { dir } = editableJob(jobId);
  const { scene, index } = loadScene(dir, sceneId);
  if (scene.visual.type === "stick") throw new SceneEditError("Cenas de palitinho são desenhadas em código (troque cenário/ação/humor).");
  if (bytes.length > 25 * 1024 * 1024) throw new SceneEditError("Imagem grande demais (máx. 25 MB).");
  if (bytes.length < 1000) throw new SceneEditError("Arquivo vazio ou pequeno demais.");
  if (busy.has(jobId)) throw new SceneEditError("Já estou trocando uma imagem deste vídeo; espere um pouco.", 409);
  busy.add(jobId);
  const ext = path.extname(originalName).toLowerCase().match(/^\.(jpe?g|png|webp|gif|bmp)$/)?.[0] ?? ".img";
  const tmp = path.join(dir, "images", `${sceneId}.upload${ext}`);
  try {
    fs.mkdirSync(path.dirname(tmp), { recursive: true });
    fs.writeFileSync(tmp, bytes);
    if (!(await mediaSize(tmp))) throw new SceneEditError("Não consegui ler esta imagem (use JPG, PNG ou WEBP).");
    await replaceImage(dir, sceneId, tmp, null);
  } catch (e) {
    if (e instanceof SceneEditError) throw e;
    throw new SceneEditError(`Não consegui usar esta imagem: ${e instanceof Error ? e.message : String(e)}`, 500);
  } finally {
    busy.delete(jobId);
    fs.rmSync(tmp, { force: true });
  }
  markEdited(dir, sceneId, `Cena ${index + 1}: imagem enviada por você`, {});
}

// ───────────────────────── quadro do vídeo (miniatura da linha do tempo) ─────────────────────────

/** Um quadro do vídeo atual no meio da fala da cena (cache em scene-frames/, refeito quando o vídeo muda). */
export async function sceneFrame(jobId: number, sceneId: string): Promise<string | null> {
  if (!SCENE_ID.test(sceneId)) return null;
  const dir = jobDir(jobId);
  const video = path.join(dir, "video.mp4");
  const tl = readJsonOr<TimelineLite | null>(path.join(dir, "timeline.json"), null);
  const t = tl?.scenes.find((s) => s.id === sceneId);
  if (!tl || !t || !fs.existsSync(video)) return null;
  const out = path.join(dir, "scene-frames", `${sceneId}.jpg`);
  const videoTime = fs.statSync(video).mtimeMs;
  if (fs.existsSync(out) && fs.statSync(out).mtimeMs >= videoTime) return out;
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const sec = (t.startFrame + Math.min(t.durationInFrames - 1, Math.round(Math.min(t.audioSec * tl.fps, t.durationInFrames) / 2))) / tl.fps;
  const tmp = out.replace(/\.jpg$/, ".tmp.jpg");
  await ffmpeg(["-ss", sec.toFixed(3), "-i", video, "-frames:v", "1", "-vf", "scale=360:-2", "-q:v", "5", tmp], { timeoutMs: 30_000 });
  fs.renameSync(tmp, out);
  return out;
}

// ───────────────────────── renderizar de novo ─────────────────────────

/** Arquivos derivados da linha do tempo (refeitos pela etapa Voz; o áudio de cada cena que não mudou fica). */
export const VOICE_DERIVED = ["timeline.json", "narration.wav", "subtitles.json", "subtitles.srt", "cuts.json", path.join("audio", "wav")];
/** Saídas do render (os pedaços em render/ ficam: o render reaproveita os que não mudaram). */
export const RENDER_DERIVED = ["video.mp4", "video_silent.mp4", "props.json"];

/**
 * Recoloca o job na fila para aplicar as edições: Voz (só se alguma frase mudou ou cena saiu) e Render.
 * Thumbnail e metadados continuam feitos; a descrição é remontada no fim do render (sem Claude).
 */
export function requestRerender(jobId: number): Job {
  const { job, dir } = editableJob(jobId);
  const st = readEditState(dir);
  if (!st.needsRender) throw new SceneEditError("Nada mudou desde o último render.");
  const redo: StepId[] = st.needsVoice ? ["voice", "render"] : ["render"];
  const rm = (rel: string) => fs.rmSync(path.join(dir, rel), { recursive: true, force: true });
  if (st.needsVoice) VOICE_DERIVED.forEach(rm);
  RENDER_DERIVED.forEach(rm);
  // pedaços antigos sem hash (vídeos de antes do editor) não dá para saber se mudaram: refaz tudo
  if (!fs.existsSync(path.join(dir, "render", "parts.json"))) rm("render");

  updateJob(jobId, {
    status: "queued",
    error: null,
    steps_done: STEPS.filter((s) => job.stepsDone.includes(s) && !redo.includes(s)),
    current_step: null,
    step_progress: null,
    video_path: null,
    finished_at: null,
  });
  getDb().prepare("UPDATE videos SET error = NULL, updated_at = datetime('now') WHERE job_id = ?").run(jobId);
  const summary = st.changes.length > 6 ? [...st.changes.slice(0, 6), `…e mais ${st.changes.length - 6}`] : st.changes;
  addJobLog(jobId, null, "info", `Renderizando de novo com as edições de cenas (${redo.map((s) => (s === "voice" ? "voz só do que mudou" : "render só dos trechos que mudaram")).join(" + ")}): ${summary.join("; ")}.`);
  fs.rmSync(stateFile(dir), { force: true });
  return getJob(jobId)!;
}
