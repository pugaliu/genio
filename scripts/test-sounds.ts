// Teste da V2 Fase 25 (efeitos sonoros e músicas em código) num banco e pasta TEMPORÁRIOS (não mexe em data/, sem Claude).
// Rode: npm run test:sounds            (gera as trilhas dos 12 climas, ~1 min)
//       npm run test:sounds -- --fast  (só 1 clima)
// Cobre: sintetizador (receita consertada, som não mudo, WAV), catálogo por clima, trilhas em loop que emendam
// sem corte (+ FLAC pelo FFmpeg), clima automático, roteiro (esquema com sfx/newSounds/musicMood, prompt, limpeza),
// posição dos efeitos na palavra certa (com e sem tempo de palavra), limite por minuto, junção com os do ritmo,
// biblioteca (criar com Claude falso + correção, limite do Pro → pendente com plano B, depois criado), trilha de
// efeitos pelo FFmpeg e a mixagem final com música da pasta (subpasta do clima), gerada e sem música.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const fast = process.argv.includes("--fast");
const repo = process.cwd();
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "genio-sounds-"));
fs.symlinkSync(path.join(repo, "remotion"), path.join(tmp, "remotion"), "junction");
process.chdir(tmp); // lib/paths usa process.cwd()

let passed = 0;
const ok = (name: string) => {
  passed++;
  console.log(`  ✓ ${name}`);
};

