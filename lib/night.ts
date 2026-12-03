// Modo noturno (Fase 9): "Produzir durante a noite".
// Uma "noite" é um registro em night_runs. Enquanto ela está ativa o worker:
//   - processa a fila inteira, um job por vez;
//   - pausa sozinho no limite do Claude Pro e retoma depois (e, durante a pausa, adianta etapas que não usam o Claude);
//   - dá uma segunda chance (uma só) aos jobs que falharam;
//   - não começa vídeo novo depois do horário-limite (opcional);
//   - no fim grava o resumo da manhã (o que ficou pronto, o que falhou e por quê) no banco e em data/logs/noite/.
// Usado pela interface (API) e pelo worker.
import fs from "node:fs";
import path from "node:path";
import { getDb } from "./db";
import { LOGS_DIR } from "./paths";
import { getSetting, setSetting, SETTING_KEYS } from "./settings";
import { STEP_LABELS, STEPS, type StepId } from "./steps";

export const NIGHT_LOGS_DIR = path.join(LOGS_DIR, "noite");

export type NightStatus = "running" | "done" | "deadline" | "stopped";

export type NightEvent =
  | { at: string; type: "start"; queued: number; endsBy: string | null }
  | { at: string; type: "pause"; until: string; reason: string | null }
  | { at: string; type: "resume" }
  | { at: string; type: "job"; jobId: number; outcome: string }
  | { at: string; type: "retry"; jobId: number }
  | { at: string; type: "deadline" }
  | { at: string; type: "stop" }
  | { at: string; type: "finish"; status: NightStatus };

/** Distribui Omit pela união (o Omit normal achata a união). */
type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

export type NightRun = {
  id: number;
  status: NightStatus;
  startedAt: string;
  endsBy: string | null;
  finishedAt: string | null;
  prevQueueRunning: boolean;
  jobIds: number[];
  events: NightEvent[];
  summary: NightSummary | null;
  seenAt: string | null;
};

export type NightJobLine = {
  id: number;
  title: string;
  status: string;
  step: StepId | null; // etapa onde parou (erro/pendente)
  stepLabel: string | null;
  error: string | null;
  reason: string | null; // explicação simples do porquê
  durationSec: number | null;
  videoId: number | null; // registro na aba Upload
  retried: boolean; // ganhou segunda chance nesta noite
};

export type NightSummary = {
  runId: number;
  status: NightStatus;
  startedAt: string;
  finishedAt: string | null;
  endsBy: string | null;
  elapsedMin: number;
  ready: NightJobLine[];
  failed: NightJobLine[];
  pending: NightJobLine[];
  cancelled: NightJobLine[];
  pauses: { count: number; totalMin: number; activeUntil: string | null };
  claude: { calls: number; ok: number; limited: number };
  headline: string;
};

type Row = {
  id: number;
  status: NightStatus;
  started_at: string;
  ends_by: string | null;
  finished_at: string | null;
  prev_queue_running: number;
  job_ids: string;
  events: string;
  summary_json: string | null;
  seen_at: string | null;
};

function parse<T>(s: string | null, fallback: T): T {
  if (!s) return fallback;
  try {
    return JSON.parse(s) as T;
  } catch {
    return fallback;
  }
}

function fromRow(r: Row): NightRun {
  return {
    id: r.id,
    status: r.status,
    startedAt: r.started_at,
    endsBy: r.ends_by,
    finishedAt: r.finished_at,
    prevQueueRunning: r.prev_queue_running === 1,
    jobIds: parse<number[]>(r.job_ids, []),
    events: parse<NightEvent[]>(r.events, []),
    summary: parse<NightSummary | null>(r.summary_json, null),
    seenAt: r.seen_at,
  };
}

const nowIso = () => new Date().toISOString();
/** ISO → formato do datetime('now') do SQLite (UTC, "AAAA-MM-DD HH:MM:SS"). */
const toSql = (iso: string) => iso.replace("T", " ").slice(0, 19);

export function getNightRun(id: number): NightRun | null {
  const r = getDb().prepare("SELECT * FROM night_runs WHERE id = ?").get(id) as Row | undefined;
  return r ? fromRow(r) : null;
}

