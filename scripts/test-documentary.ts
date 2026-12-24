// Teste do documentário com identidade de canal (sem Claude): escolha da cor/letra/linha, guarda no vídeo, vídeo antigo sem
// mudança, campos novos do roteiro, tempos das palavras. Com --render [--v] desenha uma folha de quadros em data/cache/test-doc/.
// Com --video faz um vídeo curto de verdade (voz da internet).
// Rode: npm run test:documentary [-- --render] [--v] [--video]
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { z } from "zod";
import { documentaryCraftLines, documentaryTitleLines, styleGuide } from "../lib/craft";
import { autoDocLook, docLookOf, plainVisual, readDocLook, saveDocLook, withDocLook } from "../lib/docLook";
import { STEP_OUTPUTS } from "../lib/jobs";
import { DATA_DIR } from "../lib/paths";
import { ffmpeg } from "../lib/proc";
import { ensurePreviewImages, PREVIEW_SRC } from "../lib/stylePreview";
import { EditStyleSchema, defaultEditStyle, emptyTemplate } from "../lib/templateSchema";
import { sceneCues } from "../lib/wordCues";
import { atlasLook } from "../remotion/atlas";
import { countryAt } from "../remotion/doc/globe";
import { DOC_FONTS, DOC_LINES, DOC_PALETTES, docTheme, type DocLook } from "../remotion/doc/look";
import { amountOf } from "../remotion/doc/visuals";
import type { RenderScene, SceneVisual, VideoProps } from "../remotion/types";
import { blockSchema, styleGuidance } from "../worker/steps/script";
import { normalizeOption } from "../worker/steps/thumbnail";

