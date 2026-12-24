// Etapa 5 — render: Remotion desenha o vídeo (sem som) em pedaços de 2 min (retomável, não trava em vídeos longos),
// o FFmpeg junta os pedaços e mistura narração + música de fundo com ducking (a música abaixa quando a voz fala).
import { isStoryStyle } from "../../lib/craft";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { getDb } from "../../lib/db";
import { getBundle, serveDir } from "../../lib/remotion";
import { listMusic, moodFolderTracks } from "../../lib/music";
import { ffmpeg, mediaDuration } from "../../lib/proc";
import { backdropsForRender } from "../../lib/backdrops";
import { castOf, readCine, withCast } from "../../lib/cineLook";
import { readTerrain, saveTerrain } from "../../lib/relief";
import { plainVisual, readDocLook } from "../../lib/docLook";
import type { Backdrop } from "../../remotion/stick/places/catalog";
import { getSetting, SETTING_KEYS } from "../../lib/settings";
import { updateJob } from "../../lib/jobs";
import { composeDescription } from "../../lib/metadataCompose";
import { updateVideo } from "../../lib/videos";
import type { Caption, RenderScene, ScenesFile, VideoProps } from "../../remotion/types";
import { findProductScene, linkInDescription } from "../../lib/productLinks";
import { regroupCaptions } from "../../remotion/captions/style";
import { allCues, buildSfxTrack, readJobSounds } from "../../lib/sfx";
import { beatShifts, type MusicSpan } from "../../lib/beat";
import { duckExpression } from "../../lib/reveal";
import { findWord, sceneCues, wordsIn } from "../../lib/wordCues";
import { ensureMusic, guessMood, isMusicMood, MUSIC_STYLES } from "../../lib/musicSynth";
import { CATALOG_IDS, moodLabel, type SoundMood } from "../../lib/soundCatalog";
import { runJobSounds } from "./visuals";
import type { Research } from "./research";
import { learnedSpecForJob } from "../../lib/learnedStyles";
import { readJobPieces, stickPiecesFor } from "../../lib/stickLibrary";
import { drawingsFor, readJobDrawings } from "../../lib/stickIcons";
import { exists, readJson, writeJson, type StepContext } from "../context";
import type { Timeline } from "./voice";
import type { VisualsFile } from "./visuals";

const CHUNK_SECONDS = 120; // 2 min por pedaço (em quadros: depende do fps do molde, Fase 24)

// ───────────────────────── props ─────────────────────────

/** Quanto a imagem de cada cena adianta/atrasa para cair na batida (quadros), gravado pelo render. */
type CutsFile = { shifts: Record<string, number> };
const cutsOf = (dir: string): Record<string, number> => {
  const f = path.join(dir, "cuts.json");
  return exists(f) ? readJson<CutsFile>(f).shifts : {};
};

const samePlace = (a: Backdrop | undefined, b: Backdrop | undefined) => a?.place === b?.place && a?.seed === b?.seed;