export function getActiveNight(): NightRun | null {
  const r = getDb().prepare("SELECT * FROM night_runs WHERE status = 'running' ORDER BY id DESC LIMIT 1").get() as Row | undefined;
  return r ? fromRow(r) : null;
}

/** Última noite já encerrada (para o resumo da manhã). */
export function getLastFinishedNight(): NightRun | null {
  const r = getDb().prepare("SELECT * FROM night_runs WHERE status != 'running' ORDER BY id DESC LIMIT 1").get() as Row | undefined;
  return r ? fromRow(r) : null;
}

/** Próxima ocorrência de "HH:MM" (hora local do PC) depois de `now`. */
export function nextLocalTime(hhmm: string, now = new Date()): Date {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) throw new Error("Horário inválido (use HH:MM).");
  const d = new Date(now);
  d.setHours(Number(m[1]), Number(m[2]), 0, 0);
  if (d.getTime() <= now.getTime()) d.setDate(d.getDate() + 1);
  return d;
}

function queuedJobIds(): number[] {
  return (getDb().prepare("SELECT id FROM jobs WHERE status IN ('queued','running') ORDER BY priority DESC, id").all() as { id: number }[]).map(
    (r) => r.id,
  );
}

/** Liga o modo noturno. `endsBy` = "HH:MM" opcional (não começa vídeo novo depois disso). */
export function startNight(opts: { endsBy?: string | null } = {}): NightRun {
  if (getActiveNight()) throw new Error("O modo noturno já está ligado.");
  const ids = queuedJobIds();
  if (!ids.length) throw new Error("A fila está vazia: adicione vídeos antes de ligar o modo noturno.");
  const endsBy = opts.endsBy ? nextLocalTime(opts.endsBy).toISOString() : null;
  const db = getDb();
  const startedAt = nowIso();
  const prev = getSetting(SETTING_KEYS.queueRunning) === "1";
  const events: NightEvent[] = [{ at: startedAt, type: "start", queued: ids.length, endsBy }];
  const id = db.transaction(() => {
    const r = db
      .prepare("INSERT INTO night_runs (status, started_at, ends_by, prev_queue_running, job_ids, events) VALUES ('running', ?, ?, ?, ?, ?)")
      .run(startedAt, endsBy, prev ? 1 : 0, JSON.stringify(ids), JSON.stringify(events));
    db.prepare("UPDATE worker_state SET night_mode = 1, updated_at = datetime('now') WHERE id = 1").run();
    return Number(r.lastInsertRowid);
  })();
  setSetting(SETTING_KEYS.queueRunning, "1");
  return getNightRun(id)!;
}

function mutate(id: number, fn: (run: NightRun) => Partial<{ job_ids: number[]; events: NightEvent[] }>) {
  const db = getDb();
  db.transaction(() => {
    const run = getNightRun(id);
    if (!run) return;
    const ch = fn(run);
    if (ch.job_ids) db.prepare("UPDATE night_runs SET job_ids = ? WHERE id = ?").run(JSON.stringify(ch.job_ids), id);
    if (ch.events) db.prepare("UPDATE night_runs SET events = ? WHERE id = ?").run(JSON.stringify(ch.events), id);
  })();
}

export function addNightEvent(id: number, ev: DistributiveOmit<NightEvent, "at">) {
  mutate(id, (run) => ({ events: [...run.events, { at: nowIso(), ...ev } as NightEvent] }));
}

/** Job que entrou na fila depois que a noite começou também passa a fazer parte dela. */
export function addNightJob(id: number, jobId: number) {
  mutate(id, (run) => (run.jobIds.includes(jobId) ? {} : { job_ids: [...run.jobIds, jobId] }));
}

export function deadlinePassed(run: NightRun, now = new Date()): boolean {
  return !!run.endsBy && new Date(run.endsBy).getTime() <= now.getTime();
}

/**
 * Segunda chance: um job da noite que falhou (e ainda não foi tentado de novo nesta noite).
 * Não insiste em erros que não se resolvem sozinhos (molde apagado).
 */
