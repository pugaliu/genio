// Amostras da letra e da linha de cada identidade de documentário (public/style-previews/doc/), usadas como máscara na aba Moldes.
// Rode quando mudar uma letra ou linha em remotion/doc/: npx tsx scripts/make-doc-samples.ts
import fs from "node:fs";
import path from "node:path";
import { renderStill, selectComposition } from "@remotion/renderer";
import { ROOT_DIR } from "../lib/paths";
import { getBundle } from "../lib/remotion";
import { DOC_FONTS, DOC_LINES } from "../remotion/doc/look";

async function main() {
  const out = path.join(ROOT_DIR, "public", "style-previews", "doc");
  fs.mkdirSync(out, { recursive: true });
  const serveUrl = await getBundle((m) => console.log(m));
  const jobs = [
    ...DOC_FONTS.flatMap((f) => [
      { file: `letra-${f.id}`, p: { font: f.id, line: null, part: "texto" } },
      { file: `letra-${f.id}-cor`, p: { font: f.id, line: null, part: "cor" } },
    ]),
    ...DOC_LINES.map((l) => ({ file: `linha-${l.id}`, p: { font: null, line: l.id, part: "texto" } })),
  ];
  for (const { file, p } of jobs) {
    const composition = await selectComposition({ serveUrl, id: "DocSample", inputProps: p, logLevel: "error" });
    await renderStill({ composition, serveUrl, inputProps: p, output: path.join(out, `${file}.png`), imageFormat: "png", logLevel: "error" });
  }
  console.log(`✓ ${jobs.length} amostras em ${out}`);
}
main().then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
