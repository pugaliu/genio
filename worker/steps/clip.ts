// Short a partir de um vídeo longo: o Claude escolhe um trecho CONTÍNUO de cenas (20–58 s) que funcione sozinho
// (começa com gancho, tem começo/meio/fim) e o Gênio copia o roteiro, o áudio e as imagens dessas cenas.
// As etapas seguintes reaproveitam tudo: o roteiro já existe, a voz já existe (só refaz os tempos), as imagens também.
import { copyBackdrops } from "../../lib/backdrops";
import { CINE_FILE } from "../../lib/cineLook";
import { DOC_LOOK_FILE } from "../../lib/docLook";
import fs from "node:fs";
import { readReview, reviewFile, type ImageReviewFile } from "../../lib/imageReview";
import path from "node:path";
import { z } from "zod";
import { runClaude } from "../../lib/claude";
import { getJob, jobDir, updateJob } from "../../lib/jobs";
import type { ScenesFile } from "../../remotion/types";
import { exists, readJson, writeJson, type StepContext } from "../context";
import type { Research } from "./research";
import type { Credit, VisualsFile } from "./visuals";
import type { Timeline } from "./voice";

const MIN_SEC = 20;
const MAX_SEC = 58;

const Pick = z.object({
  start: z.number().int().min(1),
  end: z.number().int().min(1),
  title: z.string().trim().min(5).max(90),
  why: z.string().trim().max(400),
});