export function pickSecondChance(run: NightRun): number | null {
  const retried = new Set(run.events.flatMap((e) => (e.type === "retry" ? [e.jobId] : [])));
  if (!run.jobIds.length) return null;
  const rows = getDb()
    .prepare(`SELECT id, error FROM jobs WHERE status = 'error' AND id IN (${run.jobIds.map(() => "?").join(",")}) ORDER BY id`)
    .all(...run.jobIds) as { id: number; error: string | null }[];
  const r = rows.find((x) => !retried.has(x.id) && !/molde .*apagado/i.test(x.error ?? ""));
  return r?.id ?? null;
}

// ───────────────────────── por quê falhou ─────────────────────────

/** Explica um erro de job em português simples (para o resumo da manhã). */
export function explainError(error: string | null, step: StepId | null): string {
  const e = error ?? "";
  const where = step ? ` na etapa “${STEP_LABELS[step]}”` : "";
  if (/molde .*apagado/i.test(e)) return "O molde deste vídeo foi apagado. Escolha outro molde e adicione o vídeo de novo.";
  if (/ENOSPC|no space|espaço em disco|disk full/i.test(e)) return "O disco encheu. Libere espaço (ex.: apague jobs antigos) e tente de novo.";
  // a etapa vem antes das palavras soltas: o erro do edge-tts, por exemplo, fala em "rate limiting" e "network"
  if (step === "voice" || /edge-tts/i.test(e))
    return "O serviço de voz (edge-tts, da Microsoft) não respondeu. Normalmente é passageiro: tente de novo mais tarde. Se falhar sempre, confira a voz do molde (botão “Ouvir amostra” na aba Moldes).";
  if (/limite do claude|claude.{0,40}(usage limit|rate limit)/i.test(e))
    return "O limite do Claude Pro acabou e não voltou a tempo. O vídeo continua de onde parou na próxima vez.";
  if (/ECONN|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|fetch failed|network|socket hang up|getaddrinfo|internet/i.test(e))
    return `A internet falhou${where}. Costuma resolver só tentando de novo.`;
  if (/JSON|formato|schema|inválid|invalid/i.test(e) && (step === "research" || step === "script" || step === "thumbnail" || step === "metadata" || step === "quality"))
    return `O Claude devolveu uma resposta fora do formato duas vezes${where}. Tentar de novo costuma resolver.`;
  if (/claude/i.test(e)) return `O Claude não conseguiu responder${where}. Veja se o claude CLI continua logado (aba Config) e tente de novo.`;
  if (step === "visuals" || /imagem|imagens|image/i.test(e))
    return "Não deu para baixar imagens suficientes. Tente de novo; chaves grátis do Pexels/Pixabay na Config ajudam.";
  if (/ffmpeg/i.test(e)) return "O FFmpeg falhou ao montar o vídeo. Veja o log do job; tentar de novo a partir do Render costuma resolver.";
  if (step === "render" || /remotion|chrome|browser|render/i.test(e))
    return "O render (Remotion) falhou. Feche programas pesados e tente de novo a partir do Render.";
  return `Erro inesperado${where}. Veja o log do job na aba Produção.`;
}

// ───────────────────────── resumo ─────────────────────────

type JobRow = {
  id: number;
  title: string | null;
  topic: string | null;
  status: string;
  current_step: string | null;
  steps_done: string;
  error: string | null;
  duration_sec: number | null;
  video_id: number | null;
};

function stepFrom(r: JobRow): StepId | null {
  if (r.current_step && (STEPS as readonly string[]).includes(r.current_step)) return r.current_step as StepId;
  const done = parse<string[]>(r.steps_done, []);
  return STEPS.find((s) => !done.includes(s)) ?? null;
}