export function buildProps(ctx: StepContext, baseUrl: string): VideoProps {
  const scenesFile = readJson<ScenesFile>(path.join(ctx.dir, "scenes.json"));
  const timeline = readJson<Timeline>(path.join(ctx.dir, "timeline.json"));
  const visuals = readJson<VisualsFile>(path.join(ctx.dir, "visuals.json"));
  const captions = readJson<Caption[]>(path.join(ctx.dir, "subtitles.json"));
  const cs = ctx.template.captionStyle;
  const styled = cs.preset !== "estilo" && (ctx.format === "short" || ctx.template.burnSubtitles);
  const byId = new Map(timeline.scenes.map((t) => [t.id, t]));
  // corte na batida: só a imagem se desloca; a cena vai até o começo (também deslocado) da próxima
  const shifts = cutsOf(ctx.dir);
  const shown = (i: number) => {
    const t = byId.get(scenesFile.scenes[i].id);
    return t ? t.startFrame + (i ? (shifts[t.id] ?? 0) : 0) : 0;
  };
  const revealed = new Set((timeline.reveals ?? []).filter((r) => (byId.get(r.scene)?.startFrame ?? 0) / timeline.fps >= r.end - 0.05).map((r) => r.scene));
  const jobPieces = readJobPieces(ctx.dir);
  const jobDrawings = readJobDrawings(ctx.dir);
  // palitinho: receitas das peças, desenhos prontos e a ação da cena anterior (mesmo cenário) para emendar o movimento
  // cenários variados (lib/backdrops.ts); vídeo antigo não tem o arquivo e continua com os cenários simples
  const backdrops = isStoryStyle(ctx.style) && ctx.style !== "mundo3d" ? backdropsForRender(ctx.dir, scenesFile.scenes, `job${ctx.job.id}`) : null;
  // direção de cinema (lib/cineLook.ts): só nos vídeos cujo roteiro já nasceu com ela
  const cine = ctx.style === "noir" || ctx.style === "palitinho" ? readCine(ctx.dir) : null;
  const cast = cine ? castOf(scenesFile.scenes) : null;
  const stickVisual = (i: number) => {
    const visual = scenesFile.scenes[i].visual;
    if (!visual.stick) {
      // cartela no meio da história: o lugar da cena anterior (ou da próxima) continua atrás
      const near = backdrops && (scenesFile.scenes.slice(0, i).reverse().find((s) => backdrops[s.id]) ?? scenesFile.scenes.slice(i).find((s) => backdrops[s.id]));
      const st = near ? near.visual.stick : undefined;
      return near && st ? { ...visual, behind: { setting: st.setting, time: st.time, backdrop: backdrops![near.id] } } : visual;
    }
    const backdrop = backdrops?.[scenesFile.scenes[i].id];
    const pieces = stickPiecesFor(visual.stick, jobPieces);
    // cada desenho entra na palavra marcada; o que já estava na cena anterior continua na tela
    const start = shown(i) / timeline.fps;
    const tl = byId.get(scenesFile.scenes[i].id);
    const spoken = tl ? wordsIn(captions, tl.startFrame / timeline.fps, tl.startFrame / timeline.fps + tl.audioSec) : [];
    const had = new Set(i > 0 ? (scenesFile.scenes[i - 1].visual.stick?.items ?? []).map((x) => `${x.name}|${x.place}`) : []);
    const drawings = drawingsFor(visual.stick.items, jobDrawings).map((d) => {
      if (had.has(`${d.name}|${d.place}`)) return { ...d, at: -9 };
      const w = d.word ? findWord(spoken, d.word) : null;
      return w ? { ...d, at: Math.max(0.05, Math.round((w.s - start - 0.08) * 1000) / 1000) } : d;
    });
    const before = i > 0 ? scenesFile.scenes[i - 1].visual.stick : undefined;
    const joins = before && !before.narrator && !before.extra?.action && before.setting === visual.stick.setting && samePlace(backdrops?.[scenesFile.scenes[i - 1].id], backdrop) && before.extra?.setting === visual.stick.extra?.setting && before.action !== visual.stick.action;
    const ins = cine ? visual.stick.insert : undefined;
    const said = ins?.word ? findWord(spoken, ins.word) : null;
    const base = cast ? { ...withCast(visual.stick, cast), ...(ins && said ? { insert: { ...ins, at: Math.max(0, Math.round((said.s - start) * 1000) / 1000) } } : {}) } : visual.stick;
    return { ...visual, stick: { ...base, ...(backdrop ? { backdrop } : {}), ...(pieces.length ? { pieces } : {}), ...(drawings.length ? { drawings } : {}), ...(joins ? { from: before.action } : {}) } };
  };
  // Fase 13: cartão animado da chamada do produto na cena da chamada (vídeos longos, se o molde pedir)
  const tp = ctx.template;
  const ctaId = ctx.format !== "short" && tp.productName && tp.productPromo.onScreen ? findProductScene(scenesFile.scenes, tp.productName) : null;
  const cta = ctaId ? { name: tp.productName, line: tp.productPromo.onScreenText || linkInDescription(tp.language) } : null;
  // identidade do canal de documentário (lib/docLook.ts): só nos vídeos cujo roteiro já nasceu com ela
  const doc = ctx.style === "documentario" ? readDocLook(ctx.dir) : null;
  const terrain = doc ? readTerrain(ctx.dir) : {};
  const terrainOf = (i: number) => ({ km: terrain[scenesFile.scenes[i].id].km, m: terrain[scenesFile.scenes[i].id].m });
  const visualOf = (i: number) => {
    const v = stickVisual(i);
    if (!doc) return plainVisual(v);
    if (v.type === "section" && v.route) return terrain[scenesFile.scenes[i].id] ? { ...v, terrain: terrainOf(i) } : v.layers?.length ? v : plainVisual(v);
    if (v.type !== "map" || typeof v.lat !== "number" || typeof v.lon !== "number") return v;
    // a câmera do globo parte do último lugar mostrado, se for outro
    const prev = scenesFile.scenes.slice(0, i).reverse().find((s) => s.visual.type === "map" && typeof s.visual.lat === "number" && typeof s.visual.lon === "number")?.visual;
    return prev && Math.hypot(prev.lat! - v.lat, prev.lon! - v.lon) > 1 ? { ...v, from: { lat: prev.lat!, lon: prev.lon! } } : v;
  };
  const url = (rel: string | undefined) => (rel ? `${baseUrl}/${rel.split(path.sep).join("/")}` : null);
  const scenes: RenderScene[] = scenesFile.scenes.map((s, i) => {
    const t = byId.get(s.id);
    if (!t) throw new Error(`Cena ${s.id} sem áudio (refaça a etapa Voz).`);
    const v = visuals[s.id];
    const from = shown(i);
    const until = i + 1 < scenesFile.scenes.length ? shown(i + 1) : t.startFrame + t.durationInFrames;
    const a0 = t.startFrame / timeline.fps;
    const on = sceneCues(s.visual, wordsIn(captions, a0, a0 + t.audioSec), from / timeline.fps, scenesFile.language);
    return {
      index: i,
      id: s.id,
      chapterIndex: s.chapterIndex,
      chapterTitle: s.chapterTitle,
      isChapterStart: i === 0 || scenesFile.scenes[i - 1].chapterIndex !== s.chapterIndex,
      startFrame: from,
      durationInFrames: until - from,
      speechFrames: Math.max(1, Math.min(until - from, Math.ceil(t.audioSec * timeline.fps) + t.startFrame - from)),
      ...(on ? { on } : {}),
      ...(revealed.has(s.id) ? { reveal: true } : {}),
      narration: s.narration,
      ...(s.pace ? { pace: s.pace } : {}),
      visual: visualOf(i),
      imageUrl: url(v?.image),
      blurUrl: url(v?.blur),
      ...(cta && s.id === ctaId ? { cta } : {}),
    };
  });
  return {
    style: ctx.style,
    format: ctx.format,
    edit: {
      transition: cine && ctx.template.editStyle.transition === "fade" ? "corte" : ctx.template.editStyle.transition,
      zoom: ctx.template.editStyle.zoom,
      ...(ctx.template.editStyle.pace !== 3 ? { pace: ctx.template.editStyle.pace } : {}),
      // movimento (Fase 24): só entra quando ligado (0 = props iguais às de antes)
      ...(ctx.template.editStyle.dynamics ? { dynamics: ctx.template.editStyle.dynamics } : {}),
      ...(ctx.template.editStyle.visualLink ? { link: true } : {}),
    },
    fps: timeline.fps,
    width: ctx.format === "short" ? 1080 : 1920,
    height: ctx.format === "short" ? 1920 : 1080,
    totalFrames: timeline.totalFrames,
    title: scenesFile.title,
    burnSubtitles: ctx.template.burnSubtitles,
    // estilo de legenda do molde (Fase 29): só entra nas props se não for o do estilo visual — assim jobs antigos
    // continuam com o mesmo hash dos pedaços e o mesmo visual
    ...(styled ? { captionStyle: cs } : {}),
    // estilo aprendido (Fase 12): a receita vai junto (cópia guardada no job na 1ª vez)
    ...(ctx.style === "aprendido" ? { custom: learnedSpecForJob(ctx.dir, ctx.template.learnedStyleId) } : {}),
    ...(doc ? { doc } : {}),
    ...(cine ? { cine } : {}),
    scenes,
    captions: styled ? regroupCaptions(captions, cs.wordsPerLine) : captions,
  };
}

