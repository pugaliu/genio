// Renderiza de novo UMA opção de thumbnail de um job (usado pela aba Upload quando o dono edita o texto).
// Uso: npx tsx scripts/render-thumbnail.ts <jobId> <índice>
// Fica num processo separado para o Next não precisar carregar o Remotion.
import { jobDir } from "../lib/jobs";
import { readThumbs, renderThumbnails, writeThumbs } from "../lib/thumbnails";

async function main() {
  const jobId = Number(process.argv[2]);
  const index = Number(process.argv[3]);
  const dir = jobDir(jobId);
  const data = readThumbs(dir);
  const opt = data?.options[index];
  if (!data || !opt) throw new Error(`Opção ${index} não existe no job ${jobId}.`);
  if (opt.custom) throw new Error("Esta opção é uma imagem enviada pelo dono; não dá para renderizar.");
  await renderThumbnails(dir, [{ option: opt, file: opt.file }], { log: (m) => console.log(m) });
  opt.renderedAt = new Date().toISOString();
  writeThumbs(dir, data);
  console.log("OK");
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e instanceof Error ? e.message : String(e));
    process.exit(1);
  },
);
