// Gera as prévias animadas dos estilos (public/style-previews/<estilo>.mp4 + .jpg), mostradas na aba Moldes.
// Usa 2 imagens livres (Wikimedia/Openverse, pelo buscador do próprio Gênio) e cenas de exemplo.
// Rode quando criar/mudar um estilo: npx tsx scripts/make-style-previews.ts [--styles pixel,popup]
import fs from "node:fs";
import path from "node:path";
import { download, searchImages } from "../lib/images";
import { DATA_DIR, ROOT_DIR } from "../lib/paths";
import { ffmpeg } from "../lib/proc";
import { getBundle, serveDir } from "../lib/remotion";
import type { RenderScene, StickScene, StyleId, VideoProps } from "../remotion/types";

const ALL: string[] = ["documentario", "keynote", "terminal", "colagem", "pixel", "popup", "palitinho", "espantalho"];
const OUT = path.join(ROOT_DIR, "public", "style-previews");
const SRC = path.join(DATA_DIR, "cache", "style-preview-src");
const FPS = 30;
const SCENE = 66; // ~2,2 s por cena

const arg = (n: string) => {
  const i = process.argv.indexOf(`--${n}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
};

async function ensureImage(name: string, query: string) {
  const jpg = path.join(SRC, `${name}.jpg`);
  const blur = path.join(SRC, `${name}-blur.jpg`);
  if (fs.existsSync(jpg) && fs.existsSync(blur)) return;
  const cands = await searchImages(query, (m) => console.log(m));
  for (const c of cands.slice(0, 6)) {
    const tmp = path.join(SRC, `${name}.bin`);
    try {
      await download(c.url, tmp);
      await ffmpeg(["-i", tmp, "-frames:v", "1", "-vf", "scale='min(1920,iw)':-2,format=yuvj420p", "-q:v", "3", jpg]);
      await ffmpeg(["-i", jpg, "-frames:v", "1", "-vf", "scale=960:-2,boxblur=24:3,eq=brightness=-0.08", "-q:v", "5", blur]);
      console.log(`imagem ${name}: ${c.title} (${c.license}, ${c.author})`);
      return;
    } catch {
      /* tenta a próxima */
    } finally {
      fs.rmSync(tmp, { force: true });
    }
  }
  throw new Error(`Não achei imagem para “${query}”.`);
}

function scene(i: number, visual: RenderScene["visual"], narration: string, img: string | null, base: string): RenderScene {
  return {
    index: i,
    id: `p${i}`,
    chapterIndex: 0,
    chapterTitle: "O segredo das cores",
    isChapterStart: i === 0,
    startFrame: i * SCENE,
    durationInFrames: SCENE,
    speechFrames: SCENE - 8,
    narration,
    visual,
    imageUrl: img ? `${base}/${img}.jpg` : null,
    blurUrl: img ? `${base}/${img}-blur.jpg` : null,
  };
}

function demoProps(name: string, base: string): VideoProps {
  const style: StyleId = name === "espantalho" ? "palitinho" : (name as StyleId);
  let scenes: RenderScene[];
  if (name === "espantalho") {
    const st: [StickScene, string][] = [
      [{ setting: "milharal", action: "parado", time: "noite", zombies: 0, props: [], mood: "tenso", narrator: true }, "Eu vi tudo daqui do milharal."],
      [{ setting: "fazenda", action: "andar", time: "entardecer", zombies: 1, threat: "vulto", look: "chapeu", props: ["lanterna"], mood: "tenso", flashback: true, label: "1987", clock: "18:40" }, "O velho Tonico voltava pra casa…"],
      [{ setting: "celeiro", action: "esconder", time: "noite", zombies: 1, threat: "fantasma", look: "menina", props: [], mood: "panico", flashback: true, clock: "23:10" }, "…e a menina se escondeu no celeiro."],
      [{ setting: "milharal", action: "parado", time: "noite", zombies: 0, props: [], mood: "tenso", narrator: true }, "Mas ninguém acreditou em mim."],
    ];
    scenes = st.map(([stick, n], i) => scene(i, { type: "stick", searchTerms: [], stick }, n, null, base));
  } else if (style === "palitinho") {
    const st: [StickScene, string][] = [
      [{ setting: "rua", action: "assustado", time: "manha", zombies: 3, props: ["mochila"], mood: "panico", say: "Ah, não!", clock: "07:15" }, "A rua estava cheia deles."],
      [{ setting: "cidade", action: "fugir", time: "tarde", zombies: 3, props: ["mochila", "taco"], mood: "panico", clock: "14:20" }, "Ele correu como nunca."],
      [{ setting: "rua", action: "lutar", time: "entardecer", zombies: 2, props: ["taco"], mood: "tenso", clock: "18:10" }, "E teve que lutar."],
      [{ setting: "telhado", action: "comemorar", time: "noite", zombies: 0, props: ["lanterna"], mood: "triunfo", say: "Sobrevivi!", clock: "23:59" }, "Sobreviveu ao primeiro dia."],
    ];
    scenes = st.map(([stick, n], i) => scene(i, { type: "stick", searchTerms: [], stick }, n, null, base));
  } else {
    scenes = [
      scene(0, { type: "stock_image", searchTerms: [], heading: "O segredo das cores" }, "Por séculos, pintores guardaram um segredo.", "img1", base),
      scene(1, { type: "list", searchTerms: [], heading: "Três pigmentos raros", items: ["Ultramarino", "Carmim", "Amarelo indiano"] }, "Três pigmentos valiam fortunas.", "img2", base),
      scene(2, { type: "stat", searchTerms: [], statValue: "97%", statLabel: "das tintas vinham de plantas e pedras" }, "Quase tudo vinha da natureza.", "img1", base),
      scene(3, { type: "quote", searchTerms: [], quoteText: "A cor é o lugar onde o cérebro e o universo se encontram.", quoteAuthor: "Paul Klee" }, "E a cor virou arte.", "img2", base),
    ];
  }
  const captions = scenes.map((s) => ({ start: (s.startFrame + 6) / FPS, end: (s.startFrame + SCENE - 4) / FPS, text: s.narration }));
  return {
    style,
    fps: FPS,
    width: 1920,
    height: 1080,
    totalFrames: scenes.length * SCENE,
    title: "Prévia",
    burnSubtitles: true,
    scenes,
    captions,
    edit: { transition: "fade", zoom: "suave" },
  };
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  fs.mkdirSync(SRC, { recursive: true });
  await ensureImage("img1", "oil painting landscape");
  await ensureImage("img2", "colorful pigments");
  const styles = arg("styles")?.split(",") ?? ALL;
  const { renderMedia, renderStill, selectComposition } = await import("@remotion/renderer");
  const server = await serveDir(SRC);
  try {
    const serveUrl = await getBundle((m) => console.log(m));
    for (const style of styles) {
      const props = demoProps(style, server.url);
      const composition = await selectComposition({ serveUrl, id: "Main", inputProps: props, logLevel: "error" });
      const mp4 = path.join(OUT, `${style}.mp4`);
      await renderMedia({ composition, serveUrl, codec: "h264", inputProps: props, outputLocation: mp4, muted: true, scale: 1 / 3, crf: 28, pixelFormat: "yuv420p", logLevel: "error", chromiumOptions: { gl: "angle" } });
      await renderStill({ composition, serveUrl, inputProps: props, frame: 40, output: path.join(OUT, `${style}.jpg`), imageFormat: "jpeg", jpegQuality: 82, scale: 1 / 3, logLevel: "error", chromiumOptions: { gl: "angle" } });
      console.log(`✓ ${style}: ${(fs.statSync(mp4).size / 1024).toFixed(0)} KB`);
    }
  } finally {
    server.close();
  }
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e);
    process.exit(1);
  },
);
