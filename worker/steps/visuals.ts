// Etapa 4 — visuals: baixa uma imagem livre para cada cena (autor e licença em credits.json),
// normaliza com o FFmpeg (JPG até 2400 px) e cria uma versão desfocada para fundos de texto.
import { isStoryStyle } from "../../lib/craft";
import { chooseBackdrops } from "../../lib/backdrops";
import fs from "node:fs";
import path from "node:path";
import { download, isGoodShape, normalizeImage, relevance, searchImages, type ImageCandidate } from "../../lib/images";
import { ClaudeLimitError, getClaudePause } from "../../lib/claude";
import { markReviewPending, reviewImages, reviewNeeded } from "../../lib/imageReview";
import { resolveJobPieces } from "../../lib/stickLibrary";
import { GAME_ICONS_CREDIT, resolveJobDrawings } from "../../lib/stickIcons";
import { resolveJobSounds } from "../../lib/soundLibrary";
import { mediaSize } from "../../lib/proc";
import type { ScenesFile } from "../../remotion/types";
import { CancelledError, exists, readJson, writeJson, type StepContext } from "../context";
import type { Research } from "./research";

export type Credit = {
  scenes: string[];
  file: string;
  title: string;
  author: string;
  license: string;
  licenseUrl: string;
  sourceUrl: string;
  provider: string;
};
export type VisualsFile = Record<string, { image: string; blur: string } | null>;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function visuals(ctx: StepContext) {
  const outFile = path.join(ctx.dir, "visuals.json");
  if (exists(outFile)) {
    ctx.log("Imagens já prontas (retomando).");
    findStickDrawings(ctx);
    pickBackdrops(ctx);
    await runStickPieces(ctx, "visuals");
    await runJobSounds(ctx);
    await runImageReview(ctx, "visuals");
    return;
  }
  const { scenes } = readJson<ScenesFile>(path.join(ctx.dir, "scenes.json"));
  let themes: string[] = [];
  try {
    themes = readJson<Research>(path.join(ctx.dir, "research.json")).visualThemes;
  } catch {
    /* sem pesquisa */
  }
  const imgDir = path.join(ctx.dir, "images");
  const tmpDir = path.join(imgDir, "tmp");
  fs.mkdirSync(tmpDir, { recursive: true });

  // retomada: créditos e imagens já baixadas numa execução anterior
  const creditsFile = path.join(ctx.dir, "credits.json");
  const partialFile = path.join(imgDir, "partial.json");
  const credits: Credit[] = exists(creditsFile) ? readJson<Credit[]>(creditsFile) : [];
  const result: VisualsFile = exists(partialFile) ? readJson<VisualsFile>(partialFile) : {};
  const used = new Set(credits.map((c) => c.sourceUrl));

  ctx.log(`Buscando imagens para ${scenes.length} cenas (Pexels/Pixabay se houver chave, Wikimedia Commons, Openverse)…`);
  let found = 0;
  let missing = 0;
  for (let i = 0; i < scenes.length; i++) {
    ctx.checkCancelled();
    const s = scenes[i];
    if (s.visual.type === "stick" || isStoryStyle(ctx.style)) {
      result[s.id] = null; // animação desenhada em código: sem foto
      continue;
    }
    if (s.id in result) {
      if (result[s.id]) found++;
      continue;
    }
    const jpg = path.join(imgDir, `${s.id}.jpg`);
    const blur = path.join(imgDir, `${s.id}-blur.jpg`);
    const queries = [...s.visual.searchTerms, ...(s.visual.place ? [s.visual.place] : []), ...themes.slice(0, 2)];
    let got: ImageCandidate | null = null;

    outer: for (const q of queries) {
      const cands = await searchImages(q, (m) => ctx.log(m, "warn"));
      // só imagens novas e com alguma relação com a busca; as mais relevantes e deitadas primeiro
      const fresh = cands
        .filter((c) => !used.has(c.sourceUrl))
        .map((c) => ({ c, rel: relevance(c, q), score: relevance(c, q) + (isGoodShape(c) ? 0.5 : 0) }))
        .filter((x) => x.rel >= 0.5)
        .sort((a, b) => b.score - a.score);
      const ordered = fresh.map((x) => x.c).slice(0, 4);
      for (const c of ordered) {
        const tmp = path.join(tmpDir, `${s.id}.bin`);
        try {
          await download(c.url, tmp);
          const size = await mediaSize(tmp);
          if (!size || size.width < 800) throw new Error("imagem pequena");
          await normalizeImage(tmp, jpg, blur, ctx.signal);
          got = c;
          break outer;
        } catch (e) {
          ctx.checkCancelled();
          if (/pequena|grande|HTTP 4/.test(String(e))) used.add(c.sourceUrl); // não tenta essa de novo
        } finally {
          fs.rmSync(tmp, { force: true });
        }
      }
      await sleep(250);
    }

    if (got) {
      used.add(got.sourceUrl);
      credits.push({
        scenes: [s.id],
        file: path.relative(ctx.dir, jpg).replace(/\\/g, "/"),
        title: got.title,
        author: got.author,
        license: got.license,
        licenseUrl: got.licenseUrl,
        sourceUrl: got.sourceUrl,
        provider: got.provider,
      });
      result[s.id] = { image: `images/${s.id}.jpg`, blur: `images/${s.id}-blur.jpg` };
      found++;
    } else {
      // reaproveita a imagem da cena anterior (ou fica sem imagem: o estilo desenha um fundo)
      const prev = [...scenes.slice(0, i)].reverse().find((p) => result[p.id]);
      result[s.id] = prev ? result[prev.id] : null;
      if (prev) credits.find((c) => c.scenes.includes(prev.id))?.scenes.push(s.id);
      missing++;
      ctx.log(`Cena ${s.id}: nenhuma imagem nova para “${s.visual.searchTerms.join(" / ")}”${prev ? " (repete a anterior)" : ""}.`, "warn");
    }
    writeJson(partialFile, result);
    writeJson(creditsFile, credits);
    ctx.progress((i + 1) / scenes.length);
  }

  fs.rmSync(tmpDir, { recursive: true, force: true });
  writeJson(creditsFile, credits);
  writeJson(outFile, result);
  fs.rmSync(partialFile, { force: true });
  ctx.log(`Imagens: ${found} cenas com imagem própria, ${missing} sem (créditos de ${credits.length} imagens em credits.json).`);
  findStickDrawings(ctx);
  pickBackdrops(ctx);
  await runStickPieces(ctx, "visuals");
  await runJobSounds(ctx);
  await runImageReview(ctx, "visuals");
}

