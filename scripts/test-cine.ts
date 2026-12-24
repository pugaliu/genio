// Teste da direção de cinema das animações 2D (sem Claude): qual molde usa, arquivo do vídeo, vídeo antigo sem mudança, montagem dos
// planos, elenco fixo e schema do roteiro. --video faz um vídeo curto com voz e render. Com --render [--v] [--look noir|torto|lampiao] desenha uma folha de quadros em data/cache/test-cine/.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import sharp, { type OverlayOptions } from "sharp";
import { z } from "zod";
import { eras, planBackdrops } from "../lib/backdrops";
import { castOf, cineCraftLines, cineOf, readCine, saveCine, withCast } from "../lib/cineLook";
import { STEP_OUTPUTS } from "../lib/jobs";
import { DATA_DIR } from "../lib/paths";
import { drawingsFor, findDrawing } from "../lib/stickIcons";
import { defaultEditStyle, EditStyleSchema } from "../lib/templateSchema";
import { CINE_IDS, type CineId } from "../remotion/stick/cine/look";
import { MODERN_THEMES } from "../remotion/stick/places/catalog";
import { statText } from "../remotion/common";
import { planAt, planShots } from "../remotion/stick/cine/shots";
import type { RenderScene, SceneVisual, StickScene, VideoProps } from "../remotion/types";
import { blockSchema } from "../worker/steps/script";

const arg = (n: string) => { const i = process.argv.indexOf(`--${n}`); return i >= 0 ? process.argv[i + 1] : undefined; };
const base: StickScene = { setting: "casa", action: "parado", time: "noite", zombies: 0, props: [], mood: "calmo" };

