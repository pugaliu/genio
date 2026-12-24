// Moldes iniciais de quem baixa o Gênio do GitHub (pasta seed/, gerada por scripts/export-seed.ts).
// Só entra num banco NOVO (primeira vez que o app abre): moldes sem canal ligado, peças do palitinho e sons criados.
// Nenhum vídeo, canal, chave ou dado de uso vai junto.
import fs from "node:fs";
import path from "node:path";
import type Database from "better-sqlite3";
import { DATA_DIR, ROOT_DIR } from "./paths";

export const SEED_DIR = path.join(ROOT_DIR, "seed");
export const SEED_FILE = path.join(SEED_DIR, "moldes.json");

export type SeedFile = {
  version: 1;
  exportedAt: string;
  templates: Record<string, unknown>[]; // linhas da tabela templates (sem id/canal/estilo aprendido)
  stickPieces: Record<string, unknown>[];
  sounds: Record<string, unknown>[];
};

function insertRows(db: Database.Database, table: string, rows: Record<string, unknown>[]): number {
  const cols = new Set((db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map((c) => c.name));
  let n = 0;
  for (const row of rows) {
    const keys = Object.keys(row).filter((k) => cols.has(k) && k !== "created_at" && k !== "updated_at");
    if (!keys.length) continue;
    db.prepare(`INSERT OR IGNORE INTO ${table} (${keys.join(", ")}) VALUES (${keys.map(() => "?").join(", ")})`).run(...keys.map((k) => row[k] as never));
    n++;
  }
  return n;
}

/** Copia os moldes de seed/ para um banco recém-criado. Devolve quantos moldes entraram. */
export function applySeed(db: Database.Database, file = SEED_FILE): number {
  if (!fs.existsSync(/*turbopackIgnore: true*/ file)) return 0;
  const seed = JSON.parse(fs.readFileSync(/*turbopackIgnore: true*/ file, "utf8")) as SeedFile;
  let n = 0;
  db.transaction(() => {
    n = insertRows(db, "templates", seed.templates ?? []);
    insertRows(db, "stick_pieces", seed.stickPieces ?? []);
    insertRows(db, "sounds", seed.sounds ?? []);
  })();
  // prévias das peças do palitinho
  const previews = path.join(SEED_DIR, "stick-library");
  if (fs.existsSync(previews)) {
    const dest = path.join(DATA_DIR, "stick-library");
    fs.mkdirSync(dest, { recursive: true });
    for (const f of fs.readdirSync(previews)) if (!fs.existsSync(path.join(dest, f))) fs.copyFileSync(path.join(previews, f), path.join(dest, f));
  }
  return n;
}