export function buildNightSummary(run: NightRun, now = new Date()): NightSummary {
  const db = getDb();
  const finishedAt = run.finishedAt;
  const end = finishedAt ? new Date(finishedAt) : now;
  // jobs da noite + o que ainda está na fila (entrou depois e não deu tempo)
  const ids = [...new Set([...run.jobIds, ...queuedJobIds()])];
  const rows = ids.length
    ? (db
        .prepare(
          `SELECT j.id, j.title, j.topic, j.status, j.current_step, j.steps_done, j.error, j.duration_sec, v.id AS video_id
             FROM jobs j LEFT JOIN videos v ON v.job_id = j.id
            WHERE j.id IN (${ids.map(() => "?").join(",")}) ORDER BY j.id`,
        )
        .all(...ids) as JobRow[])
    : [];
  const retried = new Set(run.events.flatMap((e) => (e.type === "retry" ? [e.jobId] : [])));
  const limitedNow = run.events.some((e) => e.type === "pause") && run.events.at(-1)?.type === "pause";

  const line = (r: JobRow): NightJobLine => {
    const step = r.status === "ready" ? null : stepFrom(r);
    let reason: string | null = null;
    if (r.status === "error") reason = explainError(r.error, step);
    else if (r.status === "queued" || r.status === "running" || r.status === "paused")
      reason =
        run.status === "deadline"
          ? "Não deu tempo antes do horário-limite. Continua de onde parou na próxima vez."
          : run.status === "stopped"
            ? "O modo noturno foi parado antes. Continua de onde parou na próxima vez."
            : limitedNow
              ? "Esperando o limite do Claude Pro voltar."
              : "Ainda na fila.";
    else if (r.status === "cancelled") reason = "Cancelado pelo dono.";
    return {
      id: r.id,
      title: r.title ?? r.topic ?? `Job #${r.id}`,
      status: r.status,
      step,
      stepLabel: step ? STEP_LABELS[step] : null,
      error: r.error,
      reason,
      durationSec: r.duration_sec,
      videoId: r.video_id,
      retried: retried.has(r.id),
    };
  };
  const lines = rows.map(line);

  // pausas pelo limite do Pro
  let count = 0;
  let totalMs = 0;
  let activeUntil: string | null = null;
  for (let i = 0; i < run.events.length; i++) {
    const ev = run.events[i];
    if (ev.type !== "pause") continue;
    count++;
    const next = run.events.slice(i + 1).find((x) => x.type === "resume" || x.type === "pause" || x.type === "finish");
    const stop = next ? new Date(next.at) : end;
    totalMs += Math.max(0, stop.getTime() - new Date(ev.at).getTime());
    if (!next && !finishedAt) activeUntil = ev.until;
  }

  const calls = db
    .prepare(
      `SELECT COUNT(*) AS n, COALESCE(SUM(success), 0) AS ok, COALESCE(SUM(rate_limited), 0) AS limited
         FROM claude_calls WHERE created_at >= ? AND created_at <= ?`,
    )
    .get(toSql(run.startedAt), toSql(end.toISOString())) as { n: number; ok: number; limited: number };

  const ready = lines.filter((l) => l.status === "ready");
  const failed = lines.filter((l) => l.status === "error");
  const pending = lines.filter((l) => ["queued", "running", "paused"].includes(l.status));
  const cancelled = lines.filter((l) => l.status === "cancelled");
  const parts = [`${ready.length} pronto${ready.length === 1 ? "" : "s"}`];
  if (failed.length) parts.push(`${failed.length} com erro`);
  if (pending.length) parts.push(`${pending.length} não terminado${pending.length === 1 ? "" : "s"}`);
  if (count) parts.push(`${count} pausa${count === 1 ? "" : "s"} pelo limite do Claude`);

  return {
    runId: run.id,
    status: run.status,
    startedAt: run.startedAt,
    finishedAt,
    endsBy: run.endsBy,
    elapsedMin: Math.round((end.getTime() - new Date(run.startedAt).getTime()) / 60_000),
    ready,
    failed,
    pending,
    cancelled,
    pauses: { count, totalMin: Math.round(totalMs / 60_000), activeUntil },
    claude: { calls: calls.n, ok: calls.ok, limited: calls.limited },
    headline: parts.join(", ") + ".",
  };
}

const fmtLocal = (iso: string | null) => (iso ? new Date(iso).toLocaleString("pt-BR") : "—");
const fmtDur = (s: number | null) => (s == null ? "" : ` (${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")})`);