function logic() {
  const e = defaultEditStyle();
  assert.equal(cineOf("noir", e), "noir");
  assert.equal(cineOf("palitinho", { ...e, preset: "espantalho-narrador" }), "lampiao");
  assert.equal(cineOf("palitinho", { ...e, preset: "historia-animada" }), "torto");
  assert.equal(cineOf("palitinho", { ...e, preset: "mundo-estranho" }), null, "molde que o dono não pediu fica igual");
  assert.equal(cineOf("noir", { ...e, cine: "classico" }), null);
  assert.equal(cineOf("mundo3d", { ...e, cine: "noir" }), null);
  const old: Record<string, unknown> = { ...e };
  delete old.cine;
  assert.equal(EditStyleSchema.parse(old).cine, "auto", "molde antigo");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "genio-cine-"));
  assert.equal(readCine(dir), null, "vídeo antigo sem direção");
  saveCine(dir, "torto");
  assert.equal(readCine(dir), "torto");
  saveCine(dir, null);
  assert.equal(readCine(dir), null);
  fs.rmSync(dir, { recursive: true, force: true });
  assert.ok(STEP_OUTPUTS.script.includes("cine-look.json"));
  // planos: cobrem a cena toda, nenhum curto demais, nunca dois iguais seguidos, detalhe na palavra
  const draw = drawingsFor([{ name: "key", place: "chao", word: "chave" }], { key: findDrawing("key") }).map((d) => ({ ...d, at: 3 }));
  assert.equal(draw.length, 1);
  let n = 0;
  for (const dur of [1.2, 2, 3, 4.5, 6, 8, 11, 16])
    for (let i = 0; i < 6; i++)
      for (const pace of [1, 3, 5])
        for (const s of [base, { ...base, drawings: draw }, { ...base, action: "dirigir" as const }, { ...base, insert: { kind: "caderno" as const, title: "Dia 3", lines: ["nada mudou"], at: 2.4 } }, { ...base, insert: { kind: "placa" as const, title: "Fechado", at: 0.2 } }, { ...base, insert: { kind: "objeto" as const } }]) {
          const p = planShots(s, dur, i, pace);
          assert.equal(p[0].from, 0);
          assert.ok(Math.abs(p[p.length - 1].to - dur) < 1e-6);
          p.forEach((x, j) => {
            if (j) assert.ok(Math.abs(x.from - p[j - 1].to) < 1e-6 && x.kind !== p[j - 1].kind, JSON.stringify(p));
            assert.ok(x.to - x.from >= Math.min(dur, 1.2) - 0.01, `${dur} ${JSON.stringify(p)}`);
          });
          if (s.action === "dirigir") assert.ok(p.every((x) => x.kind !== "close"));
          assert.equal(planAt(p, dur).to, p[p.length - 1].to);
          n++;
        }
  const cut = planShots({ ...base, drawings: draw }, 8, 0).find((x) => x.kind === "detalhe")!;
  assert.ok(Math.abs(cut.from - 2.9) < 0.01, "o objeto entra na tela cheia quando é dito");
  assert.ok(!planShots({ ...base, insert: { kind: "placa" } }, 6, 0).some((x) => x.kind === "detalhe"), "detalhe vazio não entra");
  // elenco: o mesmo nome, a mesma cara
  const wear = { outfit: "terno", color: "cinza" } as const;
  const cast = castOf([{ visual: { type: "stick", searchTerms: [], stick: { ...base, who: "Prefeito", look: "idoso", wear } } }]);
  const s2 = withCast({ ...base, look: "homem", partner: { who: "prefeito ", look: "bone" } }, cast);
  assert.deepEqual([s2.look, s2.partner!.look, s2.partner!.wear], ["homem", "idoso", wear]);
  // roteiro: valor errado some; continua virando JSON Schema
  const parse = (stick: object) => {
    const r = blockSchema(1).safeParse({ title: "Teste", chapters: [{ title: "Um", scenes: [{ narration: "Uma frase.", visual: { type: "stick", searchTerms: ["stick figure"], stick: { ...base, ...stick } } }] }] });
    assert.ok(r.success, JSON.stringify(r.error?.issues));
    return r.data.chapters[0].scenes[0].visual.stick!;
  };
  assert.equal(parse({ insert: { kind: "nada" } }).insert, undefined);
  assert.equal(parse({ insert: { kind: "rota", lines: ["Casa", "Porto"], title: "12 km" }, crowd: 4, who: "Ana" }).insert!.kind, "rota");
  assert.equal(parse({ wear: { outfit: "armadura", color: "azul" } }).wear, undefined);
  assert.ok(z.toJSONSchema(blockSchema(2)).properties?.chapters);
  // história de época: o ano do letreiro vale até o próximo; cenário marcado como antigo e sem variação moderna
  const tale = ["PARIS, 1925", undefined, "2024", undefined].map((label, i) => ({ id: `s${i}`, narration: "Uma frase.", visual: { type: "stick" as const, searchTerms: [], stick: { ...base, setting: "quarto" as const, label } } }));
  assert.deepEqual([...eras(tale).values()], [true, true, false, false]);
  const plan = planBackdrops(tale.slice(0, 2), "epoca", []).scenes;
  assert.ok(plan.s0.backdrop.old && !MODERN_THEMES.has(plan.s0.backdrop.theme));
  assert.ok(!planBackdrops(tale.slice(2), "hoje", []).scenes.s2.backdrop.old);
  assert.deepEqual([statText("1909", 0), statText("97%", 0), statText("97%", 1)], ["1909", "\u00a0", "97%"]);
  for (const id of CINE_IDS) assert.ok(cineCraftLines(id).join().includes("insert"));
  console.log(`✔ lógica (${n} montagens de cena)`);
}

