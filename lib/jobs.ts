// Fila de produção: jobs (ideia/tema + molde), logs por job e pasta de arquivos em data/jobs/<id>/.
// Usado pela interface (API) e pelo worker.
import fs from "node:fs";
import path from "node:path";
import { getDb } from "./db";
import { JOBS_DIR } from "./paths";
import { getSetting, setSetting, SETTING_KEYS } from "./settings";
import { getTemplate, type Template, type VisualStyleId } from "./templates";
import { BUILTIN_STYLES, claudeModelLabel, isClaudeModel } from "./templateSchema";

import { STEP_LABELS, STEPS, type StepId } from "./steps";
import type { VideoFormat } from "../remotion/types";

export { STEP_LABELS, STEPS, type StepId };

// Arquivos/pastas que cada etapa gera (apagados quando o dono pede para refazer a etapa).
export const STEP_OUTPUTS: Record<StepId, string[]> = {
  research: ["research.json"],
  script: ["script-parts", "scenes.json", "doc-look.json", "cine-look.json", "terrain.json"],
  voice: ["audio", "timeline.json", "subtitles.json", "subtitles.srt", "narration.wav"],
  visuals: ["images", "credits.json", "visuals.json", "image-review.json", "stick-pieces.json", "stick-drawings.json", "backdrops.json"],
  render: ["render", "props.json", "video_silent.mp4", "video.mp4", "scene-frames", "scene-edits.json"],
  thumbnail: ["thumbnails", "thumbnails.json"],
  metadata: ["metadata.json"],
  // a nota fica (o próprio passo vê se o vídeo mudou e avalia de novo); "Avaliar de novo" apaga quality.json
  quality: [],
};

export type JobStatus = "queued" | "running" | "paused" | "error" | "ready" | "cancelled";

export type Job = {
  id: number;
  ideaId: number | null;
  templateId: number | null;
  templateName: string | null;
  ideaTitle: string | null; // título do vídeo de referência (quando veio da aba Ideias)
  topic: string | null;
  title: string | null;
  status: JobStatus;
  currentStep: StepId | null;
  stepProgress: number | null;
  stepsDone: StepId[];
  error: string | null;
  attempts: number;
  targetMinutes: number | null;
  visualStyle: VisualStyleId | null;
  aiModel: string | null; // versão do Claude só deste vídeo (null = a do molde)
  format: VideoFormat; // "long" (16:9) ou "short" (vertical)
  sourceJobId: number | null; // Short recortado deste vídeo longo
  videoPath: string | null;
  durationSec: number | null;
  createdAt: string;
  updatedAt: string;
  startedAt: string | null;
  finishedAt: string | null;
};

export type JobLog = { id: number; step: string | null; level: "info" | "warn" | "error"; message: string; createdAt: string };

type Row = {
  id: number;
  idea_id: number | null;
  template_id: number | null;
  template_name: string | null;
  idea_title: string | null;
  topic: string | null;
  title: string | null;
  status: JobStatus;
  current_step: StepId | null;
  step_progress: number | null;
  steps_done: string;
  error: string | null;
  attempts: number;
  target_minutes: number | null;
  visual_style: VisualStyleId | null;
  ai_model: string | null;
  format: string | null;
  source_job_id: number | null;
  video_path: string | null;
  duration_sec: number | null;
  created_at: string;
  updated_at: string;
  started_at: string | null;
  finished_at: string | null;
};

function fromRow(r: Row): Job {
  let stepsDone: StepId[] = [];
  try {
    stepsDone = (JSON.parse(r.steps_done) as string[]).filter((s): s is StepId => (STEPS as readonly string[]).includes(s));
  } catch {
    /* vazio */
  }
  return {
    id: r.id,
    ideaId: r.idea_id,
    templateId: r.template_id,
    templateName: r.template_name,
    ideaTitle: r.idea_title ?? null,
    topic: r.topic,
    title: r.title,
    status: r.status,
    currentStep: r.current_step,
    stepProgress: r.step_progress,
    stepsDone,
    error: r.error,
    attempts: r.attempts,
    targetMinutes: r.target_minutes,
    visualStyle: r.visual_style,
    aiModel: r.ai_model ?? null,
    format: r.format === "short" ? "short" : "long",
    sourceJobId: r.source_job_id ?? null,
    videoPath: r.video_path,
    durationSec: r.duration_sec,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    startedAt: r.started_at,
    finishedAt: r.finished_at,
  };
}

