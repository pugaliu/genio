// Vídeo curto de verdade SEM Claude: roteiro escrito à mão → voz → imagens (palitinho) → render, e mede no arquivo pronto o silêncio da
// revelação, os cortes na batida e a palavra em que cada coisa entra.
// Uso: npx tsx scripts/test-narration.ts [--voice studio:heitor] [--style noir] [--only-voice] → data/cache/test-narracao/<voz>/
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { DATA_DIR } from "../lib/paths";
import { resolveJobDrawings } from "../lib/stickIcons";
import { emptyTemplate } from "../lib/templateSchema";
import type { Caption, ScenesFile, StickItem, StickScene, VideoProps } from "../remotion/types";
import { readJson, writeJson, type StepContext } from "../worker/context";
import { render } from "../worker/steps/render";
import { voice, type Timeline } from "../worker/steps/voice";

const arg = (n: string, d: string) => (process.argv.includes(`--${n}`) ? process.argv[process.argv.indexOf(`--${n}`) + 1] : d);
const voiceId = arg("voice", "studio:heitor");
const style = arg("style", "palitinho") as "palitinho" | "noir";
const it = (name: string, place: StickItem["place"], color: string, word: string): StickItem => ({ name, place, color, size: "g", word });
const st = (setting: StickScene["setting"], action: StickScene["action"], time: StickScene["time"], more: Partial<StickScene> = {}): StickScene => ({ setting, action, time, zombies: 0, props: [], mood: "calmo", ...more });
const LINES: [string, StickScene, { reveal?: string }?][] = [
  ["Era 3h15 da madrugada de 12 de maio de 1987 quando o seu Antônio ouviu o cachorro latir.", st("quarto", "acordar", "noite")],
  ["Ele pegou a lanterna, abriu a porta e viu uma chave caída bem no meio da estrada.", st("fazenda", "procurar", "noite", { items: [it("flashlight", "ceu", "#ffd23f", "lanterna"), it("key", "chao", "#ffd23f", "chave")] })],
  ["De repente, um barulho atrás dele. O homem pulou de susto e quase caiu dentro do poço.", st("milharal", "pular", "noite", { mood: "engracado" })],
  ["Ele andou 200 metros no escuro, com o coração batendo forte, até o velho celeiro.", st("celeiro", "andar", "noite")],
  ["A porta rangeu devagar. Alguém tinha acendido uma vela lá dentro. E, sentado na cadeira, olhando pra ele, estava o próprio Antônio.", st("casa", "assustado", "noite", { mood: "panico", items: [it("candle", "chao", "#ffd23f", "vela")] }), { reveal: "próprio" }],
  ["Até hoje, 97% da cidade jura que é mentira. Os outros 3% não saem de casa de noite.", st("cidade", "falar", "tarde")],
];

async function main() {
  const dir = path.join(DATA_DIR, "cache", "test-narracao", voiceId.replace(/\W+/g, "-") + (style === "noir" ? "-noir" : ""));
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const scenes: ScenesFile["scenes"] = LINES.map(([narration, stick, more], i) => ({ id: `s${String(i + 1).padStart(3, "0")}`, chapterIndex: 0, chapterTitle: "Teste", narration, visual: { type: "stick", searchTerms: [], stick } as never, ...more }));
  // o noir mistura cartelas com as cenas animadas
  if (style === "noir") scenes[5].visual = { type: "stat", searchTerms: [], statValue: "97%", statLabel: "da cidade jura que é mentira" };
  writeJson(path.join(dir, "scenes.json"), { title: "A chave do celeiro", language: "pt-BR", chapters: [{ title: "Teste", musicMood: "suspense" }], scenes, musicMood: "suspense" });
  const items = scenes.flatMap((s) => s.visual.stick?.items ?? []);
  assert.equal(resolveJobDrawings(dir, scenes).found.length, items.length, "desenhos achados");
  writeJson(path.join(dir, "visuals.json"), {});
  const t = { ...emptyTemplate(), id: 0, name: "Teste", voiceId, visualStyle: style } as never as StepContext["template"];
  t.editStyle = { ...t.editStyle, musicSource: "gerada" };
  const ctx: StepContext = { job: { id: 7 } as never, template: t, dir, minutes: 1, style, format: "long", step: "voice", log: (m) => console.log("  ", m), progress: () => {}, checkCancelled: () => {}, signal: new AbortController().signal };
  const t0 = Date.now();
  await voice(ctx);
  const tl = readJson<Timeline>(path.join(dir, "timeline.json"));
  console.log(`voz: ${((Date.now() - t0) / 1000).toFixed(0)} s para ${tl.durationSec.toFixed(1)} s de vídeo`);
  const caps = readJson<Caption[]>(path.join(dir, "subtitles.json"));
  const words = caps.flatMap((c) => c.words ?? []);
  assert.ok(words.some((w) => w.t.startsWith("3h15")) && words.some((w) => w.t.startsWith("97%")), "a legenda guarda o escrito");
  assert.equal(tl.reveals?.length, 1, "uma revelação");
  if (process.argv.includes("--only-voice")) return;
  await render(ctx).catch((e) => {
    // o fim da etapa grava no banco; este vídeo não existe lá
    if (!fs.existsSync(path.join(dir, "video.mp4"))) throw e;
    console.log("   (sem registro no banco: esperado neste teste)");
  });
  const props = readJson<VideoProps>(path.join(dir, "props.json"));
  for (const s of props.scenes) for (const d of s.visual.stick?.drawings ?? []) console.log(`   ${s.id} ${d.name}: entra em ${(s.startFrame / 30 + (d.at ?? 0)).toFixed(2)} s; "${d.word}" é dita em ${words.find((w) => w.t.toLowerCase().startsWith(d.word ?? "?"))?.s.toFixed(2)} s`);
  console.log("cortes movidos (quadros):", JSON.stringify(readJson<{ shifts: object }>(path.join(dir, "cuts.json")).shifts));
  const r = tl.reveals![0];
  // mede em PCM no arquivo final
  const pcm = path.join(dir, "final.f32");
  execFileSync("ffmpeg", ["-loglevel", "error", "-y", "-i", path.join(dir, "video.mp4"), "-vn", "-ac", "1", "-ar", "16000", "-f", "f32le", pcm]);
  const buf = fs.readFileSync(pcm);
  const x = new Float32Array(buf.buffer, buf.byteOffset, buf.length / 4);
  const level = (a: number, b: number) => {
    let s = 0;
    const [i, j] = [Math.floor(a * 16000), Math.floor(b * 16000)];
    for (let k = i; k < j; k++) s += x[k] * x[k];
    return 10 * Math.log10(s / (j - i) + 1e-12);
  };
  const hush = level(r.start + 0.08, r.end - 0.08);
  const after = level(r.end, r.end + 0.6);
  const before = level(r.start - 1.2, r.start - 0.3);
  console.log(`silêncio ${r.start.toFixed(2)}–${r.end.toFixed(2)} s: antes ${before.toFixed(0)} dB, no vão ${hush.toFixed(0)} dB, depois ${after.toFixed(0)} dB`);
  assert.ok(hush < before - 30 && hush < after - 30, "o vão tem que ser mudo");
  console.log("PASS", path.join(dir, "video.mp4"));
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
