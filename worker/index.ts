// Worker da fila de produção. Rode com: npm run worker
// Um job por vez; retomável (cada etapa grava em data/jobs/<id>/). Só anda quando a fila está ligada
// ("Produzir tudo" na aba Produção). Respeita a pausa por limite do Claude Pro (tenta de novo a cada 30 min);
// durante a pausa adianta as etapas que não usam o Claude (voz, imagens, render).
// Modo noturno ("Produzir durante a noite"): processa a fila inteira, impede o PC de suspender, dá uma segunda
// chance aos jobs que falharam, respeita o horário-limite e grava o resumo da manhã (lib/night.ts).
import { getDb } from "../lib/db";
import fs from "node:fs";
import path from "node:path";
import { DB_PATH, LOGS_DIR } from "../lib/paths";
import { clearClaudePause, getClaudePause } from "../lib/claude";
import { addJobLog, isQueueRunning, nextQueuedJob, queuedJobs, retryJob, type Job } from "../lib/jobs";
import {
  addNightEvent,
  addNightJob,
  deadlinePassed,
  finishNight,
  getActiveNight,
  getNightRun,
  pickSecondChance,
  type NightRun,
} from "../lib/night";
import { allowSleep, keepAwake } from "./keepAwake";
import { maybeStartDailyAnalytics } from "../lib/analytics";
import { startNextQueuedUpload } from "../lib/studio/queue";
import { startNextPinComment } from "../lib/pinComment";
import { resetStuckBuilding, workOnInfoproducts } from "../lib/infoproduct";
import { CLAUDE_STEPS, nextStep, runJob, type RunJobOptions } from "./pipeline";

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

/** true no máximo 1x por minuto (verificações que não precisam rodar a cada volta do loop). */
let lastMinute = 0;
function minuteTick(): boolean {
  if (Date.now() - lastMinute < 60_000) return false;
  lastMinute = Date.now();
  return true;
}

let lastPauseLogged: string | null = null;
let lastIdleMsg = "";

// Limite do Claude Pro: lib/claude.ts grava paused_until. Enquanto valer, etapas que usam o Claude não andam.
// Quando o horário passa, limpamos a pausa; se o limite ainda estiver ativo, a próxima chamada pausa de novo (+30 min).
function checkPause(night: NightRun | null): boolean {
  const pause = getClaudePause();
  if (pause) {
    const key = pause.until.toISOString();
    if (key !== lastPauseLogged) {
      log(`Fila pausada (limite do Claude Pro) até ${pause.until.toLocaleString("pt-BR")}.`);
      lastPauseLogged = key;
      // registra a pausa na noite (sem duplicar se o worker reiniciar no meio da mesma pausa)
      const fresh = night ? getNightRun(night.id) : null;
      const lastPause = fresh?.events.findLast((e) => e.type === "pause" || e.type === "resume");
      if (fresh && !(lastPause?.type === "pause" && lastPause.until === key))
        addNightEvent(fresh.id, { type: "pause", until: key, reason: pause.reason });
    }
    return true;
  }
  if (lastPauseLogged) {
    clearClaudePause();
    log("Pausa encerrada. Retomando a fila.");
    lastPauseLogged = null;
    if (night) addNightEvent(night.id, { type: "resume" });
  }
  return false;
}

function idle(msg: string) {
  setState("idle");
  if (msg !== lastIdleMsg) log(msg);
  lastIdleMsg = msg;
}

// ───────────────────────── modo noturno ─────────────────────────

let watchedNight: number | null = null;

/** Lê a noite ativa e liga/desliga o bloqueio de suspensão do PC quando ela começa/termina. */
function nightTick(): NightRun | null {
  const run = getActiveNight();
  if (run && watchedNight !== run.id) {
    watchedNight = run.id;
    log(
      `🌙 Modo noturno ligado (noite #${run.id})${run.endsBy ? `; não começa vídeo novo depois de ${new Date(run.endsBy).toLocaleString("pt-BR")}` : ""}.`,
    );
    keepAwake(log);
  } else if (!run && watchedNight != null) {
    const ended = getNightRun(watchedNight);
    log(`🌙 Modo noturno encerrado (noite #${watchedNight}). ${ended?.summary?.headline ?? ""}`);
    watchedNight = null;
    allowSleep(log);
  } else if (run) {
    keepAwake(log); // religa se o PowerShell tiver caído
  }
  return run;
}

/** Durante a pausa do limite: um job da fila cuja próxima etapa não usa o Claude. */
function nextOfflineJob(): Job | null {
  return (
    queuedJobs().find((j) => {
      const s = nextStep(j.stepsDone);
      return s != null && !CLAUDE_STEPS.has(s);
    }) ?? null
  );
}

/**
 * Infoproduto (Fase 13): quando não há vídeo para fazer, adianta UM passo de um produto da aba Produtos
 * (próximo capítulo → texto de vendas → PDF/capa/mockup). O progresso fica salvo a cada passo.
 */
async function productTick(): Promise<boolean> {
  try {
    const r = await workOnInfoproducts(log);
    if (!r) return false;
    lastIdleMsg = "";
    log(r);
    return true;
  } catch (e) {
    log(`Produtos: erro inesperado (${e instanceof Error ? e.message : e})`);
    return false;
  }
}