export async function prepareClip(ctx: StepContext) {
  const src = ctx.job.sourceJobId ? getJob(ctx.job.sourceJobId) : null;
  if (!src) throw new Error("O vídeo de origem deste Short foi apagado.");
  const srcDir = jobDir(src.id);
  for (const f of ["scenes.json", "timeline.json"])
    if (!exists(path.join(srcDir, f))) throw new Error(`O vídeo de origem (#${src.id}) ainda não tem ${f}. Termine a produção dele antes.`);
  const scenesFile = readJson<ScenesFile>(path.join(srcDir, "scenes.json"));
  const timeline = readJson<Timeline>(path.join(srcDir, "timeline.json"));
  const secOf = new Map(timeline.scenes.map((t) => [t.id, t.durationInFrames / timeline.fps]));
  const list = scenesFile.scenes.map((s, i) => `${i + 1}. (${(secOf.get(s.id) ?? 0).toFixed(1)} s) ${s.narration}`);

  const prompt = [
    "Escolha o melhor trecho de um vídeo longo do YouTube para virar um SHORT vertical.",
    `O vídeo: “${scenesFile.title}”.`,
    "",
    "## Cenas (número, duração, narração)",
    ...list,
    "",
    "## Regras",
    `- Um trecho CONTÍNUO de cenas (de start a end, números da lista) somando entre ${MIN_SEC} e ${MAX_SEC} segundos.`,
    "- A PRIMEIRA cena do trecho precisa prender em 2 segundos (pergunta, fato chocante, conflito) e fazer sentido sem o resto do vídeo.",
    "- O trecho deve ter uma ideia completa e terminar com impacto (revelação, frase forte), não no meio de um raciocínio.",
    "- Evite trechos com pedido de inscrição ou propaganda de produto.",
    `- title: título do Short (até 70 caracteres, no idioma do vídeo, ${scenesFile.language}), chamativo e honesto.`,
    "- why: em 1 frase, por que esse trecho funciona.",
  ].join("\n");
  ctx.log(`Escolhendo o melhor trecho de “${scenesFile.title}” (${scenesFile.scenes.length} cenas)…`);
  const r = await runClaude({ prompt, schema: Pick, purpose: "short-clip", jobId: ctx.job.id, timeoutMs: 8 * 60_000 });

  // garante os limites: dentro da lista e até MAX_SEC
  const a = Math.max(1, Math.min(r.data.start, scenesFile.scenes.length));
  let b = Math.max(a, Math.min(r.data.end, scenesFile.scenes.length));
  const total = () => scenesFile.scenes.slice(a - 1, b).reduce((acc, s) => acc + (secOf.get(s.id) ?? 0), 0);
  while (b > a && total() > MAX_SEC) b--;
  while (total() < MIN_SEC && b < scenesFile.scenes.length && total() + (secOf.get(scenesFile.scenes[b].id) ?? 0) <= MAX_SEC) b++;
  const picked = scenesFile.scenes.slice(a - 1, b);
  ctx.log(`Trecho: cenas ${a}–${b} (${total().toFixed(1)} s). ${r.data.why}`);

  // copia roteiro, áudio e imagens das cenas escolhidas (novos ids s001…)
  const audioDir = path.join(ctx.dir, "audio");
  const imgDir = path.join(ctx.dir, "images");
  fs.mkdirSync(audioDir, { recursive: true });
  fs.mkdirSync(imgDir, { recursive: true });
  const srcVisuals: VisualsFile = exists(path.join(srcDir, "visuals.json")) ? readJson<VisualsFile>(path.join(srcDir, "visuals.json")) : {};
  const srcCredits: Credit[] = exists(path.join(srcDir, "credits.json")) ? readJson<Credit[]>(path.join(srcDir, "credits.json")) : [];
  const visuals: VisualsFile = {};
  const credits: Credit[] = [];
  const timelineById = new Map(timeline.scenes.map((t) => [t.id, t]));
  const scenes = picked.map((s, i) => {
    const id = `s${String(i + 1).padStart(3, "0")}`;
    const t = timelineById.get(s.id);
    if (t) {
      const srcAudio = path.join(srcDir, t.audioFile);
      const ext = path.extname(srcAudio) || ".mp3";
      fs.copyFileSync(srcAudio, path.join(audioDir, `${id}${ext}`));
      const words = path.join(srcDir, "audio", `${s.id}.words.json`);
      fs.writeFileSync(path.join(audioDir, `${id}.words.json`), exists(words) ? fs.readFileSync(words) : "[]");
    }
    const v = srcVisuals[s.id];
    if (v) {
      fs.copyFileSync(path.join(srcDir, v.image), path.join(imgDir, `${id}.jpg`));
      fs.copyFileSync(path.join(srcDir, v.blur), path.join(imgDir, `${id}-blur.jpg`));
      visuals[id] = { image: `images/${id}.jpg`, blur: `images/${id}-blur.jpg` };
      const c = srcCredits.find((x) => x.scenes.includes(s.id));
      if (c) {
        const same = credits.find((x) => x.sourceUrl === c.sourceUrl);
        if (same) same.scenes.push(id);
        else credits.push({ ...c, scenes: [id], file: `images/${id}.jpg` });
      }
    } else visuals[id] = null;
    return { ...s, id, chapterIndex: 0, chapterTitle: r.data.title };
  });
  // Fase 21: o Short usa o clima do capítulo de onde o trecho saiu (senão, o do vídeo)
  const clipMood = scenesFile.chapters[picked[0]?.chapterIndex ?? -1]?.musicMood ?? scenesFile.musicMood;
  const out: ScenesFile = {
    title: r.data.title,
    language: scenesFile.language,
    chapters: [{ title: r.data.title }],
    scenes,
    ...(clipMood ? { musicMood: clipMood } : {}),
  };
  writeJson(path.join(ctx.dir, "scenes.json"), out);
  // efeitos sonoros (Fase 25): os sons criados para o vídeo de origem vêm junto (sem nova chamada ao Claude)
  for (const f of [DOC_LOOK_FILE, CINE_FILE]) if (exists(path.join(srcDir, f))) fs.copyFileSync(path.join(srcDir, f), path.join(ctx.dir, f)); // o Short tem a cara do vídeo
  if (exists(path.join(srcDir, "sounds.json"))) fs.copyFileSync(path.join(srcDir, "sounds.json"), path.join(ctx.dir, "sounds.json"));
  copyBackdrops(srcDir, ctx.dir, new Map(picked.map((s, i) => [s.id, scenes[i].id])));
  writeJson(path.join(ctx.dir, "visuals.json"), visuals);
  writeJson(path.join(ctx.dir, "credits.json"), credits);
  // as imagens já foram revisadas pelo Claude no vídeo de origem: não gasta o limite de novo
  const srcReview = readReview(srcDir);
  const items: ImageReviewFile["items"] = {};
  for (const sc of scenes) {
    const v = visuals[sc.id];
    if (!v) continue;
    const old = srcReview?.items[srcVisuals[picked[scenes.indexOf(sc)].id]?.image ?? ""];
    items[v.image] = { scenes: [sc.id], ok: true, problem: "nenhum", note: old?.note ?? "", thumb: old?.thumb ?? 1 };
  }
  writeJson(reviewFile(ctx.dir), {
    status: "done",
    at: new Date().toISOString(),
    items,
    approved: Object.keys(items).length,
    rejected: 0,
    replaced: 0,
    neighbor: 0,
    calls: 0,
  } satisfies ImageReviewFile);

  // pesquisa: reaproveita a do vídeo de origem (usada nos metadados)
  let research: Research | null = null;
  try {
    research = readJson<Research>(path.join(srcDir, "research.json"));
  } catch {}
  writeJson(path.join(ctx.dir, "research.json"), {
    workingTitle: r.data.title,
    angle: r.data.why,
    summary: research?.summary ?? scenes.map((s) => s.narration).join(" ").slice(0, 2000),
    keyFacts: research?.keyFacts?.length ? research.keyFacts : [{ fact: scenes[0].narration, source: "vídeo de origem" }, { fact: "-", source: "-" }, { fact: "-", source: "-" }],
    chapters: [
      { title: r.data.title, goal: "Short", points: scenes.slice(0, 3).map((s) => s.narration.slice(0, 200)) },
      { title: r.data.title, goal: "Short", points: ["fim"] },
    ],
    visualThemes: research?.visualThemes ?? [],
  } satisfies Research);
  updateJob(ctx.job.id, { title: r.data.title });
  ctx.log(`Short preparado: “${r.data.title}” — ${scenes.length} cenas copiadas do vídeo #${src.id} (roteiro, voz e imagens).`);
}
