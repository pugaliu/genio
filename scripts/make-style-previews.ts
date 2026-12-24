// Gera as prévias animadas dos estilos (public/style-previews/<estilo>.mp4 + .jpg), mostradas na aba Moldes.
// Usa 2 imagens livres (Wikimedia/Openverse, pelo buscador do próprio Gênio) e cenas de exemplo (lib/stylePreview.ts).
// Rode quando criar/mudar um estilo: npx tsx scripts/make-style-previews.ts [--styles pixel,popup] [--still]
// --still = só a imagem .jpg (renderStill), sem o .mp4.
import fs from "node:fs";
import path from "node:path";
import { ROOT_DIR } from "../lib/paths";
import { getBundle, serveDir } from "../lib/remotion";
import { demoProps, ensurePreviewImages, PREVIEW_SRC } from "../lib/stylePreview";

const ALL: string[] = ["documentario", "keynote", "terminal", "colagem", "pixel", "popup", "palitinho", "espantalho", "sticker", "quadro", "cartoon30", "aurora", "mundo3d", "noir", "mundo-estranho", "documentario-dark"];
const OUT = path.join(ROOT_DIR, "public", "style-previews");

const arg = (n: string) => {
  const i = process.argv.indexOf(`--${n}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
};

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  await ensurePreviewImages((m) => console.log(m));
  const styles = arg("styles")?.split(",") ?? ALL;
  const stillOnly = process.argv.includes("--still");
  const { renderMedia, renderStill, selectComposition } = await import("@remotion/renderer");
  const server = await serveDir(PREVIEW_SRC);
  try {
    const serveUrl = await getBundle((m) => console.log(m));
    for (const style of styles) {
      const props = demoProps(style, server.url);
      const composition = await selectComposition({ serveUrl, id: "Main", inputProps: props, logLevel: "error" });
      const mp4 = path.join(OUT, `${style}.mp4`);
      if (!stillOnly)
        await renderMedia({ composition, serveUrl, codec: "h264", inputProps: props, outputLocation: mp4, muted: true, scale: 1 / 3, crf: 28, pixelFormat: "yuv420p", logLevel: "error", chromiumOptions: { gl: "angle" } });
      await renderStill({ composition, serveUrl, inputProps: props, frame: 40, output: path.join(OUT, `${style}.jpg`), imageFormat: "jpeg", jpegQuality: 82, scale: 1 / 3, logLevel: "error", chromiumOptions: { gl: "angle" } });
      console.log(`✓ ${style}${stillOnly ? " (só imagem)" : `: ${(fs.statSync(mp4).size / 1024).toFixed(0)} KB`}`);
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
