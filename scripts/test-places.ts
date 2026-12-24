// Teste dos cenários variados (sem Claude): catálogo inteiro válido, escolha do lugar pela narração, variação entre vídeos,
// mesmo lugar na mesma história, arquivo do vídeo e, com --render, um vídeo curto conferido quadro a quadro nos cortes.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { z } from "zod";
import { backdropsForRender, chooseBackdrops, copyBackdrops, placeFor, placePatch, planBackdrops, readBackdrops, rerollBackdrop, weatherFor } from "../lib/backdrops";
import { ROOT_DIR } from "../lib/paths";
import { getBundle } from "../lib/remotion";
import { applyStick } from "../lib/sceneEdit";
import { getSetting, SETTING_KEYS, setSetting } from "../lib/settings";
import { NATURE, PLACE_IDS, placeById, PLACES, themesOf, URBAN } from "../remotion/stick/places/catalog";
import { FLOOR, HANG, WALL } from "../remotion/stick/places/furniture";
import { planNature, natureSprites } from "../remotion/stick/places/nature";
import { planUrban } from "../remotion/stick/places/urban";
import { SPRITES, spritesOf } from "../remotion/stick/places/sprites";
import { STICK_SETTINGS, type Scene, type StickScene, type VideoProps } from "../remotion/types";
import { blockSchema } from "../worker/steps/script";

const ok = (m: string) => console.log("✔", m);

// 1) catálogo: nada aponta para o vazio
const files = new Set(fs.readdirSync(path.join(ROOT_DIR, "public", "scenery")));
for (const g of Object.values(SPRITES)) for (const id of Object.keys(g)) assert.ok(files.has(`${id}.webp`), `falta ${id}.webp`);
assert.equal(new Set(PLACE_IDS).size, PLACES.length);
for (const s of STICK_SETTINGS) assert.ok(placeById(s), `cenário simples ${s} fora do catálogo`);
let themes = 0;
for (const p of PLACES) {
  assert.ok((STICK_SETTINGS as readonly string[]).includes(p.base), p.id);
  assert.ok(themesOf(p).length, `${p.id} sem tema`);
  for (const f of [...(p.room?.must ?? []), ...(p.room?.opt ?? [])]) assert.ok(FLOOR[f], `${p.id}: móvel ${f}`);
  for (const f of p.room?.wall ?? []) assert.ok(WALL[f], `${p.id}: parede ${f}`);
  for (const f of p.room?.hang ?? []) assert.ok(HANG[f], `${p.id}: teto ${f}`);
  for (const t of themesOf(p)) {
    themes++;
    if (p.nature?.includes(t)) for (const id of natureSprites(planNature(t, "x", 0))) assert.ok(files.has(`${id}.webp`), `${t}: ${id}`);
    if (p.urban?.includes(t)) for (const id of planUrban(t).sprites) assert.ok(files.has(`${id}.webp`), `${t}: ${id}`);
  }
}
for (const [id, t] of Object.entries(NATURE)) for (const l of t.layers) assert.ok(spritesOf(l.g).length, `${id}: camada vazia`);
assert.ok(Object.keys(URBAN).length > 15);
assert.deepEqual(planNature("pinhal", "s1", 0), planNature("pinhal", "s1", 0));
assert.notDeepEqual(planNature("pinhal", "s1", 0), planNature("pinhal", "s2", 0));
ok(`catálogo: ${PLACES.length} lugares, ${themes} variações, ${files.size} peças, tudo existe`);

