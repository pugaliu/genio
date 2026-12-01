// Worker da fila de produção. Rode com: npm run worker
// Fase 1: só o esqueleto — registra que está vivo (heartbeat) e olha a fila a cada 5 s.
// As etapas (research, script, voice, visuals, render, thumbnail, metadata) entram em worker/steps/ na Fase 5.
import { getDb } from "../lib/db";
import { DB_PATH } from "../lib/paths";

const POLL_MS = 5_000;
const db = getDb();

function setState(status: "idle" | "running" | "paused" | "stopped", currentJobId: number | null = null) {
  db.prepare(
    `UPDATE worker_state
       SET status = ?, current_job_id = ?, pid = ?, heartbeat_at = datetime('now'), updated_at = datetime('now')
     WHERE id = 1`,
  ).run(status, currentJobId, process.pid);
}

function log(msg: string) {
  console.log(`[worker ${new Date().toLocaleTimeString("pt-BR")}] ${msg}`);
}

let lastQueued = -1;

function tick() {
  const { n } = db.prepare("SELECT COUNT(*) AS n FROM jobs WHERE status = 'queued'").get() as { n: number };
  setState("idle");
  if (n !== lastQueued) {
    log(n === 0 ? "Fila vazia. Aguardando jobs…" : `${n} job(s) na fila — o pipeline de produção chega na Fase 5.`);
    lastQueued = n;
  }
}

function shutdown() {
  setState("stopped");
  log("Encerrado.");
  process.exit(0);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

log(`Iniciado (pid ${process.pid}). Banco: ${DB_PATH}`);
tick();
setInterval(tick, POLL_MS);
