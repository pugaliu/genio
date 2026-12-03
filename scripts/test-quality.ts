// Teste da Fase 27 (nota de qualidade com corte) num banco e pasta TEMPORÁRIOS (não mexe em data/).
// Rode: npm run test:quality   (offline: o "Claude" é simulado — não gasta o limite; FFmpeg monta um vídeo de teste de 20 s)
// Cobre: molde com nota de corte (padrão, ida e volta, migração), material da avaliação (quadros em grade, thumbnail,
// roteiro com tempos, números), correções só das partes fracas (frases → voz/render, imagens novas, palitinho,
// thumbnail/títulos com a crítica no prompt), até 2 refeitas, retomada no meio, vídeo sem mudança não reavalia,
// molde desligado, "Avaliar de novo" (só nota), Shorts sem thumbnail, avaliação automática no aprendizado.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const repo = process.cwd();
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "genio-quality-"));
process.chdir(tmp); // lib/paths usa process.cwd()

async function main() {
  const { getDb } = await import("../lib/db");
  const { ffmpeg, mediaSize } = await import("../lib/proc");
  const { createTemplate, emptyTemplate, getTemplate, updateTemplate, defaultQualityGate } = await import("../lib/templates");
  const { STEPS, jobDir, getJob } = await import("../lib/jobs");
  const { ClaudeLimitError } = await import("../lib/claude");
  const q = await import("../lib/quality");
  const { quality } = await import("../worker/steps/quality");
  const { CLAUDE_STEPS } = await import("../worker/pipeline");
  const { listFeedback, pendingFeedbackCount, addAutoFeedback } = await import("../lib/editLearning");
  type ScenesFile = import("../remotion/types").ScenesFile;
  type StepContext = import("../worker/context").StepContext;
  type Evaluation = import("../lib/quality").Evaluation;
  type ImageCandidate = import("../lib/images").ImageCandidate;
  const db = getDb();

  const write = (file: string, data: unknown) => {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(data, null, 2));
  };
  const read = <T>(file: string) => JSON.parse(fs.readFileSync(file, "utf8")) as T;
  const color = async (file: string, c: string, w = 1280, h = 720) => {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    await ffmpeg(["-f", "lavfi", "-i", `color=c=${c}:s=${w}x${h}`, "-frames:v", "1", file]);
  };

  // ───────── etapas e molde ─────────
  assert.equal(STEPS.at(-1), "quality", "nota de qualidade é a última etapa");
  assert.ok(CLAUDE_STEPS.has("quality"), "não roda durante a pausa do limite");
  const cols = (db.prepare("PRAGMA table_info(templates)").all() as { name: string }[]).map((c) => c.name);
  assert.ok(cols.includes("quality_gate"), "migração 12: coluna quality_gate");
  const fcols = (db.prepare("PRAGMA table_info(template_feedback)").all() as { name: string }[]).map((c) => c.name);
  assert.ok(fcols.includes("source"), "migração 12: origem da avaliação");
  const raw = Number(db.prepare("INSERT INTO templates (name) VALUES ('Antigo')").run().lastInsertRowid);
  assert.deepEqual(getTemplate(raw)!.qualityGate, defaultQualityGate(), "molde antigo ganha o padrão");
  assert.deepEqual(defaultQualityGate(), { enabled: true, minScore: 7, maxRetries: 2 });
  const tpl = createTemplate({ ...emptyTemplate(), name: "Faróis", niche: "história", qualityGate: { enabled: true, minScore: 7.5, maxRetries: 2 } });
  assert.equal(getTemplate(tpl.id)!.qualityGate.minScore, 7.5, "ida e volta");
  db.prepare("UPDATE templates SET quality_gate = '{\"minScore\": 99}' WHERE id = ?").run(raw);
  assert.deepEqual(getTemplate(raw)!.qualityGate, defaultQualityGate(), "JSON inválido vira o padrão");
  console.log("✔ molde: nota de corte (padrão ligado, corte 7, até 2 refeitas), migração e etapa nova");

  // ───────── job falso: 8 cenas com fotos, vídeo de 20 s, thumbnail e títulos ─────────
  const ids = Array.from({ length: 8 }, (_, i) => `s${String(i + 1).padStart(3, "0")}`);
  const makeJob = async (opts: { stick?: boolean; format?: "long" | "short"; templateId?: number } = {}) => {
    const jobId = Number(
      db
        .prepare("INSERT INTO jobs (template_id, topic, title, status, steps_done, format) VALUES (?, 'Faróis do Brasil', 'Os faróis mais antigos do Brasil', 'running', ?, ?)")
        .run(opts.templateId ?? tpl.id, JSON.stringify(STEPS.slice(0, -1)), opts.format ?? "long").lastInsertRowid,
    );
    const dir = jobDir(jobId);
    const scenes: ScenesFile = {
      title: "Os faróis mais antigos do Brasil",
      language: "pt-BR",
      chapters: [{ title: "Cap 1" }],
      scenes: ids.map((id, i) => ({
        id,
        chapterIndex: 0,
        chapterTitle: "Cap 1",
        narration: `Frase ${i + 1} sobre faróis antigos do litoral brasileiro.`,
        visual: opts.stick
          ? { type: "stick", searchTerms: [], stick: { setting: "rua", action: "andar", mood: "calmo" } as never }
          : { type: "stock_image", searchTerms: [`lighthouse ${i + 1}`] },
      })),
    } as ScenesFile;
    write(path.join(dir, "scenes.json"), scenes);
    const visuals: Record<string, { image: string; blur: string } | null> = {};
    const credits: object[] = [];
    for (const [i, id] of ids.entries()) {
      if (opts.stick) {
        visuals[id] = null;
        continue;
      }
      await color(path.join(dir, "images", `${id}.jpg`), ["red", "green", "blue", "yellow", "white", "gray", "orange", "purple"][i], 640, 360);
      fs.copyFileSync(path.join(dir, "images", `${id}.jpg`), path.join(dir, "images", `${id}-blur.jpg`));
      visuals[id] = { image: `images/${id}.jpg`, blur: `images/${id}-blur.jpg` };
      credits.push({ scenes: [id], file: `images/${id}.jpg`, title: `Farol ${id}`, author: "A", license: "CC0", licenseUrl: "", sourceUrl: `https://ex.com/${id}`, provider: "wikimedia" });
      write(path.join(dir, "audio", `${id}.words.json`), []);
      fs.writeFileSync(path.join(dir, "audio", `${id}.mp3`), "x");
    }
    write(path.join(dir, "visuals.json"), visuals);
    write(path.join(dir, "credits.json"), credits);
    write(path.join(dir, "timeline.json"), {
      fps: 30,
      totalFrames: 600,
      durationSec: 20,
      scenes: ids.map((id, i) => ({ id, startFrame: i * 75, durationInFrames: 75, audioSec: 2.2, audioFile: `audio/${id}.mp3` })),
    });
    fs.writeFileSync(path.join(dir, "narration.wav"), "x");
    const size = opts.format === "short" ? "360x640" : "640x360";
    await ffmpeg(["-f", "lavfi", "-i", `testsrc=size=${size}:rate=30`, "-t", "20", "-pix_fmt", "yuv420p", path.join(dir, "video.mp4")]);
    if (opts.format !== "short") {
      await color(path.join(dir, "thumbnails", "thumb-1.jpg"), "navy");
      write(path.join(dir, "thumbnails.json"), { options: [{ preset: "impacto", text: "FARÓIS ESQUECIDOS", file: "thumbnails/thumb-1.jpg", imageScene: "s002" }] });
    }
    write(path.join(dir, "metadata.json"), { titles: ["Faróis do Brasil", "Título B", "Título C"], intro: "x", hashtags: [], tags: [], chapters: [], description: "" });
    const job = getJob(jobId)!;
    const logs: string[] = [];
    // "refazer" simulado: devolve a linha do tempo e o vídeo (como a Voz/Render fariam)
    const tlB = fs.readFileSync(path.join(dir, "timeline.json"));
    const vidB = fs.readFileSync(path.join(dir, "video.mp4"));
    const restore = () => {
      fs.writeFileSync(path.join(dir, "timeline.json"), tlB);
      fs.writeFileSync(path.join(dir, "video.mp4"), vidB);
    };
    const ctx: StepContext = {
      job,
      template: getTemplate(opts.templateId ?? tpl.id)!,
      dir,
      minutes: 1,
      style: opts.stick ? "palitinho" : "documentario",
      format: opts.format ?? "long",
      step: "quality",
      log: (m) => logs.push(m),
      progress: () => {},
      checkCancelled: () => {},
      signal: new AbortController().signal,
    };
    return { jobId, dir, ctx, logs, restore };
  };

  // ───────── material da avaliação ─────────
  const A = await makeJob();
  const mat = await q.buildMaterial(A.dir, A.ctx.template, "long", "documentario");
  assert.equal(mat.sheets.length, 1, "vídeo de 20 s: uma grade de quadros");
  assert.equal(mat.frames.length, 12);
  const sheetSize = await mediaSize(mat.sheets[0]);
  assert.ok(sheetSize && sheetSize.width <= 1568, `grade cabe no limite de visão: ${JSON.stringify(sheetSize)}`);
  assert.ok(mat.thumbnail?.endsWith("thumb-1.jpg"), "thumbnail anexada");
  assert.equal(mat.frames[0].scene, "s001");
  assert.equal(mat.frames.at(-1)!.scene, "s008");
  assert.equal(mat.sceneLines.length, 8);
  assert.match(mat.sceneLines[0], /^s001 \[0:00, 2\.5 s, foto: Farol s001\] Frase 1/);
  assert.ok(mat.stats.some((s) => /8 cenas com foto, 8 fotos diferentes/.test(s)));
  assert.ok(mat.stats.some((s) => /palavras por minuto/.test(s)));
  const long = q.frameTimes(600, "long");
  assert.equal(long.length, 2, "vídeo longo: abertura + vídeo todo");
  assert.ok(long[0].every((t) => t <= 45) && long[1].at(-1)! > 500);
  assert.equal(q.frameTimes(50, "short").length, 1);
  const prompt0 = q.buildPrompt({ topic: "Faróis", t: A.ctx.template, format: "long", material: mat, cut: 7.5, fix: true, previous: [] });
  for (const k of ["hook", "pace", "imageMatch", "dynamism", "voice", "thumbnail", "title"]) assert.ok(prompt0.includes(`- ${k} (`), `critério ${k} no prompt`);
  assert.match(prompt0, /nota de corte do dono: 7\.5/);
  assert.match(prompt0, /imageSwaps/);
  assert.match(prompt0, /THUMBNAIL escolhida/);
  console.log(`✔ material: ${mat.frames.length} quadros numa grade ${sheetSize!.width}x${sheetSize!.height} + thumbnail + roteiro com tempos + números da voz/imagens`);

  // ───────── "Claude" simulado ─────────
  const base = (s: Partial<Evaluation["scores"]> = {}): Evaluation => ({
    scores: { hook: 8, pace: 8, imageMatch: 8, dynamism: 8, voice: 8, thumbnail: 8, title: 8, ...s },
    notes: { hook: "gancho ok", pace: "", imageMatch: "", dynamism: "", voice: "", thumbnail: "", title: "título genérico" },
    summary: "Vídeo correto.",
    rewrites: [],
    imageSwaps: [],
    stickChanges: [],
    thumbnailAdvice: "",
    titleAdvice: "",
    lessons: [],
  });
  const asks: { prompt: string; images: string[] }[] = [];
  const script = (answers: (Evaluation | Error)[]) => {
    let i = 0;
    return async <T,>(o: { prompt: string; images: string[] }): Promise<T> => {
      asks.push(o);
      for (const im of o.images) assert.ok(fs.existsSync(im), "imagem existe quando o Claude é chamado");
      const a = answers[Math.min(i++, answers.length - 1)];
      if (a instanceof Error) throw a;
      return structuredClone(a) as T;
    };
  };
  const cand = (qq: string, k: number): ImageCandidate => ({
    provider: "openverse",
    id: `${qq}-${k}`,
    url: `https://img/${k}`,
    width: 1600,
    height: 900,
    title: `${qq} photo ${k}`,
    author: `Autor ${k}`,
    license: "CC BY 4.0",
    licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
    sourceUrl: `https://openverse/${qq}/${k}`,
  });
  const search = async (qq: string) => [1, 2].map((k) => cand(qq, k));
  const fetchImage = async (_url: string, dest: string) => {
    await ffmpeg(["-f", "lavfi", "-i", "color=c=0x336699:s=1600x900", "-frames:v", "1", "-f", "image2", "-c:v", "mjpeg", dest]);
  };

  // ───────── rodada 1 fraca (gancho, imagem, título) → corrige → rodada 2 aprovada ─────────
  const timelineBackup = fs.readFileSync(path.join(A.dir, "timeline.json"));
  const videoBackup = fs.readFileSync(path.join(A.dir, "video.mp4"));
  const weak1: Evaluation = {
    ...base({ hook: 5, imageMatch: 6, title: 6.5, thumbnail: 9 }),
    rewrites: [
      { scene: "s001", narration: "Em 1698, um farol salvou uma frota inteira — e quase ninguém conhece essa história.", pace: 4, why: "gancho com revelação" },
      { scene: "s999", narration: "cena que não existe", pace: null, why: "" },
      { scene: "s001", narration: "duplicada", pace: null, why: "" },
    ],
    imageSwaps: [{ scene: "s003", query: "old lighthouse brazil coast", why: "foto não combina" }],
    stickChanges: [{ scene: "s002", setting: "praia", action: "correr", mood: "tenso", why: "não é palitinho: ignorar" }],
    thumbnailAdvice: "thumb ok, não refazer",
    titleAdvice: "Comece pelo número/ano; prometa a revelação.",
    lessons: ["Abrir com a revelação mais surpreendente"],
  };
  const pass2: Evaluation = { ...base({ hook: 8.5, title: 8 }), lessons: ["Usar datas concretas no gancho"] };
  const rebuilds: import("../lib/quality").Needs[] = [];
  let titleHintSeen = "";
  const rebuild = async (needs: import("../lib/quality").Needs) => {
    rebuilds.push(needs);
    // durante a reconstrução: a voz/render foram apagados antes; a crítica dos títulos está disponível para a etapa Metadados
    assert.ok(!fs.existsSync(path.join(A.dir, "timeline.json")), "linha do tempo apagada antes de refazer a voz");
    assert.ok(!fs.existsSync(path.join(A.dir, "video.mp4")), "vídeo apagado antes de refazer o render");
    assert.ok(!fs.existsSync(path.join(A.dir, "metadata.json")), "metadados apagados antes de refazer os títulos");
    assert.ok(fs.existsSync(path.join(A.dir, "thumbnails.json")), "thumbnail boa não é refeita");
    titleHintSeen = q.hintLines(A.dir, "title").join("\n");
    fs.writeFileSync(path.join(A.dir, "timeline.json"), timelineBackup);
    fs.writeFileSync(path.join(A.dir, "video.mp4"), videoBackup);
    write(path.join(A.dir, "metadata.json"), { titles: ["1698: o farol que salvou uma frota"], intro: "x", hashtags: [], tags: [], chapters: [], description: "" });
  };
  asks.length = 0;
  await quality(A.ctx, { ask: script([weak1, pass2]), rebuild, search, fetchImage, learn: async () => assert.fail("não aprende com 1 só") });
  const qa = q.readQuality(A.dir)!;
  assert.equal(asks.length, 2, "2 avaliações (1 + 1 depois de corrigir)");
  assert.equal(asks[0].images.length, 2, "grade de quadros + thumbnail");
  assert.equal(qa.status, "done");
  assert.equal(qa.passed, true);
  assert.equal(qa.rounds.length, 2);
  assert.deepEqual(qa.rounds[0].weak, ["hook", "imageMatch", "title"]);
  assert.equal(qa.rounds[0].overall, 7.2); // (8+5+6+8+8+9+6,5)/7
  assert.equal(qa.overall, q.overallOf(qa.rounds[1].scores));
  assert.deepEqual(rebuilds, [{ voice: true, render: true, thumbnail: false, metadata: true }]);
  const sA = read<ScenesFile>(path.join(A.dir, "scenes.json"));
  assert.match(sA.scenes[0].narration, /^Em 1698/, "gancho reescrito");
  assert.equal(sA.scenes[0].pace, 4, "ritmo da cena marcado");
  assert.equal(sA.scenes[1].narration, "Frase 2 sobre faróis antigos do litoral brasileiro.", "outras cenas intactas");
  assert.ok(!fs.existsSync(path.join(A.dir, "audio", "s001.mp3")), "só o áudio da frase reescrita sai");
  assert.ok(fs.existsSync(path.join(A.dir, "audio", "s002.mp3")));
  const crA = read<{ scenes: string[]; title: string; sourceUrl: string }[]>(path.join(A.dir, "credits.json"));
  assert.equal(crA.find((c) => c.scenes.includes("s003"))!.title, "old lighthouse brazil coast photo 1", "imagem nova com crédito novo");
  assert.ok(!crA.some((c) => c.sourceUrl === "https://ex.com/s003"));
  assert.match(titleHintSeen, /Comece pelo número\/ano/);
  assert.match(titleHintSeen, /“Faróis do Brasil”/, "títulos antigos para não repetir");
  assert.ok(!fs.existsSync(path.join(A.dir, "quality-hints.json")), "crítica apagada no fim");
  assert.match(asks[1].prompt, /Avaliação anterior e o que já foi corrigido/);
  assert.match(asks[1].prompt, /cena 1 reescrita/);
  assert.deepEqual(qa.rounds[0].applied.length, 3, `correções: ${qa.rounds[0].applied.join("; ")}`);
  assert.ok(qa.videoMtime && qa.videoMtime === q.videoMtime(A.dir));
  const fbA = listFeedback(tpl.id).filter((f) => f.jobId === A.jobId);
  assert.equal(fbA.length, 1);
  assert.equal(fbA[0].source, "auto");
  assert.equal(fbA[0].rating, 1);
  assert.match(fbA[0].comment!, /nota 8\.\d\/10 \(corte 7\.5\)/);
  assert.match(fbA[0].comment!, /Na 1ª avaliação estava fraco: Gancho, Imagem × narração, Título/);
  assert.match(fbA[0].comment!, /Lições: Abrir com a revelação/);
  console.log(`✔ rodada 1 (${qa.rounds[0].overall}, fraco: gancho/imagem/título) → ${qa.rounds[0].applied.length} correções → rodada 2 aprovada (${qa.overall}); avaliação 🤖 salva no molde`);

  // vídeo não mudou: não avalia de novo
  asks.length = 0;
  await quality(A.ctx, { ask: script([base()]), rebuild });
  assert.equal(asks.length, 0, "nota já feita e vídeo igual: 0 chamadas");
  console.log("✔ vídeo sem mudança: nota mantida sem chamar o Claude");

  // ───────── nunca passa: para depois de 2 refeitas; aprende ao juntar 3 avaliações automáticas ─────────
  const B = await makeJob();
  const alwaysWeak: Evaluation = { ...base({ voice: 4 }), notes: { ...base().notes, voice: "frases longas" }, rewrites: [{ scene: "s004", narration: "Frase curta.", pace: null, why: "voz" }] };
  let learned = 0;
  asks.length = 0;
  const rb: import("../lib/quality").Needs[] = [];
  await quality(B.ctx, { ask: script([alwaysWeak]), rebuild: async (n) => void (rb.push(n), B.restore()), learn: async () => void learned++ });
  const qb = q.readQuality(B.dir)!;
  assert.equal(asks.length, 3, "1 avaliação + 2 refeitas (máximo do molde)");
  assert.equal(rb.length, 2);
  assert.equal(qb.passed, false);
  assert.equal(qb.rounds.at(-1)!.final, true);
  assert.ok(B.logs.some((l) => /ainda há critério abaixo do corte/.test(l)));
  assert.equal(listFeedback(tpl.id).find((f) => f.jobId === B.jobId)!.rating, -1);
  assert.equal(learned, 0, "2 avaliações automáticas ainda não disparam");
  console.log("✔ sempre fraco: para depois de 2 refeitas e fica pronto com aviso (avaliação 👎 automática)");

  // ───────── retomada: worker parou no meio da reconstrução e o limite estourou na 2ª avaliação ─────────
  const C = await makeJob();
  let fail = true;
  asks.length = 0;
  const rbC: string[] = [];
  const rebuildC = async () => {
    rbC.push("x");
    C.restore();
    if (fail) {
      fail = false;
      throw new Error("worker encerrado");
    }
  };
  await assert.rejects(() => quality(C.ctx, { ask: script([alwaysWeak]), rebuild: rebuildC }), /worker encerrado/);
  const qc1 = q.readQuality(C.dir)!;
  assert.equal(qc1.status, "running");
  assert.equal(qc1.rounds.length, 1);
  assert.ok(qc1.rounds[0].needs && !qc1.rounds[0].rebuilt, "sabe que falta refazer");
  await assert.rejects(() => quality(C.ctx, { ask: script([new ClaudeLimitError("Limite do Claude Pro atingido.", new Date())]), rebuild: rebuildC }), ClaudeLimitError);
  assert.equal(rbC.length, 2, "na retomada refaz o que faltava antes de avaliar");
  assert.equal(q.readQuality(C.dir)!.rounds.length, 1, "limite não grava rodada");
  await quality(C.ctx, { ask: script([base()]), rebuild: rebuildC, learn: async () => void learned++ });
  const qc = q.readQuality(C.dir)!;
  assert.equal(qc.rounds.length, 2);
  assert.equal(qc.passed, true);
  assert.equal(rbC.length, 2, "não refaz de novo");
  assert.equal(learned, 1, "3ª avaliação automática dispara o aprendizado do molde");
  assert.equal(qc.learned, true);
  console.log("✔ retomada: refaz o que faltava, limite do Pro pausa sem perder a rodada, e a 3ª avaliação automática ensina o molde");

  // avaliação automática nova do mesmo vídeo substitui a anterior não aplicada
  const before = pendingFeedbackCount(tpl.id, "auto");
  addAutoFeedback(C.jobId, tpl.id, -1, "de novo");
  assert.equal(pendingFeedbackCount(tpl.id, "auto"), before, "não conta em dobro");

  // ───────── molde desligado ─────────
  const off = createTemplate({ ...emptyTemplate(), name: "Desligado", qualityGate: { enabled: false, minScore: 7, maxRetries: 2 } });
  const D = await makeJob({ templateId: off.id });
  asks.length = 0;
  await quality(D.ctx, { ask: script([base()]) });
  assert.equal(asks.length, 0);
  assert.equal(q.readQuality(D.dir)!.status, "skipped");
  console.log("✔ molde com a nota desligada: etapa pulada, 0 chamadas");

  // ───────── "Avaliar de novo" (só nota, mesmo com o molde desligado) ─────────
  q.requestReevaluation(D.dir);
  asks.length = 0;
  await quality(D.ctx, { ask: script([base({ hook: 3 })]), rebuild: async () => assert.fail("só avaliar não refaz nada") });
  const qd = q.readQuality(D.dir)!;
  assert.equal(asks.length, 1);
  assert.match(asks[0].prompt, /Só avaliação/);
  assert.equal(qd.fix, false);
  assert.equal(qd.passed, false);
  assert.equal(listFeedback(off.id).length, 0, "avaliação a pedido não entra no aprendizado");
  console.log("✔ “Avaliar de novo”: 1 chamada, só a nota (não muda o vídeo nem o aprendizado)");

  // ───────── Short (sem thumbnail) ─────────
  const E = await makeJob({ format: "short" });
  asks.length = 0;
  await quality(E.ctx, { ask: script([base({ thumbnail: 2 })]), rebuild: async () => assert.fail("thumbnail não existe no Short") });
  const qe = q.readQuality(E.dir)!;
  assert.equal(asks[0].images.length, 1, "Short: só a grade de quadros");
  assert.equal(qe.rounds[0].scores.thumbnail, null);
  assert.equal(qe.passed, true);
  console.log("✔ Short: sem thumbnail na avaliação");

  // ───────── palitinho: cenário/ação/humor ─────────
  const F = await makeJob({ stick: true });
  asks.length = 0;
  const stickWeak: Evaluation = {
    ...base({ dynamism: 5 }),
    stickChanges: [
      { scene: "s002", setting: "praia", action: "correr", mood: "tenso", why: "mais movimento" },
      { scene: "s003", setting: "lua", action: "voar", mood: "", why: "valores inválidos" },
    ],
    imageSwaps: [{ scene: "s004", query: "x", why: "palitinho não usa fotos" }],
  };
  const rbF: import("../lib/quality").Needs[] = [];
  await quality(F.ctx, { ask: script([stickWeak, base()]), rebuild: async (n) => void (rbF.push(n), F.restore()), search: async () => assert.fail("palitinho não busca fotos") });
  const sF = read<ScenesFile>(path.join(F.dir, "scenes.json"));
  assert.deepEqual(
    { setting: sF.scenes[1].visual.stick!.setting, action: sF.scenes[1].visual.stick!.action, mood: sF.scenes[1].visual.stick!.mood },
    { setting: "praia", action: "correr", mood: "tenso" },
  );
  assert.equal(sF.scenes[2].visual.stick!.setting, "rua", "valor inválido ignorado");
  assert.deepEqual(rbF, [{ voice: false, render: true, thumbnail: false, metadata: false }], "só o render");
  assert.match(asks[0].prompt, /stickChanges/);
  console.log("✔ palitinho: dinamismo fraco troca cenário/ação/humor (só o render refaz)");

  // ───────── só refaz o que está fraco ─────────
  const plan = q.planFixes({ ...weak1, thumbnailAdvice: "x" }, ["imageMatch"], mat);
  assert.equal(plan.rewrites.length, 0, "imagem fraca não reescreve frases");
  assert.equal(plan.imageSwaps.length, 1);
  assert.equal(plan.title, false);
  assert.equal(plan.thumbnail, false);
  const plan2 = q.planFixes(weak1, ["thumbnail"], { ...mat, thumbnail: null });
  assert.equal(plan2.thumbnail, false, "sem thumbnail não refaz thumbnail");
  // crítica da thumbnail vai no prompt da etapa
  q.clearForRebuild(A.dir, { voice: false, render: false, thumbnail: true, metadata: false }, { ...plan, thumbnail: true, thumbnailAdvice: "Texto maior e rosto em close." });
  const th = q.hintLines(A.dir, "thumbnail").join("\n");
  assert.match(th, /Texto maior e rosto em close/);
  assert.match(th, /“FARÓIS ESQUECIDOS”/);
  assert.ok(!fs.existsSync(path.join(A.dir, "thumbnails.json")), "thumbnail antiga sai para ser refeita");
  assert.deepEqual(q.hintLines(B.dir, "thumbnail"), [], "sem crítica, prompt igual ao de antes");
  console.log("✔ correções só das partes fracas; crítica entra no prompt da thumbnail/títulos");

  // tela do molde: a seção existe e o formulário a usa
  const form = fs.readFileSync(path.join(repo, "app", "moldes", "_components", "TemplateForm.tsx"), "utf8");
  assert.ok(form.includes("<QualitySection"));
  void updateTemplate;

  db.close();
  console.log("\nTESTE DA FASE 27 OK");
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => {
    process.chdir(repo);
    try {
      fs.rmSync(tmp, { recursive: true, force: true });
    } catch {
      /* Windows pode segurar o banco */
    }
  });