const SELECT = `SELECT j.*, t.name AS template_name, i.title AS idea_title FROM jobs j LEFT JOIN templates t ON t.id = j.template_id LEFT JOIN ideas i ON i.id = j.idea_id`;

export function jobDir(id: number): string {
  return path.join(JOBS_DIR, String(id));
}

export function listJobs(): Job[] {
  return (
    getDb()
      .prepare(
        `${SELECT} ORDER BY CASE j.status WHEN 'running' THEN 0 WHEN 'queued' THEN 1 WHEN 'paused' THEN 1 WHEN 'error' THEN 2 ELSE 3 END,
                  CASE WHEN j.status IN ('queued','paused') THEN -j.priority ELSE 0 END,
                  CASE WHEN j.status IN ('queued','paused') THEN j.id ELSE -j.id END`,
      )
      .all() as Row[]
  ).map(fromRow);
}

export function getJob(id: number): Job | null {
  const r = getDb().prepare(`${SELECT} WHERE j.id = ?`).get(id) as Row | undefined;
  return r ? fromRow(r) : null;
}

export type CreateJobInput = {
  templateId?: number | null; // sem molde = fica "aguardando molde" (escolhido depois na Produção)
  topic?: string | null;
  ideaId?: number | null;
  targetMinutes?: number | null;
  visualStyle?: VisualStyleId | null;
  format?: VideoFormat;
  sourceJobId?: number | null;
  aiModel?: string | null;
};

/** Duração (min) de um Short sem duração pedida: a do molde de Short, senão 45 s. */
const shortMinutes = (t: Template | null) => (t?.format === "short" ? t.shortSeconds / 60 : 0.75);

export function createJob(input: CreateJobInput): Job {
  const tpl = input.templateId != null ? getTemplate(input.templateId) : null;
  if (input.templateId != null && !tpl) throw new Error("Molde não encontrado.");
  // sem formato pedido, vale o do molde
  const format: VideoFormat = input.format ?? tpl?.format ?? "long";
  if (!input.topic?.trim() && !input.ideaId && !input.sourceJobId) throw new Error("Informe um tema ou escolha uma ideia.");
  if (input.sourceJobId) {
    const src = getJob(input.sourceJobId);
    if (!src || src.status !== "ready") throw new Error("O vídeo de origem precisa estar pronto para virar Short.");
    if (src.format === "short") throw new Error("Esse vídeo já é um Short.");
  }
  if (format === "short" && input.targetMinutes != null && (input.targetMinutes < 0.25 || input.targetMinutes > 3))
    throw new Error("Shorts: entre 15 segundos e 3 minutos.");
  if (input.visualStyle && !BUILTIN_STYLES.some((s) => s.id === input.visualStyle))
    throw new Error("Estilo visual inválido (o estilo aprendido vem do molde: escolha-o em Moldes → Estilo de edição).");
  const db = getDb();
  const r = db
    .prepare(
      `INSERT INTO jobs (idea_id, template_id, topic, target_minutes, visual_style, format, source_job_id, ai_model, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'queued')`,
    )
    .run(
      input.ideaId ?? null,
      input.templateId ?? null,
      input.topic?.trim() || null,
      input.targetMinutes ?? (format === "short" ? shortMinutes(tpl) : null),
      input.visualStyle ?? null,
      format,
      input.sourceJobId ?? null,
      input.aiModel && isClaudeModel(input.aiModel) ? input.aiModel : null,
    );
  const id = Number(r.lastInsertRowid);
  if (input.ideaId) db.prepare("UPDATE ideas SET status = 'queued' WHERE id = ?").run(input.ideaId);
  addJobLog(id, null, "info", "Adicionado à fila.");
  return getJob(id)!;
}

