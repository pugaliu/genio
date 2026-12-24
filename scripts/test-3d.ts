// Teste do mundo 3D (estilo "mundo3d"): renderiza quadros verticais de várias cenas com renderStill e confere que nenhum saiu
// vazio. Salva a folha de contato para olhar. Uso: npx tsx scripts/test-3d.ts [--set a|b|c|odd2d] [--out pasta] [--scale 0.2]
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { openBrowser, renderStill, selectComposition } from "@remotion/renderer";
import { getBundle } from "../lib/remotion";
import { DATA_DIR } from "../lib/paths";
import { drawingsFor, findDrawing } from "../lib/stickIcons";
import type { RenderScene, StickItem, StickScene, StyleId, VideoProps } from "../remotion/types";

const arg = (n: string, d = "") => (process.argv.includes(`--${n}`) ? process.argv[process.argv.indexOf(`--${n}`) + 1] : d);
const it = (name: string, place: StickItem["place"], color?: string, size?: StickItem["size"]): StickItem => ({ name, place, color, size });
const s = (setting: StickScene["setting"], action: StickScene["action"], time: StickScene["time"], more: Partial<StickScene> = {}): StickScene => {
  const map = Object.fromEntries((more.items ?? []).map((i) => [i.name, findDrawing(i.name)]));
  return { setting, action, time, zombies: 0, props: [], mood: "calmo", ...more, drawings: drawingsFor(more.items, map) };
};
const A = (head: NonNullable<StickScene["hero"]>["head"], color: string, action?: StickScene["action"]) => ({ head, color, action });

const SETS: Record<string, StickScene[]> = {
  a: [
    s("rua", "andar", "manha", { hero: A("tv", "#e2574c"), shot: "medio" }),
    s("cidade", "correr", "tarde", { hero: A("peixe", "#ff9f43"), mood: "panico", zombies: 2, threat: "vulto" }),
    s("floresta", "assustado", "noite", { hero: A("lampada", "#6b7fd7"), odd: ["olhos_no_ceu"], shot: "geral", say: "Eles voltaram" }),
    s("praia", "pescar", "entardecer", { hero: A("aquario", "#4fb0a5"), odd: ["duas_luas"], shot: "geral" }),
    s("casa", "falar", "tarde", { hero: A("nuvem", "#8fb7de"), others: [A("vela", "#c98a4b", "rir"), A("cubo", "#ed8fb0", "pensar")], say: "Cadê o teto?" }),
    s("mercado", "cair", "tarde", { hero: A("tv", "#e2574c"), odd: ["flutuando"], shot: "geral" }),
    s("quarto", "dormir", "noite", { hero: A("relogio", "#e2574c") }),
    s("mercado", "carregar", "manha", { hero: A("olho", "#5aa653"), items: [it("watermelon", "mao", "#4fa858")], others: [A("flor", "#d58bff", "acenar")] }),
    s("escola", "escrever", "manha", { hero: A("bola", "#f2b134"), shot: "medio" }),
    s("fazenda", "comemorar", "tarde", { hero: A("balao", "#e0483e"), items: [it("tractor", "chao", "#d9493f", "g"), it("cow", "fundo", "#f2ede4")], mood: "triunfo" }),
    s("milharal", "procurar", "noite", { hero: A("lampada", "#c98a4b"), zombies: 2, threat: "corvo", items: [it("oil lantern", "mao", "#ffd23f")] }),
    s("estrada", "dirigir", "tarde", { hero: A("tv", "#4d7cc7") }),
  ],
  b: [
    s("cidade", "andar", "tarde", { hero: A("peixe", "#ff9f43"), odd: ["gigante"] }),
    s("casa", "correr", "tarde", { hero: A("cubo", "#4fb0a5"), odd: ["minusculo"] }),
    s("rua", "dancar", "entardecer", { hero: A("relogio", "#e2574c"), odd: ["clones"] }),
    s("quarto", "assustado", "noite", { hero: A("nuvem", "#8fb7de"), odd: ["flutuando"], items: [it("armchair", "chao", "#c98a4b")] }),
    s("floresta", "parado", "manha", { hero: A("flor", "#ed8fb0"), odd: ["cabeca_para_baixo"] }),
    s("praia", "acenar", "tarde", { hero: A("bola", "#f2994a"), odd: ["cores_trocadas"] }),
    s("mercado", "falar", "manha", { hero: A("tv", "#6b7fd7"), odd: ["cabeca_solta"], say: "Onde eu parei?" }),
    s("rua", "parado", "tarde", { hero: A("aquario", "#4d7cc7"), odd: ["chuva_de_coisas"] }),
    s("hospital", "acordar", "manha", { hero: A("olho", "#4fb0a5") }),
    s("abrigo", "digitar", "noite", { hero: A("lampada", "#8e9a6b"), shot: "close" }),
    s("celeiro", "lutar", "tarde", { hero: A("cubo", "#e2574c"), zombies: 2, mood: "tenso" }),
    s("cidade", "acenar", "entardecer", { hero: A("tv", "#e2574c"), others: [A("nuvem", "#8fb7de", "rir")], odd: ["nas_alturas"] }),
  ],
  c: [
    s("casa", "cozinhar", "manha", { hero: A("nuvem", "#f2b134") }), s("fazenda", "cavar", "tarde", { hero: A("cubo", "#d58bff") }),
    s("floresta", "cortar_lenha", "tarde", { hero: A("bola", "#e2574c") }), s("celeiro", "tocar_bateria", "noite", { hero: A("tv", "#f2b134") }),
    s("cidade", "tocar_violino", "noite", { hero: A("vela", "#b37feb") }), s("fazenda", "escalar", "tarde", { hero: A("peixe", "#4fb0a5") }),
    s("estrada", "empurrar", "tarde", { hero: A("bola", "#ed8fb0") }), s("floresta", "arco_flecha", "manha", { hero: A("olho", "#5aa653") }),
    s("casa", "telefonar", "noite", { hero: A("relogio", "#6b7fd7"), shot: "close" }), s("rua", "chorar", "tarde", { hero: A("nuvem", "#8fb7de"), mood: "triste" }),
    s("milharal", "esconder", "noite", { hero: A("lampada", "#e2574c"), zombies: 1, threat: "lobo" }), s("hospital", "parado", "noite", { hero: A("balao", "#e2574c"), zombies: 1, threat: "fantasma" }),
  ],
  odd2d: [
    s("cidade", "andar", "tarde", { odd: ["gigante"] }), s("casa", "correr", "tarde", { odd: ["minusculo"] }), s("rua", "dancar", "entardecer", { odd: ["clones"] }),
    s("quarto", "assustado", "noite", { odd: ["flutuando"], items: [it("armchair", "chao", "#c98a4b")] }), s("floresta", "parado", "manha", { odd: ["cabeca_para_baixo"] }),
    s("praia", "acenar", "tarde", { odd: ["cores_trocadas"] }), s("floresta", "assustado", "noite", { odd: ["olhos_no_ceu"] }), s("telhado", "sentar", "noite", { odd: ["duas_luas"] }),
    s("rua", "parado", "tarde", { odd: ["chuva_de_coisas"], items: [it("fish", "ceu", "#4fb0a5")] }), s("mercado", "falar", "manha", { odd: ["cabeca_solta"], say: "Onde eu parei?" }),
    s("fazenda", "sentar", "entardecer", { odd: ["olhos_no_ceu", "duas_luas"] }), s("cidade", "acenar", "tarde", { odd: ["nas_alturas"] }),
  ],
};