/** Resumo em texto (vai para data/logs/noite/ e serve para ler sem abrir o app). */
export function summaryToMarkdown(s: NightSummary): string {
  const how: Record<NightStatus, string> = {
    running: "ainda rodando",
    done: "fila terminada",
    deadline: "parou no horário-limite",
    stopped: "parado pelo dono",
  };
  const out = [
    `# Resumo da noite #${s.runId}`,
    "",
    `- Início: ${fmtLocal(s.startedAt)} · Fim: ${fmtLocal(s.finishedAt)} (${how[s.status]}, ${s.elapsedMin} min)`,
    `- ${s.headline}`,
    `- Pausas pelo limite do Claude Pro: ${s.pauses.count} (${s.pauses.totalMin} min parado)`,
    `- Chamadas ao Claude: ${s.claude.calls} (${s.claude.ok} ok, ${s.claude.limited} bateram no limite)`,
    "",
    `## Prontos (${s.ready.length}) — aparecem na aba Upload`,
    ...(s.ready.length ? s.ready.map((l) => `- #${l.id} ${l.title}${fmtDur(l.durationSec)}${l.retried ? " — deu certo na segunda tentativa" : ""}`) : ["- nenhum"]),
    "",
    `## Com erro (${s.failed.length})`,
    ...(s.failed.length
      ? s.failed.map((l) => `- #${l.id} ${l.title} — parou em ${l.stepLabel ?? "?"}: ${l.reason}\n  - erro: ${l.error ?? "?"}`)
      : ["- nenhum"]),
  ];
  if (s.pending.length) out.push("", `## Não terminados (${s.pending.length})`, ...s.pending.map((l) => `- #${l.id} ${l.title} — em ${l.stepLabel ?? "?"}: ${l.reason}`));
  if (s.cancelled.length) out.push("", `## Cancelados (${s.cancelled.length})`, ...s.cancelled.map((l) => `- #${l.id} ${l.title}`));
  return out.join("\n") + "\n";
}

/** Encerra a noite, grava o resumo e devolve a fila ao estado certo. */
export function finishNight(id: number, status: Exclude<NightStatus, "running">): NightSummary | null {
  const run = getNightRun(id);
  if (!run || run.status !== "running") return run?.summary ?? null;
  const finishedAt = nowIso();
  const events: NightEvent[] = [...run.events, { at: finishedAt, type: "finish", status }];
  const summary = buildNightSummary({ ...run, status, finishedAt, events });
  const db = getDb();
  db.transaction(() => {
    db.prepare("UPDATE night_runs SET status = ?, finished_at = ?, events = ?, summary_json = ? WHERE id = ?").run(
      status,
      finishedAt,
      JSON.stringify(events),
      JSON.stringify(summary),
      id,
    );
    db.prepare("UPDATE worker_state SET night_mode = 0, updated_at = datetime('now') WHERE id = 1").run();
  })();
  // fila terminada → volta como estava; horário-limite ou parada → a fila para (o PC fica livre de manhã)
  setSetting(SETTING_KEYS.queueRunning, status === "done" && run.prevQueueRunning ? "1" : "0");
  try {
    fs.mkdirSync(NIGHT_LOGS_DIR, { recursive: true });
    const day = finishedAt.slice(0, 10);
    fs.writeFileSync(path.join(NIGHT_LOGS_DIR, `${day}-noite-${id}.md`), summaryToMarkdown(summary), "utf8");
  } catch {
    /* o resumo continua no banco */
  }
  return summary;
}

/** O dono pediu para parar: o job atual termina, nenhum novo começa. */
export function stopNight(): NightSummary | null {
  const run = getActiveNight();
  if (!run) return null;
  addNightEvent(run.id, { type: "stop" });
  return finishNight(run.id, "stopped");
}

export function markNightSeen(id: number) {
  getDb().prepare("UPDATE night_runs SET seen_at = ? WHERE id = ? AND seen_at IS NULL").run(nowIso(), id);
}

export type NightInfo = {
  active: NightRun | null;
  activeSummary: NightSummary | null;
  last: NightRun | null; // última encerrada (resumo da manhã)
  queued: number;
};

export function getNightInfo(): NightInfo {
  const active = getActiveNight();
  const last = getLastFinishedNight();
  return {
    active,
    activeSummary: active ? buildNightSummary(active) : null,
    last,
    queued: queuedJobIds().length,
  };
}
