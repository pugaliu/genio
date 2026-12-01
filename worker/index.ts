// Worker da fila de produção. Rode com: npm run worker
// Registra que está vivo (heartbeat), respeita a pausa por limite do Claude Pro e olha a fila a cada 5 s.
// As etapas (research, script, voice, visuals, render, thumbnail, metadata) entram em worker/steps/ na Fase 5.
import { getDb } from "../lib/db";
import { DB_PATH } from "../lib/paths";
import { getClaudePause, clearClaudePause } from "../lib/claude";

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
let lastPauseLogged: string | null = null;

// Limite do Claude Pro: lib/claude.ts grava paused_until. Enquanto valer, a fila não anda
// (nenhuma chamada ao Claude). Quando o horário passa, limpamos a pausa e a fila volta sozinha;
// se o limite ainda estiver ativo, a próxima chamada pausa de novo por mais 30 min.
function checkPause(): boolean {
  const pause = getClaudePause();
  if (pause) {
    setState("paused");
    const key = pause.until.toISOString();
    if (key !== lastPauseLogged) {
      log(`Fila pausada (limite do Claude Pro) até ${pause.until.toLocaleString("pt-BR")}.`);
      lastPauseLogged = key;
    }
    return true;
  }
  if (lastPauseLogged) {
    clearClaudePause();
    log("Pausa encerrada. Retomando a fila.");
    lastPauseLogged = null;
    lastQueued = -1;
  }
  return false;
}

function tick() {
  if (checkPause()) return;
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
