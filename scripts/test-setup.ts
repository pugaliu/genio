// Teste da distribuição (boas-vindas + IA ChatGPT/Codex + moldes iniciais). Rode: npm run test:setup
// Sem chamar nenhuma IA: schema "strict" do Codex, nulls, flags da versão instalada, horário do limite,
// moldes de seed/ num banco novo (sem canal, sem link de venda).
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import Database from "better-sqlite3";
import { z } from "zod";
import { parseLimitReset, looksLikeLimit } from "../lib/claude";
import { capsFromHelp, stripNulls, toStrictSchema } from "../lib/codex";
import { MIGRATIONS } from "../lib/schema";
import { applySeed, SEED_FILE, type SeedFile } from "../lib/seed";

// 1) schema strict: todas as chaves obrigatórias, opcionais aceitam null, sem limites de tamanho
const Sample = z.object({
  titles: z.array(z.object({ title: z.string().min(3).max(90), angle: z.string() })).min(3).max(5),
  intro: z.string().optional(),
  pace: z.number().int().min(1).max(5).optional(),
  mood: z.enum(["calmo", "terror"]).optional(),
});
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const strict = toStrictSchema(z.toJSONSchema(Sample)) as Record<string, any>;
assert.deepEqual(strict.required.sort(), ["intro", "mood", "pace", "titles"]);
assert.equal(strict.additionalProperties, false);
assert.deepEqual(strict.properties.intro.type, ["string", "null"]);
assert.ok(strict.properties.mood.enum.includes(null));
assert.equal(strict.properties.titles.items.additionalProperties, false);
assert.ok(!JSON.stringify(strict).includes("maxLength") && !JSON.stringify(strict).includes("minItems"));
const fromCodex = { titles: [{ title: "Um", angle: "x" }, { title: "Dois", angle: "y" }, { title: "Três", angle: "z" }].map((t) => ({ ...t, title: t.title + " título" })), intro: null, pace: null, mood: "terror" };
assert.equal(Sample.safeParse(fromCodex).success, false, "null em campo opcional falha no zod");
assert.equal(Sample.safeParse(stripNulls(fromCodex)).success, true, "sem os null passa");
console.log("✓ schema strict do Codex e limpeza dos null");

// 2) flags conforme a versão instalada
const caps = capsFromHelp("Usage: codex exec [OPTIONS] [PROMPT]\n  --json\n  --output-schema <FILE>\n  -o, --output-last-message <FILE>\n  -i, --image <FILE>...\n  --skip-git-repo-check\n  -s, --sandbox <MODE>");
assert.deepEqual([caps.json, caps.outputSchema, caps.lastMessage, caps.image, caps.skipGit, caps.sandbox, caps.search], [true, true, true, true, true, true, false]);
console.log("✓ leitura dos flags do `codex exec --help`");

// 3) limite do ChatGPT: "try again in …"
const now = new Date("2026-12-11T12:00:00");
const msg = "You've hit your usage limit. Upgrade to Pro or try again in 2 hours 13 minutes.";
assert.ok(looksLikeLimit(msg));
assert.equal(parseLimitReset(msg, now).getTime(), now.getTime() + (2 * 60 + 13 + 1) * 60_000);
assert.equal(parseLimitReset("usage limit reached, try again in 3 days", now).getTime(), now.getTime() + 3 * 86_400_000 + 60_000);
const at = parseLimitReset("You've hit your usage limit. Try again at 3:05 PM.", now);
assert.equal(at.getHours(), 15);
assert.equal(at.getMinutes(), 6);
console.log("✓ horário de volta do limite (ChatGPT)");

// 4) moldes iniciais num banco novo
assert.ok(fs.existsSync(SEED_FILE), "seed/moldes.json existe (npm run export-seed)");
const seed = JSON.parse(fs.readFileSync(SEED_FILE, "utf8")) as SeedFile;
assert.ok(seed.templates.length >= 1);
for (const t of seed.templates) {
  assert.equal("channel_id" in t, false, "sem canal");
  assert.equal("id" in t, false);
  assert.equal(t.product_url, "", "sem link de venda");
}
assert.ok(!/AIza[0-9A-Za-z_-]{20}|youtube_api_key|@gmail\.com/.test(fs.readFileSync(SEED_FILE, "utf8")), "nada de chave/e-mail no seed");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "genio-seed-"));
const db = new Database(path.join(tmp, "t.db"));
for (const m of MIGRATIONS) db.exec(m);
const n = applySeed(db);
assert.equal(n, seed.templates.length);
const rows = db.prepare("SELECT name, channel_id FROM templates").all() as { name: string; channel_id: number | null }[];
assert.equal(rows.length, seed.templates.length);
assert.ok(rows.every((r) => r.channel_id === null));
assert.equal((db.prepare("SELECT COUNT(*) AS n FROM stick_pieces").get() as { n: number }).n, seed.stickPieces.length);
assert.equal((db.prepare("SELECT COUNT(*) AS n FROM sounds").get() as { n: number }).n, seed.sounds.length);
assert.equal((db.prepare("SELECT COUNT(*) AS n FROM jobs").get() as { n: number }).n, 0);
assert.equal(applySeed(db), seed.templates.length, "rodar de novo não quebra");
db.close();
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`✓ moldes iniciais (${rows.map((r) => r.name).join(", ")}) num banco novo, sem canal e sem vídeos`);
