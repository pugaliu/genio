// Teste da Fase 28 (thumbnails com contexto) num banco e pasta TEMPORÁRIOS (não mexe em data/).
// Rode: npm run test:thumb-refs   (offline: nada de Claude, nada de cota; o "download" e a "busca" são simulados)
// Cobre: referências vindas da ideia + mesma caçada + caçadas do molde (outliers primeiro, máx. 2 por canal, sem
// descartadas), busca pelo nicho quando falta (cache de 7 dias), download com cache (miniatura apagada fica de fora),
// grade R1…Rn, retomada, linhas do prompt, padrão salvo, filtro de cópia e o campo do molde.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "genio-thumbrefs-"));
process.chdir(tmp); // lib/paths usa process.cwd()

async function main() {
  const { getDb } = await import("../lib/db");
  const { ffmpeg, mediaSize } = await import("../lib/proc");
  const refsLib = await import("../lib/thumbReferences");
  const { dropCopies } = await import("../worker/steps/thumbnail");
  const { ThumbnailStyleSchema, emptyTemplate } = await import("../lib/templateSchema");
  type Candidate = import("../lib/ideas").Candidate;
  type IdeaParams = import("../lib/ideas").IdeaParams;
  const db = getDb();

  // ───────── banco: 2 caçadas, ideias, 1 molde com 2 jobs ─────────
  const search = (q: string) =>
    Number(db.prepare("INSERT INTO idea_searches (query_text, params_json, params_hash, market) VALUES (?, '{}', ?, 'gringo')").run(q, q).lastInsertRowid);
  const s1 = search("aquarismo");
  const s2 = search("aquarios plantados");
  const idea = (searchId: number, vid: string, score: number | null, channel: string, status = "new") =>
    Number(
      db
        .prepare(
          "INSERT INTO ideas (search_id, youtube_video_id, title, channel_youtube_id, channel_title, views, outlier_score, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        )
        .run(searchId, vid, `Title of ${vid}`, channel, channel, 100_000, score, status).lastInsertRowid,
    );
  const source = idea(s1, "srcVideo01", 1.1, "chA"); // a ideia do vídeo: entra primeiro mesmo com pontuação baixa
  idea(s1, "bigOutlr01", 40, "chB");
  idea(s1, "bigOutlr02", 30, "chB");
  idea(s1, "bigOutlr03", 20, "chB"); // 3º do mesmo canal: fica de fora
  idea(s1, "discard001", 99, "chC", "discarded"); // descartada: fora
  idea(s1, "lowScore01", 0.5, "chD"); // não é outlier: só entra se faltar
  idea(s2, "otherSrch1", 12, "chE");
  const other = idea(s2, "otherSrch2", 8, "chF");
  const tpl = Number(
    db.prepare("INSERT INTO templates (name, niche, language) VALUES ('Aquários', 'aquarismo', 'en')").run().lastInsertRowid,
  );
  db.prepare("INSERT INTO jobs (idea_id, template_id, status) VALUES (?, ?, 'queued')").run(source, tpl);
  db.prepare("INSERT INTO jobs (idea_id, template_id, status) VALUES (?, ?, 'ready')").run(other, tpl);

  const refs = refsLib.referencesFromDb({ ideaId: source, templateId: tpl });
  assert.deepEqual(
    refs.map((r) => r.videoId),
    ["srcVideo01", "bigOutlr01", "bigOutlr02", "otherSrch1", "otherSrch2", "lowScore01"],
    "ordem: ideia, outliers da caçada, outliers do molde, depois o resto",
  );
  assert.deepEqual(refs.map((r) => r.source), ["ideia", "caçada", "caçada", "molde", "molde", "caçada"]);
  assert.equal(refsLib.referencesFromDb({ ideaId: null, templateId: null }).length, 0);
  assert.deepEqual(
    refsLib.referencesFromDb({ ideaId: null, templateId: tpl }).map((r) => r.videoId),
    ["bigOutlr01", "bigOutlr02", "otherSrch1", "otherSrch2", "srcVideo01", "lowScore01"],
    "sem ideia (tema livre): caçadas do molde",
  );
  console.log("✓ referências do banco: ideia + mesma caçada + caçadas do molde, outliers primeiro, 2 por canal, sem descartadas");

  // ───────── busca pelo nicho (simulada) com cache ─────────
  let calls = 0;
  let lastParams: IdeaParams | null = null;
  const fakeCand = (id: string, score: number, ch: string): Candidate => ({
    video: {
      id,
      title: `Niche ${id}`,
      description: "",
      channelId: ch,
      channelTitle: ch,
      publishedAt: "",
      thumbnailUrl: null,
      language: "en",
      durationSec: 900,
      views: 500_000,
      likes: null,
      comments: null,
      liveBroadcast: false,
    },
    channelAvg: 10_000,
    subscribers: 1000,
    channelVideoCount: 10,
    channelCountry: "US",
    score,
    views: 500_000,
  });
  const fetcher = async (p: IdeaParams) => {
    calls++;
    lastParams = p;
    return { candidates: [fakeCand("nicheVid01", 50, "n1"), fakeCand("nicheVid02", 9, "n2"), fakeCand("nicheVid03", 3, "n3")], quotaUnits: 102, total: 3 };
  };
  const niche1 = await refsLib.referencesFromNiche({ niche: "aquascaping", language: "en" }, { fetcher });
  assert.equal(calls, 1);
  assert.deepEqual(niche1.map((r) => r.videoId), ["nicheVid01", "nicheVid02", "nicheVid03"]);
  assert.ok(niche1.every((r) => r.source === "nicho"));
  const lp = lastParams as unknown as IdeaParams;
  assert.deepEqual(lp.queries, ["aquascaping"]);
  assert.equal(lp.market, "gringo", "mercado padrão é gringo");
  assert.deepEqual(lp.excludeCountries, ["BR", "PT"]);
  await refsLib.referencesFromNiche({ niche: "aquascaping", language: "en" }, { fetcher });
  assert.equal(calls, 1, "2ª vez vem do cache (sem cota)");
  assert.deepEqual(await refsLib.referencesFromNiche({ niche: "", language: "en" }, { fetcher }), [], "molde sem nicho: nada");
  console.log("✓ busca pelo nicho quando falta referência (mercado gringo, cache de 7 dias)");

  // ───────── download (simulado) + grade + retomada ─────────
  const jpg = path.join(tmp, "src.jpg");
  await ffmpeg(["-f", "lavfi", "-i", "testsrc2=s=320x180", "-frames:v", "1", "-q:v", "2", jpg]);
  const jpgBuf = fs.readFileSync(jpg);
  let downloads = 0;
  const download = async (url: string) => {
    downloads++;
    if (url.includes("otherSrch2")) return Buffer.alloc(500); // apagado: cinza minúsculo
    if (url.includes("lowScore01")) return null; // erro de rede
    assert.match(url, /^https:\/\/i\.ytimg\.com\/vi\/[\w-]+\/mqdefault\.jpg$/);
    return jpgBuf;
  };
  const got = await refsLib.downloadRefThumbs(refs, download);
  assert.deepEqual(got.map((g) => g.ref.videoId), ["srcVideo01", "bigOutlr01", "bigOutlr02", "otherSrch1"]);
  const before = downloads;
  await refsLib.downloadRefThumbs(refs.slice(0, 2), download);
  assert.equal(downloads, before, "miniaturas em cache não baixam de novo");

  const jobDir = path.join(tmp, "job");
  fs.mkdirSync(jobDir, { recursive: true });
  const logs: string[] = [];
  const prepared = await refsLib.prepareReferences(
    jobDir,
    { ideaId: source, templateId: tpl, niche: "aquascaping", language: "en" },
    { log: (m) => logs.push(m), download, fetcher },
  );
  assert.ok(prepared, "referências preparadas");
  // banco deu 6 (< REF_ENOUGH) → completa com o nicho; 2 falham no download
  assert.deepEqual(
    prepared.refs.map((r) => r.videoId),
    ["srcVideo01", "bigOutlr01", "bigOutlr02", "otherSrch1", "nicheVid01", "nicheVid02", "nicheVid03"],
  );
  const size = await mediaSize(prepared.sheet);
  assert.ok(size && size.width > 1000, `grade R1…R7: ${JSON.stringify(size)}`);
  const saved = refsLib.readReferences(jobDir);
  assert.equal(saved?.refs.length, 7);
  refsLib.saveReferencePattern(jobDir, "Rosto em close, 3 palavras amarelas.");
  assert.equal(refsLib.readReferences(jobDir)?.pattern, "Rosto em close, 3 palavras amarelas.");
  const again = await refsLib.prepareReferences(jobDir, { ideaId: source, templateId: tpl, niche: "x", language: "en" }, { download: async () => assert.fail("não deveria baixar") });
  assert.equal(again?.refs.length, 7, "retomada reaproveita a grade");

  // poucas referências → sem grade (a thumbnail segue como antes)
  const few = await refsLib.prepareReferences(
    path.join(tmp, "job2"),
    { ideaId: null, templateId: null, niche: "", language: "en" },
    { log: (m) => logs.push(m), download, fetcher },
  );
  assert.equal(few, null);
  assert.ok(logs.some((l) => /Sem thumbnails de referência/.test(l)));
  console.log("✓ download com cache, grade R1…Rn, padrão salvo, retomada e sem referências quando faltam");

  // ───────── prompt e anti-cópia ─────────
  const lines = refsLib.referencePromptLines(prepared.refs).join("\n");
  assert.match(lines, /R1: “Title of srcVideo01”/);
  assert.match(lines, /R5: “Niche nicheVid01” — 50× a média do canal/);
  assert.match(lines, /NUNCA cópia/);
  assert.match(lines, /referencePattern/);
  assert.match(refsLib.referencePromptLines(prepared.refs, "a grade anexada")[0], /VEJA a grade anexada/);
  assert.deepEqual(refsLib.referencePromptLines([]), []);

  const titled = [{ ...prepared.refs[0], title: "The SECRET Nobody Tells You About Aquariums" }];
  assert.ok(refsLib.copiesReference("secret nobody tells", titled), "3+ palavras seguidas do título = cópia");
  assert.ok(refsLib.copiesReference("The secret nobody tells you!", titled));
  assert.equal(refsLib.copiesReference("SECRET", titled), null, "1 palavra não é cópia");
  assert.equal(refsLib.copiesReference("nobody secret tells", titled), null, "fora de ordem não é cópia");
  const kept = dropCopies([{ text: "secret nobody tells" }, { text: "FISH DIED OVERNIGHT" }], titled);
  assert.deepEqual(kept.map((o) => o.text), ["FISH DIED OVERNIGHT"]);
  assert.equal(dropCopies([{ text: "secret nobody tells" }], titled).length, 1, "se todas copiam, fica uma (não trava)");
  console.log("✓ prompt das referências (inspiração, nunca cópia) e opção que copia o título é descartada");

  // ───────── molde ─────────
  const base = emptyTemplate();
  assert.equal(base.thumbnailStyle.references, true, "ligado por padrão");
  const parsed = ThumbnailStyleSchema.safeParse({ preset: "impacto", notes: "" });
  assert.ok(parsed.success && parsed.data.references === true, "molde antigo sem o campo = ligado");
  assert.equal(ThumbnailStyleSchema.parse({ preset: "impacto", notes: "", references: false }).references, false);
  console.log("✓ molde: “Aprender com as thumbnails de sucesso do nicho” ligado por padrão");

  console.log("\nFase 28 (thumbnails com contexto): tudo certo.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => {
    try {
      process.chdir(os.tmpdir());
      fs.rmSync(tmp, { recursive: true, force: true });
    } catch {}
  });