async function processJob(job: Job, night: NightRun | null, opts: RunJobOptions = {}) {
  lastIdleMsg = "";
  if (night) addNightJob(night.id, job.id);
  setState(opts.stopBeforeClaude ? "paused" : "running", job.id);
  log(
    `Job ${job.id}: “${job.title ?? job.topic ?? "ideia"}” (molde ${job.templateName ?? "?"})${opts.stopBeforeClaude ? " — adiantando sem o Claude" : ""}`,
  );
  const outcome = await runJob(job.id, stop.signal, log, opts);
  log(`Job ${job.id}: ${outcome}`);
  if (night && (outcome === "ready" || outcome === "error" || outcome === "cancelled"))
    addNightEvent(night.id, { type: "job", jobId: job.id, outcome });
  if (outcome === "paused") checkPause(night);
}

/** Outro worker já está vivo? (evita dois workers na mesma fila) */
function otherWorkerAlive(): number | null {
  const r = db
    .prepare("SELECT pid, status, (julianday('now') - julianday(heartbeat_at)) * 86400 AS age FROM worker_state WHERE id = 1")
    .get() as { pid: number | null; status: string; age: number | null };
  if (!r.pid || r.pid === process.pid || r.status === "stopped" || r.age == null || r.age > 30) return null;
  try {
    process.kill(r.pid, 0);
    return r.pid;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === "EPERM" ? r.pid : null;
  }
}

let alreadyRunning = false;

async function main() {
  const other = otherWorkerAlive();
  if (other) {
    log(`Já existe um worker rodando (pid ${other}). Este aqui vai fechar.`);
    alreadyRunning = true;
    return;
  }
  log(`Iniciado (pid ${process.pid}). Banco: ${DB_PATH}`);
  setState("idle");
  // jobs que estavam "rodando" quando o worker caiu voltam para a fila (retomam de onde pararam)
  const stuck = db.prepare("SELECT id FROM jobs WHERE status = 'running'").all() as { id: number }[];
  for (const { id } of stuck) {
    db.prepare("UPDATE jobs SET status = 'queued', updated_at = datetime('now') WHERE id = ?").run(id);
    addJobLog(id, null, "warn", "O worker foi reiniciado; o job continua de onde parou.");
  }
  resetStuckBuilding(); // produto que estava gerando o PDF quando o worker caiu
  const hb = setInterval(heartbeat, 10_000);

  while (!stop.signal.aborted) {
    // Painel: lê o Analytics do Studio 1x por dia (processo separado; só se o navegador estiver livre)
    try {
      if (maybeStartDailyAnalytics()) log("📊 Atualização diária do Painel iniciada (Chrome de cada canal).");
      // fila automática de upload: se o navegador estiver livre, começa o próximo vídeo
      else {
        const q = startNextQueuedUpload();
        if (q.started) log(`⬆ Fila de upload: enviando o vídeo ${q.started}.`);
        // comentário fixado com o link do produto (Fase 13): os vencidos, um por vez, se o navegador estiver livre
        else if (minuteTick()) {
          const c = startNextPinComment();
          if (c.started) log(`📌 Comentário fixado: comentando no vídeo ${c.started}.`);
        }
      }
    } catch (e) {
      log(`Painel: não consegui iniciar a atualização diária (${e instanceof Error ? e.message : e})`);
    }
    const night = nightTick();
    // horário-limite da noite: não começa vídeo novo (o atual já terminou, senão não estaríamos aqui)
    if (night && deadlinePassed(night)) {
      addNightEvent(night.id, { type: "deadline" });
      const s = finishNight(night.id, "deadline");
      log(`🌙 Horário-limite da noite atingido; nenhum vídeo novo começa. ${s?.headline ?? ""}`);
      continue;
    }
    if (checkPause(night)) {
      const off = isQueueRunning() ? nextOfflineJob() : null;
      if (off) await processJob(off, night, { stopBeforeClaude: true });
      else {
        setState("paused");
        await sleep(POLL_MS);
      }
      continue;
    }
    if (!isQueueRunning()) {
      if (await productTick()) continue;
      const { n } = db.prepare("SELECT COUNT(*) AS n FROM jobs WHERE status = 'queued'").get() as { n: number };
      idle(n ? `${n} job(s) na fila. Aguardando “Produzir tudo” na aba Produção.` : "Fila vazia. Aguardando jobs…");
      await sleep(POLL_MS);
      continue;
    }
    const job = nextQueuedJob();
    if (!job) {
      if (night) {
        // fila vazia: segunda chance (uma por job) para o que falhou nesta noite; depois, resumo da manhã
        const retry = pickSecondChance(night);
        if (retry != null) {
          retryJob(retry);
          addNightEvent(night.id, { type: "retry", jobId: retry });
          addJobLog(retry, null, "info", "Modo noturno: tentando de novo uma vez (continua de onde parou).");
          log(`🌙 Segunda chance para o job ${retry}.`);
          continue;
        }
        const s = finishNight(night.id, "done");
        log(`🌙 Fila da noite terminada. ${s?.headline ?? ""}`);
        continue;
      }
      if (await productTick()) continue;
      idle("Fila vazia. Aguardando jobs…");
      await sleep(POLL_MS);
      continue;
    }
    await processJob(job, night);
  }
  clearInterval(hb);
  allowSleep();
}

let stopping = false;
function shutdown() {
  if (stopping) process.exit(1);
  stopping = true;
  log("Encerrando… (o job atual volta para a fila)");
  stop.abort();
  allowSleep();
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
    if (!alreadyRunning) setState("stopped");
    allowSleep();
  })
  .catch((e) => {
    console.error(e);
    setState("stopped");
    allowSleep();
    process.exit(1);
  });
