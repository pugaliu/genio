// Gera o relevo do documentário a partir do ETOPO 2022 (NOAA, 60 segundos de arco, ~1,8 km por ponto), baixado em data/relief/:
//  • public/relief/world.webp e t_<lon>_<lat>.webp (blocos de 15°): sombreado das montanhas (128 = plano ou mar) para o globo;
//  • assets/relief/elev.png: altitude em 16 bits, reduzida 4x (plano B do perfil de terreno para quem não tem o arquivo original).
// Rode de novo só se trocar a fonte: npx tsx scripts/build-relief.ts
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { ROOT_DIR } from "../lib/paths";
import { ELEV_FILE, RELIEF_TIF } from "../lib/relief";

const W = 21600, H = 10800, T = 900;
const OUT = path.join(ROOT_DIR, "public", "relief");

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  for (const f of fs.readdirSync(OUT)) if (/^t_\d+_\d+\.webp$/.test(f)) fs.rmSync(path.join(OUT, f)); // blocos da rodada anterior
  fs.mkdirSync(path.dirname(ELEV_FILE), { recursive: true });
  const small = Buffer.alloc((W / 5) * (H / 5));
  const elev = new Uint16Array((W / 4) * (H / 4));
  let tiles = 0;
  for (let ty = 0; ty < H / T; ty++) {
    const top = Math.max(0, ty * T - 1);
    const bottom = Math.min(H, (ty + 1) * T + 1);
    const { data } = await sharp(RELIEF_TIF, { limitInputPixels: false }).extract({ left: 0, top, width: W, height: bottom - top }).extractChannel(0).raw({ depth: "float" }).toBuffer({ resolveWithObject: true });
    const z = new Float32Array(data.buffer, data.byteOffset, W * (bottom - top));
    const shade = Buffer.alloc(W * T);
    for (let y = 0; y < T; y++) {
      const gy = ty * T + y;
      const r = gy - top;
      const up = Math.max(0, r - 1) * W;
      const dn = Math.min(bottom - top - 1, r + 1) * W;
      const cos = Math.max(0.12, Math.cos(((90 - (gy + 0.5) / 60) * Math.PI) / 180));
      for (let x = 0; x < W; x++) {
        const h = z[r * W + x];
        let s = 128;
        if (h > 0) {
          // inclinação (m por m), com exagero: a luz vem do noroeste, com uma segunda luz fraca do nordeste
          const l = Math.max(0, z[r * W + (x ? x - 1 : W - 1)]), q = Math.max(0, z[r * W + (x < W - 1 ? x + 1 : 0)]);
          const dx = (q - l) / (3706 * cos), dy = (Math.max(0, z[dn + x]) - Math.max(0, z[up + x])) / 3706;
          const lit = (dx + dy) * 0.707 * 7 + (dy - dx) * 0.707 * 1.8;
          s = 128 + 112 * Math.tanh(lit) + 16 * Math.min(1, h / 4500);
          s = Math.max(1, Math.min(255, Math.round(s)));
        }
        shade[y * W + x] = s;
      }
      if (gy % 4 === 1) for (let x = 0; x < W / 4; x++) elev[((gy - 1) / 4) * (W / 4) + x] = Math.max(0, Math.min(65535, Math.round(z[r * W + x * 4 + 1]) + 12000));
    }
    // mundo inteiro reduzido 5x (média), para o globo de longe
    for (let y = 0; y < T / 5; y++)
      for (let x = 0; x < W / 5; x++) {
        let a = 0;
        for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) a += shade[(y * 5 + j) * W + x * 5 + i];
        small[(ty * (T / 5) + y) * (W / 5) + x] = Math.round(a / 25);
      }
    await Promise.all(
      Array.from({ length: W / T }, async (_, tx) => {
        const cell = Buffer.alloc(T * T);
        let flat = true;
        for (let y = 0; y < T; y++) {
          shade.copy(cell, y * T, y * W + tx * T, y * W + (tx + 1) * T);
          if (flat) for (let x = 0; x < T; x += 3) if (Math.abs(cell[y * T + x] - 128) > 3) { flat = false; break; }
        }
        if (flat) return; // só mar ou planície lisa: sem arquivo
        tiles++;
        await sharp(cell, { raw: { width: T, height: T, channels: 1 } }).webp({ quality: 92, effort: 4 }).toFile(path.join(OUT, `t_${tx}_${ty}.webp`));
      }),
    );
  }
  await sharp(small, { raw: { width: W / 5, height: H / 5, channels: 1 } }).webp({ quality: 94, effort: 5 }).toFile(path.join(OUT, "world.webp"));
  await sharp(elev, { raw: { width: W / 4, height: H / 4, channels: 1 } }).toColourspace("grey16").png({ compressionLevel: 9 }).toFile(ELEV_FILE);
  const list = fs.readdirSync(OUT).filter((f) => f.startsWith("t_")).map((f) => f.slice(2, -5)).sort();
  fs.writeFileSync(path.join(ROOT_DIR, "remotion", "doc", "relief-tiles.json"), JSON.stringify(list) + "\n", "utf8");
  const mb = (d: string) => (fs.readdirSync(d).reduce((a, f) => a + fs.statSync(path.join(d, f)).size, 0) / 1e6).toFixed(1);
  console.log(`${tiles} blocos, ${mb(OUT)} MB em public/relief; altitude ${(fs.statSync(ELEV_FILE).size / 1e6).toFixed(1)} MB`);
}
main().then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