export function addJobLog(jobId: number, step: string | null, level: JobLog["level"], message: string) {
  getDb().prepare("INSERT INTO job_logs (job_id, step, level, message) VALUES (?, ?, ?, ?)").run(jobId, step, level, message);
}

export function getJobLogs(jobId: number, limit = 300): JobLog[] {
  const rows = getDb()
    .prepare("SELECT id, step, level, message, created_at FROM job_logs WHERE job_id = ? ORDER BY id DESC LIMIT ?")
    .all(jobId, limit) as { id: number; step: string | null; level: JobLog["level"]; message: string; created_at: string }[];
  return rows.reverse().map((r) => ({ id: r.id, step: r.step, level: r.level, message: r.message, createdAt: r.created_at }));
}

export function updateJob(
  id: number,
  fields: Partial<{
    status: JobStatus;
    current_step: StepId | null;
    step_progress: number | null;
    steps_done: StepId[];
    error: string | null;
    title: string | null;
    video_path: string | null;
    duration_sec: number | null;
    started_at: string | null;
    finished_at: string | null;
    attempts: number;
  }>,
) {
  const sets: string[] = [];
  const vals: unknown[] = [];
  for (const [k, v] of Object.entries(fields)) {
    sets.push(`${k} = ?`);
    vals.push(k === "steps_done" ? JSON.stringify(v) : v);
  }
  if (!sets.length) return;
  sets.push("updated_at = datetime('now')");
  getDb()
    .prepare(`UPDATE jobs SET ${sets.join(", ")} WHERE id = ?`)
    .run(...vals, id);
}

// ───────────────────────── ações do dono ─────────────────────────

function removeOutputs(id: number, steps: StepId[]) {
  const dir = jobDir(id);
  for (const s of steps) {
    for (const name of STEP_OUTPUTS[s]) {
      const p = path.join(dir, name);
      if (path.dirname(p) !== dir) continue; // segurança: só dentro da pasta do job
      fs.rmSync(p, { recursive: true, force: true });
    }
  }
}

/** Tenta de novo um job com erro/cancelado: continua de onde parou. */
export function retryJob(id: number): Job | null {
  const job = getJob(id);
  if (!job || job.status === "running") return job;
  // pronto e com todas as etapas: nada a fazer. (Jobs antigos, de antes da thumbnail/metadados, completam as que faltam.)
  if (job.status === "ready" && STEPS.every((s) => job.stepsDone.includes(s))) return job;
  updateJob(id, { status: "queued", error: null, step_progress: null });
  addJobLog(id, null, "info", "Recolocado na fila (continua de onde parou).");
  return getJob(id);
}

/** Refaz a partir de uma etapa: apaga o que ela e as seguintes geraram. */
export function redoFromStep(id: number, step: StepId): Job | null {
  const job = getJob(id);
  if (!job || job.status === "running") return job;
  const idx = STEPS.indexOf(step);
  const later = STEPS.slice(idx);
  removeOutputs(id, later);
  // a nota de qualidade só é apagada quando o dono pede para refazer ela mesma (refazer só a thumbnail/títulos
  // mantém a nota; refazer o vídeo muda o arquivo e a etapa avalia de novo sozinha)
  if (step === "quality") fs.rmSync(path.join(jobDir(id), "quality.json"), { force: true });
  updateJob(id, {
    status: "queued",
    error: null,
    steps_done: job.stepsDone.filter((s) => STEPS.indexOf(s) < idx),
    current_step: null,
    step_progress: null,
    video_path: null,
    finished_at: null,
  });
  // refazer o vídeo invalida o que estava na aba Upload; refazer só thumbnail/metadados mantém o registro (é sobrescrito)
  if (idx <= STEPS.indexOf("render")) getDb().prepare("DELETE FROM videos WHERE job_id = ? AND status = 'ready'").run(id);
  addJobLog(id, null, "info", `Refazendo a partir da etapa “${STEP_LABELS[step]}”.`);
  return getJob(id);
}

/** Cancela: se estiver rodando, o worker para na próxima checagem. */
export function cancelJob(id: number): Job | null {
  const job = getJob(id);
  if (!job || job.status === "ready" || job.status === "cancelled") return job;
  updateJob(id, { status: "cancelled", step_progress: null });
  addJobLog(id, null, "warn", "Cancelado pelo dono.");
  return getJob(id);
}