function logic() {
  // 1) identidade: pelo assunto, estável, sem repetir a dos outros moldes
  const war = { ...emptyTemplate(), name: "Frente de Batalha", niche: "Documentário de guerra", visualStyle: "documentario" as const };
  const a = autoDocLook(war);
  assert.equal(a.palette, "campanha");
  assert.deepEqual(a, autoDocLook(war), "a mesma toda vez");
  assert.equal(autoDocLook({ name: "Mar Aberto", niche: "oceano", goal: "" }).palette, "abismo");
  const made: (typeof war)[] = [];
  for (let i = 0; i < 6; i++) made.push(withDocLook({ ...war, name: `Guerra ${i}` }, made));
  const looks = made.map((t) => t.editStyle.docLook!);
  for (const k of ["palette", "font", "line"] as const) assert.equal(new Set(looks.map((l) => l[k])).size, 6, `6 canais do mesmo nicho, 6 ${k} diferentes`);
  const fixed: DocLook = { palette: "gelo", font: "jornal", line: "pulso" };
  assert.deepEqual(docLookOf({ ...war, editStyle: { ...defaultEditStyle(), docLook: fixed } }), fixed, "a escolha do dono vence");
  assert.equal(withDocLook({ ...war, visualStyle: "keynote" }, []).editStyle.docLook, null);
  assert.equal(EditStyleSchema.parse({ ...defaultEditStyle(), docLook: { palette: "x" } }).docLook, null, "valor errado não derruba o molde");
  for (const p of DOC_PALETTES) {
    const lum = (h: string) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    assert.ok((lum(p.accent) + 0.05) / (lum(p.base) + 0.05) >= 5, `${p.id}: destaque legível no fundo`);
  }
  // 2) guardada no vídeo; sem o arquivo = visual antigo
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "genio-doc-"));
  assert.equal(readDocLook(dir), null);
  saveDocLook(dir, a);
  assert.deepEqual(readDocLook(dir), a);
  fs.rmSync(dir, { recursive: true, force: true });
  assert.ok(STEP_OUTPUTS.script.includes("doc-look.json"));
  assert.equal(atlasLook({ style: "documentario" })!.accent, "#e8b04a", "mapa antigo igual");
  assert.equal(atlasLook({ style: "documentario", doc: a })!.accent, docTheme(a).accent);
  // 3) roteiro: campos novos; valor errado some; o schema continua virando JSON Schema
  const parse = (visual: unknown) => blockSchema(1).safeParse({ title: "Teste", chapters: [{ title: "Um", scenes: [{ narration: "Uma frase.", visual }] }] });
  const get = (v: unknown) => { const r = parse(v); assert.ok(r.success, JSON.stringify(r.error?.issues)); return r.data.chapters[0].scenes[0].visual; };
  assert.equal(get({ type: "compare", searchTerms: ["map"], compare: [{ name: "Chile", value: "4.270 km", lat: -33, lon: -71 }, { name: "Brasil" }] }).compare!.length, 2);
  assert.equal(get({ type: "section", searchTerms: ["sea"], layers: [{ name: "só uma" }] }).layers, undefined);
  assert.equal(get({ type: "stock_image", searchTerms: ["sea"], punch: "x".repeat(200) }).punch, undefined);
  assert.ok(z.toJSONSchema(blockSchema(2)).properties?.chapters);
  for (const w of ["punch", "compare", "section", "layers", "lat"]) assert.ok(styleGuidance("documentario").includes(w), w);
  assert.ok(!styleGuide("keynote").includes("punch"));
  assert.ok(documentaryCraftLines().join().includes("ESCALADA") && documentaryCraftLines(true).length < 6 && documentaryTitleLines().length === 2);
  // 4) outro estilo recebe o que sabe desenhar
  assert.deepEqual(plainVisual({ type: "section", searchTerms: [], layers: [{ name: "Areia", depth: "2 m" }, { name: "Rocha" }] }).items, ["Areia: 2 m", "Rocha"]);
  assert.equal(plainVisual({ type: "compare", searchTerms: [], compare: [{ name: "A" }, { name: "B" }] }).type, "list");
  // 5) números, países e palavras
  assert.deepEqual(["4.270 km", "2,5 milhões", "1,200", "8 mil", "nada"].map(amountOf), [4270, 2.5e6, 1200, 8000, null]);
  assert.ok(countryAt(-33.4, -70.6) && countryAt(48.85, 2.35)!.radius < 9 && !countryAt(0, -30));
  assert.ok(countryAt(50.8, -1.09), "Portsmouth fica na beira do mar e ainda assim acende o país");
  const words = ["O", "mar", "engoliu", "a", "praia"].map((t, i) => ({ t, s: 10 + i * 0.5, e: 10.4 + i * 0.5 }));
  assert.deepEqual(sceneCues({ type: "stock_image", searchTerms: [], punch: "O mar engoliu", punchWord: "ENGOLIU" }, words, 10, "pt-BR"), { punch: 1 });
  assert.equal(sceneCues({ type: "stock_image", searchTerms: [] }, words, 10, "pt-BR"), undefined);
  const o = { text: "O MAR", highlight: "MAR", preset: "impacto", bigNumber: "", leftLabel: "", rightLabel: "", accent: "#ffd400", imageScene: "s001", image2Scene: "", subText: "" } as unknown as Parameters<typeof normalizeOption>[0];
  assert.equal(normalizeOption(o, new Set(["s001"]), null, "#58e1c9").accent, "#58e1c9");
  assert.equal(normalizeOption(o, new Set(["s001"]), null).accent, "#ffd400");
  console.log(`✓ identidade (${DOC_PALETTES.length} cores × ${DOC_FONTS.length} letras × ${DOC_LINES.length} linhas), roteiro, tempos e vídeo antigo`);
}

