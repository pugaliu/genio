// Teste de "Excluir vídeo" numa pasta temporária (nunca toca no banco real). Rode: npm run test:delete
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

async function main() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "genio-del-"));
  process.env.GENIO_NO_SEED = "1";
  process.chdir(tmp); // antes de importar: os caminhos saem da pasta atual
  const { getDb } = await import("../lib/db");
  const { createJob, deleteJob, getJob, jobDir, updateJob } = await import("../lib/jobs");
  const db = getDb();
  assert.ok(jobDir(1).startsWith(fs.realpathSync(tmp)) || jobDir(1).startsWith(tmp), "banco de teste, não o real");
  const make = (status: "ready" | "running" | "queued", video?: string) => {
    const id = createJob({ topic: "Tema de teste" }).id;
    fs.mkdirSync(path.join(jobDir(id), "render"), { recursive: true });
    fs.writeFileSync(path.join(jobDir(id), "video.mp4"), "x");
    updateJob(id, { status });
    if (video) db.prepare("INSERT INTO videos (job_id, title, status) VALUES (?, 'T', ?)").run(id, video);
    return id;
  };
  const videos = (id: number) => (db.prepare("SELECT count(*) n FROM videos WHERE job_id = ?").get(id) as { n: number }).n;
  const total = () => (db.prepare("SELECT count(*) n FROM videos").get() as { n: number }).n;

  const a = make("ready", "ready");
  const other = make("ready", "ready");
  assert.equal(deleteJob(a), null);
  assert.ok(!getJob(a) && !fs.existsSync(jobDir(a)) && total() === 1, "sai o registro, o vídeo e a pasta");
  assert.ok(getJob(other) && fs.existsSync(path.join(jobDir(other), "video.mp4")) && videos(other) === 1, "os outros ficam");
  assert.equal(deleteJob(make("queued")), null, "da fila também");
  for (const id of [make("running"), make("ready", "uploading"), make("ready", "awaiting_review")]) {
    assert.ok(deleteJob(id), "produzindo ou enviando: recusa");
    assert.ok(getJob(id) && fs.existsSync(path.join(jobDir(id), "video.mp4")));
  }
  const src = make("ready", "ready");
  const clip = createJob({ sourceJobId: src, format: "short" }).id;
  assert.ok(deleteJob(src), "Short em andamento segura o original");
  assert.equal(deleteJob(clip), null);
  assert.equal(deleteJob(src), null);
  const n = total();
  assert.equal(deleteJob(make("ready", "published")), null);
  assert.equal(total(), n + 1, "publicado continua no histórico");
  assert.ok(deleteJob(9999));
  assert.deepEqual(fs.readdirSync(path.join(tmp, "data", "jobs")).filter((f) => f.startsWith(".")), [], "sem sobra");
  db.close();
  process.chdir(os.tmpdir());
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log("✔ excluir vídeo");
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
