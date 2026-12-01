// Teste da Fase 6 (thumbnail + metadados).
// Rode: npm run test:packaging -- [--job <id>] [--offline]
//   sem --offline: completa as etapas thumbnail e metadata de um job pronto (gasta 2 chamadas curtas do Claude)
//   --offline: só os testes das funções (capítulos, descrição, tags) e um render de thumbnail sem Claude
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { getJob, getJobLogs, jobDir, listJobs, redoFromStep, retryJob } from "../lib/jobs";
import { buildChapters, buildDescription, cleanAuthor, cleanTags, cleanTitle, fmtTimestamp, LIMITS, tagsLength } from "../lib/metadata";
import { mediaSize } from "../lib/proc";
import { MAX_THUMB_BYTES, readThumbs, renderThumbnails, type ThumbOptionInput } from "../lib/thumbnails";
import { getVideoByJob } from "../lib/videos";
import { runJob } from "../worker/pipeline";

const arg = (n: string) => {
  const i = process.argv.indexOf(`--${n}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const flag = (n: string) => process.argv.includes(`--${n}`);

function unitTests() {
  assert.equal(fmtTimestamp(0), "0:00");
  assert.equal(fmtTimestamp(65.9), "1:05");
  assert.equal(fmtTimestamp(3723), "1:02:03");

  const scenes = [
    { id: "s001", chapterIndex: 0, chapterTitle: "Abertura" },
    { id: "s002", chapterIndex: 0, chapterTitle: "Abertura" },
    { id: "s003", chapterIndex: 1, chapterTitle: "1. Curto demais" },
    { id: "s004", chapterIndex: 2, chapterTitle: "Meio" },
    { id: "s005", chapterIndex: 3, chapterTitle: "Fim" },
  ];
  const starts = new Map([
    ["s001", 0.4],
    ["s002", 12],
    ["s003", 20],
    ["s004", 25],
    ["s005", 95],
  ]);
  const ch = buildChapters(scenes, starts, 100);
  assert.deepEqual(
    ch.map((c) => [c.start, c.title]),
    [
      [0, "Abertura"],
      [20, "Curto demais"],
    ],
    "capítulos com menos de 10 s são juntados e o último precisa de 10 s até o fim",
  );

  const long = "x".repeat(150);
  assert.ok(cleanTitle(long).length <= LIMITS.title);
  assert.equal(cleanTitle("Título <com> sinais"), "Título com sinais");

  const tags = cleanTags(["arte", "Arte", "pintura a óleo", "a,b", ...Array.from({ length: 80 }, (_, i) => `tag numero ${i}`)]);
  assert.equal(tags.filter((t) => t.toLowerCase() === "arte").length, 1);
  assert.ok(tagsLength(tags) <= LIMITS.tagsTotal, `tags ${tagsLength(tags)} > 500`);

  const credits = Array.from({ length: 120 }, (_, i) => ({
    title: `Imagem muito interessante número ${i} com um título bem comprido`,
    author: `Autor ${i}`,
    license: "CC BY-SA 4.0",
    licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0",
    sourceUrl: `https://commons.wikimedia.org/wiki/File:Imagem_${i}.jpg`,
  }));
  const desc = buildDescription({
    language: "pt-BR",
    intro: "Uma intro <teste>.",
    chapters: [
      { start: 0, title: "A" },
      { start: 30, title: "B" },
      { start: 90, title: "C" },
    ],
    product: { name: "Guia", url: "https://exemplo.com", pitch: "Leve o guia." },
    credits,
    hashtags: ["arte", "#pintura"],
  });
  assert.ok(desc.length <= LIMITS.description, `descrição com ${desc.length}`);
  assert.ok(desc.includes("0:00 A") && desc.includes("1:30 C"));
  assert.ok(desc.includes("👉 Guia: https://exemplo.com"));
  assert.ok(desc.includes("Créditos das imagens:"));
  assert.ok(!/[<>]/.test(desc));
  assert.ok(desc.trimEnd().endsWith("#arte #pintura"));
  const en = buildDescription({ language: "en-US", intro: "Intro.", chapters: [], product: null, credits: credits.slice(0, 2), hashtags: [] });
  assert.ok(en.includes("Image credits:") && en.includes("“Imagem muito"));
  assert.equal(cleanAuthor("Unknown authorUnknown author"), "Unknown author");
  assert.equal(cleanAuthor("JJ Harrison (https://www.jjharrison.com.au/)"), "JJ Harrison");
  assert.equal(cleanAuthor("davidgalestudios Camera location38° 53′ N Licensing This file is licensed https://x"), "davidgalestudios");
  assert.ok(cleanAuthor("a ".repeat(100)).length <= 81);
  const lit = buildDescription({ language: "pt-BR", intro: "Linha 1.\\n\\nLinha 2.", chapters: [], product: null, credits: [], hashtags: [] });
  assert.equal(lit, "Linha 1.\n\nLinha 2.", "\\n literal do Claude vira quebra de linha");
  // muitos créditos: os que exigem atribuição (CC BY) mantêm o link da fonte e vêm primeiro
  const mixed = buildDescription({
    language: "pt-BR",
    intro: "x".repeat(1500),
    chapters: [],
    product: null,
    credits: [
      ...Array.from({ length: 30 }, (_, i) => ({ title: "t".repeat(60), author: `PD ${i}`, license: "Public domain", licenseUrl: "", sourceUrl: `https://commons.wikimedia.org/wiki/File:${"p".repeat(60)}${i}.jpg` })),
      ...credits.slice(0, 15),
    ],
    hashtags: [],
  });
  assert.ok(mixed.length <= LIMITS.description);
  const credLines = mixed.split("\n").filter((l) => l.startsWith("• "));
  assert.ok(credLines[0].includes("CC BY-SA") && credLines[0].includes("https://"), credLines[0]);
  assert.ok(credLines.some((l) => l === "• PD 0 (Public domain)"));
  console.log("✔ funções de metadados (capítulos, títulos, tags, descrição)");
}

