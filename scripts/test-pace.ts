// Teste da V2 Fase 23 (ritmo da história, escala 1–5) num banco e pasta TEMPORÁRIOS (não mexe em data/, sem Claude).
// Rode: npm run test:pace            (inclui 2 renderStill do vídeo: ritmo 1 e ritmo 5 com punch-in)
//       npm run test:pace -- --fast  (sem o renderStill)
// Cobre: perfis 1–5 (monotônicos), migração dos moldes antigos (calmo/médio/rápido → 2/3/4) no banco e na leitura,
// presets, prompt do roteiro (tamanho das cenas + marcar o ritmo de cada trecho), voz por cena (velocidade/tom/volume
// e respiro), efeitos sonoros (quantos e onde; trilha gerada pelo FFmpeg), props do render (ritmo 3 = props iguais às
// de antes, para o hash dos pedaços) e o Remotion com ritmo por cena.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const fast = process.argv.includes("--fast");
const repo = process.cwd();
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "genio-pace-"));
fs.symlinkSync(path.join(repo, "remotion"), path.join(tmp, "remotion"), "junction");
process.chdir(tmp); // lib/paths usa process.cwd()

let passed = 0;
const ok = (name: string) => {
  passed++;
  console.log(`  ✓ ${name}`);
};

async function main() {
  const pace = await import("../remotion/pace");
  const { EditStyleSchema, EDIT_PRESETS, PACES, emptyTemplate, defaultEditStyle } = await import("../lib/templateSchema");
  const { getDb } = await import("../lib/db");
  const { MIGRATIONS } = await import("../lib/schema");
  const { createTemplate, getTemplate } = await import("../lib/templates");
  const { sceneSizeLine, paceMarkLines } = await import("../worker/steps/script");
  const { voiceTuning, sceneGap } = await import("../worker/steps/voice");
  const { buildProps } = await import("../worker/steps/render");
  const { sfxCues, buildSfxTrack } = await import("../lib/sfx");
  const { mediaDuration } = await import("../lib/proc");
  type StepContext = import("../worker/context").StepContext;
  type Template = import("../lib/templates").Template;

  console.log("Perfis 1 a 5");
  const P = pace.PACE_LEVELS.map((l) => pace.PACE_PROFILES[l]);
  for (let i = 1; i < P.length; i++) {
    const [a, b] = [P[i - 1], P[i]];
    assert.ok(b.words[1] < a.words[1] && b.words[0] <= a.words[0], `cenas menores no ${b.level}`);
    assert.ok(b.gapSec < a.gapSec, "respiro menor");
    assert.ok(b.rateDelta > a.rateDelta && b.pitchHz > a.pitchHz, "voz mais rápida e aguda");
    assert.ok(b.fadeFrames < a.fadeFrames, "transição mais curta");
    assert.ok(b.motion > a.motion && b.sfxPerMinute > a.sfxPerMinute, "mais animação e efeitos");
  }
  assert.equal(pace.PACE_PROFILES[3].fadeFrames, 12);
  assert.equal(pace.PACE_PROFILES[3].rateDelta, 0);
  assert.equal(pace.PACE_PROFILES[3].motion, 1);
  assert.equal(PACES.length, 5);
  ok("cada nível acelera tudo (cenas, respiro, voz, transição, animação, efeitos); o 3 é o ritmo de antes");

  assert.equal(pace.migratePace("calmo"), 2);
  assert.equal(pace.migratePace("medio"), 3);
  assert.equal(pace.migratePace("rápido"), 4);
  assert.equal(pace.migratePace(5), 5);
  assert.equal(pace.migratePace(9), 5);
  assert.equal(pace.migratePace(0), 1);
  assert.equal(pace.migratePace("4"), 4);
  assert.equal(pace.migratePace(undefined), 3);
  assert.equal(pace.migratePace("lixo"), 3);
  assert.equal(pace.applyRate("+10%", 5), "+15%");
  assert.equal(pace.applyRate("-5%", 2), "-3%");
  assert.equal(pace.applyRate("+0%", -8), "-8%");
  assert.equal(pace.applyRate("+98%", 10), "+100%");
  assert.equal(pace.pitchString(-3), "-3Hz");
  assert.equal(pace.volumeString(0), "+0%");
  assert.equal(pace.scenePace({}, 2), 2);
  assert.equal(pace.scenePace({ pace: 5 }, 2), 5);
  ok("migração de texto → número, limites, velocidade/tom/volume no formato do edge-tts");

  console.log("Moldes");
  assert.equal(EditStyleSchema.parse({ ...defaultEditStyle(), pace: "rapido" }).pace, 4);
  assert.equal(EditStyleSchema.safeParse({ ...defaultEditStyle(), pace: 2.4 }).success, true);
  for (const p of EDIT_PRESETS) assert.ok(p.edit.pace >= 1 && p.edit.pace <= 5, p.id);
  assert.equal(EDIT_PRESETS.find((p) => p.id === "youtube-dinamico")!.edit.pace, 4);
  assert.equal(EDIT_PRESETS.find((p) => p.id === "documentario-classico")!.edit.pace, 2);

  const db = getDb();
  const a = createTemplate({ ...emptyTemplate(), name: "Calmo antigo" });
  const b = createTemplate({ ...emptyTemplate(), name: "Rápido antigo" });
  const c = createTemplate({ ...emptyTemplate(), name: "Médio antigo" });
  const d = createTemplate({ ...emptyTemplate(), name: "Novo", editStyle: { ...defaultEditStyle(), pace: 5 } });
  const setOld = (id: number, p: string) =>
    db.prepare("UPDATE templates SET edit_style = json_set(edit_style, '$.pace', ?) WHERE id = ?").run(p, id);
  setOld(a.id, "calmo");
  setOld(b.id, "rapido");
  setOld(c.id, "medio");
  // mesmo sem a migração, a leitura já entende o formato antigo
  assert.equal(getTemplate(a.id)!.editStyle.pace, 2);
  // roda a migração 11 de novo (como num banco da versão anterior)
  db.exec(MIGRATIONS[10]); // migração 11 (as seguintes não mexem no ritmo)
  const rawPace = (id: number) =>
    (db.prepare("SELECT json_extract(edit_style, '$.pace') AS p FROM templates WHERE id = ?").get(id) as { p: unknown }).p;
  assert.equal(rawPace(a.id), 2);
  assert.equal(rawPace(b.id), 4);
  assert.equal(rawPace(c.id), 3);
  assert.equal(rawPace(d.id), 5);
  assert.equal(getTemplate(b.id)!.editStyle.pace, 4);
  assert.equal(getTemplate(d.id)!.editStyle.pace, 5);
  ok("moldes antigos migrados no banco (calmo→2, médio→3, rápido→4); novos ficam como estão; presets em 1–5");

  console.log("Roteiro");
  assert.match(sceneSizeLine(1, false), /35 a 55 palavras/);
  assert.match(sceneSizeLine(5, false), /6 a 14 palavras/);
  assert.match(sceneSizeLine(3, true), /10 a 30 palavras/);
  const marks = paceMarkLines(3, false).join("\n");
  assert.match(marks, /entre 1 e 5/);
  assert.match(marks, /CLÍMAX/);
  assert.match(paceMarkLines(1, false).join("\n"), /entre 1 e 3/);
  assert.match(paceMarkLines(4, true).join("\n"), /entre 2 e 5/);
  ok("tamanho das cenas por nível e instrução para marcar o ritmo de cada trecho (acelera no clímax)");

  console.log("Voz");
  assert.deepEqual(voiceTuning("+10%", pace.PACE_PROFILES[5]), { rate: "+20%", pitch: "+4Hz", volume: "+10%" });
  assert.deepEqual(voiceTuning("+0%", pace.PACE_PROFILES[3]), { rate: "+0%", pitch: "+0Hz", volume: "+0%" });
  assert.equal(sceneGap({}, 3), 0.45);
  assert.equal(sceneGap({ pace: 5 }, 3), pace.PACE_PROFILES[5].gapSec);
  assert.equal(sceneGap({}, 1), pace.PACE_PROFILES[1].gapSec);
  ok("cada cena fala na velocidade/tom/volume do seu ritmo; respiro do ritmo (3 = igual ao de antes)");

  console.log("Efeitos sonoros");
  const mk = (n: number, every: number, p?: (i: number) => number) =>
    Array.from({ length: n }, (_, i) => ({ startSec: i * every, chapterIndex: Math.floor(i / 10), ...(p ? { pace: p(i) } : {}) }));
  assert.equal(sfxCues(mk(60, 5), 1).length, 0, "ritmo 1 não tem efeitos");
  const calm = sfxCues(mk(60, 5), 2).length;
  const mid = sfxCues(mk(60, 5), 3).length;
  const fastC = sfxCues(mk(60, 5), 5).length;
  assert.ok(calm < mid && mid < fastC, `${calm} < ${mid} < ${fastC}`);
  assert.ok(fastC <= 5 * 7 + 1, "respeita o máximo por minuto");
  // trecho que acelera (clímax) ganha impacto
  const climax = sfxCues(mk(30, 4, (i) => (i >= 20 ? 5 : 3)), 3);
  assert.ok(climax.some((c) => c.kind === "impact" && c.atSec >= 79), "impacto quando acelera");
  const cues = sfxCues(mk(6, 2, () => 5), 5);
  const out = path.join(tmp, "sfx.wav");
  const track = await buildSfxTrack(cues, 12, out);
  assert.ok(track && fs.existsSync(out));
  assert.ok(Math.abs((await mediaDuration(out)) - 12) < 0.1, "trilha com a duração do vídeo");
  assert.equal(await buildSfxTrack([], 12, path.join(tmp, "none.wav")), null);
  ok(`quantidade cresce com o ritmo (${calm} / ${mid} / ${fastC} em 5 min), impacto no clímax, trilha gerada pelo FFmpeg`);

  console.log("Props do render");
  const dir = path.join(tmp, "job");
  const w = (f: string, data: unknown) => {
    fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
    fs.writeFileSync(path.join(dir, f), JSON.stringify(data));
  };
  w("scenes.json", {
    title: "T",
    language: "pt-BR",
    chapters: [{ title: "C" }],
    scenes: [
      { id: "s001", chapterIndex: 0, chapterTitle: "C", narration: "Calma.", visual: { type: "text_card", searchTerms: [], heading: "Era uma vez" } },
      { id: "s002", chapterIndex: 0, chapterTitle: "C", narration: "Agora!", pace: 5, visual: { type: "stat", searchTerms: [], statValue: "97%", statLabel: "clímax" } },
    ],
  });
  w("timeline.json", {
    fps: 30,
    totalFrames: 120,
    durationSec: 4,
    scenes: [
      { id: "s001", startFrame: 0, durationInFrames: 60, audioSec: 1.5, audioFile: "audio/s001.mp3" },
      { id: "s002", startFrame: 60, durationInFrames: 60, audioSec: 1.5, audioFile: "audio/s002.mp3" },
    ],
  });
  w("visuals.json", {});
  w("subtitles.json", []);
  const tpl = getTemplate(c.id)!;
  const ctxFor = (t: Template) => ({ dir, template: t, style: "documentario", format: "long", job: { id: 1 } }) as unknown as StepContext;
  const p3 = buildProps(ctxFor(tpl), "http://x");
  // (Fase 24: o movimento "dynamics" entra quando ligado — padrão 2 — e não tem relação com o ritmo)
  const { dynamics: _dyn, ...p3edit } = p3.edit ?? {};
  void _dyn;
  assert.deepEqual(p3edit, { transition: tpl.editStyle.transition, zoom: tpl.editStyle.zoom, link: true }, "ritmo 3: edit igual ao de antes");
  assert.ok(!("pace" in p3.scenes[0]));
  assert.equal(p3.scenes[1].pace, 5);
  const p1 = buildProps(ctxFor({ ...tpl, editStyle: { ...tpl.editStyle, pace: 1 } }), "http://x");
  assert.equal(p1.edit?.pace, 1);
  ok("ritmo base nas props só fora do 3 (pedaços antigos mantêm o hash); ritmo marcado na cena vai junto");

  console.log("Mixagem final (voz + música + efeitos)");
  const { ffmpeg } = await import("../lib/proc");
  const { mixAudio } = await import("../worker/steps/render");
  const silent = path.join(dir, "silent.mp4");
  await ffmpeg(["-y", "-f", "lavfi", "-i", "color=c=black:s=320x180:r=30:d=4", "-c:v", "libx264", "-pix_fmt", "yuv420p", silent]);
  await ffmpeg(["-y", "-f", "lavfi", "-i", "sine=f=220:d=4:r=48000", "-ac", "1", path.join(dir, "narration.wav")]);
  const logs: string[] = [];
  const mixCtx = {
    ...ctxFor({ ...tpl, editStyle: { ...tpl.editStyle, pace: 5, musicVolume: 0.2 } }),
    signal: new AbortController().signal,
    log: (m: string) => logs.push(m),
  } as unknown as StepContext;
  const noMusic = path.join(dir, "mix-sem-musica.mp4");
  await mixAudio(mixCtx, silent, noMusic, 4);
  assert.ok(Math.abs((await mediaDuration(noMusic)) - 4) < 0.2);
  assert.ok(logs.some((l) => /Efeitos sonoros do ritmo: .*impacto/.test(l)), logs.join(" | "));
  fs.mkdirSync(path.join(tmp, "assets", "music"), { recursive: true });
  await ffmpeg(["-y", "-f", "lavfi", "-i", "sine=f=440:d=8", path.join(tmp, "assets", "music", "faixa.mp3")]);
  fs.rmSync(path.join(dir, "sfx.wav"), { force: true });
  const withMusic = path.join(dir, "mix-com-musica.mp4");
  await mixAudio(mixCtx, silent, withMusic, 4);
  assert.ok(Math.abs((await mediaDuration(withMusic)) - 4) < 0.2);
  assert.ok(logs.some((l) => l.startsWith("Música: faixa.mp3")));
  ok("o FFmpeg mistura voz + efeitos (com e sem música de fundo) na duração certa");

  if (!fast) {
    console.log("renderStill (ritmo 1 e ritmo 5 com punch-in)");
    const { renderStill, selectComposition } = await import("@remotion/renderer");
    const { getBundle } = await import("../lib/remotion");
    const serveUrl = await getBundle((m) => console.log(`    ${m}`));
    const outDir = path.join(repo, "data", "cache", "pace-test");
    fs.mkdirSync(outDir, { recursive: true });
    for (const [name, props, frame] of [
      ["ritmo1-transicao", { ...p1, scenes: p1.scenes.map((s) => ({ ...s, pace: undefined })) }, 70],
      ["ritmo5-punch", p3, 62],
    ] as const) {
      const comp = await selectComposition({ serveUrl, id: "Main", inputProps: props, logLevel: "error" });
      const output = path.join(outDir, `${name}.jpg`);
      await renderStill({ composition: comp, serveUrl, inputProps: props, frame, output, imageFormat: "jpeg", logLevel: "error", chromiumOptions: { gl: "angle" } });
      assert.ok(fs.statSync(output).size > 10_000, output);
    }
    ok(`2 quadros renderizados em ${outDir}`);
  }

  console.log(`\nOK — ${passed} grupos de verificações passaram.`);
}

main()
  .then(() => {
    process.chdir(repo);
    fs.unlinkSync(path.join(tmp, "remotion"));
    try {
      fs.rmSync(tmp, { recursive: true, force: true });
    } catch {
      /* banco temporário ainda aberto no Windows */
    }
    process.exit(0);
  })
  .catch((e) => {
    console.error(e);
    try {
      fs.unlinkSync(path.join(tmp, "remotion"));
    } catch {
      /* já removido */
    }
    process.exit(1);
  });