async function main() {
  const set = arg("set", "a");
  const wide = process.argv.includes("--wide");
  const list = SETS[set];
  const F = 90;
  const [width, height] = wide ? [1920, 1080] : [1080, 1920];
  const scenes: RenderScene[] = list.map((stick, i) => ({ index: i, id: `s${i}`, chapterIndex: 0, chapterTitle: "Teste", isChapterStart: false, startFrame: i * F, durationInFrames: F, speechFrames: F - 8, narration: "", visual: { type: "stick", searchTerms: [], stick }, imageUrl: null, blurUrl: null }));
  const props: VideoProps = { style: (set === "odd2d" ? "palitinho" : "mundo3d") as StyleId, fps: 30, width, height, format: wide ? undefined : "short", totalFrames: F * list.length, title: "Teste", burnSubtitles: false, scenes, captions: [], edit: { transition: "corte", zoom: "suave", dynamics: 2 } } as VideoProps;
  const serveUrl = await getBundle(() => {});
  const browser = await openBrowser("chrome", { chromiumOptions: { gl: "angle" } });
  const composition = await selectComposition({ serveUrl, id: "Main", inputProps: props, logLevel: "error", puppeteerInstance: browser });
  const scale = Number(arg("scale", "0.22"));
  const w = Math.round(width * scale);
  const h = Math.round(height * scale);
  const jobs = scenes.flatMap((sc, i) => [48].map((f) => ({ i, frame: sc.startFrame + f })));
  const out: { input: Buffer; left: number; top: number }[] = [];
  const bad: string[] = [];
  const cols = wide ? 4 : 6;
  await Promise.all(
    [0, 1, 2].map(async () => {
      for (let j = jobs.shift(); j; j = jobs.shift()) {
        const r = await renderStill({ composition, serveUrl, inputProps: props, frame: j.frame, imageFormat: "jpeg", scale, logLevel: "error", puppeteerInstance: browser });
        const st = await sharp(r.buffer!).stats();
        if (st.entropy < 1.5) bad.push(`${list[j.i].setting}/${list[j.i].action} (entropia ${st.entropy.toFixed(1)})`);
        out.push({ input: await sharp(r.buffer!).resize(w, h).toBuffer(), left: (j.i % cols) * w, top: Math.floor(j.i / cols) * h });
      }
    }),
  );
  await browser.close({ silent: true });
  const dir = arg("out", path.join(DATA_DIR, "cache", "test-3d"));
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `3d-${set}${wide ? "-wide" : ""}.jpg`);
  await sharp({ create: { width: w * cols, height: h * Math.ceil(list.length / cols), channels: 3, background: "#fff" } }).composite(out).jpeg({ quality: 88 }).toFile(file);
  console.log(`${bad.length ? "✗" : "✓"} ${list.length} cenas (${set}) → ${file}`);
  if (bad.length) throw new Error(`Quadros vazios: ${bad.join(", ")}`);
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e);
    process.exit(1);
  },
);