const nap = (ms: number) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

/** Exclui o vídeo de vez: registro, textos da aba Upload e a pasta data/jobs/<id>/. Devolve o motivo quando não dá (null = excluído). */
export function deleteJob(id: number): string | null {
  const job = getJob(id);
  if (!job) return "Vídeo não encontrado.";
  const w = getWorkerInfo();
  if (job.status === "running" || (w.alive && w.currentJobId === id)) return "Este vídeo está sendo produzido agora. Cancele e espere parar antes de excluir.";
  const db = getDb();
  const video = db.prepare("SELECT id, status FROM videos WHERE job_id = ?").get(id) as { id: number; status: string } | undefined;
  if (video?.status === "uploading" || video?.status === "awaiting_review") return "Este vídeo está sendo enviado ao YouTube. Espere terminar para excluir.";
  if (db.prepare("SELECT 1 FROM jobs WHERE source_job_id = ? AND status IN ('queued','running','paused')").get(id)) return "Um Short está sendo feito a partir deste vídeo. Espere ele ficar pronto.";
  // tira a pasta do lugar primeiro: se um arquivo estiver aberto (player), nada é apagado
  const dir = jobDir(id);
  const trash = path.join(JOBS_DIR, `.excluindo-${id}`);
  if (fs.existsSync(dir)) {
    fs.rmSync(trash, { recursive: true, force: true });
    for (let n = 0; ; n++) {
      try {
        fs.renameSync(dir, trash);
        break;
      } catch {
        if (n >= 5) return "O arquivo do vídeo está aberto em algum programa. Feche o player e tente de novo.";
        nap(200);
      }
    }
  }
  db.transaction(() => {
    // o que já foi para o YouTube continua no histórico do Painel
    if (video && video.status !== "scheduled" && video.status !== "published") db.prepare("DELETE FROM videos WHERE id = ?").run(video.id);
    db.prepare("DELETE FROM jobs WHERE id = ?").run(id);
    // a ideia volta a ficar disponível na aba Ideias se nenhum outro job usa ela
    if (job.ideaId)
      db.prepare("UPDATE ideas SET status = 'new' WHERE id = ? AND status = 'queued' AND NOT EXISTS (SELECT 1 FROM jobs WHERE idea_id = ?)").run(job.ideaId, job.ideaId);
  })();
  fs.rmSync(trash, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  return null;
}

// ───────────────────────── fila / worker ─────────────────────────

export function isQueueRunning(): boolean {
  return getSetting(SETTING_KEYS.queueRunning) === "1";
}

export function setQueueRunning(on: boolean) {
  setSetting(SETTING_KEYS.queueRunning, on ? "1" : "0");
}

export type WorkerInfo = {
  status: "stopped" | "idle" | "running" | "paused";
  alive: boolean; // heartbeat recente (< 30 s)
  currentJobId: number | null;
  pausedUntil: string | null;
  pauseReason: string | null;
  heartbeatAt: string | null;
  queueRunning: boolean;
};

export function getWorkerInfo(): WorkerInfo {
  const r = getDb()
    .prepare(
      `SELECT status, current_job_id, paused_until, pause_reason, heartbeat_at,
              (julianday('now') - julianday(heartbeat_at)) * 86400 AS age
         FROM worker_state WHERE id = 1`,
    )
    .get() as {
    status: WorkerInfo["status"];
    current_job_id: number | null;
    paused_until: string | null;
    pause_reason: string | null;
    heartbeat_at: string | null;
    age: number | null;
  };
  const alive = r.status !== "stopped" && r.age != null && r.age < 30;
  return {
    status: alive ? r.status : "stopped",
    alive,
    currentJobId: r.current_job_id,
    pausedUntil: r.paused_until,
    pauseReason: r.pause_reason,
    heartbeatAt: r.heartbeat_at,
    queueRunning: isQueueRunning(),
  };
}

/** Próximo job da fila (maior prioridade, mais antigo). */
export function nextQueuedJob(): Job | null {
  const r = getDb()
    .prepare(`${SELECT} WHERE j.status = 'queued' AND j.template_id IS NOT NULL ORDER BY j.priority DESC, j.id LIMIT 1`)
    .get() as Row | undefined;
  return r ? fromRow(r) : null;
}

/** Todos os jobs na fila, na ordem em que o worker pega (maior prioridade, mais antigo). */
export function queuedJobs(): Job[] {
  return (getDb().prepare(`${SELECT} WHERE j.status = 'queued' AND j.template_id IS NOT NULL ORDER BY j.priority DESC, j.id`).all() as Row[]).map(fromRow);
}

/**
 * Versão do Claude só deste vídeo (null = volta para a do molde). Dá para trocar a qualquer hora, menos com a etapa rodando;
 * vale para as próximas chamadas (ex.: "refazer a partir do roteiro" com outro modelo).
 */
export function setJobModel(id: number, model: string | null): Job {
  const job = getJob(id);
  if (!job) throw new Error("Job não encontrado.");
  if (job.status === "running") throw new Error("Espere a etapa atual terminar (ou cancele) para trocar a versão do Claude.");
  if (model !== null && !isClaudeModel(model)) throw new Error("Versão do Claude inválida.");
  getDb().prepare("UPDATE jobs SET ai_model = ?, updated_at = datetime('now') WHERE id = ?").run(model, id);
  const t = job.templateId ? getTemplate(job.templateId) : null;
  addJobLog(id, null, "info", `Versão do Claude: ${model ? claudeModelLabel(model) : `a do molde (${claudeModelLabel(t?.aiModel)})`}.`);
  return getJob(id)!;
}

/** Duração efetiva (min) e estilo efetivo de um job. */
export function effectiveSettings(job: Job): { minutes: number; style: VisualStyleId } {
  const t = job.templateId ? getTemplate(job.templateId) : null;
  return {
    minutes: job.targetMinutes ?? (job.format === "short" ? shortMinutes(t) : (t?.targetMinutes ?? 10)),
    style: job.visualStyle ?? t?.visualStyle ?? "documentario",
  };
}

/**
 * "Escolher molde" na Produção: define (ou troca) molde, formato, duração e estilo de um job que ainda não começou.
 * Um job sem molde fica parado na fila ("aguardando molde") até isso.
 */
export function configureJob(
  id: number,
  p: { templateId: number; format: VideoFormat; targetMinutes: number | null; visualStyle: VisualStyleId | null },
): Job {
  const job = getJob(id);
  if (!job) throw new Error("Job não encontrado.");
  if (job.stepsDone.length || job.status === "running") throw new Error("Esse vídeo já começou a ser produzido; para mudar o molde, crie outro.");
  if (!getTemplate(p.templateId)) throw new Error("Molde não encontrado.");
  if (p.visualStyle && !BUILTIN_STYLES.some((s) => s.id === p.visualStyle))
    throw new Error("Estilo visual inválido (o estilo aprendido vem do molde: escolha-o em Moldes → Estilo de edição).");
  if (p.format === "short" && p.targetMinutes != null && (p.targetMinutes < 0.25 || p.targetMinutes > 3)) throw new Error("Shorts: entre 15 segundos e 3 minutos.");
  if (p.format === "long" && p.targetMinutes != null && (p.targetMinutes < 1 || p.targetMinutes > 60)) throw new Error("Vídeo longo: de 1 a 60 minutos.");
  getDb()
    .prepare(
      `UPDATE jobs SET template_id = ?, format = ?, target_minutes = ?, visual_style = ?, status = 'queued', error = NULL, updated_at = datetime('now') WHERE id = ?`,
    )
    .run(p.templateId, p.format, p.targetMinutes ?? (p.format === "short" ? shortMinutes(getTemplate(p.templateId)) : null), p.visualStyle, id);
  addJobLog(id, null, "info", `Molde escolhido: ${getTemplate(p.templateId)!.name} · ${p.format === "short" ? "Short vertical" : "vídeo longo"}.`);
  return getJob(id)!;
}
