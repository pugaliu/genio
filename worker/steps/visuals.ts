// Etapa 4 — visuals: baixa uma imagem livre para cada cena (autor e licença em credits.json),
// normaliza com o FFmpeg (JPG até 2400 px) e cria uma versão desfocada para fundos de texto.
import fs from "node:fs";
import path from "node:path";
import { download, isGoodShape, relevance, searchImages, type ImageCandidate } from "../../lib/images";
import { ffmpeg, mediaSize } from "../../lib/proc";
import type { ScenesFile } from "../../remotion/types";
import { exists, readJson, writeJson, type StepContext } from "../context";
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

async function normalize(src: string, jpg: string, blur: string, signal: AbortSignal) {
  await ffmpeg(["-i", src, "-frames:v", "1", "-vf", "scale='min(2400,iw)':-2:flags=lanczos,format=yuvj420p", "-q:v", "3", jpg], { signal, timeoutMs: 120_000 });
  await ffmpeg(["-i", jpg, "-frames:v", "1", "-vf", "scale=960:-2,boxblur=24:3,eq=brightness=-0.08", "-q:v", "5", blur], { signal, timeoutMs: 120_000 });
}

export async function visuals(ctx: StepContext) {
  const outFile = path.join(ctx.dir, "visuals.json");
  if (exists(outFile)) {
    ctx.log("Imagens já prontas (retomando).");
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
    if (s.visual.type === "stick") {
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
          await normalize(tmp, jpg, blur, ctx.signal);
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
}