// 2) entender o lugar
const st = (s: Partial<StickScene> = {}): StickScene => ({ setting: "casa", action: "andar", time: "tarde", zombies: 0, props: [], mood: "calmo", ...s });
assert.equal(placeFor(st({ place: "laboratorio", setting: "hospital" }), "").id, "laboratorio");
assert.equal(placeFor(st(), "Ela abriu a geladeira e deixou a panela no fogão da cozinha.").id, "cozinha");
assert.equal(placeFor(st(), "Ele andava num mar de gente.").id, "casa", "metáfora não muda o lugar");
assert.equal(planBackdrops([{ id: "s001", chapterIndex: 0, chapterTitle: "", narration: "Nevava muito.", visual: { type: "stick", searchTerms: [], stick: st({ setting: "floresta", place: "floresta", weather: "neve" }) } }], "n", []).scenes.s001.backdrop.place, "neve", "floresta com neve = mata de inverno");
assert.equal(placeFor(st({ place: "casa" }), "Da cozinha vinha cheiro da panela no fogão.").id, "casa", "a escolha do roteiro vale");
assert.equal(weatherFor(st(), "Chovia forte naquela noite.", placeById("rua")!), "chuva");
assert.equal(weatherFor(st(), "Uma nevasca cobriu tudo.", placeById("praia")!), undefined);
assert.equal(weatherFor(st({ weather: "chuva" }), "", placeById("lua")!), undefined);
assert.deepEqual(placePatch("cozinha"), { setting: "casa", place: "cozinha" });
assert.equal(placePatch("xyz"), null);
const schema = blockSchema(1);
assert.ok(JSON.stringify(z.toJSONSchema(schema)).includes("laboratorio"), "o Claude escolhe no catálogo inteiro");
ok("lugar e tempo entendidos pela cena (e metáfora não engana)");

// 3) variar
const sc = (i: number, stick: Partial<StickScene>, narration = "x"): Scene => ({ id: `s${String(i + 1).padStart(3, "0")}`, chapterIndex: 0, chapterTitle: "", narration, visual: { type: "stick", searchTerms: [], stick: st(stick) } });
const story = [sc(0, { spot: "casa da Ana" }), sc(1, { spot: "casa da Ana" }), sc(2, { spot: "casa da Ana" }), sc(3, { setting: "floresta", place: "floresta" }), sc(4, { spot: "casa do Beto" }), sc(5, { spot: "casa da Ana" })];
const a = planBackdrops(story, "job1", []);
const b = (id: string) => a.scenes[id].backdrop;
assert.equal(b("s001").seed, b("s006").seed, "voltou à mesma casa");
assert.equal(b("s001").theme, b("s006").theme);
assert.ok(b("s003").view !== b("s001").view && b("s006").view > b("s003").view, "o ângulo muda");
assert.notEqual(b("s005").seed, b("s001").seed);
assert.notEqual(b("s005").theme, b("s001").theme, "casas diferentes, decoração diferente");
assert.deepEqual(planBackdrops(story, "job1", []), a, "determinístico");
for (const place of ["floresta", "casa", "rua", "cidade", "escola"]) {
  let recent: string[] = [];
  const seen: string[] = [];
  for (let v = 0; v < 12; v++) {
    const r = planBackdrops([sc(0, { setting: placeById(place)!.base, place })], `job${v}`, recent);
    seen.push(r.scenes.s001.backdrop.theme);
    recent = [...new Set([...r.used, ...recent])];
  }
  for (let i = 1; i < seen.length; i++) assert.notEqual(seen[i], seen[i - 1], `${place} repetiu no vídeo seguinte`);
  assert.ok(new Set(seen.slice(0, 3)).size === 3, `${place}: ${seen.join(",")}`);
}
assert.equal(planBackdrops([sc(0, { setting: "floresta", place: "floresta" }, "As folhas do outono caíam.")], "z", ["floresta:outono"]).scenes.s001.backdrop.theme, "outono", "o que a história diz vale mais que a memória");
ok("mesmo lugar na história = igual (com outro ângulo); vídeos seguidos nunca repetem");

