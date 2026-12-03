// Teste do editor de cenas (V2 Fase 10) num banco e pasta TEMPORÁRIOS (não mexe em data/).
// Rode: npm run test:scene-edit            (offline: só FFmpeg local, sem Claude, sem TTS, sem render)
//       npm run test:scene-edit -- --online (também busca e baixa uma imagem de verdade no Openverse/Wikimedia)
// Cobre: linha do tempo, trocar imagem (com cena que repetia a imagem), créditos, editar frase (apaga só o áudio dela),
// palitinho, tirar cena, bloqueio enquanto o job roda, "Renderizar de novo" (etapas certas), etapa Voz refazendo a
// linha do tempo sem gerar voz de novo, hash dos pedaços do render (só o pedaço mexido muda) e quadro da cena.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const online = process.argv.includes("--online");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "genio-scenes-"));
process.chdir(tmp); // lib/paths usa process.cwd()

async function main() {
  const { getDb } = await import("../lib/db");
  const { ffmpeg } = await import("../lib/proc");
  const { getJob, jobDir, STEPS } = await import("../lib/jobs");
  const { getTemplate } = await import("../lib/templates");
  const se = await import("../lib/sceneEdit");
  const { voice } = await import("../worker/steps/voice");
  const { chunkHash } = await import("../worker/steps/render");
  type StepContext = import("../worker/context").StepContext;
  type VideoProps = import("../remotion/types").VideoProps;
  type ScenesFile = import("../remotion/types").ScenesFile;
  const db = getDb();

  const tpl = Number(db.prepare("INSERT INTO templates (name) VALUES ('Teste cenas')").run().lastInsertRowid);
  const template = getTemplate(tpl)!;
  const newJob = (status = "ready") => {
    const id = Number(
      db
        .prepare("INSERT INTO jobs (template_id, topic, status, steps_done, title) VALUES (?, 'tema', ?, ?, 'Vídeo de teste')")
        .run(tpl, status, JSON.stringify(STEPS)).lastInsertRowid,
    );
    db.prepare("INSERT INTO videos (job_id, title, status, description) VALUES (?, 'Título do dono', 'ready', 'desc')").run(id);
    fs.mkdirSync(jobDir(id), { recursive: true });
    return id;
  };
  const write = (file: string, data: unknown) => {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(data, null, 2));
  };
  const read = <T>(file: string) => JSON.parse(fs.readFileSync(file, "utf8")) as T;
  const color = async (file: string, c: string, w = 1280, h = 720) => {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    await ffmpeg(["-f", "lavfi", "-i", `color=c=${c}:s=${w}x${h}`, "-frames:v", "1", file]);
  };
  const tone = async (file: string, sec: number) => {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    await ffmpeg(["-f", "lavfi", "-i", `sine=frequency=440:duration=${sec}`, "-ar", "24000", "-ac", "1", file]);
  };

  // ───────── job A: 4 cenas (s002 repete a imagem da s001), já pronto ─────────
  const A = newJob();
  const dirA = jobDir(A);
  const scenes: ScenesFile = {
    title: "Teste",
    language: "pt-BR",
    chapters: [{ title: "Cap 1" }, { title: "Cap 2" }],
    scenes: [
      { id: "s001", chapterIndex: 0, chapterTitle: "Cap 1", narration: "Primeira frase.", visual: { type: "stock_image", searchTerms: ["lighthouse"] } },
      { id: "s002", chapterIndex: 0, chapterTitle: "Cap 1", narration: "Segunda frase.", visual: { type: "stock_image", searchTerms: ["sea storm"] } },
      {
        id: "s003",
        chapterIndex: 1,
        chapterTitle: "Cap 2",
        narration: "O boneco corre.",
        visual: { type: "stick", searchTerms: [], stick: { setting: "rua", action: "correr", time: "noite", zombies: 1, props: [], mood: "tenso" } },
      },
      { id: "s004", chapterIndex: 1, chapterTitle: "Cap 2", narration: "Fim.", visual: { type: "text_card", searchTerms: ["end"], heading: "FIM" } },
    ],
  };
  write(path.join(dirA, "scenes.json"), scenes);
  await color(path.join(dirA, "images", "s001.jpg"), "red");
  await color(path.join(dirA, "images", "s001-blur.jpg"), "red", 320, 180);
  await color(path.join(dirA, "images", "s004.jpg"), "blue");
  await color(path.join(dirA, "images", "s004-blur.jpg"), "blue", 320, 180);
  write(path.join(dirA, "visuals.json"), {
    s001: { image: "images/s001.jpg", blur: "images/s001-blur.jpg" },
    s002: { image: "images/s001.jpg", blur: "images/s001-blur.jpg" },
    s003: null,
    s004: { image: "images/s004.jpg", blur: "images/s004-blur.jpg" },
  });
  const credit = (scenes: string[], file: string, url: string) => ({ scenes, file, title: "Foto", author: "Autor", license: "CC BY 4.0", licenseUrl: "", sourceUrl: url, provider: "wikimedia" });
  write(path.join(dirA, "credits.json"), [credit(["s001", "s002"], "images/s001.jpg", "https://x/1"), credit(["s004"], "images/s004.jpg", "https://x/4")]);
  const fps = 30;
  write(path.join(dirA, "timeline.json"), {
    fps,
    totalFrames: 400,
    durationSec: 400 / fps,
    scenes: ["s001", "s002", "s003", "s004"].map((id, i) => ({ id, startFrame: i * 100, durationInFrames: 100, audioSec: 3, audioFile: `audio/${id}.wav` })),
  });
  for (const id of ["s001", "s002", "s003", "s004"]) {
    await tone(path.join(dirA, "audio", `${id}.wav`), 1);
    write(path.join(dirA, "audio", `${id}.words.json`), []);
  }
  // vídeo de 400 frames (para o quadro da cena)
  await ffmpeg(["-f", "lavfi", "-i", `testsrc=s=640x360:r=${fps}`, "-frames:v", "400", "-pix_fmt", "yuv420p", path.join(dirA, "video.mp4")]);
  fs.mkdirSync(path.join(dirA, "render"), { recursive: true });
  fs.writeFileSync(path.join(dirA, "render", "part-001.mp4"), "x");

  // 1) linha do tempo
  let ed = se.getSceneEditor(A);
  assert.equal(ed.scenes.length, 4);
  assert.equal(ed.scenes[1].image, "images/s001.jpg");
  assert.equal(ed.scenes[2].stick?.setting, "rua");
  assert.equal(ed.scenes[2].image, null);
  assert.equal(ed.scenes[3].start, 300 / fps);
  assert.equal(ed.scenes[0].audio, "audio/s001.wav");
  assert.equal(ed.state.needsRender, false);
  console.log("ok  linha do tempo (imagens, tempos, palitinho, áudio)");

  // 2) quadro do vídeo no meio da cena
  const frame = await se.sceneFrame(A, "s003");
  assert.ok(frame && fs.statSync(frame).size > 500);
  assert.equal(await se.sceneFrame(A, "../x"), null);
  console.log("ok  quadro do vídeo para a miniatura da cena");

  // 3) trocar a imagem da s001 por uma enviada: a s002 (que repetia) fica com a imagem antiga
  const oldBytes = fs.readFileSync(path.join(dirA, "images", "s001.jpg"));
  const png = path.join(tmp, "mine.png");
  await color(png, "green", 1600, 900);
  await se.setSceneImageFromUpload(A, "s001", fs.readFileSync(png), "minha.png");
  const vis = read<Record<string, { image: string } | null>>(path.join(dirA, "visuals.json"));
  assert.equal(vis.s001?.image, "images/s001.jpg");
  assert.equal(vis.s002?.image, "images/s002.jpg");
  assert.deepEqual(fs.readFileSync(path.join(dirA, "images", "s002.jpg")), oldBytes, "a s002 guarda a imagem antiga");
  assert.notDeepEqual(fs.readFileSync(path.join(dirA, "images", "s001.jpg")), oldBytes, "a s001 tem a imagem nova");
  let credits = read<{ scenes: string[]; file: string; sourceUrl: string }[]>(path.join(dirA, "credits.json"));
  assert.deepEqual(credits.find((c) => c.sourceUrl === "https://x/1")?.scenes, ["s002"]);
  assert.equal(credits.find((c) => c.sourceUrl === "https://x/1")?.file, "images/s002.jpg");
  assert.ok(!credits.some((c) => c.scenes.includes("s001")), "imagem própria não leva crédito");
  ed = se.getSceneEditor(A);
  assert.equal(ed.state.needsRender, true);
  assert.equal(ed.state.needsVoice, false);
  assert.deepEqual(ed.state.editedScenes, ["s001"]);
  await assert.rejects(se.setSceneImageFromUpload(A, "s003", fs.readFileSync(png), "x.png"), /palitinho/);
  await assert.rejects(se.setSceneImageFromUpload(A, "s001", Buffer.alloc(5000, 1), "lixo.png"), /ler esta imagem|Não consegui/);
  console.log("ok  trocar imagem (enviada), cena que repetia guarda a antiga, créditos");

  // 4) editar a frase: só o áudio dela some
  se.editNarration(A, "s002", "  Segunda   frase, agora   diferente. ");
  assert.equal(read<ScenesFile>(path.join(dirA, "scenes.json")).scenes[1].narration, "Segunda frase, agora diferente.");
  assert.ok(!fs.existsSync(path.join(dirA, "audio", "s002.wav")));
  assert.ok(!fs.existsSync(path.join(dirA, "audio", "s002.words.json")));
  assert.ok(fs.existsSync(path.join(dirA, "audio", "s001.wav")));
  assert.throws(() => se.editNarration(A, "s002", "   "), /vazia/);
  assert.equal(se.getSceneEditor(A).state.needsVoice, true);
  console.log("ok  editar frase (só o áudio dela é apagado)");

  // 5) palitinho
  se.editStick(A, "s003", { setting: "fazenda", mood: "panico" });
  const st = read<ScenesFile>(path.join(dirA, "scenes.json")).scenes[2].visual.stick!;
  assert.equal(st.setting, "fazenda");
  assert.equal(st.mood, "panico");
  assert.equal(st.action, "correr");
  assert.throws(() => se.editStick(A, "s003", { setting: "marte" as never }), /Cenário inválido/);
  assert.throws(() => se.editStick(A, "s001", { setting: "rua" }), /não é de palitinho/);
  console.log("ok  palitinho: cenário/ação/humor (com validação)");

  // 6) tirar cena
  se.deleteScene(A, "s004");
  assert.deepEqual(
    read<ScenesFile>(path.join(dirA, "scenes.json")).scenes.map((s) => s.id),
    ["s001", "s002", "s003"],
  );
  credits = read(path.join(dirA, "credits.json"));
  assert.ok(!credits.some((c) => c.sourceUrl === "https://x/4"), "crédito da imagem tirada some");
  assert.throws(() => se.deleteScene(A, "s999"), /não encontrada/);
  ed = se.getSceneEditor(A);
  assert.equal(ed.state.changes.length, 4);
  assert.ok(!ed.state.editedScenes.includes("s004"));
  console.log("ok  tirar cena (e o crédito da imagem dela)");

  // 7) não edita enquanto o job roda
  db.prepare("UPDATE jobs SET status = 'running' WHERE id = ?").run(A);
  assert.throws(() => se.editNarration(A, "s001", "x"), /espere terminar/);
  assert.throws(() => se.requestRerender(A), /espere terminar/);
  db.prepare("UPDATE jobs SET status = 'ready' WHERE id = ?").run(A);
  console.log("ok  bloqueado enquanto o job roda");

  // 8) renderizar de novo: Voz + Render voltam, o resto fica
  const job = se.requestRerender(A);
  assert.equal(job.status, "queued");
  assert.deepEqual(job.stepsDone, ["research", "script", "visuals", "thumbnail", "metadata", "quality"]);
  assert.ok(!fs.existsSync(path.join(dirA, "timeline.json")));
  assert.ok(!fs.existsSync(path.join(dirA, "video.mp4")));
  assert.ok(!fs.existsSync(path.join(dirA, "render")), "pedaços sem hash (vídeo antigo) são refeitos");
  assert.ok(fs.existsSync(path.join(dirA, "audio", "s001.wav")), "áudio das cenas que não mudaram fica");
  assert.equal(se.getSceneEditor(A).state.needsRender, false);
  assert.equal(getJob(A)!.videoPath, null);
  assert.equal((db.prepare("SELECT title FROM videos WHERE job_id = ?").get(A) as { title: string }).title, "Título do dono");
  console.log("ok  renderizar de novo (Voz + Render; thumbnail e metadados mantidos)");

  // 8b) só imagem mudou: só o Render volta, a linha do tempo fica
  const B = newJob();
  const dirB = jobDir(B);
  fs.cpSync(dirA, dirB, { recursive: true });
  write(path.join(dirB, "timeline.json"), { fps, totalFrames: 300, durationSec: 10, scenes: [] });
  write(path.join(dirB, "render", "parts.json"), { "part-001.mp4": "abc" });
  await se.setSceneImageFromUpload(B, "s002", fs.readFileSync(png), "minha.png");
  const jobB = se.requestRerender(B);
  assert.deepEqual(jobB.stepsDone, ["research", "script", "voice", "visuals", "thumbnail", "metadata", "quality"]);
  assert.ok(fs.existsSync(path.join(dirB, "timeline.json")));
  assert.ok(fs.existsSync(path.join(dirB, "render", "parts.json")), "pedaços com hash ficam para reaproveitar");
  assert.throws(() => (db.prepare("UPDATE jobs SET status='ready' WHERE id=?").run(B), se.requestRerender(B)), /Nada mudou/);
  console.log("ok  só imagem trocada → só o Render (linha do tempo e pedaços ficam)");

  // 9) etapa Voz depois de tirar uma cena: refaz a linha do tempo sem gerar voz (o áudio de cada cena já existe)
  const C = newJob();
  const dirC = jobDir(C);
  write(path.join(dirC, "scenes.json"), { ...scenes, scenes: scenes.scenes.slice(0, 3) });
  write(path.join(dirC, "visuals.json"), { s001: null, s002: null, s003: null });
  for (const [id, sec] of [["s001", 1.5], ["s002", 2], ["s003", 1]] as const) {
    await tone(path.join(dirC, "audio", `${id}.wav`), sec);
    write(path.join(dirC, "audio", `${id}.words.json`), []);
  }
  write(path.join(dirC, "timeline.json"), { fps, totalFrames: 1, durationSec: 0, scenes: [] });
  fs.writeFileSync(path.join(dirC, "narration.wav"), "x");
  se.deleteScene(C, "s002");
  se.requestRerender(C);
  const logs: string[] = [];
  const ac = new AbortController();
  const ctx: StepContext = {
    job: getJob(C)!,
    template: { ...template, voiceId: "pt-BR-AntonioNeural" },
    dir: dirC,
    minutes: 2,
    style: "documentario",
    format: "long",
    step: "voice",
    log: (m) => logs.push(m),
    progress: () => {},
    checkCancelled: () => {},
    signal: ac.signal,
  };
  await voice(ctx);
  assert.ok(!logs.some((l) => /Gerando a voz/.test(l)), "não chama o TTS");
  const tl = read<{ scenes: { id: string; startFrame: number; durationInFrames: number }[]; totalFrames: number }>(path.join(dirC, "timeline.json"));
  assert.deepEqual(
    tl.scenes.map((s) => s.id),
    ["s001", "s003"],
  );
  assert.equal(tl.scenes[1].startFrame, tl.scenes[0].durationInFrames);
  assert.ok(fs.statSync(path.join(dirC, "narration.wav")).size > 1000);
  console.log("ok  etapa Voz: linha do tempo refeita sem a cena tirada, sem gerar voz de novo");

  // 10) hash dos pedaços: mexer numa cena do 2º pedaço não muda o 1º
  const CH = 3600;
  const mk = (n: number) => ({
    index: n,
    id: `s${String(n + 1).padStart(3, "0")}`,
    chapterIndex: 0,
    chapterTitle: "c",
    isChapterStart: n === 0,
    startFrame: n * 900,
    durationInFrames: 900,
    speechFrames: 880,
    narration: `cena ${n}`,
    visual: { type: "stock_image" as const, searchTerms: [] },
    imageUrl: n === 6 ? "./images/s001.jpg" : null,
    blurUrl: null,
  });
  const props: VideoProps = {
    style: "documentario",
    format: "long",
    edit: { transition: "dissolver", zoom: "suave" },
    fps: 30,
    width: 1920,
    height: 1080,
    totalFrames: 8 * 900,
    title: "t",
    burnSubtitles: false,
    scenes: Array.from({ length: 8 }, (_, i) => mk(i)),
    captions: [],
  } as unknown as VideoProps;
  const h1 = [chunkHash(props, dirA, "bundle1", 0, CH - 1), chunkHash(props, dirA, "bundle1", CH, 2 * CH - 1)];
  const props2 = { ...props, totalFrames: 8 * 900 + 30, scenes: props.scenes.map((s) => (s.index === 6 ? { ...s, narration: "mudou" } : s)) };
  const h2 = [chunkHash(props2, dirA, "bundle1", 0, CH - 1), chunkHash(props2, dirA, "bundle1", CH, 2 * CH - 1)];
  assert.equal(h1[0], h2[0], "pedaço 1 não muda");
  assert.notEqual(h1[1], h2[1], "pedaço 2 muda");
  // mesma imagem (caminho igual), arquivo trocado → muda
  const later = new Date(Date.now() + 5000);
  fs.utimesSync(path.join(dirA, "images", "s001.jpg"), later, later);
  assert.notEqual(chunkHash(props, dirA, "bundle1", CH, 2 * CH - 1), h1[1], "arquivo da imagem trocado muda o hash");
  assert.notEqual(chunkHash(props, dirA, "bundle2", 0, CH - 1), h1[0], "bundle novo (estilos mudaram) refaz tudo");
  console.log("ok  hash dos pedaços do render (só o trecho mexido é refeito)");

  // 11) online: busca e troca por uma imagem de verdade
  if (online) {
    const res = await se.searchSceneImages(A, "s001", "lighthouse");
    assert.ok(res.length > 0, "a busca achou imagens");
    db.prepare("UPDATE jobs SET status = 'ready' WHERE id = ?").run(A);
    const pick = res[0];
    await se.setSceneImageFromSearch(A, "s001", "lighthouse", pick.provider, pick.id);
    credits = read(path.join(dirA, "credits.json"));
    assert.ok(credits.some((c) => c.scenes.includes("s001") && c.sourceUrl === pick.sourceUrl));
    await assert.rejects(se.setSceneImageFromSearch(A, "s001", "lighthouse", "openverse", "nao-existe"), /não está mais na busca/);
    console.log(`ok  busca online (${res.length} opções) e troca pela imagem de ${pick.provider}`);
  } else console.log("--  busca online pulada (use -- --online)");

  console.log("\nTudo certo: editor de cenas.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => {
    try {
      fs.rmSync(tmp, { recursive: true, force: true });
    } catch {
      /* o Windows às vezes segura o banco */
    }
  });
