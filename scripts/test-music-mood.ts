// Teste da V2 Fase 21 (música por clima) num banco e pasta TEMPORÁRIOS (não mexe em data/ nem em assets/, sem Claude).
// Rode: npm run test:music   (~1 min: gera 2 trilhas e mixa um vídeo de 80 s sem imagem)
// Cobre: roteiro (clima por capítulo no esquema e no prompt), trechos de clima (herança, junção, trecho curto),
// fonte de cada trecho (subpasta do clima → soltas → gerada; "pasta"/"gerada"/"nenhuma"), mixagem com troca de
// música no início do capítulo e transição sem buraco, medidas do som (andamento, brilho), sugestão de clima pelo
// nome e pelo som, procurar/importar (copia de fora, move de dentro, já importada), entrada, Claude falso.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const repo = process.cwd();
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "genio-music-"));
fs.symlinkSync(path.join(repo, "remotion"), path.join(tmp, "remotion"), "junction");
process.chdir(tmp); // lib/paths usa process.cwd()

let passed = 0;
const ok = (name: string) => {
  passed++;
  console.log(`  ✓ ${name}`);
};

async function main() {
  const { blockSchema } = await import("../worker/steps/script");
  const { musicMoodPromptLines } = await import("../lib/soundLibrary");
  const render = await import("../worker/steps/render");
  const imp = await import("../lib/musicImport");
  const { createTemplate, getTemplate } = await import("../lib/templates");
  const { emptyTemplate } = await import("../lib/templateSchema");
  const { ffmpeg, mediaDuration, runProc } = await import("../lib/proc");
  const { getDb } = await import("../lib/db");
  type StepContext = import("../worker/context").StepContext;
  type Template = import("../lib/templates").Template;
  const musicRoot = path.join(tmp, "assets", "music");

  console.log("Roteiro");
  const schema = blockSchema(2);
  const scene = { narration: "abc def", visual: { type: "text_card", searchTerms: ["dark forest"] } };
  const parsed = schema.parse({ title: "Teste", musicMood: "calmo", chapters: [{ title: "Aa", musicMood: "calmo", scenes: [scene] }, { title: "Bb", musicMood: "suspense", scenes: [scene] }] });
  assert.equal(parsed.chapters[1].musicMood, "suspense");
  assert.equal(schema.safeParse({ title: "Teste", chapters: [{ title: "Aa", musicMood: "rock", scenes: [scene] }, { title: "Bb", scenes: [scene] }] }).success, false);
  assert.ok(schema.safeParse({ title: "Teste", chapters: [{ title: "Aa", scenes: [scene] }, { title: "Bb", scenes: [scene] }] }).success, "clima é opcional");
  const pl = musicMoodPromptLines({ musicSource: "auto", musicMood: "auto" }, false).join("\n");
  assert.match(pl, /Em cada capítulo, musicMood/);
  assert.match(musicMoodPromptLines({ musicSource: "pasta", musicMood: "auto" }, true).join("\n"), /um clima só/);
  assert.deepEqual(musicMoodPromptLines({ musicSource: "auto", musicMood: "terror" }, false), [], "clima fixo no molde: nada a pedir");
  assert.deepEqual(musicMoodPromptLines({ musicSource: "nenhuma", musicMood: "auto" }, false), []);
  ok("esquema aceita o clima de cada capítulo; o prompt pede o clima por capítulo (Short: um só; molde fixo ou sem música: nada)");

  console.log("Trechos de clima");
  const seg = render.moodSegments;
  assert.deepEqual(seg(["calmo", "suspense", "suspense", "epico"], [0, 60, 120, 200], 300, "calmo"), [
    { mood: "calmo", startSec: 0, endSec: 60 },
    { mood: "suspense", startSec: 60, endSec: 200 },
    { mood: "epico", startSec: 200, endSec: 300 },
  ]);
  assert.deepEqual(seg([undefined, "terror", undefined], [0, 50, 100], 150, "misterio"), [
    { mood: "misterio", startSec: 0, endSec: 50 },
    { mood: "terror", startSec: 50, endSec: 150 },
  ], "sem clima: o 1º usa o do vídeo, os outros herdam o anterior");
  assert.deepEqual(seg(["calmo", "acao", "calmo"], [0, 100, 110], 200, "calmo"), [{ mood: "calmo", startSec: 0, endSec: 200 }], "trecho de 10 s some e os iguais se juntam");
  assert.deepEqual(seg(["acao", "calmo"], [0, 10], 200, "calmo"), [{ mood: "calmo", startSec: 0, endSec: 200 }], "1º trecho curto entra no seguinte");
  assert.deepEqual(seg(["calmo", "epico"], [0, undefined], 100, "calmo"), [{ mood: "calmo", startSec: 0, endSec: 100 }], "capítulo sem cenas é ignorado");
  ok("clima herdado, iguais juntos, trecho curto (< 25 s) junta ao vizinho");

  // job de 80 s: capítulo 1 calmo (0–40 s), capítulo 2 suspense (40–80 s)
  getDb();
  const dir = path.join(tmp, "job");
  fs.mkdirSync(dir, { recursive: true });
  const w = (f: string, data: unknown) => fs.writeFileSync(path.join(dir, f), JSON.stringify(data));
  const D = 80;
  w("scenes.json", {
    title: "T",
    language: "pt-BR",
    musicMood: "calmo",
    chapters: [{ title: "A", musicMood: "calmo" }, { title: "B", musicMood: "suspense" }],
    scenes: [
      { id: "s001", chapterIndex: 0, chapterTitle: "A", narration: "um", visual: { type: "text_card", searchTerms: [] } },
      { id: "s002", chapterIndex: 1, chapterTitle: "B", narration: "dois", visual: { type: "text_card", searchTerms: [] } },
    ],
  });
  w("timeline.json", {
    fps: 30,
    totalFrames: D * 30,
    durationSec: D,
    scenes: [
      { id: "s001", startFrame: 0, durationInFrames: 40 * 30, audioSec: 1, audioFile: "audio/s001.mp3" },
      { id: "s002", startFrame: 40 * 30, durationInFrames: 40 * 30, audioSec: 1, audioFile: "audio/s002.mp3" },
    ],
  });
  const tpl0 = createTemplate({ ...emptyTemplate(), name: "Música", niche: "histórias" });
  const tpl = getTemplate(tpl0.id)!;
  const logs: string[] = [];
  const ctxFor = (t: Template, format: "long" | "short" = "long") =>
    ({ dir, template: t, style: "documentario", format, job: { id: 3 }, signal: new AbortController().signal, log: (m: string) => logs.push(m), checkCancelled: () => {} }) as unknown as StepContext;
  const es = (patch: Partial<Template["editStyle"]>) => ({ ...tpl, editStyle: { ...tpl.editStyle, soundEffects: false, ...patch } });
  assert.deepEqual(render.musicMoodSegments(ctxFor(es({})), D).map((s) => [s.mood, s.startSec]), [["calmo", 0], ["suspense", 40]]);
  assert.deepEqual(render.musicMoodSegments(ctxFor(es({ musicMood: "epico" })), D).map((s) => s.mood), ["epico"], "clima fixo no molde → um trecho");
  assert.equal(render.musicMoodSegments(ctxFor(es({}), "short"), D).length, 1, "Short → um trecho");
  ok("trechos do vídeo pelos capítulos do roteiro e pelos tempos reais da voz");

  console.log("Fonte de cada trecho");
  const sine = (f: number, d: number, out: string) => ffmpeg(["-f", "lavfi", "-i", `sine=f=${f}:d=${d}:r=48000`, "-af", "volume=0.5", out]);
  // pasta vazia + automático → trilha gerada de cada clima
  const gen = await render.chooseMusic(ctxFor(es({})), D);
  assert.deepEqual(gen.segments.map((s) => [s.mood, s.loop]), [["calmo", true], ["suspense", true]]);
  assert.ok(gen.segments[0].tracks[0] !== gen.segments[1].tracks[0]);
  // só faixas soltas → um trecho só (não adianta trocar para a mesma pasta)
  fs.mkdirSync(musicRoot, { recursive: true });
  await sine(300, 30, path.join(musicRoot, "solta.mp3"));
  const loose = await render.chooseMusic(ctxFor(es({})), D);
  assert.equal(loose.segments.length, 1);
  assert.ok(loose.segments[0].tracks.every((t) => path.basename(t) === "solta.mp3") && !loose.segments[0].fromMoodFolder);
  // subpasta do suspense → calmo cai nas soltas, suspense na subpasta
  fs.mkdirSync(path.join(musicRoot, "suspense"), { recursive: true });
  await sine(880, 12, path.join(musicRoot, "suspense", "tensao.mp3"));
  const mixed = await render.chooseMusic(ctxFor(es({})), D);
  assert.deepEqual(mixed.segments.map((s) => [s.mood, s.fromMoodFolder, path.basename(s.tracks[0])]), [["calmo", false, "solta.mp3"], ["suspense", true, "tensao.mp3"]]);
  assert.ok(mixed.segments[1].tracks.length >= 4, "faixa de 12 s repetida até cobrir 40 s + transição");
  // "gerada" ignora a pasta; "nenhuma" = nada
  assert.ok((await render.chooseMusic(ctxFor(es({ musicSource: "gerada" })), D)).segments.every((s) => s.loop));
  assert.equal((await render.chooseMusic(ctxFor(es({ musicSource: "nenhuma" })), D)).segments.length, 0);
  // "pasta" sem nada para o calmo e sem soltas → o suspense cobre o vídeo todo
  fs.renameSync(path.join(musicRoot, "solta.mp3"), path.join(tmp, "solta.mp3"));
  const onlyFolder = await render.chooseMusic(ctxFor(es({ musicSource: "pasta" })), D);
  assert.deepEqual(onlyFolder.segments.map((s) => [s.mood, s.startSec, s.endSec]), [["suspense", 0, D]]);
  fs.renameSync(path.join(tmp, "solta.mp3"), path.join(musicRoot, "solta.mp3"));
  ok("subpasta do clima → faixas soltas → trilha gerada; mesma fonte vira um trecho; \"pasta\"/\"gerada\"/\"nenhuma\"");

  console.log("Mixagem com troca de clima");
  fs.mkdirSync(path.join(musicRoot, "calmo"), { recursive: true });
  await sine(440, 9, path.join(musicRoot, "calmo", "lago.mp3"));
  fs.rmSync(path.join(musicRoot, "solta.mp3"));
  const silent = path.join(dir, "silent.mp4");
  await ffmpeg(["-f", "lavfi", "-i", `color=c=black:s=160x90:r=10:d=${D}`, "-c:v", "libx264", "-pix_fmt", "yuv420p", silent]);
  await ffmpeg(["-f", "lavfi", "-i", `anullsrc=r=48000:cl=mono`, "-t", String(D), path.join(dir, "narration.wav")]);
  const out = path.join(dir, "mix.mp4");
  logs.length = 0;
  await render.mixAudio(ctxFor(es({ musicVolume: 0.5 })), silent, out, D);
  assert.ok(Math.abs((await mediaDuration(out)) - D) < 0.3);
  assert.ok(logs.some((l) => /^Música por clima \(2 trechos, transição de 4 s.*0:00–0:40 Calmo \(lago\.mp3.*pasta calmo\) → 0:40–1:20 Suspense \(tensao\.mp3/.test(l)), logs.join(" | "));
  const band = async (from: number, f: number) => {
    const r = await runProc("ffmpeg", ["-hide_banner", "-ss", String(from), "-t", "3", "-i", out, "-vn", "-af", `bandpass=f=${f}:w=60,volumedetect`, "-f", "null", "-"]);
    return parseFloat(r.stderr.match(/mean_volume:\s*(-?[\d.]+)/)?.[1] ?? "-99");
  };
  const [a440, a880, b440, b880] = [await band(20, 440), await band(20, 880), await band(60, 440), await band(60, 880)];
  assert.ok(a440 > a880 + 15, `antes do capítulo 2 toca o calmo (${a440} × ${a880} dB)`);
  assert.ok(b880 > b440 + 15, `depois toca o suspense (${b880} × ${b440} dB)`);
  const mid = [await band(39, 440), await band(39, 880)];
  assert.ok(mid[0] > -60 && mid[1] > -60, `na virada as duas se misturam (${mid.join(" / ")} dB)`);
  // sem buraco: nenhum silêncio entre o fim do fade-in e o começo do fade-out (emendas entre faixas e entre climas)
  const sil = await runProc("ffmpeg", ["-hide_banner", "-ss", "2.5", "-t", String(D - 7), "-i", out, "-vn", "-af", "silencedetect=n=-45dB:d=0.3", "-f", "null", "-"]);
  assert.ok(!/silence_start/.test(sil.stderr), `sem silêncio na trilha: ${sil.stderr.match(/silence_start.*$/m)?.[0]}`);
  ok("troca de música no início do capítulo, com transição cruzada; faixas da mesma pasta emendadas sem buraco; duração certa");

  console.log("Medidas do som e sugestão de clima");
  const SR = 11025;
  const clicks = new Float32Array(SR * 20);
  for (let t = 0; t < clicks.length; t += Math.round((SR * 60) / 120)) for (let k = 0; k < 200; k++) clicks[t + k] = Math.sin(k * 0.9) * (1 - k / 200) * 0.8;
  const m1 = imp.measure(clicks);
  assert.ok(m1.bpm && Math.abs(m1.bpm - 120) <= 4, `batida de 120 bpm → ${m1.bpm}`);
  assert.ok(m1.pulse > 0.3);
  const pad = new Float32Array(SR * 20).map((_, i) => 0.2 * Math.sin((2 * Math.PI * 110 * i) / SR));
  const m2 = imp.measure(pad);
  assert.equal(m2.bpm, null, `som contínuo sem batida (pulse ${m2.pulse})`);
  let seed = 1;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
  const hiss = new Float32Array(SR * 5).map(() => 0.2 * rnd());
  assert.ok(imp.measure(hiss).brightness > 0.3 && m2.brightness < 0.05, "ruído é brilhante, grave é escuro");
  assert.equal(imp.guessTrackMood("Dark Alley Horror.mp3", {}, null).mood, "terror");
  assert.equal(imp.guessTrackMood("Sunny Picnic - Some Artist.mp3", {}, null).mood, "alegre");
  assert.equal(imp.guessTrackMood("faixa 01.mp3", { genre: "Cinematic" }, null).mood, "epico");
  assert.equal(imp.guessTrackMood("lofi_study_beats.mp3", {}, null).mood, "calmo");
  const byName = imp.guessTrackMood("Dark Alley Horror.mp3", {}, null);
  assert.ok(byName.by === "nome" && byName.confidence >= 0.7);
  const base = { durationSec: 120, dynamicsDb: 2 };
  assert.equal(imp.guessTrackMood("x.mp3", {}, { ...base, bpm: 140, pulse: 0.5, loudnessDb: -12, brightness: 0.15 }).mood, "acao");
  assert.equal(imp.guessTrackMood("x.mp3", {}, { ...base, bpm: null, pulse: 0.05, loudnessDb: -30, brightness: 0.03 }).mood, "suspense");
  assert.equal(imp.guessTrackMood("x.mp3", {}, { ...base, bpm: 70, pulse: 0.1, loudnessDb: -20, brightness: 0.25 }).mood, "calmo");
  assert.equal(imp.guessTrackMood("x.mp3", {}, { ...base, dynamicsDb: 8, bpm: 90, pulse: 0.2, loudnessDb: -18, brightness: 0.1 }).mood, "epico");
  const bySound = imp.guessTrackMood("x.mp3", {}, { ...base, bpm: 140, pulse: 0.5, loudnessDb: -12, brightness: 0.15 });
  assert.ok(bySound.by === "som" && bySound.confidence < 0.5 && /140 bpm/.test(bySound.reason));
  ok("andamento e pulso pela batida, brilho pelo timbre; clima pelo nome/gênero (confiança alta) ou pelo som (confira)");

  console.log("Procurar e importar");
  const downloads = path.join(tmp, "Downloads");
  fs.mkdirSync(path.join(downloads, "pacote"), { recursive: true });
  await ffmpeg(["-f", "lavfi", "-i", "sine=f=200:d=10", path.join(downloads, "Haunted House.mp3")]);
  await ffmpeg(["-f", "lavfi", "-i", "sine=f=500:d=10", path.join(downloads, "pacote", "Happy Days.mp3")]);
  fs.writeFileSync(path.join(downloads, "notas.txt"), "não é música");
  fs.copyFileSync(path.join(musicRoot, "calmo", "lago.mp3"), path.join(downloads, "lago.mp3")); // já importada
  await sine(600, 10, path.join(musicRoot, "solta epic battle.mp3"));
  const inboxFile = imp.saveToInbox("Chill: Vibes?.mp3", new Uint8Array(fs.readFileSync(path.join(downloads, "Haunted House.mp3"))));
  assert.equal(path.basename(path.dirname(inboxFile)), imp.INBOX_NAME);
  assert.equal(path.basename(inboxFile), "Chill_ Vibes_.mp3", "nome limpo");
  assert.throws(() => imp.saveToInbox("virus.exe", new Uint8Array([1])), /não é um arquivo de áudio/);
  const cands = await imp.scanForImport(downloads);
  const byName2 = new Map(cands.map((c) => [c.name, c]));
  assert.deepEqual(cands.map((c) => c.origin), ["solta", "entrada", "fora", "fora", "fora"]);
  assert.equal(byName2.get("solta epic battle.mp3")?.guess.mood, "epico");
  assert.equal(byName2.get("Chill_ Vibes_.mp3")?.guess.mood, "calmo");
  assert.equal(byName2.get("Haunted House.mp3")?.guess.mood, "terror");
  assert.equal(byName2.get("Happy Days.mp3")?.guess.mood, "alegre", "subpasta da pasta de fora também");
  assert.equal(byName2.get("lago.mp3")?.already, "calmo");
  assert.ok(byName2.get("Haunted House.mp3")?.features && byName2.get("Haunted House.mp3")!.features!.durationSec > 9);
  assert.ok(imp.canPreview(path.join(downloads, "Haunted House.mp3")), "vista na procura → pode tocar");
  assert.ok(imp.canPreview(path.join(musicRoot, "suspense", "tensao.mp3")));
  assert.ok(!imp.canPreview(path.join(downloads, "notas.txt")) && !imp.canPreview(path.join(tmp, "nada.mp3")));
  const res = imp.importTracks([
    { file: path.join(downloads, "Haunted House.mp3"), mood: "terror" },
    { file: path.join(downloads, "pacote", "Happy Days.mp3"), mood: "alegre" },
    { file: path.join(musicRoot, "solta epic battle.mp3"), mood: "epico" },
    { file: inboxFile, mood: "calmo" },
    { file: path.join(downloads, "notas.txt"), mood: "calmo" },
    { file: path.join(downloads, "Haunted House.mp3"), mood: "rock" },
  ]);
  assert.deepEqual(res.map((r) => (r.ok ? r.action : r.error)), ["copiada", "copiada", "movida", "movida", "não é um arquivo de áudio", "clima inválido"]);
  assert.ok(fs.existsSync(path.join(downloads, "Haunted House.mp3")), "a origem de fora fica");
  assert.ok(!fs.existsSync(path.join(musicRoot, "solta epic battle.mp3")) && !fs.existsSync(inboxFile), "as de dentro foram movidas");
  const lib = imp.musicLibrary();
  const count = (m: string) => lib.moods.find((x) => x.id === m)!.tracks.map((t) => t.name);
  assert.deepEqual(count("terror"), ["Haunted House.mp3"]);
  assert.deepEqual(count("epico"), ["solta epic battle.mp3"]);
  assert.deepEqual(count("calmo").sort(), ["Chill_ Vibes_.mp3", "lago.mp3"]);
  assert.ok(lib.foldersReady && fs.existsSync(path.join(musicRoot, "LEIA-ME.txt")), "pastas dos 12 climas criadas");
  // de novo: a de fora já importada aparece marcada; importar de novo não duplica
  const again = await imp.scanForImport(downloads);
  assert.equal(again.find((c) => c.name === "Haunted House.mp3")?.already, "terror");
  assert.equal(again.filter((c) => c.origin !== "fora").length, 0);
  imp.importTracks([{ file: path.join(downloads, "Haunted House.mp3"), mood: "terror" }]);
  assert.equal(imp.musicLibrary().moods.find((x) => x.id === "terror")!.tracks.length, 1, "sem duplicar");
  // trocar o clima de uma faixa já classificada = mover entre subpastas
  const mv = imp.importTracks([{ file: path.join(musicRoot, "epico", "solta epic battle.mp3"), mood: "acao" }]);
  assert.equal(mv[0].action, "movida");
  assert.ok(fs.existsSync(path.join(musicRoot, "acao", "solta epic battle.mp3")));
  // a faixa importada já entra no vídeo pelo clima
  assert.deepEqual((await render.chooseMusic(ctxFor(es({ musicMood: "terror" })), 20)).tracks.map((t) => path.basename(t))[0], "Haunted House.mp3");
  ok("procura soltas, entrada e pasta de fora (com subpastas); copia de fora, move de dentro; marca e não duplica as já importadas; troca de clima; só toca áudio conhecido");

  console.log("Claude (falso)");
  let prompt = "";
  const fakeAsk: import("../lib/musicImport").ClassifyAsk = async <T,>(o: { prompt: string }) => {
    prompt = o.prompt;
    return { tracks: [{ i: 0, mood: "misterio", reason: "nome sugere investigação" }] } as T;
  };
  const guesses = await imp.classifyWithClaude(
    [
      { name: "Faixa 1.mp3", features: { durationSec: 100, bpm: null, pulse: 0.1, loudnessDb: -25, dynamicsDb: 3, brightness: 0.05 } },
      { name: "Sunny Picnic.mp3" },
    ],
    fakeAsk,
  );
  assert.deepEqual(guesses.map((g) => [g.mood, g.by]), [["misterio", "claude"], ["alegre", "nome"]], "sem resposta para uma faixa → sugestão local");
  assert.match(prompt, /0\. Faixa 1\.mp3 — bpm null, pulse 0\.1/);
  assert.match(prompt, /suspense \(Suspense\)/);
  ok("1 chamada para todas as faixas, com nomes e medidas; faixa sem resposta fica com a sugestão local");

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