// ───────────────────────── pedaços que mudaram ─────────────────────────

const HASH_MARGIN = 60; // frames antes/depois do pedaço (transições olham a cena vizinha)

/**
 * Impressão digital de um pedaço [a, b]: tudo que pode mudar os quadros dele (props globais, cenas e legendas que
 * encostam no trecho, data/tamanho das imagens e versão do bundle). Igual ao do render anterior = reaproveita.
 */
export function chunkHash(props: VideoProps, dir: string, serveUrl: string, a: number, b: number): string {
  const { scenes, captions, totalFrames: _total, ...global } = props;
  void _total; // a duração total só muda o tamanho da composição, não os quadros deste trecho
  const lo = a - HASH_MARGIN;
  const hi = b + HASH_MARGIN;
  const fileSig = (rel: string | null) => {
    if (!rel) return null;
    try {
      const st = fs.statSync(path.join(dir, ...rel.replace(/^\.\//, "").split("/")));
      return `${Math.round(st.mtimeMs)}:${st.size}`;
    } catch {
      return "missing";
    }
  };
  const near = scenes
    .filter((s) => s.startFrame <= hi && s.startFrame + s.durationInFrames - 1 >= lo)
    .map((s) => ({ ...s, imageSig: fileSig(s.imageUrl), blurSig: fileSig(s.blurUrl) }));
  const fps = props.fps;
  const caps = captions.filter((c) => c.end * fps >= lo && c.start * fps <= hi);
  return crypto
    .createHash("sha1")
    .update(JSON.stringify({ serveUrl, a, b, global, near, caps }))
    .digest("hex");
}

// ───────────────────────── música ─────────────────────────

/** Transição entre duas faixas do mesmo clima e entre climas (Fase 21), em segundos. */
export const TRACK_XFADE_SEC = 3;
export const MOOD_XFADE_SEC = 4;
/** Trecho de clima mais curto que isso é juntado ao vizinho (troca de música a cada 20 s cansa). */
export const MIN_MOOD_SEGMENT_SEC = 25;
const MIN_TRACK_SEC = 2 * TRACK_XFADE_SEC + 1;

/** Escolhe faixas da pasta (ordem embaralhada pelo id do job) até cobrir a duração, contando a transição entre elas. */
async function pickMusic(seed: number, durationSec: number, mood?: string): Promise<string[]> {
  const all = listMusic(mood);
  if (!all.length) return [];
  const start = seed % all.length;
  const ordered = [...all.slice(start), ...all.slice(0, start)];
  const picked: string[] = [];
  let total = 0;
  for (let i = 0; total < durationSec + 5 && i < 200; i++) {
    const f = ordered[i % ordered.length];
    let d = 0;
    try {
      d = await mediaDuration(f);
    } catch {
      continue;
    }
    if (d < MIN_TRACK_SEC) continue;
    total += picked.length ? d - TRACK_XFADE_SEC : d;
    picked.push(f);
  }
  return picked;
}

/** Clima da trilha (Fase 25): o do molde; "auto" = o que o roteiro escolheu; senão, adivinhado pelo nicho/título. */
export function musicMoodFor(ctx: StepContext): SoundMood {
  const fixed = ctx.template.editStyle.musicMood;
  if (isMusicMood(fixed)) return fixed;
  let scenesMood: string | undefined;
  let text = `${ctx.template.niche} ${ctx.template.goal}`;
  try {
    const sf = readJson<ScenesFile>(path.join(ctx.dir, "scenes.json"));
    scenesMood = sf.musicMood ?? sf.chapters.find((c) => isMusicMood(c.musicMood))?.musicMood;
    text += ` ${sf.title}`;
  } catch {
    /* sem roteiro */
  }
  if (isMusicMood(scenesMood)) return scenesMood;
  try {
    const r = readJson<Research>(path.join(ctx.dir, "research.json"));
    text += ` ${r.workingTitle} ${r.summary}`;
  } catch {
    /* sem pesquisa */
  }
  return guessMood(text, isStoryStyle(ctx.style));
}

export type MoodSegment = { mood: SoundMood; startSec: number; endSec: number };

/**
 * Trechos de clima (Fase 21) a partir do clima de cada capítulo e do início de cada capítulo (s). Capítulo sem clima
 * herda o anterior (o 1º, o do vídeo); climas iguais em sequência viram um trecho; trechos curtos juntam ao vizinho.
 */
export function moodSegments(chapterMoods: (string | undefined)[], chapterStarts: (number | undefined)[], durationSec: number, fallback: SoundMood): MoodSegment[] {
  const raw: MoodSegment[] = [];
  let prev: SoundMood = fallback;
  for (let i = 0; i < chapterMoods.length; i++) {
    const m = chapterMoods[i];
    const mood = isMusicMood(m) ? m : prev;
    prev = mood;
    const start = raw.length === 0 ? 0 : chapterStarts[i];
    if (start === undefined || start >= durationSec) continue;
    if (raw.length) raw[raw.length - 1].endSec = start;
    raw.push({ mood, startSec: start, endSec: durationSec });
  }
  if (!raw.length) return [{ mood: fallback, startSec: 0, endSec: durationSec }];
  const merge = (list: MoodSegment[]) =>
    list.reduce<MoodSegment[]>((acc, s) => {
      const last = acc[acc.length - 1];
      if (last && last.mood === s.mood) last.endSec = s.endSec;
      else if (s.endSec > s.startSec) acc.push({ ...s });
      return acc;
    }, []);
  let segs = merge(raw);
  // trecho curto: entra no anterior (o primeiro, no seguinte)
  for (let guard = 0; segs.length > 1 && guard < 100; guard++) {
    const i = segs.findIndex((s) => s.endSec - s.startSec < MIN_MOOD_SEGMENT_SEC);
    if (i < 0) break;
    if (i === 0) segs[1].startSec = 0;
    else segs[i - 1].endSec = segs[i].endSec;
    segs.splice(i, 1);
    segs = merge(segs);
  }
  return segs;
}

/** Trechos de clima deste vídeo: um só quando o molde fixa o clima, nos Shorts ou se o roteiro não marcou capítulos. */
export function musicMoodSegments(ctx: StepContext, durationSec: number): MoodSegment[] {
  const main = musicMoodFor(ctx);
  const single = [{ mood: main, startSec: 0, endSec: durationSec }];
  if (isMusicMood(ctx.template.editStyle.musicMood) || ctx.format === "short") return single;
  try {
    const sf = readJson<ScenesFile>(path.join(ctx.dir, "scenes.json"));
    if (!sf.chapters.some((c) => isMusicMood(c.musicMood))) return single;
    const timeline = readJson<Timeline>(path.join(ctx.dir, "timeline.json"));
    const startOf = new Map(timeline.scenes.map((t) => [t.id, t.startFrame / timeline.fps]));
    const starts: (number | undefined)[] = sf.chapters.map((_, ci) => {
      const first = sf.scenes.find((s) => s.chapterIndex === ci && startOf.has(s.id));
      return first ? startOf.get(first.id) : undefined;
    });
    const firstMood = sf.chapters.find((c) => isMusicMood(c.musicMood))?.musicMood as SoundMood;
    return moodSegments(
      sf.chapters.map((c) => c.musicMood),
      starts,
      durationSec,
      isMusicMood(sf.musicMood) ? sf.musicMood : firstMood,
    );
  } catch {
    return single;
  }
}

/** Um trecho da trilha: faixas da pasta (com transição entre elas) ou o loop gerado no clima. */
export type MusicSegment = MoodSegment & { tracks: string[]; loop: boolean; fromMoodFolder: boolean };

/**
 * Música de fundo (Fases 21/25): para cada trecho de clima, a subpasta do clima na pasta do dono (senão as faixas
 * soltas) e/ou a trilha gerada em código no clima. Trechos vizinhos que cairiam na mesma fonte (ex.: só há faixas
 * soltas) viram um só. tracks/loop/mood = os do 1º trecho (compatível com a Fase 25).
 */
export async function chooseMusic(
  ctx: StepContext,
  durationSec: number,
): Promise<{ tracks: string[]; loop: boolean; mood: SoundMood | null; segments: MusicSegment[] }> {
  const source = ctx.template.editStyle.musicSource ?? "auto";
  const none = (mood: SoundMood | null) => ({ tracks: [], loop: false, mood, segments: [] });
  if (source === "nenhuma") return none(null);
  const moods = musicMoodSegments(ctx, durationSec);
  // fonte de cada trecho: pasta do clima, faixas soltas ou gerada
  const keyed = moods.map((m) => {
    if (source !== "gerada") {
      const own = moodFolderTracks(m.mood).length > 0;
      if (own) return { ...m, key: `pasta:${m.mood}` };
      if (listMusic().length) return { ...m, key: "pasta:" };
      if (source === "pasta") return { ...m, key: "nada" };
    }
    return { ...m, key: `gerada:${m.mood}` };
  });
  const merged = keyed.reduce<typeof keyed>((acc, s) => {
    const last = acc[acc.length - 1];
    if (last && last.key === s.key) last.endSec = s.endSec;
    else acc.push({ ...s });
    return acc;
  }, []);
  if (merged.every((s) => s.key === "nada")) return none(moods[0].mood);
  const segments: MusicSegment[] = [];
  for (let i = 0; i < merged.length; i++) {
    const s = merged[i];
    const base = { mood: s.mood, startSec: s.startSec, endSec: s.endSec };
    const need = s.endSec - s.startSec + (merged.length > 1 ? MOOD_XFADE_SEC : 0);
    if (s.key.startsWith("pasta:")) {
      const tracks = await pickMusic(ctx.job.id + i * 7, need, s.mood);
      if (tracks.length) {
        segments.push({ ...base, tracks, loop: false, fromMoodFolder: s.key !== "pasta:" });
        continue;
      }
      if (source === "pasta") continue;
    }
    if (s.key === "nada") continue;
    try {
      segments.push({ ...base, tracks: [await ensureMusic(s.mood, ctx.job.id + i)], loop: true, fromMoodFolder: false });
    } catch (e) {
      ctx.log(`Não consegui gerar a trilha (${e instanceof Error ? e.message.slice(0, 200) : String(e)}); seguindo sem música.`, "warn");
      return none(s.mood);
    }
  }
  if (!segments.length) return none(moods[0].mood);
  // trecho que ficou sem fonte (só no modo "pasta"): o vizinho cobre
  for (let i = 1; i < segments.length; i++) segments[i].startSec = segments[i - 1].endSec;
  segments[0].startSec = 0;
  segments[segments.length - 1].endSec = durationSec;
  return { tracks: segments[0].tracks, loop: segments[0].loop, mood: segments[0].mood, segments };
}

/**
 * Filtro do FFmpeg que monta a trilha de fundo [bed] com os trechos: dentro do trecho, faixas emendadas com transição
 * (acrossfade); entre trechos, transição de MOOD_XFADE_SEC centrada no início do capítulo. firstInput = índice da 1ª
 * entrada de música no comando. Devolve as entradas (-i) e o filtro.
 */
export function musicBedFilter(segments: MusicSegment[], firstInput: number, fmt: string): { inputs: string[]; filter: string[] } {
  const inputs: string[] = [];
  const filter: string[] = [];
  let idx = firstInput;
  const n = segments.length;
  const half = MOOD_XFADE_SEC / 2;
  segments.forEach((seg, si) => {
    const need = seg.endSec - seg.startSec + (si > 0 ? half : 0) + (si < n - 1 ? half : 0);
    const labels = seg.tracks.map((t, ti) => {
      inputs.push(...(seg.loop ? ["-stream_loop", "-1"] : []), "-i", t);
      filter.push(`[${idx++}:a]${fmt}[t${si}_${ti}]`);
      return `[t${si}_${ti}]`;
    });
    let cur = labels[0];
    for (let ti = 1; ti < labels.length; ti++) {
      filter.push(`${cur}${labels[ti]}acrossfade=d=${TRACK_XFADE_SEC}:c1=qsin:c2=qsin[x${si}_${ti}]`);
      cur = `[x${si}_${ti}]`;
    }
    filter.push(`${cur}apad,atrim=0:${need.toFixed(3)},asetpts=PTS-STARTPTS[seg${si}]`);
  });
  let cur = "[seg0]";
  for (let si = 1; si < n; si++) {
    filter.push(`${cur}[seg${si}]acrossfade=d=${MOOD_XFADE_SEC}:c1=qsin:c2=qsin[mx${si}]`);
    cur = `[mx${si}]`;
  }
  filter.push(`${cur}anull[bed]`);
  return { inputs, filter };
}

/** Onde cada faixa toca na linha do tempo do vídeo (espelho do musicBedFilter), para achar as batidas. */
export async function musicSpans(segments: MusicSegment[]): Promise<MusicSpan[]> {
  const out: MusicSpan[] = [];
  const half = MOOD_XFADE_SEC / 2;
  for (const [si, seg] of segments.entries()) {
    const to = seg.endSec + (si < segments.length - 1 ? half : 0);
    let from = seg.startSec - (si > 0 ? half : 0);
    for (const file of seg.tracks) {
      if (from >= to) break;
      if (seg.loop) {
        out.push({ file, from, to, bpm: MUSIC_STYLES[seg.mood].bpm });
        break;
      }
      const d = await mediaDuration(file);
      out.push({ file, from, to: Math.min(to, from + d) });
      from += d - TRACK_XFADE_SEC;
    }
  }
  return out;
}

/** Calcula e grava os cortes na batida (cuts.json). Sem música ou desligado no molde = cortes no lugar de sempre. */
async function planCuts(ctx: StepContext, timeline: Timeline) {
  const file = path.join(ctx.dir, "cuts.json");
  const shifts: Record<string, number> = {};
  try {
    if (ctx.template.editStyle.beatCuts) {
      const music = await chooseMusic(ctx, timeline.durationSec);
      if (music.segments.length) {
        const spans = await musicSpans(music.segments);
        const cuts = timeline.scenes.map((s) => s.startFrame / timeline.fps);
        const moved = await beatShifts(cuts, spans);
        const silent = new Set((timeline.reveals ?? []).map((r) => r.scene));
        let on = 0;
        timeline.scenes.forEach((s, i) => {
          // a revelação corta na volta do som, não na batida
          if (!i || !moved[i] || silent.has(s.id)) return;
          const f = Math.round(moved[i] * timeline.fps);
          // cena curtinha não pode encolher demais
          if (f < 0 && timeline.scenes[i - 1].durationInFrames + f < timeline.fps * 0.8) return;
          if (f > 0 && s.durationInFrames - f < timeline.fps * 0.8) return;
          if (f) shifts[s.id] = f;
          on++;
        });
        ctx.log(on ? `Cortes no ritmo da música: ${on} de ${timeline.scenes.length - 1} trocas de cena caem na batida.` : "A música não tem batida marcada: os cortes seguem a fala.");
      }
    }
  } catch (e) {
    if (ctx.signal.aborted) throw e;
    ctx.log(`Não deu para achar a batida da música (${e instanceof Error ? e.message.slice(0, 160) : String(e)}); os cortes seguem a fala.`, "warn");
  }
  writeJson(file, { shifts } satisfies CutsFile);
}

const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, "0")}`;

/**
 * Trilha de efeitos sonoros: os marcados pelo roteiro (Fase 25, na palavra certa) + os do ritmo (Fase 23: whoosh
 * nas trocas e impacto no clímax). Falhar aqui não para o vídeo.
 */
async function sfxTrack(ctx: StepContext, durationSec: number): Promise<string | null> {
  if (ctx.template.editStyle.soundEffects === false) return null;
  try {
    const scenesFile = readJson<ScenesFile>(path.join(ctx.dir, "scenes.json"));
    const timeline = readJson<Timeline>(path.join(ctx.dir, "timeline.json"));
    // sons novos que ficaram pendentes (limite do Pro na etapa Imagens): tenta de novo agora
    const needsCustom = scenesFile.scenes.some((s) => s.sfx?.some((x) => !CATALOG_IDS.has(x.id)));
    if (needsCustom && readJobSounds(ctx.dir)?.status !== "done") await runJobSounds(ctx);
    const jobSounds = readJobSounds(ctx.dir);
    const captions = exists(path.join(ctx.dir, "subtitles.json")) ? readJson<Caption[]>(path.join(ctx.dir, "subtitles.json")) : [];
    const byId = new Map(timeline.scenes.map((t) => [t.id, t]));
    const shifts = cutsOf(ctx.dir);
    const scenes = scenesFile.scenes
      .filter((s) => byId.has(s.id))
      .map((s) => ({
        startSec: byId.get(s.id)!.startFrame / timeline.fps,
        cutSec: (byId.get(s.id)!.startFrame + (shifts[s.id] ?? 0)) / timeline.fps,
        audioSec: byId.get(s.id)!.audioSec,
        pace: s.pace,
        chapterIndex: s.chapterIndex,
        sfx: s.sfx,
        narration: s.narration,
      }));
    const cues = allCues(scenes, captions, ctx.template.editStyle.pace, jobSounds, timeline.reveals);
    const out = await buildSfxTrack(cues, durationSec, path.join(ctx.dir, "sfx.wav"), ctx.signal, jobSounds);
    if (out) {
      const auto = cues.filter((c) => c.auto);
      const marked = cues.filter((c) => !c.auto);
      ctx.log(
        `Efeitos sonoros do ritmo: ${auto.filter((c) => c.kind === "whoosh").length} whoosh, ${auto.filter((c) => c.kind === "impact").length} impacto(s)` +
          (marked.length ? `; marcados pelo roteiro: ${marked.length} (${[...new Set(marked.map((c) => c.kind))].join(", ")}).` : "."),
      );
    }
    return out;
  } catch (e) {
    if (ctx.signal.aborted) throw e;
    ctx.log(`Efeitos sonoros não entraram (${e instanceof Error ? e.message.slice(0, 200) : String(e)}); seguindo sem eles.`, "warn");
    return null;
  }
}

const SFX_VOLUME = 0.35;

export async function mixAudio(ctx: StepContext, silent: string, out: string, durationSec: number) {
  const narration = path.join(ctx.dir, "narration.wav");
  const music = await chooseMusic(ctx, durationSec);
  const segments = music.segments;
  const sfx = await sfxTrack(ctx, durationSec);
  const vol = ctx.template.editStyle.musicVolume ?? (Number(getSetting(SETTING_KEYS.musicVolume) ?? "0.18") || 0.18);
  const fmt = "aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo";
  const D = durationSec.toFixed(3);
  // silêncio de verdade antes da revelação: música e efeitos somem e voltam de uma vez
  const reveals = readJson<Timeline>(path.join(ctx.dir, "timeline.json")).reveals ?? [];
  const hush = reveals.length ? `volume='${duckExpression(reveals)}':eval=frame` : "anull";
  if (reveals.length) ctx.log(`Silêncio antes da revelação em ${reveals.map((r) => clock(r.start)).join(", ")}.`);
  const args = ["-i", silent, "-i", narration];
  const bed = segments.length ? musicBedFilter(segments, 2, fmt) : null;
  if (bed) args.push(...bed.inputs);
  const sfxIn = sfx ? args.filter((a) => a === "-i").length : -1;
  if (sfx) args.push("-i", sfx);
  const sfxChain = sfx ? `[${sfxIn}:a]${fmt},volume=${SFX_VOLUME},${hush}[fx]` : "";
  let filter: string;
  if (bed) {
    filter = [
      `[1:a]${fmt},asplit=2[voice][sc]`,
      ...bed.filter,
      `[bed]volume=${vol},atrim=0:${D},afade=t=in:d=2,afade=t=out:st=${Math.max(0, durationSec - 4).toFixed(3)}:d=4[mus]`,
      `[mus][sc]sidechaincompress=threshold=0.02:ratio=8:attack=20:release=450,${hush}[ducked]`,
      ...(sfx ? [sfxChain] : []),
      `[voice][ducked]${sfx ? "[fx]" : ""}amix=inputs=${sfx ? 3 : 2}:duration=first:normalize=0,alimiter=limit=0.95[aout]`,
    ].join(";");
    const describe = (s: MusicSegment) =>
      s.loop ? `gerada, clima ${moodLabel(s.mood)}` : `${s.tracks.map((t) => path.basename(t)).join(", ")}${s.fromMoodFolder ? `, pasta ${s.mood}` : ""}`;
    if (segments.length > 1)
      ctx.log(
        `Música por clima (${segments.length} trechos, transição de ${MOOD_XFADE_SEC} s, volume ${vol}, com ducking): ` +
          segments.map((s) => `${clock(s.startSec)}–${clock(s.endSec)} ${moodLabel(s.mood)} (${describe(s)})`).join(" → ") +
          ".",
      );
    else
      ctx.log(
        music.loop
          ? `Música gerada em código: clima ${moodLabel(music.mood ?? "")} (volume ${vol}, com ducking).`
          : `Música: ${music.tracks.map((t) => path.basename(t)).join(", ")} (volume ${vol}, com ducking${music.mood ? `, clima ${moodLabel(music.mood)}` : ""}${music.tracks.length > 1 ? `, transição de ${TRACK_XFADE_SEC} s entre faixas` : ""}).`,
      );
  } else {
    filter = sfx
      ? [`[1:a]${fmt}[voice]`, sfxChain, `[voice][fx]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.95[aout]`].join(";")
      : `[1:a]${fmt},alimiter=limit=0.95[aout]`;
    if (ctx.template.editStyle.musicSource === "nenhuma") ctx.log("Sem música de fundo (escolha do molde).");
    else ctx.log("Sem música de fundo: a pasta de músicas está vazia (veja docs/PENDENTE.md).", "warn");
  }
  await ffmpeg(
    [...args, "-filter_complex", filter, "-map", "0:v", "-map", "[aout]", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-t", D, "-movflags", "+faststart", out],
    { signal: ctx.signal, timeoutMs: 60 * 60_000 },
  );
}

// ───────────────────────── etapa ─────────────────────────

export async function render(ctx: StepContext) {
  const final = path.join(ctx.dir, "video.mp4");
  const timeline = readJson<Timeline>(path.join(ctx.dir, "timeline.json"));
  if (exists(final)) {
    ctx.log("Vídeo já renderizado (retomando).");
    await finishVideo(ctx, final, timeline.durationSec);
    return;
  }
  const { renderMedia, selectComposition, makeCancelSignal } = await import("@remotion/renderer");
  const server = await serveDir(ctx.dir);
  const { cancel, cancelSignal } = makeCancelSignal();
  const onAbort = () => cancel();
  ctx.signal.addEventListener("abort", onAbort);
  try {
    const serveUrl = await getBundle((m) => ctx.log(m));
    await planCuts(ctx, timeline);
    if (ctx.style === "documentario") await saveTerrain(ctx.dir, readJson<ScenesFile>(path.join(ctx.dir, "scenes.json")).scenes);
    const inputProps = buildProps(ctx, server.url);
    writeJson(path.join(ctx.dir, "props.json"), buildProps(ctx, "."));
    const composition = await selectComposition({ serveUrl, id: "Main", inputProps, logLevel: "error" });
    const total = composition.durationInFrames;
    const partsDir = path.join(ctx.dir, "render");
    fs.mkdirSync(partsDir, { recursive: true });
    const chunks: [number, number][] = [];
    const chunkFrames = Math.round(CHUNK_SECONDS * inputProps.fps);
    for (let a = 0; a < total; a += chunkFrames) chunks.push([a, Math.min(total, a + chunkFrames) - 1]);
    const concurrency = Math.max(1, Math.min(6, Math.floor(os.cpus().length / 2)));
    ctx.log(`Renderizando ${total} frames (${(total / inputProps.fps / 60).toFixed(1)} min a ${inputProps.fps} qps, estilo ${ctx.style}) em ${chunks.length} pedaço(s), ${concurrency} abas em paralelo…`);

    const files: string[] = [];
    const t0 = Date.now();
    // render/parts.json: hash de cada pedaço já feito. Depois de editar cenas, só os pedaços com hash diferente são refeitos.
    const partsFile = path.join(partsDir, "parts.json");
    const hadHashes = exists(partsFile);
    const hashes: Record<string, string> = hadHashes ? readJson<Record<string, string>>(partsFile) : {};
    const hashProps = buildProps(ctx, ".");
    let reused = 0;
    for (let c = 0; c < chunks.length; c++) {
      ctx.checkCancelled();
      const [a, b] = chunks[c];
      const name = `part-${String(c + 1).padStart(3, "0")}.mp4`;
      const file = path.join(partsDir, name);
      files.push(file);
      const hash = chunkHash(hashProps, ctx.dir, serveUrl, a, b);
      if (exists(file) && (hashes[name] === hash || (!hadHashes && !(name in hashes)))) {
        // mesmo hash = nada mudou; sem parts.json = retomada de um render antigo (de antes do editor de cenas)
        hashes[name] = hash;
        reused++;
        continue;
      }
      fs.rmSync(file, { force: true });
      const tmp = file.replace(/\.mp4$/, ".tmp.mp4");
      const c0 = Date.now();
      await renderMedia({
        composition,
        serveUrl,
        codec: "h264",
        inputProps,
        frameRange: [a, b],
        outputLocation: tmp,
        muted: true,
        crf: 20,
        x264Preset: "fast",
        pixelFormat: "yuv420p",
        concurrency,
        timeoutInMilliseconds: 180_000,
        cancelSignal,
        logLevel: "error",
        chromiumOptions: { gl: "angle" },
        onProgress: ({ progress }) => ctx.progress(((a + progress * (b - a + 1)) / total) * 0.95),
      });
      fs.renameSync(tmp, file);
      hashes[name] = hash;
      writeJson(partsFile, hashes);
      const secs = (Date.now() - c0) / 1000;
      ctx.log(`Pedaço ${c + 1}/${chunks.length} pronto em ${Math.round(secs)} s (${((b - a + 1) / secs).toFixed(1)} frames/s).`);
    }

    writeJson(partsFile, hashes);
    if (reused) ctx.log(`${reused} de ${chunks.length} pedaço(s) não mudaram e foram reaproveitados.`);
    // junta os pedaços (sem recodificar) e mistura o áudio
    ctx.checkCancelled();
    const silent = path.join(ctx.dir, "video_silent.mp4");
    const list = path.join(partsDir, "list.txt");
    fs.writeFileSync(list, files.map((f) => `file '${f.replace(/\\/g, "/").replace(/'/g, "'\\''")}'`).join("\n"), "utf8");
    await ffmpeg(["-f", "concat", "-safe", "0", "-i", list, "-c", "copy", silent], { signal: ctx.signal });
    ctx.progress(0.96);
    ctx.log("Mixando narração e música…");
    const tmpFinal = final.replace(/\.mp4$/, ".tmp.mp4");
    await mixAudio(ctx, silent, tmpFinal, timeline.durationSec);
    fs.renameSync(tmpFinal, final);
    fs.rmSync(silent, { force: true });
    ctx.log(`Render total: ${Math.round((Date.now() - t0) / 1000)} s.`);
  } finally {
    ctx.signal.removeEventListener("abort", onAbort);
    server.close();
  }
  await finishVideo(ctx, final, timeline.durationSec);
}