const S = (o: Partial<StickScene> & { narration?: string }): StickScene => ({ ...base, ...o });
type Demo = { visual: SceneVisual; at: number[]; sec?: number };
const stick = (o: Partial<StickScene>, at: number[], sec = 9): Demo => ({ visual: { type: "stick", searchTerms: [], stick: S(o) }, at, sec });
const lantern = { name: "oil lantern", place: "mao" as const, color: "#ffd23f" };
export const DEMOS: Record<CineId, Demo[]> = {
  noir: [
    stick({ setting: "cidade", action: "andar", look: "homem", wear: { outfit: "casaco", color: "marrom" }, label: "DIA 12", clock: "23:40", weather: "chuva" }, [0.8, 4, 7.6]),
    stick({ setting: "casa", action: "telefonar", look: "mulher", mood: "tenso", items: [{ name: "envelope", place: "chao", size: "g", word: "carta" }], insert: { kind: "cartao", title: "AVISO DE COBRANÇA", lines: ["Marta Lins", "vence hoje", "R$ 4.380"], at: 3 } }, [1, 5.4, 8]),
    stick({ setting: "escritorio" as never, action: "digitar", look: "idoso", wear: { outfit: "terno", color: "cinza" }, insert: { kind: "relogio", title: "04:47", at: 3 } }, [0.6, 4.5]),
    stick({ setting: "rua", action: "falar", look: "bone", partner: { look: "chapeu", wear: { outfit: "terno", color: "preto" }, action: "parado" }, crowd: 4, mood: "calmo", time: "entardecer" }, [0.6, 4.4]),
    stick({ setting: "estrada", action: "fugir", look: "bone", mood: "panico", zombies: 1, threat: "vulto" }, [0.6, 3.9, 7.4]),
    stick({ action: "chorar", look: "menina", mood: "triste", shot: "close", insert: { kind: "rota", title: "38 km", lines: ["Estação", "Porto velho"], at: 3 } }, [1, 5.4]),
    stick({ insert: { kind: "caderno", title: "Dia 33", lines: ["Luz na serra.", "Três vezes.", "Alguém respondeu."], at: 2 } }, [5.5]),
    stick({ insert: { kind: "celular", title: "23:59", lines: ["Você está em casa?", "Estou", "Então quem é na janela?"], at: 2 } }, [5.2]),
    stick({ insert: { kind: "placa", title: "Hotel Aurora", at: 2 } }, [4]),
    stick({ insert: { kind: "calendario", title: "O prazo", lines: ["12/26", "01/27", "02/27", "04/27"], at: 2 } }, [4]),
    { visual: { type: "list", searchTerms: [], heading: "9 dias", items: ["Febre alta", "Dor de cabeça", "Nenhuma resposta"] }, at: [5] },
    { visual: { type: "stat", searchTerms: [], statValue: "97%", statLabel: "nunca voltaram para buscar" }, at: [5] },
  ],
  torto: [
    stick({ setting: "rua", action: "andar", time: "manha", look: "homem", label: "DIA 1", clock: "07:30", mood: "engracado" }, [0.8, 4, 7.6]),
    stick({ setting: "cidade", action: "falar", time: "tarde", look: "idoso", wear: { outfit: "terno", color: "roxo" }, label: "DIA 2", crowd: 8, mood: "engracado" }, [0.6, 4.2]),
    stick({ setting: "mercado", action: "comemorar", time: "tarde", look: "mulher", label: "DIA 3", mood: "triunfo", insert: { kind: "placa", title: "Pepino: 900", at: 3 } }, [0.6, 4.6, 8]),
    stick({ setting: "escola", action: "pensar", time: "manha", look: "menina", label: "DIA 4", insert: { kind: "tela", title: "Prefeito proíbe a sede", lines: ["multa de 3 baldes"], at: 3 } }, [0.6, 5, 8]),
    stick({ setting: "casa", action: "assustado", time: "tarde", look: "bone", label: "DIA 6", mood: "panico" }, [0.6, 3.6, 7]),
    stick({ setting: "rua", action: "parado", time: "entardecer", label: "DIA 7", odd: ["olhos_no_ceu", "duas_luas"] }, [2, 5]),
  ],
  lampiao: [
    stick({ setting: "milharal", narrator: true, mood: "tenso" }, [0.6, 4.4, 7.6]),
    stick({ setting: "fazenda", action: "andar", time: "entardecer", look: "chapeu", flashback: true, label: "1987", clock: "18:40", items: [lantern], mood: "tenso" }, [0.8, 4, 7.6]),
    stick({ setting: "celeiro", action: "esconder", look: "menina", flashback: true, zombies: 1, threat: "vulto", mood: "panico" }, [0.8, 4, 7.6]),
    stick({ setting: "casa", action: "escrever", look: "mulher", flashback: true, insert: { kind: "caderno", title: "12 de junho", lines: ["O cachorro latiu", "para o poço seco."], at: 2.5 } }, [0.6, 5.6]),
    stick({ setting: "estrada", action: "cavar", look: "homem", flashback: true, time: "noite", items: [{ name: "tombstone", place: "chao", size: "m" }] }, [0.6, 4.4]),
  ],
};
export function demoVideo(look: CineId, vertical: boolean, demos = DEMOS[look]): { props: VideoProps; frames: number[] } {
  let start = 0;
  const frames: number[] = [];
  const scenes: RenderScene[] = demos.map((d, i) => {
    const len = Math.round((d.sec ?? 9) * 30);
    const st = d.visual.stick;
    const visual = st ? { ...d.visual, stick: { ...st, drawings: drawingsFor(st.items, Object.fromEntries((st.items ?? []).map((x) => [x.name, findDrawing(x.name)]))) } } : d.visual;
    for (const a of d.at) frames.push(start + Math.round(a * 30));
    const s: RenderScene = { index: i, id: `s${i}`, chapterIndex: 0, chapterTitle: "Teste", isChapterStart: i === 0, startFrame: start, durationInFrames: len, speechFrames: len - 10, narration: "", visual, imageUrl: null, blurUrl: null };
    start += len;
    return s;
  });
  const plan = planBackdrops(scenes, `cine-${look}`, []).scenes;
  for (const s of scenes) if (s.visual.stick && plan[s.id]) s.visual.stick.backdrop = plan[s.id].backdrop;
  return { frames, props: { style: look === "noir" ? "noir" : "palitinho", format: vertical ? "short" : "long", edit: { transition: "corte", zoom: "suave", dynamics: 2 }, fps: 30, width: vertical ? 1080 : 1920, height: vertical ? 1920 : 1080, totalFrames: start, title: "Teste", burnSubtitles: false, cine: look, scenes, captions: [] } };
}