/** Um vídeo de exemplo com todo tipo de cena. */
function sample(base: string, vertical: boolean, doc: DocLook): VideoProps {
  const F = 120;
  const mk = (visual: Partial<SceneVisual> & Pick<SceneVisual, "type">, img: string | null, on?: RenderScene["on"]) => ({ visual: { searchTerms: [], ...visual }, img, on });
  const list = [
    mk({ type: "stock_image", punch: "Por que a Argentina não engoliu o Chile?", punchWord: "engoliu" }, "img1", { punch: 1.6 }),
    mk({ type: "stock_image", punch: "Só 65 km", punchWord: "65" }, "img2", { punch: 1 }),
    mk({ type: "map", place: "Chile", heading: "4.270 km de costa", lat: -33.4, lon: -70.6 }, null),
    mk({ type: "map", place: "Normandia", heading: "6 de junho de 1944", lat: 49.3, lon: -0.6, from: { lat: 50.8, lon: -1.1 } }, null),
    mk({ type: "compare", heading: "Quase o mesmo comprimento", compare: [{ name: "Chile", value: "4.270 km", lat: -33.4, lon: -70.6 }, { name: "Brasil", value: "4.378 km", lat: -15, lon: -50 }] }, null),
    mk({ type: "compare", heading: "Soldados no primeiro dia", compare: [{ name: "Aliados", value: "156 mil" }, { name: "Alemães", value: "50 mil" }] }, null),
    mk({ type: "section", heading: "Debaixo da praia", layers: [{ name: "Areia", depth: "3 m" }, { name: "Argila", depth: "40 m" }, { name: "Rocha", depth: "900 m" }, { name: "Manto", depth: "30 km" }] }, "img1"),
    mk({ type: "stat", statValue: "65 km", statLabel: "do mar até a fronteira" }, "img2"),
    mk({ type: "list", heading: "Três barreiras", items: ["O deserto mais seco do mundo", "Uma parede de 6 mil metros", "O gelo do sul"] }, "img1"),
    mk({ type: "quote", quoteText: "A montanha foi o melhor general que o Chile já teve.", quoteAuthor: "Frase de exemplo" }, "img2"),
    mk({ type: "text_card", heading: "A resposta está embaixo do mar", punchWord: "embaixo" }, null),
  ];
  const scenes: RenderScene[] = list.map((x, i) => ({
    index: i, id: `s${i}`, chapterIndex: i > 6 ? 1 : 0, chapterTitle: i > 6 ? "A parede no meio do caminho" : "Início", isChapterStart: i === 0 || i === 7,
    startFrame: i * F, durationInFrames: F, speechFrames: F - 10, narration: "Exemplo.", visual: x.visual, on: x.on,
    imageUrl: x.img && x.visual.type === "stock_image" ? `${base}/${x.img}.jpg` : null, blurUrl: x.img ? `${base}/${x.img}-blur.jpg` : null,
  }));
  return {
    style: "documentario", format: vertical ? "short" : "long", edit: { transition: "fade", zoom: "suave", dynamics: 2 }, fps: 30, width: vertical ? 1080 : 1920, height: vertical ? 1920 : 1080,
    totalFrames: F * list.length, title: "Teste", burnSubtitles: true, doc, scenes, captions: [{ start: 0, end: 400, text: "Legenda de exemplo desta cena" }],
  };
}

/** Relevo: altitudes conferidas com lugares conhecidos, no arquivo original e na cópia reduzida do projeto. */
async function relief() {
  const { ELEV_FILE, profileBetween, readTerrain, RELIEF_TIF, saveTerrain } = await import("../lib/relief");
  assert.ok(fs.existsSync(ELEV_FILE));
  const top = (p: { m: number[] }) => Math.max(...p.m);
  const andes = await profileBetween({ lat: -33.03, lon: -71.6 }, { lat: -32.89, lon: -68.84 }); // Valparaíso → Mendoza
  assert.ok(top(andes) > 3500 && top(andes) < 6500 && andes.m[0] < 400 && Math.abs(andes.m[479] - 750) < 250, `Andes ${top(andes)}, ${andes.m[0]}, ${andes.m[479]}`);
  assert.ok(andes.km > 240 && andes.km < 275);
  const himalaya = await profileBetween({ lat: 27.7, lon: 86.7 }, { lat: 28.3, lon: 87.1 });
  assert.ok(top(himalaya) > 6500, `Himalaia ${top(himalaya)}`);
  const sea = await profileBetween({ lat: 38.7, lon: -9.4 }, { lat: 40.5, lon: -73.9 }); // Lisboa → Nova York
  assert.ok(Math.min(...sea.m) < -4000);
  const pacific = await profileBetween({ lat: 35.6, lon: 140 }, { lat: 21.3, lon: -157.9 }); // cruza a linha de data: cópia reduzida
  assert.ok(Math.min(...pacific.m) < -5000 && top(pacific) < 3000, `Pacífico ${Math.min(...pacific.m)}, ${top(pacific)}`);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "genio-relevo-"));
  const scene = { id: "s1", visual: { type: "section" as const, searchTerms: [], route: { from: { name: "A", lat: -33.03, lon: -71.6 }, to: { name: "B", lat: -32.89, lon: -68.84 } } } };
  assert.equal(await saveTerrain(dir, [scene]), 1);
  assert.deepEqual(readTerrain(dir).s1.m, andes.m);
  fs.rmSync(dir, { recursive: true, force: true });
  assert.equal(plainVisual(scene.visual).items!.length, 2, "nos outros estilos vira lista");
  console.log(`✔ relevo (${fs.existsSync(RELIEF_TIF) ? "arquivo original" : "cópia reduzida"}): Andes ${top(andes)} m, Himalaia ${top(himalaya)} m, Atlântico ${Math.min(...sea.m)} m, Pacífico ${Math.min(...pacific.m)} m`);
}