/** Cenários das animações 2D: entende o lugar de cada cena e sorteia uma variação que não saiu nos últimos vídeos (sem Claude). */
export function pickBackdrops(ctx: StepContext): void {
  if (!isStoryStyle(ctx.style) || ctx.style === "mundo3d") return;
  const { scenes } = readJson<ScenesFile>(path.join(ctx.dir, "scenes.json"));
  const r = chooseBackdrops(ctx.dir, scenes, `job${ctx.job.id}`);
  if (r.places) ctx.log(`Cenários: ${r.places} — ${r.summary}.`);
}

/** Desenhos prontos que o roteiro pediu por nome (palitinho): acha nos pacotes, sem Claude, e registra o crédito. */
export function findStickDrawings(ctx: StepContext): void {
  const { scenes } = readJson<ScenesFile>(path.join(ctx.dir, "scenes.json"));
  if (!scenes.some((s) => s.visual.stick?.items?.length)) return;
  const r = resolveJobDrawings(ctx.dir, scenes);
  const creditsFile = path.join(ctx.dir, "credits.json");
  const credits = (exists(creditsFile) ? readJson<Credit[]>(creditsFile) : []).filter((c) => c.provider !== GAME_ICONS_CREDIT.provider);
  if (r.gameIcons.ids.length) credits.push({ ...GAME_ICONS_CREDIT, scenes: r.gameIcons.scenes });
  writeJson(creditsFile, credits);
  ctx.log(`Desenhos do palitinho: ${r.found.length} achados${r.missing.length ? `; sem desenho: ${r.missing.join(", ")}` : ""}.`);
}

/**
 * Fase 24: peças da biblioteca do palitinho que o roteiro pediu (cenário/objeto/personagem/ação que não existiam).
 * Igual à revisão das imagens: na etapa Imagens nunca derruba o job; no limite do Pro fica pendente e a etapa
 * Thumbnail tenta de novo (o render refaz só os pedaços que mudaram). Devolve true se alguma peça entrou agora.
 */