async function sheet(look: CineId, vertical: boolean) {
  const { getBundle } = await import("../lib/remotion");
  const { renderStill, selectComposition, openBrowser } = await import("@remotion/renderer");
  const serveUrl = await getBundle(() => {});
  const { props, frames } = demoVideo(look, vertical);
  const composition = await selectComposition({ serveUrl, id: "Main", inputProps: props, logLevel: "error" });
  const out = path.join(DATA_DIR, "cache", "test-cine");
  fs.mkdirSync(out, { recursive: true });
  const tw = vertical ? 300 : 620;
  const th = vertical ? 533 : 349;
  const cols = vertical ? 7 : 3;
  const tiles: OverlayOptions[] = [];
  const browser = await openBrowser("chrome", { chromiumOptions: { gl: "angle" } });
  let next = 0;
  await Promise.all([0, 1, 2].map(async () => {
    while (next < frames.length) {
      const i = next++;
      const { buffer } = await renderStill({ serveUrl, composition, inputProps: props, frame: frames[i], imageFormat: "jpeg", scale: vertical ? 0.4 : 0.5, puppeteerInstance: browser, logLevel: "error" });
      tiles.push({ input: await sharp(buffer!).resize(tw, th).toBuffer(), left: (i % cols) * (tw + 6), top: Math.floor(i / cols) * (th + 6) });
    }
  }));
  await browser.close({ silent: true });
  const file = path.join(out, `${look}${vertical ? "-v" : ""}.jpg`);
  await sharp({ create: { width: cols * (tw + 6), height: Math.ceil(frames.length / cols) * (th + 6), channels: 3, background: "#777" } }).composite(tiles).jpeg({ quality: 85 }).toFile(file);
  console.log("✔", file);
}

