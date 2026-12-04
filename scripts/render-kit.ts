// Desenha o kit do canal de um molde (banner.jpg, avatar.png, watermark.png em data/channel-kits/<moldeId>/).
// Uso: npx tsx scripts/render-kit.ts <moldeId>
// Fica num processo separado para o Next não precisar carregar o Remotion.
import { getKit, kitDir, renderKit } from "../lib/channelKit";

async function main() {
  const templateId = Number(process.argv[2]);
  const kit = getKit(templateId);
  if (!kit) throw new Error(`O molde ${templateId} ainda não tem kit.`);
  await renderKit(kitDir(templateId), kit.spec, (m) => console.log(m));
  console.log("OK");
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e instanceof Error ? e.message : String(e));
    process.exit(1);
  },
);
