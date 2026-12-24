// Folha de movimento: quadros EM SEQUÊNCIA para olhar o que só existe no tempo (preparação e impacto, objeto na palavra, emendas).
// Uso: npx tsx scripts/test-motion-sheet.ts [--only pulo|palavra|emendas] → data/cache/test-motion/<nome>.jpg
import fs from "node:fs";
import path from "node:path";
import sharp, { type OverlayOptions } from "sharp";
import { openBrowser, renderStill, selectComposition } from "@remotion/renderer";
import { getBundle } from "../lib/remotion";
import { DATA_DIR, ROOT_DIR } from "../lib/paths";
import { drawingsFor, findDrawing } from "../lib/stickIcons";
import type { RenderScene, StickItem, StickScene, StyleId, VideoProps } from "../remotion/types";

const W = 1920;
const H = 1080;
const only = process.argv.includes("--only") ? process.argv[process.argv.indexOf("--only") + 1] : "";
const it = (name: string, place: StickItem["place"], color: string): StickItem => ({ name, place, color, size: "g" });
const st = (setting: StickScene["setting"], action: StickScene["action"], more: Partial<StickScene> = {}): StickScene => ({ setting, action, time: "tarde", zombies: 0, props: [], mood: "calmo", ...more, drawings: drawingsFor(more.items, Object.fromEntries((more.items ?? []).map((i) => [i.name, findDrawing(i.name)]))) });
const F = 90;
const mk = (visual: RenderScene["visual"], i: number, more: Partial<RenderScene> = {}): RenderScene => ({ index: i, id: `s${i}`, chapterIndex: 0, chapterTitle: "Capítulo", isChapterStart: false, startFrame: i * F, durationInFrames: F, speechFrames: F - 8, narration: "", visual, imageUrl: null, blurUrl: null, ...more });
const stick = (s: StickScene, i: number) => mk({ type: "stick", searchTerms: [], stick: s } as unknown as RenderScene["visual"], i);
const video = (style: StyleId, scenes: RenderScene[]) => ({ style, fps: 30, width: W, height: H, totalFrames: F * scenes.length, title: "Teste", burnSubtitles: false, scenes, captions: [], edit: { transition: "fade", zoom: "suave", dynamics: 2, link: true } }) as unknown as VideoProps;

async function main() {
  const photo = async (n: string) => `data:image/jpeg;base64,${(await sharp(path.join(ROOT_DIR, "public", "style-previews", n)).resize(1280, 720, { fit: "cover" }).jpeg({ quality: 80 }).toBuffer()).toString("base64")}`;
  const [p1, p2] = await Promise.all([photo("popup.jpg"), photo("aurora.jpg")]);
  const ph = (i: number, u: string, more: Partial<RenderScene> = {}) => mk({ type: "stock_image", searchTerms: [] } as unknown as RenderScene["visual"], i, { imageUrl: u, blurUrl: u, ...more });
  const late = st("fazenda", "parado", { items: [it("key", "ceu", "#ffd23f"), it("tractor", "chao", "#d9493f")] });
  late.drawings = late.drawings?.map((d, i) => ({ ...d, at: i ? 2 : 1 }));
  const link2d = [stick(st("fazenda", "parado", { items: [it("key", "ceu", "#ffd23f")] }), 0), stick(st("cidade", "acenar", { time: "noite" }), 1)];
  const photos = [ph(0, p1), ph(1, p2, { isChapterStart: true }), ph(2, p1), ph(3, p2), ph(4, p1), ph(5, p2), ph(6, p1), ph(7, p2), ph(8, p1), ph(9, p2)];
  const row = (from: number, step: number, n = 8) => Array.from({ length: n }, (_, i) => from + i * step);
  const sheets: { name: string; rows: { v: VideoProps; frames: number[] }[] }[] = [
    { name: "pulo", rows: [{ v: video("palitinho", [stick(st("rua", "pular", { mood: "engracado" }), 0)]), frames: row(8, 3, 16) }, { v: video("mundo3d", [stick(st("rua", "pular", { mood: "engracado" }), 0)]), frames: row(8, 6) }, { v: video("palitinho", [stick(st("rua", "lutar", { mood: "engracado" }), 0)]), frames: row(8, 4) }] },
    { name: "palavra", rows: [{ v: video("palitinho", [stick(late, 0)]), frames: [10, 28, 32, 36, 55, 61, 65, 80] }, { v: video("mundo3d", [stick(late, 0)]), frames: [10, 28, 32, 36, 55, 61, 65, 80] }] },
    { name: "emendas", rows: [{ v: video("palitinho", link2d), frames: row(88, 2) }, { v: video("documentario", photos), frames: row(88, 2, 8) }, { v: video("documentario", photos), frames: row(268, 2) }, { v: video("documentario", photos), frames: row(180, 2) }] },
  ];
  const dir = path.join(DATA_DIR, "cache", "test-motion");
  fs.mkdirSync(dir, { recursive: true });
  const serveUrl = await getBundle(() => {});
  const browser = await openBrowser("chrome", { chromiumOptions: { gl: "angle" } });
  const [w, h] = [Math.round(W * 0.2), Math.round(H * 0.2)];
  for (const sh of sheets.filter((x) => !only || x.name === only)) {
    const jobs: { v: VideoProps; f: number; row: number; col: number }[] = [];
    let r = 0;
    for (const x of sh.rows) {
      x.frames.forEach((f, i) => jobs.push({ v: x.v, f, row: r + Math.floor(i / 8), col: i % 8 }));
      r += Math.ceil(x.frames.length / 8);
    }
    const out: OverlayOptions[] = [];
    const comps = new Map<VideoProps, Awaited<ReturnType<typeof selectComposition>>>();
    for (const x of sh.rows) comps.set(x.v, await selectComposition({ serveUrl, id: "Main", inputProps: x.v, logLevel: "error", puppeteerInstance: browser }));
    await Promise.all(
      [0, 1, 2].map(async () => {
        for (let j = jobs.shift(); j; j = jobs.shift()) {
          const q = await renderStill({ composition: comps.get(j.v)!, serveUrl, inputProps: j.v, frame: j.f, imageFormat: "jpeg", scale: 0.2, logLevel: "error", puppeteerInstance: browser });
          out.push({ input: await sharp(q.buffer!).resize(w - 4, h - 4).toBuffer(), left: j.col * w, top: j.row * h });
        }
      }),
    );
    const file = path.join(dir, `${sh.name}.jpg`);
    await sharp({ create: { width: w * 8, height: h * r, channels: 3, background: "#fff" } }).composite(out).jpeg({ quality: 82 }).toFile(file);
    console.log(file);
  }
  await browser.close({ silent: true });
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
