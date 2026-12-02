// Prévia rápida dos estilos (sem Claude, sem voz): renderiza alguns quadros (PNG) de cada estilo,
// usando as cenas de um job já renderizado (props.json) ou cenas de demonstração do palitinho.
// Uso: npx tsx scripts/preview-style.ts --job 6 --styles colagem,pixel,popup --format short --out <pasta>
//      npx tsx scripts/preview-style.ts --stick --format long --out <pasta>
import fs from "node:fs";
import path from "node:path";
import { getBundle, serveDir } from "../lib/remotion";
import { jobDir } from "../lib/jobs";
import type { RenderScene, StickScene, StyleId, VideoProps } from "../remotion/types";

const arg = (n: string) => {
  const i = process.argv.indexOf(`--${n}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
};

function stickDemo(): VideoProps {
  const farm = process.argv.includes("--farm");
  const farmDemos: [StickScene, string][] = [
    [{ setting: "milharal", action: "parado", time: "noite", zombies: 0, props: [], mood: "tenso", narrator: true }, "Eu estava aqui, no meio do milharal, quando tudo começou."],
    [{ setting: "fazenda", action: "andar", time: "entardecer", zombies: 1, threat: "vulto", look: "chapeu", props: ["lanterna"], mood: "tenso", flashback: true, label: "1987", clock: "18:40" }, "O velho Tonico voltava para casa."],
    [{ setting: "celeiro", action: "esconder", time: "noite", zombies: 1, threat: "fantasma", look: "menina", props: [], mood: "panico", flashback: true, clock: "23:10" }, "A menina se escondeu no celeiro."],
    [{ setting: "milharal", action: "assustado", time: "noite", zombies: 4, threat: "corvo", look: "idoso", props: [], mood: "panico", flashback: true, say: "Quem está aí?" }, "Os corvos não paravam de gritar."],
    [{ setting: "fazenda", action: "fugir", time: "noite", zombies: 2, threat: "lobo", look: "chapeu", props: ["lanterna"], mood: "panico", flashback: true }, "Ele correu da matilha."],
  ];
  const demos: [StickScene, string][] = farm ? farmDemos : [
    [{ setting: "quarto", action: "acordar", time: "amanhecer", zombies: 0, props: [], mood: "calmo", clock: "06:40" }, "Ele acordou como em qualquer outro dia."],
    [{ setting: "rua", action: "assustado", time: "manha", zombies: 3, props: ["mochila"], mood: "panico", say: "ISSO NÃO É NORMAL!", clock: "07:15" }, "Mas a rua estava cheia deles."],
    [{ setting: "cidade", action: "fugir", time: "manha", zombies: 4, props: ["mochila", "taco"], mood: "panico", clock: "07:20" }, "Correu como nunca."],
    [{ setting: "mercado", action: "procurar", time: "tarde", zombies: 0, props: ["mochila", "lanterna", "mapa"], mood: "tenso", clock: "13:05" }, "No mercado, procurou comida."],
    [{ setting: "rua", action: "lutar", time: "tarde", zombies: 2, props: ["taco"], mood: "tenso", clock: "15:30" }, "Teve que lutar."],
    [{ setting: "floresta", action: "esconder", time: "entardecer", zombies: 2, props: ["mochila"], mood: "tenso", clock: "18:10" }, "Se escondeu atrás dos arbustos."],
    [{ setting: "casa", action: "barricar", time: "noite", zombies: 0, props: ["tabuas"], mood: "tenso", clock: "20:40" }, "Fechou as janelas com tábuas."],
    [{ setting: "telhado", action: "comemorar", time: "noite", zombies: 0, props: ["lanterna"], mood: "triunfo", say: "SOBREVIVI!", clock: "23:59" }, "E sobreviveu ao primeiro dia."],
    [{ setting: "quarto", action: "assustado", time: "manha", zombies: 4, props: [], mood: "panico", clock: "07:00" }, "A rua inteira estava cheia de zumbis."],
  ];
  const fps = 30;
  const scenes: RenderScene[] = demos.map(([stick, narration], i) => ({
    index: i,
    id: `d${i}`,
    chapterIndex: 0,
    chapterTitle: "Dia 1",
    isChapterStart: i === 0,
    startFrame: i * 150,
    durationInFrames: 150,
    speechFrames: 120,
    narration,
    visual: { type: "stick", searchTerms: [], stick },
    imageUrl: null,
    blurUrl: null,
  }));
  return { style: "palitinho", fps, width: 1920, height: 1080, totalFrames: scenes.length * 150, title: "Demo", burnSubtitles: true, scenes, captions: scenes.map((s) => ({ start: s.startFrame / fps + 0.3, end: (s.startFrame + 140) / fps, text: s.narration })) };
}

async function main() {
  const out = arg("out") ?? path.join(process.cwd(), "data", "cache", "preview");
  fs.mkdirSync(out, { recursive: true });
  const format = (arg("format") ?? "long") as "long" | "short";
  const jobId = Number(arg("job"));
  const { renderStill, selectComposition } = await import("@remotion/renderer");
  let server: { url: string; close: () => void } | null = null;
  let base: VideoProps;
  if (process.argv.includes("--stick")) base = stickDemo();
  else {
    const dir = jobDir(jobId);
    server = await serveDir(dir);
    const raw = fs.readFileSync(path.join(dir, "props.json"), "utf8").replace(/"\.\//g, `"${server.url}/`);
    base = JSON.parse(raw) as VideoProps;
  }
  const styles = (arg("styles") ?? base.style).split(",") as StyleId[];
  // uma cena de cada tipo visual (até 6), no meio da fala
  const picked: RenderScene[] = [];
  for (const s of base.scenes) if (!picked.some((p) => p.visual.type === s.visual.type) || base.style === "palitinho") picked.push(s);
  const scenes = picked.slice(0, Number(arg("max") ?? 8));
  const serveUrl = await getBundle((m) => console.log(m));
  for (const style of styles) {
    const props: VideoProps = { ...base, style, format, ...(format === "short" ? { width: 1080, height: 1920 } : { width: 1920, height: 1080 }) };
    const composition = await selectComposition({ serveUrl, id: "Main", inputProps: props, logLevel: "error" });
    for (const s of scenes) {
      const frame = s.startFrame + Math.min(s.durationInFrames - 1, Number(arg("at") ?? 45));
      const file = path.join(out, `${style}-${format}-${s.id}-${s.visual.type}.png`);
      await renderStill({ composition, serveUrl, inputProps: props, frame, output: file, logLevel: "error", chromiumOptions: { gl: "angle" }, timeoutInMilliseconds: 120_000 });
      console.log(file);
    }
  }
  server?.close();
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e);
    process.exit(1);
  },
);