/** Vídeo de 6 cenas de 1 s: no primeiro quadro de cada corte o cenário já tem de estar inteiro. */
async function render(tmp: string) {
  const places = ["floresta", "cidade", "montanha", "lago", "castelo", "cozinha"];
  const plan = planBackdrops(places.map((p, i) => sc(i, { setting: placeById(p)!.base, place: p })), "render", []);
  const D = 30;
  const scenes = places.map((p, i) => ({ index: i, id: `s00${i + 1}`, chapterIndex: 0, chapterTitle: "", isChapterStart: false, startFrame: i * D, durationInFrames: D, speechFrames: 28, narration: "x", imageUrl: null, blurUrl: null, visual: { type: "stick" as const, searchTerms: [], stick: st({ setting: placeById(p)!.base, place: p, action: "falar", backdrop: plan.scenes[`s00${i + 1}`].backdrop }) } }));
  const inputProps = { style: "palitinho", format: "long", fps: 30, width: 1920, height: 1080, totalFrames: D * places.length, title: "", burnSubtitles: false, edit: { transition: "corte", zoom: "suave", dynamics: 2 }, scenes, captions: [] } as unknown as VideoProps & Record<string, unknown>;
  const { renderMedia, selectComposition } = await import("@remotion/renderer");
  const serveUrl = await getBundle(() => {});
  const composition = await selectComposition({ serveUrl, id: "Main", inputProps, logLevel: "error" });
  const out = path.join(tmp, "v.mp4");
  const t0 = Date.now();
  await renderMedia({ composition, serveUrl, inputProps, codec: "h264", outputLocation: out, logLevel: "error", muted: true });
  const secs = (Date.now() - t0) / 1000;
  execFileSync("ffmpeg", ["-v", "error", "-i", out, "-vf", "scale=64:-1:flags=area", path.join(tmp, "f%03d.png")]);
  if (process.env.PLACES_KEEP) fs.copyFileSync(out, process.env.PLACES_KEEP);
  for (let i = 0; i < places.length; i++) {
    const px = async (f: number) => sharp(path.join(tmp, `f${String(f + 1).padStart(3, "0")}.png`)).removeAlpha().raw().toBuffer();
    // 1º quadro do corte × 5º (boneco parado, câmera quase parada): em miniatura, só uma peça faltando muda muito
    const [x, y] = [await px(i * D), await px(i * D + 4)];
    let diff = 0;
    for (let k = 0; k < x.length; k++) diff += Math.abs(x[k] - y[k]);
    const mean = diff / x.length;
    assert.ok(mean < 6, `${places[i]}: 1º quadro do corte incompleto (${mean.toFixed(1)})`);
  }
  ok(`vídeo de ${places.length} s renderizado em ${secs.toFixed(0)} s, sem quadro vazio nos cortes`);
}
async function main() {
// 4) arquivo do vídeo
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "genio-places-"));
const saved = getSetting(SETTING_KEYS.backdropsRecent);
try {
  const file = { title: "t", language: "pt-BR", chapters: [{ title: "a" }], scenes: story };
  assert.equal(backdropsForRender(dir, story, "job1"), null, "vídeo antigo continua como era");
  chooseBackdrops(dir, story, "job1");
  const one = backdropsForRender(dir, story, "job1")!;
  chooseBackdrops(dir, story, "job1");
  assert.deepEqual(backdropsForRender(dir, story, "job1"), one, "renderizar de novo não muda nada");
  assert.ok(applyStick(dir, file, 3, { setting: "praia" }));
  assert.equal(file.scenes[3].visual.stick!.place, "praia");
  const two = backdropsForRender(dir, file.scenes, "job1")!;
  assert.equal(two.s004.place, "praia");
  for (const id of ["s001", "s002", "s003", "s005", "s006"]) assert.deepEqual(two[id], one[id], "só a cena editada muda");
  const r = rerollBackdrop(dir, file.scenes[0])!;
  assert.equal(r.place, "casa");
  assert.notEqual(r.theme, one.s001.theme);
  const clip = path.join(dir, "clip");
  fs.mkdirSync(clip);
  copyBackdrops(dir, clip, new Map([["s004", "s001"]]));
  assert.equal(readBackdrops(clip)!.scenes.s001.backdrop.place, "praia");
  ok("arquivo do vídeo: estável, edição mexe só na cena, Short leva os cenários");

  if (process.argv.includes("--render")) await render(dir);
} finally {
  setSetting(SETTING_KEYS.backdropsRecent, saved);
  fs.rmSync(dir, { recursive: true, force: true });
}
}
main().then(
  () => {
    console.log("Tudo certo.");
    process.exit(0);
  },
  (e) => {
    console.error(e);
    process.exit(1);
  },
);
