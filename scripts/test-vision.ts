// Teste da Fase 11 (Claude enxergando as imagens) num banco e pasta TEMPORÁRIOS (não mexe em data/).
// Rode: npm run test:vision           (offline: só FFmpeg, o "Claude" é simulado — não gasta o limite)
//       npm run test:vision -- --live (+ 1 chamada de verdade ao Claude com uma grade de 4 imagens)
// Cobre: grade numerada (12 por grade, divisão em várias), mensagem com imagens para o CLI (stream-json),
// aprovar/reprovar, troca pela alternativa escolhida (mesmo arquivo, créditos novos), reprovada sem substituta
// repetindo a vizinha (antes ou depois), notas de thumbnail, revisão pendente quando o Claude está no limite.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const live = process.argv.includes("--live");
const repo = process.cwd();
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "genio-vision-"));
process.chdir(tmp); // lib/paths usa process.cwd()

async function main() {
  const { getDb } = await import("../lib/db");
  const { ffmpeg, mediaSize } = await import("../lib/proc");
  const { getTemplate } = await import("../lib/templates");
  const { STEPS, jobDir } = await import("../lib/jobs");
  const { buildArgs, imageMessage, setClaudePause, clearClaudePause } = await import("../lib/claude");
  const buildArgsForTest = (img: boolean) => buildArgs("sonnet", false, null, img);
  const vision = await import("../lib/vision");
  const rv = await import("../lib/imageReview");
  const { runImageReview } = await import("../worker/steps/visuals");
  type ScenesFile = import("../remotion/types").ScenesFile;
  type ImageCandidate = import("../lib/images").ImageCandidate;
  type StepContext = import("../worker/context").StepContext;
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

  // ───────── grade ─────────
  assert.ok(vision.labelFont(), "fonte para os números da grade (Windows: arialbd.ttf)");
  const sheetDir = path.join(tmp, "sheet");
  await color(path.join(sheetDir, "a.jpg"), "red");
  await color(path.join(sheetDir, "b.jpg"), "green", 600, 900); // em pé: encaixa sem cortar
  await vision.makeContactSheet(
    [
      { file: path.join(sheetDir, "a.jpg"), label: "1" },
      { file: path.join(sheetDir, "b.jpg"), label: "s012" },
    ],
    path.join(sheetDir, "two.jpg"),
  );
  const two = await mediaSize(path.join(sheetDir, "two.jpg"));
  assert.ok(two && two.width > 700 && two.width < 800 && two.height > 200 && two.height < 230, `grade 2 imagens: ${JSON.stringify(two)}`);
  await vision.makeContactSheet([{ file: path.join(sheetDir, "a.jpg"), label: "7" }], path.join(sheetDir, "one.jpg"));
  assert.ok(fs.existsSync(path.join(sheetDir, "one.jpg")), "grade de 1 imagem");
  const many = Array.from({ length: 14 }, (_, i) => ({ file: path.join(sheetDir, i % 2 ? "a.jpg" : "b.jpg"), label: String(i + 1) }));
  const sheets = await vision.makeSheets(many, sheetDir, "multi");
  assert.equal(sheets.length, 2, "14 imagens = 2 grades");
  assert.equal(sheets[0].items.length, 12);
  const full = await mediaSize(sheets[0].file);
  assert.ok(full && full.width <= 1568 && full.height <= 700, `grade cheia cabe no limite de visão: ${JSON.stringify(full)}`);
  console.log(`✔ grades numeradas (${full!.width}x${full!.height}, 12 por grade)`);

  // ───────── mensagem para o CLI ─────────
  const msg = JSON.parse(imageMessage("olhe", [path.join(sheetDir, "one.jpg")]));
  assert.equal(msg.type, "user");
  assert.equal(msg.message.content[0].text, "olhe");
  assert.equal(msg.message.content[1].type, "image");
  assert.equal(msg.message.content[1].source.media_type, "image/jpeg");
  assert.ok(msg.message.content[1].source.data.length > 100);
  const args = buildArgsForTest(true);
  assert.ok(args.join(" ").includes("--input-format stream-json --output-format stream-json --verbose"), "flags com imagem");
  assert.ok(!buildArgsForTest(false).includes("stream-json"), "sem imagem continua --output-format json");
  console.log("✔ mensagem com imagens (stream-json) e flags do CLI");

  // ───────── job falso: 15 cenas ─────────
  const dir = path.join(tmp, "job");
  const ids = Array.from({ length: 15 }, (_, i) => `s${String(i + 1).padStart(3, "0")}`);
  const scenes: ScenesFile = {
    title: "Faróis do Brasil",
    language: "pt-BR",
    chapters: [{ title: "Cap 1" }],
    scenes: ids.map((id, i) => ({
      id,
      chapterIndex: 0,
      chapterTitle: "Cap 1",
      narration: `Frase ${i + 1} sobre faróis.`,
      visual: { type: "stock_image", searchTerms: [`lighthouse ${i + 1}`] },
    })),
  };
  write(path.join(dir, "scenes.json"), scenes);
  const visuals: Record<string, { image: string; blur: string } | null> = {};
  const credits: { scenes: string[]; file: string; title: string; author: string; license: string; licenseUrl: string; sourceUrl: string; provider: string }[] = [];
  const palette = ["red", "green", "blue", "yellow", "white", "gray", "orange", "purple", "pink", "brown", "cyan", "magenta", "navy", "olive", "teal"];
  for (let i = 0; i < ids.length; i++) {
    const id = ids[i];
    if (id === "s006") {
      visuals[id] = visuals.s005; // repete a imagem da s005 (como a etapa Imagens faz quando não acha)
      credits.find((c) => c.scenes.includes("s005"))!.scenes.push(id);
      continue;
    }
    await color(path.join(dir, "images", `${id}.jpg`), palette[i], 1280, 720);
    await color(path.join(dir, "images", `${id}-blur.jpg`), palette[i], 320, 180);
    visuals[id] = { image: `images/${id}.jpg`, blur: `images/${id}-blur.jpg` };
    credits.push({ scenes: [id], file: `images/${id}.jpg`, title: `Foto ${id}`, author: "Autor", license: "CC0", licenseUrl: "", sourceUrl: `https://ex.com/${id}`, provider: "wikimedia" });
  }
  write(path.join(dir, "visuals.json"), visuals);
  write(path.join(dir, "credits.json"), credits);
  assert.equal(rv.reviewNeeded(dir), true);

  // "Claude" simulado: reprova s001 (imprópria, sem substitutas), s003 (marca d'água → escolhe a opção 2) e s007
  // (não combina → nenhuma opção serve). Notas de thumbnail: s010 = 3.
  const calls: { purpose: string; images: string[]; prompt: string }[] = [];
  const fileToLabel = (prompt: string, scene: string) => prompt.match(new RegExp(`^(\\d+): “Frase ${Number(scene.slice(1))} `, "m"))?.[1];
  const ask = async <T,>(o: { prompt: string; images: string[]; purpose: string }): Promise<T> => {
    calls.push(o);
    for (const im of o.images) assert.ok(fs.existsSync(im), "grade existe quando o Claude é chamado");
    if (o.purpose === "image-review") {
      const ns = [...o.prompt.matchAll(/^(\d+): /gm)].map((m) => Number(m[1]));
      const bad: Record<string, string> = { s001: "improprio", s003: "marca_dagua", s007: "nao_combina" };
      const items = ns.map((n) => {
        const scene = Object.keys(bad).find((s) => fileToLabel(o.prompt, s) === String(n));
        const isThumb = fileToLabel(o.prompt, "s010") === String(n);
        return scene
          ? { n, ok: false, problem: bad[scene], note: "ruim", thumb: 0 }
          : { n, ok: true, problem: "nenhum", note: "ok", thumb: isThumb ? 3 : 1 };
      });
      return { items } as T;
    }
    // image-replace
    const s003 = o.prompt.match(/cena s003: .*Opções: ([\d, ]+)/)?.[1].split(", ").map(Number) ?? [];
    const s007 = o.prompt.match(/cena s007: .*Opções: ([\d, ]+)/)?.[1].split(", ").map(Number) ?? [];
    assert.ok(!/cena s001/.test(o.prompt), "s001 não teve alternativas");
    assert.equal(s003.length, 3, "3 opções para a s003");
    assert.ok(s007.length >= 1);
    return { picks: [{ scene: "s003", n: s003[1], thumb: 2 }, { scene: "s007", n: 0, thumb: 0 }] } as T;
  };
  const fakeCand = (q: string, k: number): ImageCandidate => ({
    provider: "openverse",
    id: `${q}-${k}`,
    url: `https://img/${q.replace(/\s/g, "_")}/${k}`,
    width: 1600,
    height: 900,
    title: `${q} alternative ${k}`,
    author: `Fotógrafo ${k}`,
    license: "CC BY 4.0",
    licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
    sourceUrl: `https://openverse/${q}/${k}`,
  });
  const search = async (q: string) => (q === "lighthouse 1" ? [] : [1, 2, 3, 4].map((k) => fakeCand(q, k)));
  const fetched: string[] = [];
  const fetchImage = async (url: string, dest: string) => {
    fetched.push(url);
    await ffmpeg(["-f", "lavfi", "-i", `color=c=0x${(fetched.length * 40).toString(16).padStart(2, "0")}8040:s=1600x900`, "-frames:v", "1", "-f", "image2", "-c:v", "mjpeg", dest]);
  };
  const s003Before = fs.statSync(path.join(dir, "images", "s003.jpg")).size;
  const logs: string[] = [];
  const result = await rv.reviewImages({ dir, topic: "Faróis do Brasil", language: "pt-BR", log: (m) => logs.push(m), ask, search, fetchImage });

  assert.equal(calls.filter((c) => c.purpose === "image-review").length, 1, "14 imagens únicas = 2 grades numa chamada só");
  assert.equal(calls[0].images.length, 2);
  assert.equal(calls.filter((c) => c.purpose === "image-replace").length, 1);
  assert.equal(result.calls, 2);
  assert.equal(result.approved, 11);
  assert.equal(result.rejected, 3);
  assert.equal(result.replaced, 1);
  assert.equal(result.neighbor, 2);
  const v2 = read<typeof visuals>(path.join(dir, "visuals.json"));
  const c2 = read<typeof credits>(path.join(dir, "credits.json"));
  // s003: mesmo arquivo, foto nova e crédito novo
  assert.deepEqual(v2.s003, { image: "images/s003.jpg", blur: "images/s003-blur.jpg" });
  assert.notEqual(fs.statSync(path.join(dir, "images", "s003.jpg")).size, s003Before, "s003 trocada");
  const cr3 = c2.find((c) => c.scenes.includes("s003"))!;
  assert.equal(cr3.title, "lighthouse 3 alternative 2");
  assert.equal(cr3.author, "Fotógrafo 2");
  assert.equal(cr3.license, "CC BY 4.0");
  // s007: repete a vizinha aprovada de antes (s006 → arquivo da s005); arquivo antigo apagado; crédito vai junto
  assert.deepEqual(v2.s007, v2.s005);
  assert.ok(!fs.existsSync(path.join(dir, "images", "s007.jpg")));
  assert.ok(c2.find((c) => c.file === "images/s005.jpg")!.scenes.includes("s007"));
  assert.ok(!c2.some((c) => c.sourceUrl === "https://ex.com/s007"), "crédito da reprovada some");
  // s001: primeira cena, sem anterior → repete a seguinte
  assert.deepEqual(v2.s001, v2.s002);
  assert.ok(!c2.some((c) => c.sourceUrl === "https://ex.com/s001"));
  // alternativas não repetem fotos já usadas e foram baixadas no máximo 3 por cena
  assert.ok(fetched.length <= 6);
  assert.ok(!fs.readdirSync(path.join(dir, "images", "review")).some((f) => f.endsWith(".bin")), "arquivos crus apagados");
  // revisão gravada + notas de thumbnail
  const saved = rv.readReview(dir)!;
  assert.equal(saved.status, "done");
  assert.equal(saved.items["images/s003.jpg"].action, "replaced");
  assert.equal(saved.items["images/s007.jpg"].action, "neighbor");
  const scores = rv.thumbScores(dir);
  assert.equal(scores.get("s010"), 3);
  assert.equal(scores.get("s003"), 2);
  assert.ok(!scores.has("s007"), "reprovada sem nota");
  assert.equal(rv.reviewNeeded(dir), false);
  console.log(`✔ revisão: ${result.approved} aprovadas, ${result.replaced} trocada, ${result.neighbor} repetem a vizinha (${result.calls} chamadas simuladas)`);
  console.log(`  log: ${logs.at(-1)}`);

  // ───────── thumbnail: grade com as melhores notas, rotulada com o id da cena dona do arquivo ─────────
  const { candidates, visualPick } = await import("../worker/steps/thumbnail");
  const tctx = { dir, log: () => {}, signal: new AbortController().signal, checkCancelled: () => {} } as unknown as StepContext;
  const cands = candidates(tctx);
  assert.ok(!cands.some((c) => c.id === "s006" || c.id === "s007"), "cena que repete imagem vira o id da dona (s005)");
  const pick = await visualPick(tctx, cands);
  assert.ok(pick && fs.existsSync(pick.sheet), "grade da thumbnail");
  assert.ok(pick!.shown.length <= 12 && pick!.shown.some((c) => c.id === "s010"), "nota 3 entra na grade");
  assert.equal(new Set(pick!.shown.map((c) => c.file)).size, pick!.shown.length, "sem foto repetida");
  console.log(`✔ thumbnail: grade com ${pick!.shown.length} fotos (${pick!.shown.map((c) => c.id).join(", ")})`);

  // ───────── tudo reprovado, sem opções: mantém a foto (menos a imprópria, que sai) ─────────
  const dir2 = path.join(tmp, "job2");
  write(path.join(dir2, "scenes.json"), { ...scenes, scenes: scenes.scenes.slice(0, 2) });
  for (const id of ["s001", "s002"]) {
    await color(path.join(dir2, "images", `${id}.jpg`), "gray");
    await color(path.join(dir2, "images", `${id}-blur.jpg`), "gray", 320, 180);
  }
  write(path.join(dir2, "visuals.json"), { s001: visuals.s001, s002: visuals.s002 });
  write(path.join(dir2, "credits.json"), credits.slice(0, 2));
  const r2 = await rv.reviewImages({
    dir: dir2,
    topic: "x",
    language: "pt-BR",
    log: () => {},
    search: async () => [],
    ask: async <T,>() =>
      ({ items: [{ n: 1, ok: false, problem: "texto", note: "", thumb: 0 }, { n: 2, ok: false, problem: "improprio", note: "", thumb: 0 }] }) as T,
  });
  assert.equal(r2.kept, 1);
  assert.equal(r2.removed, 1);
  const v3 = read<typeof visuals>(path.join(dir2, "visuals.json"));
  assert.deepEqual(v3.s001, visuals.s001, "s001 mantida");
  assert.ok(fs.existsSync(path.join(dir2, "images", "s001.jpg")));
  assert.equal(v3.s002, null, "imprópria sai");
  assert.ok(!fs.existsSync(path.join(dir2, "images", "s002.jpg")));
  console.log("✔ sem substituta nem vizinha: foto fraca fica, imprópria sai");

  // ───────── limite do Pro na etapa Imagens → pendente (sem chamar o Claude) ─────────
  const tpl = Number(db.prepare("INSERT INTO templates (name) VALUES ('Teste visão')").run().lastInsertRowid);
  const jobId = Number(db.prepare("INSERT INTO jobs (template_id, topic, status, steps_done) VALUES (?, 'tema', 'running', ?)").run(tpl, JSON.stringify(STEPS.slice(0, 3))).lastInsertRowid);
  const jdir = jobDir(jobId);
  fs.cpSync(dir, jdir, { recursive: true });
  fs.rmSync(path.join(jdir, "image-review.json"));
  const ac = new AbortController();
  const ctx: StepContext = {
    job: { id: jobId } as StepContext["job"],
    template: getTemplate(tpl)!,
    dir: jdir,
    minutes: 2,
    style: "documentario",
    format: "long",
    step: "visuals",
    log: () => {},
    progress: () => {},
    checkCancelled: () => {},
    signal: ac.signal,
  };
  setClaudePause(new Date(Date.now() + 3600_000), "teste");
  const changed = await runImageReview(ctx, "visuals");
  assert.equal(changed, false);
  assert.equal(rv.readReview(jdir)!.status, "pending");
  assert.equal(rv.reviewNeeded(jdir), true, "a thumbnail vai revisar depois");
  // na etapa Thumbnail, o limite derruba (o job pausa e continua dali)
  await assert.rejects(() => runImageReview({ ...ctx, step: "thumbnail" }, "thumbnail"), /Limite do Claude Pro/);
  clearClaudePause();
  console.log("✔ Claude no limite: revisão fica pendente na etapa Imagens e pausa o job na Thumbnail");

  // vídeo sem fotos (palitinho) não precisa de revisão
  const stickDir = path.join(tmp, "stick");
  write(path.join(stickDir, "visuals.json"), { s001: null, s002: null });
  assert.equal(rv.reviewNeeded(stickDir), false);
  console.log("✔ vídeo sem fotos (palitinho) pula a revisão");

  // ───────── --live: 1 chamada real ─────────
  if (live) {
    const liveDir = path.join(tmp, "live");
    const src = path.join(repo, "data", "jobs", "20", "images");
    const real = fs.existsSync(src) ? fs.readdirSync(src).filter((f) => /^s\d+\.jpg$/.test(f)).slice(0, 3) : [];
    const ls: ScenesFile = { title: "O espantalho da fazenda", language: "pt-BR", chapters: [{ title: "Cap" }], scenes: [] };
    const lv: typeof visuals = {};
    const lc: typeof credits = [];
    const files = real.map((f) => path.join(src, f));
    await color(path.join(liveDir, "red.jpg"), "red");
    const all = [...files, path.join(liveDir, "red.jpg")];
    all.forEach((f, i) => {
      const id = `s${String(i + 1).padStart(3, "0")}`;
      fs.mkdirSync(path.join(liveDir, "images"), { recursive: true });
      fs.copyFileSync(f, path.join(liveDir, "images", `${id}.jpg`));
      fs.copyFileSync(f, path.join(liveDir, "images", `${id}-blur.jpg`));
      const last = i === all.length - 1;
      ls.scenes.push({
        id,
        chapterIndex: 0,
        chapterTitle: "Cap",
        narration: last ? "Um casal de turistas sorri em frente à Torre Eiffel, em Paris, num dia de sol." : "À noite, um vulto aparece perto do celeiro da fazenda.",
        visual: { type: "stock_image", searchTerms: [last ? "eiffel tower tourists" : "farm barn night"] },
      });
      lv[id] = { image: `images/${id}.jpg`, blur: `images/${id}-blur.jpg` };
      lc.push({ scenes: [id], file: `images/${id}.jpg`, title: id, author: "a", license: "CC0", licenseUrl: "", sourceUrl: `https://x/${id}`, provider: "wikimedia" });
    });
    write(path.join(liveDir, "scenes.json"), ls);
    write(path.join(liveDir, "visuals.json"), lv);
    write(path.join(liveDir, "credits.json"), lc);
    const t0 = Date.now();
    const r = await rv.reviewImages({ dir: liveDir, topic: "Histórias de terror na fazenda", language: "pt-BR", log: (m) => console.log("  " + m), search: async () => [] });
    const red = r.items[`images/s${String(all.length).padStart(3, "0")}.jpg`];
    console.log(`  respostas: ${JSON.stringify(Object.fromEntries(Object.entries(r.items).map(([k, v]) => [k, `${v.ok ? "ok" : v.problem} thumb=${v.thumb} ${v.note}`])), null, 1)}`);
    assert.equal(red.ok, false, "a imagem vermelha lisa não combina com a Torre Eiffel");
    console.log(`✔ --live: Claude viu a grade e reprovou a imagem sem relação (${Math.round((Date.now() - t0) / 1000)} s, ${r.calls} chamada)`);
  }

  db.close();
  console.log("\nTESTE DA FASE 11 OK");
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