async function offlineRender(jobId: number) {
  const dir = jobDir(jobId);
  const presets: ThumbOptionInput[] = [
    { preset: "impacto", text: "Mais caro que ouro", highlight: "ouro", subText: "Ultramarino", bigNumber: "", leftLabel: "", rightLabel: "", accent: "#ffd400", imageScene: "s001", image2Scene: null },
    { preset: "minimalista", text: "A cor dos reis", highlight: "reis", subText: "história", bigNumber: "", leftLabel: "", rightLabel: "", accent: "#00e5ff", imageScene: "s002", image2Scene: null },
    { preset: "comparacao", text: "Pedra ou pigmento?", highlight: "pigmento", subText: "", bigNumber: "", leftLabel: "Pedra", rightLabel: "Pintura", accent: "#ff3b30", imageScene: "s001", image2Scene: "s004" },
    { preset: "numero", text: "Vezes o preço do ouro", highlight: "ouro", subText: "", bigNumber: "5x", leftLabel: "", rightLabel: "", accent: "#ff8a00", imageScene: "s003", image2Scene: null },
  ];
  const t0 = Date.now();
  await renderThumbnails(
    dir,
    presets.map((option, i) => ({ option, file: `tmp-test/thumb-${option.preset}-${i}.jpg` })),
    { log: console.log },
  );
  for (const p of presets.map((o, i) => path.join(dir, `tmp-test/thumb-${o.preset}-${i}.jpg`))) {
    const size = await mediaSize(p);
    assert.deepEqual(size, { width: 1280, height: 720 });
    assert.ok(fs.statSync(p).size <= MAX_THUMB_BYTES);
  }
  console.log(`✔ 4 presets renderizados em ${Math.round((Date.now() - t0) / 1000)} s → ${path.join(dir, "tmp-test")}`);
}

async function fullRun(jobId: number) {
  const job = getJob(jobId)!;
  if (job.stepsDone.includes("thumbnail")) redoFromStep(jobId, "thumbnail");
  else retryJob(jobId);
  const t0 = Date.now();
  const outcome = await runJob(jobId, new AbortController().signal, console.log);
  console.log(`Resultado: ${outcome} em ${Math.round((Date.now() - t0) / 1000)} s`);
  if (outcome !== "ready") {
    console.log(getJobLogs(jobId).slice(-10));
    throw new Error("O job não terminou.");
  }
  const v = getVideoByJob(jobId)!;
  const thumbs = readThumbs(jobDir(jobId))!;
  assert.equal(thumbs.options.length, 3);
  assert.equal(v.thumbnailOptions.length, 3);
  assert.ok(v.thumbnailPath && fs.existsSync(v.thumbnailPath));
  assert.equal(v.titleOptions.length, 3);
  assert.ok(v.title && v.title.length <= LIMITS.title);
  assert.ok(v.description && v.description.length <= LIMITS.description);
  assert.ok(v.tags.length >= 5 && tagsLength(v.tags) <= LIMITS.tagsTotal);
  console.log("\nTítulos:", v.titleOptions);
  console.log("Thumbnails:", thumbs.options.map((o) => `${o.preset}: “${o.text}” [${o.highlight}] img ${o.imageScene}`));
  console.log("Tags:", v.tags.join(", "));
  console.log("\n--- descrição ---\n" + v.description + "\n---");
  console.log("✔ thumbnail + metadados completos no job", jobId);
}

async function main() {
  unitTests();
  const jobId = Number(arg("job") ?? listJobs().find((j) => j.status === "ready")?.id);
  if (!jobId || !getJob(jobId)) throw new Error("Nenhum job pronto para testar (use --job <id>).");
  if (flag("offline")) await offlineRender(jobId);
  else await fullRun(jobId);
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error("✗", e);
    process.exit(1);
  },
);
