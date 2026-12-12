// Teste da Fase 30 (títulos inteligentes). Rode: npm run test:titles
//   sem Claude: filtro de repetição, estilo do molde, leitura do CTR no Studio, regra aprendida e diagnóstico
//               dos títulos que já existem (quantos repetem a abertura/estrutura de um título anterior);
//   --live --jobs 33,34,38: gera de novo SÓ os metadados desses vídeos prontos (1 chamada cada, nada é gravado)
//               e mostra os títulos de antes e de depois lado a lado.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { getDb } from "../lib/db";
import { getJob, jobDir } from "../lib/jobs";
import { getTemplate } from "../lib/templates";
import { parseReach } from "../lib/titleStats";
import {
  applyTitleStyle,
  nicheOutlierTitles,
  openingOf,
  pickTitles,
  prefixOf,
  recentChannelTitles,
  repetitionReason,
  similarity,
  titleRuleText,
} from "../lib/titles";
import { buildMetadataPrompt, generateMetadata, type MetadataFile } from "../worker/steps/metadata";

const arg = (n: string) => {
  const i = process.argv.indexOf(`--${n}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
};

function unit() {
  // abertura / estrutura / semelhança
  assert.equal(openingOf("História de Suspense na Fazenda: a Voz que Imita"), "historia suspense fazenda");
  assert.equal(prefixOf("História de Suspense na Fazenda: a Voz que Imita"), "historia de suspense na fazenda");
  assert.equal(prefixOf("O Espantalho Viu Tudo — e ninguém acreditou"), "o espantalho viu tudo");
  assert.equal(prefixOf("Sem estrutura nenhuma aqui"), "");
  assert.ok(similarity("A Luz do Poço Seco na fazenda", "a luz do poço seco") > 0.5);
  const recent = ["História de Suspense na Fazenda: o Sino que Tocou Sozinho em 1987", "Sino do Celeiro: a Noite em que o Espantalho Viu Tudo"];
  assert.match(repetitionReason("História de Suspense na Fazenda: a Voz que Imita Quem Você Ama", recent) ?? "", /abertura|estrutura/);
  assert.match(repetitionReason("Sino do Celeiro: outra coisa totalmente diferente", recent) ?? "", /estrutura|abertura/);
  assert.equal(repetitionReason("Ele contou o gado duas vezes. Sobrou uma rês.", recent), null);
  console.log("✓ abertura, estrutura e semelhança");

  // estilo do molde
  const st = { maxLength: 70, caps: "uma-palavra", emojis: "nao" } as const;
  assert.equal(applyTitleStyle("NUNCA abra o POÇO SECO 😱👻", st), "NUNCA abra o Poço Seco");
  assert.equal(applyTitleStyle("O que vi às 3:33 da manhã 😱", { ...st, emojis: "um" }), "O que vi às 3:33 da manhã 😱");
  assert.equal(applyTitleStyle("FBI e EUA na FAZENDA", { ...st, caps: "nenhuma" }), "FBI e EUA na Fazenda");
  console.log("✓ estilo (maiúsculas e emojis)");

  // filtro: escolhe 3, descarta repetidos e longos, completa com plano B se precisar
  const cands = [
    { title: "História de Suspense na Fazenda: a Voz que Imita", angle: "curiosidade" },
    { title: "Ninguém na fazenda conta o gado duas vezes — e eu sei por quê", angle: "primeira-pessoa" },
    { title: "x".repeat(90), angle: "numero" },
    { title: "Às 3:33 o cachorro ficou de pé na porta do celeiro", angle: "numero" },
    { title: "A rês que sobrava todo dia na contagem", angle: "conflito" },
    { title: "A rês que sobrava toda noite na contagem do gado", angle: "conflito" },
  ];
  const r = pickTitles(cands, recent, st, 3);
  assert.equal(r.chosen.length, 3);
  assert.ok(!r.chosen.some((c) => c.title.startsWith("História de Suspense")));
  assert.ok(r.rejected.some((x) => /longo/.test(x.reason)));
  assert.ok(r.rejected.some((x) => /quase igual|abertura/.test(x.reason)), "o 2º título da rês repete o 1º");
  const few = pickTitles(cands.slice(0, 2), recent, st, 3);
  assert.ok(few.chosen.some((c) => c.relaxed), "completa com o plano B quando sobram menos de 3");
  console.log("✓ filtro de repetição, tamanho e plano B");

  // leitura do CTR (aba Alcance do vídeo no Studio)
  const pt = "Alcance\nImpressões\n12.345\nTaxa de cliques de impressões\n6,8%\nVisualizações\n1,2 mil\n";
  assert.deepEqual(parseReach(pt, "pt-BR"), { impressions: 12345, ctr: 6.8, views: 1200 });
  const en = "Reach\nImpressions\n12,345\nImpressions click-through rate\n6.8%\nViews\n1.2K\n";
  assert.deepEqual(parseReach(en, "en"), { impressions: 12345, ctr: 6.8, views: 1200 });
  console.log("✓ leitura de impressões/CTR/views (pt e en)");

  // regra aprendida
  const rule = titleRuleText({
    metric: "ctr",
    stats: [
      { angle: "conflito", videos: 3, avgCtr: 7.2, avgViews: null },
      { angle: "numero", videos: 2, avgCtr: 5.1, avgViews: null },
      { angle: "pergunta", videos: 2, avgCtr: 2.3, avgViews: null },
    ],
  });
  assert.ok(rule?.startsWith("📊 Títulos:") && /conflito/.test(rule) && /evite pergunta/.test(rule));
  assert.equal(titleRuleText({ metric: null, stats: [] }), null);
  console.log("✓ regra “📊 Títulos” a partir do CTR por ângulo");
}

/** Diagnóstico dos títulos que já existem: em ordem de criação, quantos repetem um dos 10 anteriores do mesmo molde. */
function diagnose() {
  const rows = getDb()
    .prepare("SELECT v.id, v.title, j.template_id AS tpl FROM videos v JOIN jobs j ON j.id = v.job_id WHERE v.title IS NOT NULL ORDER BY v.id")
    .all() as { id: number; title: string; tpl: number }[];
  const byTpl = new Map<number, string[]>();
  let rep = 0;
  console.log("\nTítulos atuais (antes) — repetição em relação aos 10 anteriores do mesmo molde:");
  for (const r of rows) {
    const prev = (byTpl.get(r.tpl) ?? []).slice(-10);
    const why = repetitionReason(r.title, prev);
    if (why) rep++;
    console.log(`  ${why ? "✗" : "✓"} “${r.title}”${why ? `  ← ${why}` : ""}`);
    byTpl.set(r.tpl, [...(byTpl.get(r.tpl) ?? []), r.title]);
  }
  console.log(`  → ${rep} de ${rows.length} títulos repetem a abertura/estrutura de um título anterior.`);
}

async function live(jobIds: number[]) {
  for (const id of jobIds) {
    const job = getJob(id);
    const t = job?.templateId ? getTemplate(job.templateId) : null;
    if (!job || !t) {
      console.log(`job ${id}: não encontrado`);
      continue;
    }
    const dir = jobDir(id);
    const before = JSON.parse(fs.readFileSync(path.join(dir, "metadata.json"), "utf8")) as MetadataFile;
    const recent = recentChannelTitles({ templateId: t.id, channelId: t.channelId, excludeJobId: id });
    const niche = nicheOutlierTitles({ dir, ideaId: job.ideaId, templateId: t.id });
    const { prompt } = buildMetadataPrompt({ dir, template: t, format: job.format, jobId: id, ideaId: job.ideaId });
    console.log(`\n═══ job ${id} · ${t.name} · ${niche.length} títulos outliers do nicho · ${recent.length} últimos do canal · prompt ${prompt.length} caracteres`);
    const t0 = Date.now();
    const after = await generateMetadata({ dir, template: t, format: job.format, jobId: id, ideaId: job.ideaId });
    console.log(`  (1 chamada, ${Math.round((Date.now() - t0) / 1000)} s)`);
    console.log("  ANTES:");
    for (const x of before.titles) console.log(`    ${repetitionReason(x, recent) ? "✗" : "✓"} “${x}”${repetitionReason(x, recent) ? `  ← ${repetitionReason(x, recent)}` : ""}`);
    console.log("  DEPOIS:");
    after.titles.forEach((x, i) => console.log(`    ✓ “${x}”  [${after.titleAngles?.[i]}] (${x.length} car.)${after.titleCandidates?.chosen[i]?.promise ? ` — cumpre: ${after.titleCandidates.chosen[i].promise}` : ""}`));
    const rej = after.titleCandidates?.rejected ?? [];
    if (rej.length) console.log(`  descartados pelo filtro: ${rej.map((x) => `“${x.title}” (${x.reason})`).join(" · ")}`);
    for (const x of after.titles) assert.equal(repetitionReason(x, recent), null, `“${x}” repete um título do canal`);
    assert.ok(after.titles.length >= 3, "3 títulos");
    assert.ok(after.titles.every((x) => x.length <= t.titleStyle.maxLength), "dentro do tamanho máximo");
  }
}

async function main() {
  unit();
  diagnose();
  if (process.argv.includes("--live")) {
    const ids = (arg("jobs") ?? "")
      .split(",")
      .map(Number)
      .filter((n) => n > 0);
    await live(ids);
    console.log("\n✓ títulos novos: 3 por vídeo, nenhum repete abertura/estrutura dos últimos títulos do canal, dentro do tamanho");
  } else console.log("\n(Use --live --jobs 33,34,38 para gerar de novo os títulos desses vídeos e comparar — 1 chamada cada, nada é gravado.)");
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e);
    process.exit(1);
  },
);