/** Cenas de relevo para a folha (--relief). */
async function reliefSample(base: string, vertical: boolean): Promise<VideoProps> {
  const { profileBetween } = await import("../lib/relief");
  const p = sample(base, vertical, { palette: vertical ? "abismo" : "campanha", font: "placa", line: "rota" });
  const spot = (name: string, lat: number, lon: number) => ({ name, lat, lon });
  const routes = [["A parede dos Andes", spot("Valparaíso", -33.03, -71.6), spot("Mendoza", -32.89, -68.84)], ["No fundo do Atlântico", spot("Lisboa", 38.7, -9.4), spot("Nova York", 40.7, -74)], ["Quase plano", spot("Paris", 48.85, 2.35), spot("Bruxelas", 50.85, 4.35)]] as const;
  const vis: SceneVisual[] = [
    ...([["Chile", -33.4, -70.6], ["Nepal", 27.9, 86.9], ["Suíça", 46.8, 8.2], ["Japão", 35.4, 138.7]] as const).map(([place, lat, lon]) => ({ type: "map" as const, searchTerms: [], place, lat, lon })),
    ...(await Promise.all(routes.map(async ([heading, from, to]) => ({ type: "section" as const, searchTerms: [], heading, route: { from, to }, terrain: await profileBetween(from, to) })))),
  ];
  const F = 150;
  p.scenes = vis.map((visual, i) => ({ ...p.scenes[0], index: i, id: `r${i}`, isChapterStart: i === 0, startFrame: i * F, durationInFrames: F, speechFrames: F - 10, on: undefined, visual, imageUrl: null, blurUrl: null }));
  return { ...p, totalFrames: F * vis.length };
}

async function sheet() {
  const { getBundle, serveDir } = await import("../lib/remotion");
  const { renderStill, selectComposition } = await import("@remotion/renderer");
  await ensurePreviewImages();
  const vertical = process.argv.includes("--v");
  const out = path.join(DATA_DIR, "cache", "test-doc");
  fs.mkdirSync(out, { recursive: true });
  const tmp = fs.mkdtempSync(path.join(out, "f-"));
  const srv = await serveDir(PREVIEW_SRC);
  const serveUrl = await getBundle((m) => console.log(m));
  const onlyRelief = process.argv.includes("--relief");
  const props = onlyRelief ? await reliefSample(srv.url, vertical) : sample(srv.url, vertical, vertical ? { palette: "dossie", font: "cartaz", line: "fita" } : { palette: "campanha", font: "placa", line: "rota" });
  const composition = await selectComposition({ serveUrl, id: "Main", inputProps: props, logLevel: "error" });
  // 1º quadro (a pergunta já na tela), a viagem do globo e o meio de cada cena
  const frames = [0, ...props.scenes.flatMap((s) => (s.visual.type === "map" ? [s.startFrame + 14, s.startFrame + 36, s.startFrame + 100] : [s.startFrame + 85]))];
  let next = 0;
  await Promise.all(
    [0, 1, 2, 3].map(async () => {
      while (next < frames.length) {
        const k = next++;
        await renderStill({ serveUrl, composition, inputProps: props, frame: frames[k], output: path.join(tmp, `${String(k).padStart(3, "0")}.jpeg`), imageFormat: "jpeg", scale: 0.5, chromiumOptions: { gl: "angle" }, logLevel: "error" });
      }
    }),
  );
  const cols = vertical ? 6 : 4;
  const file = path.join(out, `${onlyRelief ? "relevo" : "folha"}${vertical ? "-v" : ""}.jpg`);
  await ffmpeg(["-y", "-framerate", "1", "-i", path.join(tmp, "%03d.jpeg"), "-vf", `scale=${vertical ? 300 : 640}:-1,tile=${cols}x${Math.ceil(frames.length / cols)}:padding=6`, "-frames:v", "1", file]);
  fs.rmSync(tmp, { recursive: true, force: true });
  srv.close();
  console.log(`✓ folha de quadros: ${file}`);
}

