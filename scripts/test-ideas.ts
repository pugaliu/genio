// Teste da caçada de ideias (Fase 3). Rode: npm run test:ideas
// --live faz a caçada de verdade ("cace 10 ideias do nicho aquarismo em inglês"):
//   precisa da chave na Config, gasta 1 chamada do Claude e ~100–300 unidades de cota.
import assert from "node:assert/strict";
import { filterCandidates, huntIdeas, IdeaParamsSchema, normalizeQueryText, paramsHash, type IdeaParams } from "../lib/ideas";
import { channelAverageViews, outlierScore, sortByOutlier } from "../lib/outlier";
import { getApiKey, getQuotaUsed, parseIsoDuration, quotaDay, type VideoInfo } from "../lib/youtube";

const live = process.argv.includes("--live");

const baseParams: IdeaParams = {
  queries: ["aquarium setup"],
  language: "en",
  regionCode: null,
  publishedWithinDays: 365,
  count: 10,
  minDurationMinutes: 8,
  maxDurationMinutes: null,
  order: "viewCount",
  minViews: 10000,
  summary: "teste",
};

function video(over: Partial<VideoInfo>): VideoInfo {
  return {
    id: "x",
    title: "t",
    description: "",
    channelId: "c",
    channelTitle: "C",
    publishedAt: "2026-01-01T00:00:00Z",
    thumbnailUrl: null,
    language: null,
    durationSec: 900,
    views: 50000,
    likes: null,
    comments: null,
    liveBroadcast: false,
    ...over,
  };
}

async function main() {
  // 1) Duração ISO 8601
  assert.equal(parseIsoDuration("PT15M33S"), 933);
  assert.equal(parseIsoDuration("PT1H2M3S"), 3723);
  assert.equal(parseIsoDuration("P1DT1H"), 90000);
  assert.equal(parseIsoDuration("PT45S"), 45);
  assert.equal(parseIsoDuration("P0D"), 0);
  assert.equal(parseIsoDuration(""), 0);
  console.log("✓ duração ISO 8601");

  // 2) Pontuação outlier
  assert.equal(channelAverageViews(1_000_000, 100), 10_000);
  assert.equal(channelAverageViews(0, 10), null);
  assert.equal(channelAverageViews(1000, 0), null);
  assert.equal(outlierScore(250_000, 10_000), 25);
  assert.equal(outlierScore(null, 10_000), null);
  assert.equal(outlierScore(5, null), null);
  const sorted = sortByOutlier([
    { score: 2, views: 10 },
    { score: null, views: 999 },
    { score: 30, views: 5 },
    { score: 2, views: 50 },
  ]);
  assert.deepEqual(sorted.map((s) => [s.score, s.views]), [[30, 5], [2, 50], [2, 10], [null, 999]]);
  console.log("✓ pontuação outlier e ordenação");

  // 3) Filtros
  const vids = [
    video({ id: "ok" }),
    video({ id: "short", durationSec: 50 }),
    video({ id: "few", views: 500 }),
    video({ id: "hidden", views: null }),
    video({ id: "live", liveBroadcast: true }),
    video({ id: "pt", language: "pt-BR" }),
    video({ id: "en-us", language: "en-US" }),
  ];
  assert.deepEqual(filterCandidates(vids, baseParams).map((v) => v.id), ["ok", "en-us"]);
  assert.deepEqual(filterCandidates([video({ id: "long", durationSec: 4000 })], { ...baseParams, maxDurationMinutes: 60 }).map((v) => v.id), []);
  console.log("✓ filtros (duração, views, ao vivo, idioma)");

  // 4) Parâmetros: validação, hash estável (resumo não muda o hash), texto normalizado
  assert.ok(IdeaParamsSchema.safeParse(baseParams).success);
  assert.ok(!IdeaParamsSchema.safeParse({ ...baseParams, language: "eng" }).success);
  assert.ok(!IdeaParamsSchema.safeParse({ ...baseParams, queries: [] }).success);
  assert.equal(paramsHash(baseParams), paramsHash({ ...baseParams, summary: "outro" }));
  assert.notEqual(paramsHash(baseParams), paramsHash({ ...baseParams, count: 11 }));
  assert.equal(normalizeQueryText("  Cace  10 IDEIAS "), "cace 10 ideias");
  assert.match(quotaDay(), /^\d{4}-\d{2}-\d{2}$/);
  console.log("✓ parâmetros e cache (hash)");

  if (!live) {
    console.log("\n(Use --live para a caçada de verdade.)");
    return;
  }

  // 5) Caçada real
  assert.ok(getApiKey(), "Cole a chave da YouTube Data API na Config antes do --live.");
  const text = "cace 10 ideias do nicho aquarismo em inglês";
  const q0 = getQuotaUsed();
  const t0 = Date.now();
  const r1 = await huntIdeas(text, { refresh: true });
  const q1 = getQuotaUsed();
  console.log(`\nCaçada: ${((Date.now() - t0) / 1000).toFixed(1)} s, cota +${q1 - q0}, parâmetros ${r1.fromCache.params ? "do cache" : "do Claude"}`);
  console.log("Parâmetros:", JSON.stringify(r1.search.params));
  assert.ok(r1.ideas.length > 0, "nenhuma ideia encontrada");
  assert.ok(r1.ideas.length <= r1.search.params.count);
  for (let i = 1; i < r1.ideas.length; i++) assert.ok((r1.ideas[i - 1].score ?? -1) >= (r1.ideas[i].score ?? -1), "não está ordenado");
  for (const i of r1.ideas)
    console.log(
      `  ${String(i.score ?? "?").padStart(7)}×  ${String(i.views).padStart(9)} views  ${Math.round((i.durationSec ?? 0) / 60)} min  ${i.title.slice(0, 60)} — ${i.channelTitle}`,
    );

  // mesmo texto de novo → cache total (sem Claude, sem cota)
  const r2 = await huntIdeas(text);
  assert.ok(r2.fromCache.params && r2.fromCache.results, "a segunda busca deveria vir do cache");
  assert.equal(getQuotaUsed(), q1, "o cache não deveria gastar cota");
  assert.deepEqual(r2.ideas.map((i) => i.id), r1.ideas.map((i) => i.id));
  console.log("✓ segunda busca veio do cache (0 cota, 0 Claude)");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
