// Quadros fixos do palitinho (todas as ações, cenários, ameaças, looks, narrador, flashback, placa e Short) para
// comparar antes/depois de mexer no código (refatoração não pode mudar nada). Sem Claude, sem voz.
// Uso: npx tsx scripts/stick-snapshots.ts --out data/cache/stick-a [--compare data/cache/stick-b] [--dynamics 2] [--fps 30]
import fs from "node:fs";
import path from "node:path";
import { getBundle } from "../lib/remotion";
import { STICK_ACTIONS, STICK_LOOKS, STICK_SETTINGS, STICK_THREATS, STICK_TIMES, type RenderScene, type SceneVisual, type StickScene, type VideoProps } from "../remotion/types";

const arg = (n: string) => {
  const i = process.argv.indexOf(`--${n}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
};

export function snapshotVisuals(): SceneVisual[] {
  const out: SceneVisual[] = [];
  const st = (s: Partial<StickScene>): SceneVisual => ({
    type: "stick",
    searchTerms: [],
    stick: { setting: "rua", action: "parado", time: "manha", zombies: 0, props: [], mood: "calmo", ...s } as StickScene,
  });
  STICK_SETTINGS.forEach((setting, i) => out.push(st({ setting, time: STICK_TIMES[i % STICK_TIMES.length], action: "andar", props: i % 3 ? ["mochila"] : [] })));
  STICK_ACTIONS.forEach((action, i) =>
    out.push(st({ setting: STICK_SETTINGS[(i * 7) % STICK_SETTINGS.length], action, zombies: i % 4, props: [["taco"], ["lanterna"], ["comida", "mapa"], ["radio", "garrafa", "carro"]][i % 4] as StickScene["props"], mood: (["tenso", "panico", "calmo", "triunfo", "triste"] as const)[i % 5], say: i % 5 === 0 ? "Olha aquilo!" : undefined, clock: i % 2 ? "07:30" : undefined, label: i % 3 === 0 ? "DIA 2" : undefined })),
  );
  STICK_THREATS.forEach((threat, i) => out.push(st({ setting: i % 2 ? "fazenda" : "casa", threat, zombies: 3, action: "assustado", time: "noite", look: STICK_LOOKS[i % STICK_LOOKS.length] })));
  out.push(st({ setting: "milharal", narrator: true, time: "noite", mood: "tenso" }));
  out.push(st({ setting: "celeiro", action: "esconder", flashback: true, threat: "fantasma", zombies: 1, look: "menina", time: "noite", mood: "panico" }));
  out.push({ type: "text_card", searchTerms: [], heading: "Dia 3: a fuga" });
  out.push({ type: "list", searchTerms: [], heading: "O que levar", items: ["Água", "Lanterna", "Mapa"] });
  return out;
}

export function snapshotProps(opts: { vertical?: boolean; dynamics?: number; fps?: number; visuals?: SceneVisual[] } = {}): VideoProps {
  const fps = opts.fps ?? 30;
  const len = Math.round(fps * 4);
  const visuals = opts.visuals ?? snapshotVisuals();
  const scenes: RenderScene[] = visuals.map((visual, i) => ({
    index: i,
    id: `s${String(i + 1).padStart(3, "0")}`,
    chapterIndex: 0,
    chapterTitle: "Capítulo",
    isChapterStart: i === 0,
    startFrame: i * len,
    durationInFrames: len,
    speechFrames: Math.round(len * 0.8),
    narration: "Uma frase de exemplo.",
    visual,
    imageUrl: null,
    blurUrl: null,
  }));
  return {
    style: "palitinho",
    fps,
    width: opts.vertical ? 1080 : 1920,
    height: opts.vertical ? 1920 : 1080,
    totalFrames: scenes.length * len,
    title: "Snapshots",
    burnSubtitles: false,
    ...(opts.dynamics ? { edit: { transition: "fade", zoom: "suave", dynamics: opts.dynamics } as VideoProps["edit"] } : {}),
    scenes,
    captions: [],
  };
}

async function main() {
  const out = path.resolve(arg("out") ?? path.join("data", "cache", "stick-snap"));
  fs.mkdirSync(out, { recursive: true });
  const dynamics = Number(arg("dynamics") ?? 0) || 0;
  const fps = Number(arg("fps") ?? 30) || 30;
  const { renderStill, selectComposition } = await import("@remotion/renderer");
  const serveUrl = await getBundle((m) => console.log(m));
  const files: string[] = [];
  for (const vertical of [false, true]) {
    const props = snapshotProps({ vertical, dynamics, fps });
    const comp = await selectComposition({ serveUrl, id: "Main", inputProps: props, logLevel: "error" });
    const picks = vertical ? props.scenes.filter((_, i) => i % 6 === 0) : props.scenes;
    for (const s of picks) {
      const name = `${vertical ? "v" : "h"}-${s.id}.png`;
      const output = path.join(out, name);
      await renderStill({ composition: comp, serveUrl, inputProps: props, frame: s.startFrame + Math.round(fps * 1.5), output, imageFormat: "png", logLevel: "error", chromiumOptions: { gl: "angle" } });
      files.push(name);
    }
  }
  console.log(`${files.length} quadros em ${out}`);
  const cmp = arg("compare");
  if (cmp) {
    const diff = files.filter((f) => !fs.existsSync(path.join(cmp, f)) || !fs.readFileSync(path.join(cmp, f)).equals(fs.readFileSync(path.join(out, f))));
    console.log(diff.length ? `DIFERENTES: ${diff.join(", ")}` : "Todos iguais.");
    if (diff.length) process.exitCode = 1;
  }
}

if (process.argv[1]?.includes("stick-snapshots")) main().catch((e) => {
  console.error(e);
  process.exit(1);
});