/** Vídeo curto de verdade (voz da internet + render), com roteiro escrito à mão: a pergunta vem antes da voz e tudo entra na palavra. */
async function video() {
  const { voice } = await import("../worker/steps/voice");
  const { render } = await import("../worker/steps/render");
  await ensurePreviewImages();
  const dir = path.join(DATA_DIR, "cache", "test-doc", "video");
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(path.join(dir, "images"), { recursive: true });
  const write = (f: string, v: unknown) => fs.writeFileSync(path.join(dir, f), JSON.stringify(v));
  const read = <T,>(f: string) => JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")) as T;
  const lines: [string, SceneVisual][] = [
    ["Às seis e meia da manhã, um soldado olha para a praia e não vê saída.", { type: "stock_image", searchTerms: [], punch: "Por que eles não tinham saída?", punchWord: "saída" }],
    ["Tudo começa no sul da Inglaterra, em Portsmouth.", { type: "map", searchTerms: [], place: "Portsmouth", lat: 50.8, lon: -1.09 }],
    ["O destino era a Normandia, do outro lado do canal.", { type: "map", searchTerms: [], place: "Normandia", lat: 49.3, lon: -0.6 }],
    ["Debaixo do pé, primeiro areia, depois pedra, depois a mina.", { type: "section", searchTerms: [], heading: "Debaixo do pé", layers: [{ name: "Areia" }, { name: "Pedra" }, { name: "Mina" }] }],
  ];
  const scenes = lines.map(([narration, visual], i) => ({ id: `s00${i + 1}`, chapterIndex: 0, chapterTitle: "Teste", narration, visual }));
  write("scenes.json", { title: "Teste", language: "pt-BR", chapters: [{ title: "Teste", musicMood: "suspense" }], scenes, musicMood: "suspense" });
  for (const f of ["img1.jpg", "img1-blur.jpg"]) fs.copyFileSync(path.join(PREVIEW_SRC, f), path.join(dir, "images", f));
  write("visuals.json", { s001: { image: "images/img1.jpg", blur: "images/img1-blur.jpg" } });
  saveDocLook(dir, autoDocLook({ name: "Frente de Batalha", niche: "Documentário de guerra", goal: "" }));
  const t = { ...emptyTemplate(), id: 0, name: "Teste", voiceId: "pt-BR-AntonioNeural", visualStyle: "documentario" };
  t.editStyle = { ...t.editStyle, musicSource: "gerada" };
  const ctx = { job: { id: 7 }, template: t, dir, minutes: 1, style: "documentario", format: "long", step: "voice", log: () => {}, progress: () => {}, checkCancelled: () => {}, signal: new AbortController().signal } as unknown as Parameters<typeof voice>[0];
  await voice(ctx);
  const first = read<{ words?: { s: number }[] }[]>("subtitles.json")[0].words![0].s;
  assert.ok(first >= 0.85, `a voz entra depois da pergunta (${first} s)`);
  const wav = fs.readFileSync(path.join(dir, "narration.wav"));
  const pcm = wav.subarray(wav.indexOf("data") + 8); // o FFmpeg põe um bloco de texto antes do som
  const rate = wav.readUInt32LE(24);
  let peak = 0;
  for (let i = 0; i < rate * 0.8; i++) peak = Math.max(peak, Math.abs(pcm.readInt16LE(i * 2)));
  assert.ok(peak < 60, `silêncio de verdade antes da voz (pico ${peak})`);
  await render(ctx).catch((e) => { if (!fs.existsSync(path.join(dir, "video.mp4"))) throw e; }); // o fim grava no banco; este vídeo não existe lá
  const props = read<VideoProps>("props.json");
  assert.equal(props.doc?.palette, "campanha");
  assert.ok(props.scenes[0].on!.punch! > 0.9 && !props.scenes[1].visual.from && props.scenes[2].visual.from?.lat === 50.8 && props.scenes[3].on?.items?.length === 3);
  await ffmpeg(["-y", "-i", path.join(dir, "video.mp4"), "-vf", "fps=1,scale=480:-1,tile=5x4", "-frames:v", "1", path.join(dir, "..", "video.jpg")]);
  console.log(`✓ vídeo de ${(props.totalFrames / 30).toFixed(1)} s: voz começa em ${first.toFixed(2)} s, palavra acende em ${props.scenes[0].on!.punch} s`);
}

async function main() {
  logic();
  await relief();
  if (process.argv.includes("--video")) await video();
  if (process.argv.includes("--render")) await sheet();
}
main().then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
