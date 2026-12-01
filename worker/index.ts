// Worker da fila de produção. Rode com: npm run worker
// Um job por vez; retomável (cada etapa grava em data/jobs/<id>/). Só anda quando a fila está ligada
// ("Produzir tudo" na aba Produção). Respeita a pausa por limite do Claude Pro (tenta de novo a cada 30 min).
import { getDb } from "../lib/db";
import fs from "node:fs";
import path from "node:path";
import { DB_PATH, LOGS_DIR } from "../lib/paths";
import { clearClaudePause, getClaudePause } from "../lib/claude";
import { addJobLog, isQueueRunning, nextQueuedJob } from "../lib/jobs";
import { runJob } from "./pipeline";

const POLL_MS = 5_000;
const db = getDb();
const stop = new AbortController();

function setState(status: "idle" | "running" | "paused" | "stopped", currentJobId: number | null = null) {
  db.prepare(
    `UPDATE worker_state
       SET status = ?, current_job_id = ?, pid = ?, heartbeat_at = datetime('now'), updated_at = datetime('now')
     WHERE id = 1`,
  ).run(status, currentJobId, process.pid);
}

function heartbeat() {
  db.prepare("UPDATE worker_state SET heartbeat_at = datetime('now'), pid = ? WHERE id = 1").run(process.pid);
}

// Se o terminal que abriu o worker for fechado, escrever na tela dá EPIPE: ignora e segue (o log fica no arquivo).
for (const s of [process.stdout, process.stderr]) s.on("error", () => {});
const WORKER_LOG = path.join(LOGS_DIR, "worker.log");
fs.mkdirSync(LOGS_DIR, { recursive: true });

function log(msg: string) {
  const line = `[worker ${new Date().toLocaleString("pt-BR")}] ${msg}`;
  try {
    console.log(line);
  } catch {}
  try {
    fs.appendFileSync(WORKER_LOG, line + "\n", "utf8");
  } catch {}
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

let lastPauseLogged: string | null = null;
let lastIdleMsg = "";

// Limite do Claude Pro: lib/claude.ts grava paused_until. Enquanto valer, a fila não anda.
// Quando o horário passa, limpamos a pausa; se o limite ainda estiver ativo, a próxima chamada pausa de novo (+30 min).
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
  }
  return false;
}

function idle(msg: string) {
  setState("idle");
  if (msg !== lastIdleMsg) log(msg);
  lastIdleMsg = msg;
}

async function main() {
  log(`Iniciado (pid ${process.pid}). Banco: ${DB_PATH}`);
  // jobs que estavam "rodando" quando o worker caiu voltam para a fila (retomam de onde pararam)
  const stuck = db.prepare("SELECT id FROM jobs WHERE status = 'running'").all() as { id: number }[];
  for (const { id } of stuck) {
    db.prepare("UPDATE jobs SET status = 'queued', updated_at = datetime('now') WHERE id = ?").run(id);
    addJobLog(id, null, "warn", "O worker foi reiniciado; o job continua de onde parou.");
  }
  const hb = setInterval(heartbeat, 10_000);

  while (!stop.signal.aborted) {
    if (checkPause()) {
      await sleep(POLL_MS);
      continue;
    }
    if (!isQueueRunning()) {
      const { n } = db.prepare("SELECT COUNT(*) AS n FROM jobs WHERE status = 'queued'").get() as { n: number };
      idle(n ? `${n} job(s) na fila. Aguardando “Produzir tudo” na aba Produção.` : "Fila vazia. Aguardando jobs…");
      await sleep(POLL_MS);
      continue;
    }
    const job = nextQueuedJob();
    if (!job) {
      idle("Fila vazia. Aguardando jobs…");
      await sleep(POLL_MS);
      continue;
    }
    lastIdleMsg = "";
    setState("running", job.id);
    log(`Job ${job.id}: “${job.title ?? job.topic ?? "ideia"}” (molde ${job.templateName ?? "?"})`);
    const outcome = await runJob(job.id, stop.signal, log);
    log(`Job ${job.id}: ${outcome}`);
    if (outcome === "paused") checkPause();
  }
  clearInterval(hb);
}

let stopping = false;
function shutdown() {
  if (stopping) process.exit(1);
  stopping = true;
  log("Encerrando… (o job atual volta para a fila)");
  stop.abort();
  // dá tempo do job gravar o estado e fechar o Chrome do render
  setTimeout(() => {
    setState("stopped");
    log("Encerrado.");
    process.exit(0);
  }, 3000);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

main()
  .then(() => {
    setState("stopped");
  })
  .catch((e) => {
    console.error(e);
    setState("stopped");
    process.exit(1);
  });