export async function runStickPieces(ctx: StepContext, where: "visuals" | "thumbnail"): Promise<boolean> {
  let context = "";
  try {
    const r = readJson<Research>(path.join(ctx.dir, "research.json"));
    context = `${r.workingTitle} — ${r.summary}`.slice(0, 600);
  } catch {
    /* sem pesquisa */
  }
  try {
    const r = await resolveJobPieces(ctx.dir, {
      jobId: ctx.job.id,
      context,
      log: ctx.log,
      paused: where === "visuals" && !!getClaudePause(),
      checkCancelled: ctx.checkCancelled,
    });
    return where === "thumbnail" && r.changed;
  } catch (e) {
    ctx.checkCancelled();
    if (e instanceof CancelledError) throw e;
    if (where === "thumbnail" && e instanceof ClaudeLimitError) throw e;
    ctx.log(`Biblioteca do palitinho: ${e instanceof Error ? e.message.slice(0, 200) : String(e)} (as cenas usam as peças prontas).`, "warn");
    return false;
  }
}

/**
 * Fase 25: sons que o roteiro marcou e que não estão no catálogo (biblioteca ou novos, criados pelo Claude numa
 * chamada só). Nunca derruba o job: no limite do Pro fica pendente (o render tenta de novo) e entra o som pronto
 * mais parecido. Chamado na etapa Imagens e, se ficou pendente, no Render.
 */
export async function runJobSounds(ctx: StepContext): Promise<void> {
  if (!ctx.template.editStyle.soundEffects) return;
  let context = "";
  try {
    const r = readJson<Research>(path.join(ctx.dir, "research.json"));
    context = `${r.workingTitle} — ${r.summary}`.slice(0, 500);
  } catch {
    /* sem pesquisa */
  }
  try {
    await resolveJobSounds(ctx.dir, { jobId: ctx.job.id, context, log: ctx.log, paused: !!getClaudePause(), checkCancelled: ctx.checkCancelled });
  } catch (e) {
    ctx.checkCancelled();
    if (e instanceof CancelledError) throw e;
    ctx.log(`Sons novos: ${e instanceof Error ? e.message.slice(0, 200) : String(e)} (entram os prontos mais parecidos).`, "warn");
  }
}

/**
 * Fase 11: o Claude olha as imagens (em grades) e as reprovadas são trocadas antes do render.
 * Na etapa Imagens a revisão nunca derruba o job: se o Claude estiver no limite (ex.: modo noturno adiantando
 * etapas) ou falhar, fica "pendente" e a etapa Thumbnail faz a revisão depois (e refaz só os pedaços do vídeo que mudaram).
 * Devolve true se alguma imagem mudou.
 */
export async function runImageReview(ctx: StepContext, where: "visuals" | "thumbnail"): Promise<boolean> {
  if (!reviewNeeded(ctx.dir)) return false;
  if (where === "visuals" && getClaudePause()) {
    markReviewPending(ctx.dir, "Claude no limite do Pro durante a etapa Imagens");
    ctx.log("Revisão das imagens pelo Claude fica para depois (limite do Pro); será feita antes da thumbnail.", "warn");
    return false;
  }
  let topic = readJson<ScenesFile>(path.join(ctx.dir, "scenes.json")).title;
  try {
    const r = readJson<Research>(path.join(ctx.dir, "research.json"));
    topic = `${r.workingTitle} — ${r.angle}`;
  } catch {
    /* sem pesquisa */
  }
  try {
    const r = await reviewImages({
      dir: ctx.dir,
      topic,
      language: ctx.template.language,
      jobId: ctx.job.id,
      log: ctx.log,
      signal: ctx.signal,
      checkCancelled: ctx.checkCancelled,
      progress: where === "visuals" ? undefined : ctx.progress,
    });
    return r.replaced + r.neighbor + (r.removed ?? 0) > 0;
  } catch (e) {
    ctx.checkCancelled();
    if (e instanceof CancelledError) throw e;
    const msg = e instanceof Error ? e.message : String(e);
    if (where === "thumbnail" && e instanceof ClaudeLimitError) throw e; // job pausa e continua daqui
    markReviewPending(ctx.dir, msg);
    ctx.log(
      where === "visuals"
        ? `Revisão das imagens pelo Claude falhou (${msg}); tento de novo antes da thumbnail.`
        : `Revisão das imagens pelo Claude falhou de novo (${msg}); o vídeo segue com as imagens escolhidas pelo texto.`,
      "warn",
    );
    return false;
  }
}
