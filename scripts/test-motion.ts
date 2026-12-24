// Teste do movimento e do som ligados à narração (sem Claude, sem vídeo): curvas num lugar só, palavra exata, corte na batida,
// silêncio da revelação, emenda entre cenas e preparação/impacto do corpo.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beatNear, beatShifts, MAX_SHIFT, onsets } from "../lib/beat";
import { ffmpeg } from "../lib/proc";
import { ROOT_DIR } from "../lib/paths";
import { duckExpression, revealCut } from "../lib/reveal";
import { findWord, itemTimes, sceneCues, statTime } from "../lib/wordCues";
import { EASE } from "../remotion/ease";
import { linkBetween } from "../remotion/link";
import { airOf, cartoonAmount, NO_SQUASH, squashAt, squashBody } from "../remotion/stick/cartoon";
import { GROUND, type Body } from "../remotion/stick/core";
import type { RenderScene } from "../remotion/types";

async function main() {
  // 1) curvas: nenhum Easing.* fora de remotion/ease.ts
  const loose: string[] = [];
  const walk = (d: string) => {
    for (const f of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, f.name);
      if (f.isDirectory()) walk(p);
      else if (/\.tsx?$/.test(f.name) && f.name !== "ease.ts" && /\bEasing\b/.test(fs.readFileSync(p, "utf8"))) loose.push(path.relative(ROOT_DIR, p));
    }
  };
  walk(path.join(ROOT_DIR, "remotion"));
  assert.deepEqual(loose, [], "curva solta: use EASE de remotion/ease.ts");
  for (const [k, f] of Object.entries(EASE)) {
    assert.ok(Math.abs(f(0)) < 1e-6 && Math.abs(f(1) - 1) < 1e-6, `curva ${k} vai de 0 a 1`);
  }
  assert.ok(EASE.enter(0.5) > 0.5 && EASE.exit(0.5) < 0.5 && EASE.pop(0.8) > 1);

  // 2) palavra exata
  const words = "Ele pegou as chaves, abriu a porta e noventa e sete por cento sumiu".split(" ").map((t, i) => ({ t, s: 10 + i * 0.5, e: 10.4 + i * 0.5 }));
  assert.equal(findWord(words, "chave")?.s, 11.5);
  assert.equal(findWord(words, "a porta")?.s, 13);
  assert.equal(findWord(words, "dragão"), null);
  assert.deepEqual(itemTimes(["Chaves", "Porta"], words, 10), [1.5, 3]);
  assert.equal(itemTimes(["dragão", "castelo"], words, 10), null);
  assert.equal(statTime("97%", words, 10, "pt-BR"), 4);
  assert.deepEqual(sceneCues({ type: "list", items: ["Chaves", "Porta"] } as never, words, 10, "pt-BR"), { items: [1.5, 3] });

  // 3) batida: clique a 100 bpm começando em 0,20 s
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "genio-motion-"));
  try {
    const sr = 11025;
    const x = new Float32Array(sr * 30);
    for (let b = 0.2; b < 29.9; b += 0.6) for (let i = 0; i < 400; i++) x[Math.floor(b * sr) + i] = Math.sin(i / 4) * Math.exp(-i / 90);
    const hit = beatNear(onsets(x), 15.1);
    assert.ok(hit && Math.abs(hit.period - 0.6) < 0.01 && Math.abs(hit.beat - 15.2) < 0.04, JSON.stringify(hit));
    assert.equal(beatNear(onsets(new Float32Array(sr * 30)), 15), null, "silêncio não tem batida");
    const raw = path.join(dir, "a.f32");
    const wav = path.join(dir, "a.wav");
    fs.writeFileSync(raw, Buffer.from(x.buffer));
    await ffmpeg(["-f", "f32le", "-ar", String(sr), "-ac", "1", "-i", raw, wav]);
    const cuts = [12.1, 17.9];
    const sh = await beatShifts(cuts, [{ file: wav, from: 2, to: 32 }]);
    cuts.forEach((c, i) => {
      const at = c + sh[i] - 2 - 0.2;
      assert.ok(Math.abs(sh[i]) <= MAX_SHIFT && Math.abs(at / 0.6 - Math.round(at / 0.6)) < 0.08, `corte ${c} → ${sh[i]}`);
    });
    assert.deepEqual(await beatShifts([5.1], [{ file: "x", from: 0, to: 60, bpm: 60 }]), [-0.1]);
    assert.deepEqual(await beatShifts([5.1], []), [0]);

    // 4) silêncio: mede o som de verdade depois do filtro
    const out = path.join(dir, "s.wav");
    await ffmpeg(["-f", "lavfi", "-i", "sine=f=440:d=6", "-af", `volume='${duckExpression([{ start: 2, end: 2.75, scene: "s1" }])}':eval=frame`, "-ar", "11025", "-ac", "1", "-c:a", "pcm_s16le", out]);
    const b = fs.readFileSync(out);
    const head = b.length - 6 * sr * 2; // cabeçalho do WAV
    const rms = (a: number, z: number) => {
      let s = 0;
      const [i0, i1] = [Math.floor(a * sr), Math.floor(z * sr)];
      for (let i = i0; i < i1; i++) s += b.readInt16LE(head + i * 2) ** 2;
      return Math.sqrt(s / (i1 - i0));
    };
    assert.ok(rms(2.1, 2.65) < rms(0.5, 1.5) / 300, "mudo no vão");
    assert.ok(rms(2.95, 3.5) > rms(0.5, 1.5) * 0.95, "volta de uma vez");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  const say = "E atrás da porta, estava ele".split(" ").map((text, i) => ({ text, start: i * 0.5, end: i * 0.5 + 0.4 }));
  assert.ok(Math.abs((revealCut(say, "ele") ?? 0) - 1.95) < 1e-9, "corta na vírgula");
  assert.equal(revealCut(say, "dragão"), null);

  // 5) emendas
  const scene = (o: Partial<RenderScene>) => ({ id: "a", index: 1, durationInFrames: 120, visual: { type: "stock_image" }, imageUrl: "x.jpg", ...o }) as RenderScene;
  assert.equal(linkBetween(scene({}), scene({ index: 3 }), false)?.kind, "mergulho");
  assert.equal(linkBetween(scene({}), scene({ index: 4 }), false), null, "nem toda troca tem emenda");
  assert.equal(linkBetween(scene({}), scene({ index: 4, isChapterStart: true }), false)?.kind, "forma");
  assert.equal(linkBetween(scene({}), scene({ index: 3, reveal: true } as never), false), null, "revelação = corte seco");

  // 6) preparação e impacto
  const body = (air: number): Body => ({ head: [0, GROUND - 260 - air], neck: [0, GROUND - 220 - air], hip: [0, GROUND - 120 - air], lf: [-20, GROUND - air], rf: [20, GROUND - air] }) as unknown as Body;
  const jump = (t: number) => body(t > 1 && t < 1.6 ? 120 * Math.sin((Math.PI * (t - 1)) / 0.6) : 0);
  assert.ok(airOf(jump(1.3)) > 100);
  assert.ok(squashAt("pular", 0.92, jump, 1).sy < 0.95, "agacha antes de sair do chão");
  assert.ok(squashAt("pular", 1.12, jump, 1).sy > 1.05, "estica subindo");
  assert.ok(squashAt("pular", 1.64, jump, 1).sy < 0.9, "amassa ao pousar");
  assert.ok(Math.abs(squashAt("pular", 2.8, jump, 1).sy - 1) < 0.01, "assenta");
  assert.equal(squashAt("correr", 1.1, jump, 1), NO_SQUASH);
  assert.equal(squashAt("pular", 1.1, jump, 0), NO_SQUASH);
  const q = squashAt("pular", 0.92, jump, 1);
  assert.ok(Math.abs(q.sx * q.sx * q.sy - 1) < 1e-9, "volume constante");
  assert.deepEqual(squashBody(jump(0.92), { ...q, rot: 0 }, 0).lf[1], GROUND, "pé plantado");
  assert.ok(cartoonAmount(2, "engracado") > cartoonAmount(2, "triste"));
  console.log("PASS movimento");
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