async function finishVideo(ctx: StepContext, file: string, expectedSec: number) {
  const dur = await mediaDuration(file);
  if (Math.abs(dur - expectedSec) > 2) ctx.log(`Duração final ${dur.toFixed(1)} s difere do esperado (${expectedSec.toFixed(1)} s).`, "warn");
  const sizeMb = fs.statSync(file).size / 1024 / 1024;
  const title = readJson<ScenesFile>(path.join(ctx.dir, "scenes.json")).title;
  updateJob(ctx.job.id, { video_path: file, duration_sec: dur, title });
  getDb()
    .prepare(
      `INSERT INTO videos (job_id, channel_id, title, video_path, duration_sec, status)
       VALUES (?, ?, ?, ?, ?, 'ready')
       ON CONFLICT(job_id) DO UPDATE SET title = COALESCE(videos.title, excluded.title), video_path = excluded.video_path,
         duration_sec = excluded.duration_sec, updated_at = datetime('now')`,
    )
    .run(ctx.job.id, ctx.template.channelId, title, file, dur);
  ctx.log(`Vídeo pronto: ${Math.floor(dur / 60)} min ${Math.round(dur % 60)} s, ${sizeMb.toFixed(0)} MB.`);
  // render de novo depois de editar cenas (os metadados já existem): remonta a descrição sem Claude,
  // com os capítulos nos tempos novos e os créditos das imagens trocadas. Título e tags ficam como estão.
  const metaFile = path.join(ctx.dir, "metadata.json");
  if (exists(metaFile)) {
    try {
      const meta = readJson<{ intro: string; hashtags: string[] }>(metaFile);
      const { description, chapters } = composeDescription(ctx.dir, ctx.template, meta.intro, meta.hashtags);
      writeJson(metaFile, { ...meta, description, chapters });
      const row = getDb().prepare("SELECT id FROM videos WHERE job_id = ?").get(ctx.job.id) as { id: number } | undefined;
      if (row) updateVideo(row.id, { description });
      ctx.log("Descrição remontada com os capítulos e créditos novos (título e tags mantidos).");
    } catch (e) {
      ctx.log(`Não consegui remontar a descrição: ${e instanceof Error ? e.message : String(e)}`, "warn");
    }
  }
}
