// Gera seed/moldes.json com os moldes deste PC para quem baixar o Gênio do GitHub começar com eles.
// Rode: npm run export-seed
// Tira: canal ligado, estilo aprendido, link de venda/produto da aba Produtos e contadores de uso.
// Peças do palitinho e sons criados pelo Claude vão junto (as cenas dos moldes podem usar).
import fs from "node:fs";
import path from "node:path";
import { getDb } from "../lib/db";
import { LIBRARY_DIR } from "../lib/stickLibrary";
import { SEED_DIR, SEED_FILE, type SeedFile } from "../lib/seed";

const db = getDb();
const templates = (db.prepare("SELECT * FROM templates ORDER BY id").all() as Record<string, unknown>[]).map((t) => {
  const rest = { ...t };
  for (const k of ["id", "channel_id", "learned_style_id", "created_at", "updated_at"]) delete rest[k];
  // vozes do Estúdio pedem placa NVIDIA e instalação própria: quem baixa começa com uma que funciona em qualquer PC
  if (String(rest.voice_id).startsWith("studio:")) rest.voice_id = "pt-BR-AntonioNeural";
  rest.product_url = "";
  if (typeof rest.product_promo === "string") {
    try {
      const p = JSON.parse(rest.product_promo) as Record<string, unknown>;
      p.infoproductId = null;
      rest.product_promo = JSON.stringify(p);
    } catch {}
  }
  return rest;
});
const strip = (r: Record<string, unknown>) => {
  const rest = { ...r };
  for (const k of ["created_at", "source_job", "uses"]) delete rest[k];
  return rest;
};
const stickPieces = (db.prepare("SELECT * FROM stick_pieces ORDER BY id").all() as Record<string, unknown>[]).map(strip);
const sounds = (db.prepare("SELECT * FROM sounds ORDER BY id").all() as Record<string, unknown>[]).map(strip);

const seed: SeedFile = { version: 1, exportedAt: new Date().toISOString(), templates, stickPieces, sounds };
fs.mkdirSync(SEED_DIR, { recursive: true });
fs.writeFileSync(SEED_FILE, JSON.stringify(seed, null, 2) + "\n", "utf8");

const prevDir = path.join(SEED_DIR, "stick-library");
fs.rmSync(prevDir, { recursive: true, force: true });
fs.mkdirSync(prevDir, { recursive: true });
let previews = 0;
for (const p of stickPieces) {
  const f = typeof p.preview === "string" ? path.join(LIBRARY_DIR, p.preview) : "";
  if (f && fs.existsSync(f)) {
    fs.copyFileSync(f, path.join(prevDir, path.basename(f)));
    previews++;
  }
}
console.log(`seed/moldes.json: ${templates.length} moldes (${templates.map((t) => t.name).join(", ")}), ${stickPieces.length} peças (${previews} prévias), ${sounds.length} sons.`);
