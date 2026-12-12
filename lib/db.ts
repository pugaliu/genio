import fs from "node:fs";
import Database from "better-sqlite3";
import { DATA_DIR, DB_PATH, JOBS_DIR, LOGS_DIR, CLAUDE_LOGS_DIR, UPLOAD_LOGS_DIR, BROWSER_PROFILES_DIR } from "./paths";
import { MIGRATIONS } from "./schema";
import { applySeed } from "./seed";

type DB = Database.Database;

// Guarda a conexão em globalThis para o hot reload do Next não abrir várias.
const g = globalThis as unknown as { __genioDb?: DB; __genioDbVersion?: number };

function ensureDirs() {
  for (const dir of [DATA_DIR, JOBS_DIR, LOGS_DIR, CLAUDE_LOGS_DIR, UPLOAD_LOGS_DIR, BROWSER_PROFILES_DIR]) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function migrate(db: DB) {
  const current = db.pragma("user_version", { simple: true }) as number;
  for (let v = current; v < MIGRATIONS.length; v++) {
    db.transaction(() => {
      db.exec(MIGRATIONS[v]);
      db.pragma(`user_version = ${v + 1}`);
    })();
  }
}

export function getDb(): DB {
  if (g.__genioDb) {
    // hot reload do Next: a conexão sobrevive, mas pode ter chegado uma migração nova
    if (g.__genioDbVersion !== MIGRATIONS.length) {
      migrate(g.__genioDb);
      g.__genioDbVersion = MIGRATIONS.length;
    }
    return g.__genioDb;
  }
  ensureDirs();
  const db = new Database(DB_PATH);
  // WAL + busy_timeout: o app web e o worker usam o mesmo arquivo ao mesmo tempo.
  db.pragma("journal_mode = WAL");
  db.pragma("busy_timeout = 5000");
  db.pragma("foreign_keys = ON");
  const fresh = (db.pragma("user_version", { simple: true }) as number) === 0;
  migrate(db);
  // banco novo (quem baixou do GitHub): começa com os moldes de seed/
  if (fresh && process.env.GENIO_NO_SEED !== "1") {
    try {
      applySeed(db);
    } catch (e) {
      console.error("Não consegui copiar os moldes iniciais:", e);
    }
  }
  g.__genioDb = db;
  g.__genioDbVersion = MIGRATIONS.length;
  return db;
}

export function listTables(): string[] {
  return (
    getDb()
      .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
      .all() as { name: string }[]
  ).map((r) => r.name);
}