/** Vídeo curto de verdade (voz grátis + render), roteiro escrito à mão: o detalhe entra na palavra e a pessoa não troca de cara. */
async function video() {
  const { voice } = await import("../worker/steps/voice");
  const { render } = await import("../worker/steps/render");
  const { emptyTemplate } = await import("../lib/templateSchema");
  const { ffmpeg } = await import("../lib/proc");
  const dir = path.join(DATA_DIR, "cache", "test-cine", "video");
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const write = (f: string, v: unknown) => fs.writeFileSync(path.join(dir, f), JSON.stringify(v));
  const wear = { outfit: "casaco", color: "marrom" } as const;
  const lines: [string, SceneVisual][] = [
    ["Às onze e quarenta da noite, Otávio ainda andava pela cidade vazia.", { type: "stick", searchTerms: [], stick: S({ setting: "cidade", action: "andar", who: "Otávio", look: "homem", wear, label: "DIA 12", clock: "23:40" }) }],
    ["Em casa, o celular acendeu com uma mensagem que ninguém deveria ter mandado.", { type: "stick", searchTerms: [], stick: S({ action: "pensar", who: "Otávio", mood: "tenso", insert: { kind: "celular", title: "23:59", lines: ["Você está em casa?"], word: "mensagem" } }) }],
    ["Ele abriu o caderno velho e leu a última página.", { type: "stick", searchTerms: [], stick: S({ action: "escrever", who: "Otávio", insert: { kind: "caderno", title: "Dia 11", lines: ["Não atenda."], word: "caderno" } }) }],
  ];
  const scenes = lines.map(([narration, visual], i) => ({ id: `s00${i + 1}`, chapterIndex: 0, chapterTitle: "Teste", narration, visual }));
  write("scenes.json", { title: "Teste", language: "pt-BR", chapters: [{ title: "Teste", musicMood: "suspense" }], scenes, musicMood: "suspense" });
  write("visuals.json", {});
  saveCine(dir, "noir");
  const t = { ...emptyTemplate(), id: 0, name: "Teste", voiceId: "pt-BR-AntonioNeural", visualStyle: "noir" };
  t.editStyle = { ...t.editStyle, musicSource: "gerada" };
  const ctx = { job: { id: 8 }, template: t, dir, minutes: 1, style: "noir", format: "long", step: "voice", log: () => {}, progress: () => {}, checkCancelled: () => {}, signal: new AbortController().signal } as unknown as Parameters<typeof voice>[0];
  await voice(ctx);
  const t0 = Date.now();
  await render(ctx).catch((e) => { if (!fs.existsSync(path.join(dir, "video.mp4"))) throw e; }); // o fim grava no banco; este vídeo não existe lá
  const secs = (Date.now() - t0) / 1000;
  const props = JSON.parse(fs.readFileSync(path.join(dir, "props.json"), "utf8")) as VideoProps;
  assert.equal(props.cine, "noir");
  const sticks = props.scenes.map((s) => s.visual.stick!);
  assert.ok(sticks.every((s) => s.look === "homem" && s.wear?.color === "marrom"), "mesma pessoa em todas as cenas");
  assert.ok(sticks[1].insert!.at! > 0.8 && sticks[2].insert!.at! > 0.3, "detalhe marcado pela palavra dita");
  await ffmpeg(["-y", "-i", path.join(dir, "video.mp4"), "-vf", "fps=1.5,scale=480:-1,tile=6x5", "-frames:v", "1", path.join(dir, "..", "video.jpg")]);
  console.log(`✔ vídeo de ${(props.totalFrames / 30).toFixed(1)} s renderizado em ${secs.toFixed(0)} s; detalhes em ${sticks[1].insert!.at} s e ${sticks[2].insert!.at} s da cena`);
}

async function main() {
  logic();
  if (process.argv.includes("--video")) await video();
  if (process.argv.includes("--render")) for (const l of arg("look") ? [arg("look") as CineId] : CINE_IDS) await sheet(l, process.argv.includes("--v"));
}
main().then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