async function main() {
  const synth = await import("../lib/synth");
  const cat = await import("../lib/soundCatalog");
  const music = await import("../lib/musicSynth");
  const lib = await import("../lib/soundLibrary");
  const sfx = await import("../lib/sfx");
  const { ClaudeLimitError } = await import("../lib/claude");
  const { blockSchema, cleanSfx } = await import("../worker/steps/script");
  const { mixAudio, chooseMusic, musicMoodFor } = await import("../worker/steps/render");
  const { EditStyleSchema, defaultEditStyle, emptyTemplate } = await import("../lib/templateSchema");
  const { createTemplate, getTemplate } = await import("../lib/templates");
  const { getDb } = await import("../lib/db");
  const { ffmpeg, mediaDuration } = await import("../lib/proc");
  type StepContext = import("../worker/context").StepContext;
  type Template = import("../lib/templates").Template;

  console.log("Sintetizador");
  const messy = synth.sanitizeRecipe({
    duration: 50,
    layers: [
      { wave: "sine", freq: 999999, dur: 99, gain: 7, filter: { type: "lowpass", freq: 5, q: 0 } },
      { wave: "kazoo", freq: 300, dur: 1 },
      { wave: "noise", start: 20, dur: 1 },
      { wave: "pink", dur: 0.5, repeat: { count: 999, every: 0, fade: 0.5 } },
    ],
    echo: { delay: 9, feedback: 3, mix: 2 },
    reverb: 5,
  });
  assert.ok(messy.recipe);
  const r = messy.recipe!;
  assert.equal(r.duration, synth.MAX_SOUND_SEC);
  assert.equal(r.layers.length, 3, "onda inventada sai, o resto fica");
  assert.equal(r.layers[0].freq, 16000);
  assert.equal(r.layers[0].gain, 1);
  assert.equal(r.layers[0].filter!.freq, 20);
  assert.ok(r.layers[2].repeat!.count <= 64 && r.layers[2].repeat!.every >= 0.01);
  assert.ok(r.echo!.feedback <= 0.85 && r.reverb === 1);
  assert.ok(messy.problems.some((p) => /kazoo/.test(p)));
  assert.equal(synth.sanitizeRecipe({ duration: 1, layers: [] }).recipe, null);
  assert.equal(synth.sanitizeRecipe("lixo").recipe, null);
  const { audio, rawPeak } = synth.synthesize({ duration: 0.5, layers: [{ wave: "sine", freq: 440, start: 0, dur: 0.5, attack: 0.01, decay: 0, release: 0.05, gain: 0.5 }] });
  assert.ok(rawPeak > 0.3 && Math.abs(synth.peak(audio) - 0.9) < 0.01, "pico normalizado em 0,9");
  assert.equal(audio.left.length, 24000);
  const wav = synth.encodeWav(audio);
  assert.equal(wav.toString("ascii", 0, 4), "RIFF");
  assert.equal(wav.length, 44 + 24000 * 4);
  const wf = path.join(tmp, "t.wav");
  fs.writeFileSync(wf, wav);
  assert.ok(Math.abs((await mediaDuration(wf)) - 0.5) < 0.02, "o FFmpeg lê o WAV");
  ok("receita bagunçada é consertada (faixas, onda inválida, repetições), som sai com pico 0,9 e WAV válido");

  console.log("Catálogo por clima");
  const ids = new Set<string>();
  for (const s of cat.SOUND_CATALOG) {
    assert.ok(!ids.has(s.id), `id repetido ${s.id}`);
    ids.add(s.id);
    assert.ok(lib.SOUND_ID_RE.test(s.id), s.id);
    assert.ok(s.moods.length && s.moods.every((m) => cat.SOUND_MOOD_IDS.includes(m)), s.id);
    assert.ok(s.recipe || s.ffmpeg, s.id);
    if (s.recipe) {
      assert.equal(lib.checkRecipe(s.recipe), null, `${s.id} não pode sair mudo`);
      assert.ok(s.recipe.duration <= synth.MAX_SOUND_SEC);
      const j = (x: unknown) => JSON.parse(JSON.stringify(x));
      assert.deepEqual(j(synth.sanitizeRecipe(s.recipe).recipe), j(s.recipe), `${s.id}: a receita do catálogo já está nas faixas`);
    }
  }
  for (const m of cat.SOUND_MOOD_IDS) assert.ok(cat.SOUND_CATALOG.filter((s) => s.moods.includes(m)).length >= 3, `clima ${m} com poucos sons`);
  assert.equal(cat.closestCatalogSound("terror", "um susto repentino").id, "susto");
  assert.equal(cat.closestCatalogSound("natureza", "chuva forte no telhado").id, "chuva");
  assert.ok(cat.CATALOG_IDS.has(cat.closestCatalogSound(undefined, "").id));
  const fileA = await sfx.soundFile("batimento");
  const fileW = await sfx.soundFile("whoosh");
  assert.ok(fileA && fs.existsSync(fileA) && fileW && fs.existsSync(fileW));
  assert.ok(Math.abs((await mediaDuration(fileA!)) - 3.2) < 0.05);
  assert.equal(await sfx.soundFile("nao-existe"), null);
  ok(`${cat.SOUND_CATALOG.length} efeitos em ${cat.SOUND_MOOD_IDS.length} climas (≥3 por clima), todos soam; plano B pelo clima e pela descrição`);

  console.log("Trilhas geradas");
  const moods = fast ? (["comedia"] as const) : cat.SOUND_MOOD_IDS;
  for (const m of moods) {
    const loop = music.renderLoop(m, 1);
    const sec = loop.left.length / synth.SAMPLE_RATE;
    assert.ok(sec >= 25 && sec <= 150, `${m}: ${sec.toFixed(1)} s`);
    assert.ok(synth.rms(loop) > 0.05, `${m}: trilha com volume`);
    assert.ok(synth.peak(loop) <= 0.91);
    // emenda sem corte: o salto do último para o primeiro sample é do tamanho dos saltos normais
    const steps: number[] = [];
    for (let i = 1; i < loop.left.length; i += 97) steps.push(Math.abs(loop.left[i] - loop.left[i - 1]));
    steps.sort((a, b) => a - b);
    const p99 = steps[Math.floor(steps.length * 0.99)];
    const seam = Math.abs(loop.left[0] - loop.left[loop.left.length - 1]);
    assert.ok(seam <= p99 * 1.5 + 0.01, `${m}: emenda ${seam.toFixed(3)} > ${p99.toFixed(3)}`);
  }
  assert.notDeepEqual(music.composeLoop("alegre", 0).layers.slice(0, 20), music.composeLoop("alegre", 1).layers.slice(0, 20), "variações diferentes");
  const flac = await music.ensureMusic("comedia", 5);
  assert.ok(flac.endsWith(`comedia-1-v${music.MUSIC_VERSION}.flac`), "variação = id do job % 4");
  const flacSec = await mediaDuration(flac);
  assert.ok(Math.abs(flacSec - music.composeLoop("comedia", 1).seconds) < 0.05);
  const mtime = fs.statSync(flac).mtimeMs;
  await music.ensureMusic("comedia", 1);
  assert.equal(fs.statSync(flac).mtimeMs, mtime, "gera uma vez só");
  assert.equal(music.guessMood("Canal de histórias de terror e lendas assombradas"), "terror");
  assert.equal(music.guessMood("finanças pessoais e investimentos"), "inspirador");
  assert.equal(music.guessMood("inteligência artificial explicada"), "tecnologia");
  assert.equal(music.guessMood("qualquer coisa"), "calmo");
  assert.equal(music.guessMood("qualquer coisa", true), "misterio");
  ok(`${moods.length} clima(s): loop de 25–150 s com volume e emenda sem corte; FLAC gerado uma vez; clima adivinhado pelo tema`);

  console.log("Roteiro");
  const schema = blockSchema(1);
  const parsed = schema.parse({
    title: "Teste",
    musicMood: "terror",
    newSounds: [{ id: "rugido-dragao", mood: "acao", description: "rugido grave e rouco" }],
    chapters: [{ title: "Cap", scenes: [{ narration: "O dragão rugiu alto.", sfx: [{ id: "rugido-dragao", word: "rugiu" }, { id: "impact" }], visual: { type: "text_card", searchTerms: ["dragon"] } }] }],
  });
  assert.equal(parsed.chapters[0].scenes[0].sfx?.length, 2);
  assert.equal(schema.safeParse({ title: "Teste", musicMood: "rock", chapters: [{ title: "Cap", scenes: [{ narration: "abc", visual: { type: "text_card", searchTerms: ["x"] } }] }] }).success, false);
  assert.deepEqual(cleanSfx([{ id: "Rugido Dragão", word: "rugiu," }, { id: "rugido-dragao" }, { id: "x" }, { id: "ding" }, { id: "pop" }]), [{ id: "rugido-dragao", word: "rugiu" }, { id: "ding" }]);
  const lines = lib.soundPromptLines(3, false).join("\n");
  for (const id of ["riser", "susto", "chuva", "glitch", "ding"]) assert.ok(lines.includes(id), id);
  assert.match(lines, /No máximo ~3 por minuto/);
  assert.match(lib.soundPromptLines(5, true).join("\n"), /~9 por minuto/);
  assert.match(lib.musicMoodPromptLines({ musicSource: "auto", musicMood: "auto" }, false).join(" "), /musicMood/);
  ok("esquema aceita sfx por cena, newSounds e musicMood; limpeza das marcas; prompt com o catálogo por clima e a densidade do ritmo");

  console.log("Onde cada efeito entra");
  const caps = [
    { start: 0, end: 2, text: "Era noite.", words: [{ t: "Era", s: 0.1, e: 0.4 }, { t: "noite.", s: 0.5, e: 1.0 }] },
    { start: 8, end: 11, text: "De repente, um grito!", words: [{ t: "De", s: 8.0, e: 8.2 }, { t: "repente,", s: 8.2, e: 8.8 }, { t: "um", s: 9.0, e: 9.2 }, { t: "grito!", s: 9.3, e: 9.9 }] },
  ];
  const scenes = [
    { startSec: 0, audioSec: 2, chapterIndex: 0, narration: "Era noite.", sfx: [{ id: "vento" }] },
    { startSec: 8, audioSec: 3, chapterIndex: 0, narration: "De repente, um grito!", pace: 5, sfx: [{ id: "susto", word: "grito" }, { id: "riser", word: "grito" }] },
  ];
  const marked = sfx.markedCues(scenes, caps, 3);
  assert.deepEqual(
    marked.map((c) => [c.kind, +c.atSec.toFixed(2)]),
    [["vento", 0], ["riser", 6.7], ["susto", 9.28]],
    "o riser cresce desde antes e o susto bate na palavra",
  );
  const marked2 = sfx.markedCues([{ ...scenes[1], sfx: [{ id: "susto", word: "grito" }] }], caps, 3);
  assert.equal(+marked2[0].atSec.toFixed(2), 9.28, "na palavra exata (menos a antecedência do susto)");
  const close = sfx.markedCues([{ ...scenes[1], sfx: [{ id: "pop", word: "um" }, { id: "ding", word: "grito" }] }], caps, 3);
  assert.equal(close.length, 1, "dois efeitos a menos de 0,8 s: fica só o primeiro");
  const noWords = sfx.markedCues([{ ...scenes[1], sfx: [{ id: "susto", word: "grito" }] }], [], 3);
  assert.equal(+noWords[0].atSec.toFixed(2), 10.23, "sem tempo de palavra: pela posição no texto (3 de 4 palavras)");
  const many = Array.from({ length: 40 }, (_, i) => ({ startSec: i * 2, audioSec: 2, chapterIndex: 0, sfx: [{ id: "ding" }] }));
  const spread = sfx.markedCues(many, [], 1);
  assert.ok(spread.length >= 5 && spread.length <= 7, `espalhados: ${spread.map((c) => c.atSec).join(", ")}`);
  for (const c of spread) assert.ok(spread.filter((k) => k.atSec > c.atSec - 60 && k.atSec <= c.atSec).length <= 4, "no máximo efeitos do ritmo + 4 por minuto");
  assert.ok(spread.every((c, i) => i === 0 || c.atSec - spread[i - 1].atSec >= 7.5), "espaçados");
  const all = sfx.allCues([...scenes, { startSec: 20, audioSec: 2, chapterIndex: 1, pace: 5, narration: "x" }], caps, 3);
  assert.ok(all.some((c) => c.auto) && all.some((c) => !c.auto));
  assert.ok(all.every((c, i) => i === 0 || c.atSec >= all[i - 1].atSec), "em ordem");
  ok("efeito na palavra marcada (tempo real da voz ou estimado), antecedência do riser, espaço mínimo, limite por minuto e junção com os do ritmo");

  console.log("Biblioteca de sons (Claude falso)");
  getDb();
  let calls = 0;
  const good = { duration: 1.5, layers: [{ wave: "saw", freq: 80, dur: 1.5, decay: 0.6, gain: 0.8, drive: 0.6, tremolo: { rate: 12, depth: 0.5 } }] };
  const fakeAsk: import("../lib/soundLibrary").Ask = async <T,>() => {
    calls++;
    const recipe = calls === 1 ? { duration: 1, layers: [{ wave: "sine", freq: 300, dur: 1, gain: 0 }] } : good; // 1ª: muda → correção
    return { sounds: [{ id: "rugido-dragao", name: "Rugido de dragão", mood: "acao", description: "rugido grave", recipe }] } as T;
  };
  const logs: string[] = [];
  const res = await lib.createSounds([{ id: "rugido-dragao", mood: "acao", description: "rugido" }], { ask: fakeAsk, log: (m) => logs.push(m) });
  assert.equal(calls, 2, "som mudo → 1 correção");
  assert.equal(res.created.length, 1);
  assert.ok(logs.some((l) => /mudo/.test(l)));
  assert.equal(lib.getSound("rugido-dragao")?.mood, "acao");
  assert.equal(lib.listSounds().length, 1);
  const libFile = await sfx.soundFile("rugido-dragao");
  assert.ok(libFile && fs.existsSync(libFile));
  assert.match(lib.soundPromptLines(3, false).join("\n"), /rugido-dragao/, "o próximo roteiro já conhece o som");

  // job: um som da biblioteca, um novo (limite do Pro → plano B → criado depois) e um desconhecido
  const dir = path.join(tmp, "job");
  fs.mkdirSync(dir, { recursive: true });
  const w = (f: string, data: unknown) => fs.writeFileSync(path.join(dir, f), JSON.stringify(data));
  w("scenes.json", {
    title: "T",
    language: "pt-BR",
    chapters: [{ title: "C" }],
    musicMood: "terror",
    soundRequests: [{ id: "sirene", mood: "acao", description: "sirene de polícia" }],
    scenes: [
      { id: "s001", chapterIndex: 0, chapterTitle: "C", narration: "O dragão rugiu.", sfx: [{ id: "rugido-dragao", word: "rugiu" }], visual: { type: "text_card", searchTerms: [] } },
      { id: "s002", chapterIndex: 0, chapterTitle: "C", narration: "A sirene tocou.", sfx: [{ id: "sirene", word: "sirene" }, { id: "susto" }], visual: { type: "text_card", searchTerms: [] } },
      { id: "s003", chapterIndex: 0, chapterTitle: "C", narration: "Silêncio.", sfx: [{ id: "chuva-de-sapos" }], visual: { type: "text_card", searchTerms: [] } },
    ],
  });
  const quiet = () => {};
  const pend = await lib.resolveJobSounds(dir, { jobId: 1, log: quiet, paused: true, ask: fakeAsk });
  assert.equal(pend?.status, "pending");
  assert.deepEqual(pend?.custom.map((s) => s.id), ["rugido-dragao"]);
  assert.equal(pend?.fallback["sirene"] && cat.CATALOG_IDS.has(pend.fallback["sirene"]), true);
  assert.ok(pend?.fallback["chuva-de-sapos"]);
  const limitAsk: import("../lib/soundLibrary").Ask = async () => {
    throw new ClaudeLimitError("limite", new Date(Date.now() + 60_000));
  };
  assert.equal((await lib.resolveJobSounds(dir, { jobId: 1, log: quiet, ask: limitAsk }))?.status, "pending", "limite do Pro → continua pendente");
  calls = 1; // a próxima resposta do Claude falso já vem boa
  const sirenAsk: import("../lib/soundLibrary").Ask = async <T,>() =>
    ({ sounds: [{ id: "sirene", name: "Sirene", mood: "acao", description: "sirene", recipe: { duration: 2, layers: [{ wave: "sine", freq: 700, dur: 2, gain: 0.7, vibrato: { rate: 1.5, depth: 5 } }] } }] }) as T;
  const done = await lib.resolveJobSounds(dir, { jobId: 1, log: quiet, ask: sirenAsk });
  assert.equal(done?.status, "done");
  assert.deepEqual(done?.custom.map((s) => s.id).sort(), ["rugido-dragao", "sirene"]);
  assert.ok(done?.fallback["chuva-de-sapos"] && !done.fallback["sirene"]);
  assert.equal(lib.getSound("rugido-dragao")?.uses, 1);
  assert.equal(lib.readJobSounds(dir)?.status, "done");
  assert.equal(await lib.resolveJobSounds(dir, { jobId: 1, log: quiet, ask: limitAsk }).then((f) => f?.status), "done", "pronto não chama de novo");
  // o job guarda a cópia: apagar da biblioteca não muda o vídeo
  assert.ok(lib.deleteSound("rugido-dragao"));
  const cueFile = await sfx.soundFile("rugido-dragao", lib.readJobSounds(dir));
  assert.ok(cueFile && fs.existsSync(cueFile));
  ok("som mudo é corrigido; biblioteca guarda e o roteiro reaproveita; limite do Pro → plano B do catálogo e cria depois; job guarda a própria cópia");

  console.log("Trilha de efeitos e mixagem");
  w("timeline.json", {
    fps: 30,
    totalFrames: 180,
    durationSec: 6,
    scenes: [
      { id: "s001", startFrame: 0, durationInFrames: 60, audioSec: 1.6, audioFile: "audio/s001.mp3" },
      { id: "s002", startFrame: 60, durationInFrames: 60, audioSec: 1.6, audioFile: "audio/s002.mp3" },
      { id: "s003", startFrame: 120, durationInFrames: 60, audioSec: 1.6, audioFile: "audio/s003.mp3" },
    ],
  });
  w("subtitles.json", [{ start: 0, end: 1.6, text: "O dragão rugiu.", words: [{ t: "O", s: 0, e: 0.2 }, { t: "dragão", s: 0.2, e: 0.7 }, { t: "rugiu.", s: 0.8, e: 1.4 }] }]);
  const jobSounds = lib.readJobSounds(dir);
  const track = await sfx.buildSfxTrack(
    [{ kind: "rugido-dragao", atSec: 0.8 }, { kind: "sirene", atSec: 2.2 }, { kind: "chuva-de-sapos", atSec: 4 }, { kind: "sem-arquivo", atSec: 5 }, { kind: "whoosh", atSec: 3.7 }],
    6,
    path.join(dir, "sfx-test.wav"),
    undefined,
    jobSounds,
  );
  assert.ok(track && Math.abs((await mediaDuration(track)) - 6) < 0.1);
  ok("trilha de efeitos com sons do catálogo, criados e plano B (som desconhecido é ignorado), na duração do vídeo");

  // molde: campos novos com padrão nos moldes antigos
  const old = { ...defaultEditStyle() } as Record<string, unknown>;
  delete old.musicSource;
  delete old.musicMood;
  delete old.soundEffects;
  const parsedOld = EditStyleSchema.parse(old);
  assert.equal(parsedOld.musicSource, "auto");
  assert.equal(parsedOld.musicMood, "auto");
  assert.equal(parsedOld.soundEffects, true);
  const tpl0 = createTemplate({ ...emptyTemplate(), name: "Sons", niche: "lendas de terror" });
  getDb().prepare("UPDATE templates SET edit_style = json_remove(edit_style, '$.musicSource', '$.musicMood', '$.soundEffects') WHERE id = ?").run(tpl0.id);
  const tpl = getTemplate(tpl0.id)!;
  assert.equal(tpl.editStyle.musicSource, "auto");

  const silent = path.join(dir, "silent.mp4");
  await ffmpeg(["-y", "-f", "lavfi", "-i", "color=c=black:s=320x180:r=30:d=6", "-c:v", "libx264", "-pix_fmt", "yuv420p", silent]);
  await ffmpeg(["-y", "-f", "lavfi", "-i", "sine=f=220:d=6:r=48000", "-ac", "1", path.join(dir, "narration.wav")]);
  const mlogs: string[] = [];
  const ctxFor = (t: Template, jobId = 2) =>
    ({ dir, template: t, style: "documentario", format: "long", job: { id: jobId }, signal: new AbortController().signal, log: (m: string) => mlogs.push(m), checkCancelled: () => {} }) as unknown as StepContext;
  assert.equal(musicMoodFor(ctxFor(tpl)), "terror", "auto → o clima que o roteiro escolheu");
  assert.equal(musicMoodFor(ctxFor({ ...tpl, editStyle: { ...tpl.editStyle, musicMood: "alegre" } })), "alegre", "fixo no molde");
  const fastTpl = { ...tpl, editStyle: { ...tpl.editStyle, musicMood: "comedia", pace: 4 as const } };
  // pasta vazia + automático → trilha gerada
  const gen = await chooseMusic(ctxFor(fastTpl, 5), 6);
  assert.ok(gen.loop && gen.mood === "comedia" && gen.tracks[0].endsWith(".flac"));
  const out1 = path.join(dir, "mix-gerada.mp4");
  await mixAudio(ctxFor(fastTpl, 5), silent, out1, 6);
  assert.ok(Math.abs((await mediaDuration(out1)) - 6) < 0.2);
  assert.ok(mlogs.some((l) => /^Música gerada em código: clima Comédia/.test(l)), mlogs.join(" | "));
  assert.ok(mlogs.some((l) => /marcados pelo roteiro: \d+ \(.*rugido-dragao/.test(l)), mlogs.join(" | "));
  // a música gerada (loop de ~30 s) também cobre um vídeo mais longo que o loop
  const long = path.join(dir, "silent-long.mp4");
  await ffmpeg(["-y", "-f", "lavfi", "-i", "color=c=black:s=160x90:r=10:d=70", "-c:v", "libx264", "-pix_fmt", "yuv420p", long]);
  await ffmpeg(["-y", "-f", "lavfi", "-i", "sine=f=220:d=70:r=48000", "-ac", "1", path.join(dir, "narration.wav")]);
  const out2 = path.join(dir, "mix-longa.mp4");
  fs.rmSync(path.join(dir, "sfx.wav"), { force: true });
  await mixAudio(ctxFor(fastTpl, 5), long, out2, 70);
  assert.ok(Math.abs((await mediaDuration(out2)) - 70) < 0.3, "loop repetido até o fim");
  // pasta com subpasta do clima → usa a subpasta
  fs.mkdirSync(path.join(tmp, "assets", "music", "comedia"), { recursive: true });
  await ffmpeg(["-y", "-f", "lavfi", "-i", "sine=f=440:d=8", path.join(tmp, "assets", "music", "solta.mp3")]);
  await ffmpeg(["-y", "-f", "lavfi", "-i", "sine=f=660:d=8", path.join(tmp, "assets", "music", "comedia", "palhaco.mp3")]);
  const folder = await chooseMusic(ctxFor(fastTpl), 6);
  assert.deepEqual([...new Set(folder.tracks.map((t) => path.basename(t)))], ["palhaco.mp3"]);
  const terrorFolder = await chooseMusic(ctxFor({ ...fastTpl, editStyle: { ...fastTpl.editStyle, musicMood: "terror" } }), 6);
  assert.deepEqual([...new Set(terrorFolder.tracks.map((t) => path.basename(t)))], ["solta.mp3"], "sem subpasta do clima → faixas soltas");
  const forced = await chooseMusic(ctxFor({ ...fastTpl, editStyle: { ...fastTpl.editStyle, musicSource: "gerada" } }), 6);
  assert.ok(forced.loop, "\"gerada\" ignora a pasta");
  assert.equal((await chooseMusic(ctxFor({ ...fastTpl, editStyle: { ...fastTpl.editStyle, musicSource: "nenhuma" } }), 6)).tracks.length, 0);
  // sem efeitos no molde → sem trilha de efeitos
  mlogs.length = 0;
  await ffmpeg(["-y", "-f", "lavfi", "-i", "sine=f=220:d=6:r=48000", "-ac", "1", path.join(dir, "narration.wav")]);
  fs.rmSync(path.join(dir, "sfx.wav"), { force: true });
  const out3 = path.join(dir, "mix-sem-efeitos.mp4");
  await mixAudio(ctxFor({ ...fastTpl, editStyle: { ...fastTpl.editStyle, soundEffects: false, musicSource: "nenhuma" } }), silent, out3, 6);
  assert.ok(!mlogs.some((l) => /Efeitos sonoros/.test(l)) && !fs.existsSync(path.join(dir, "sfx.wav")));
  assert.ok(mlogs.some((l) => /escolha do molde/.test(l)));
  ok("mixagem: trilha gerada no clima (loop cobre vídeo longo), subpasta do clima na pasta, \"gerada\"/\"sem música\", efeitos desligáveis; moldes antigos ganham os padrões");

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
