// Roda as etapas de um job em ordem, pulando as que já terminaram (retomada).
import fs from "node:fs";
import { ClaudeLimitError } from "../lib/claude";
import { addJobLog, effectiveSettings, getJob, jobDir, STEP_LABELS, STEPS, updateJob, type StepId } from "../lib/jobs";
import { getTemplate } from "../lib/templates";
import { CancelledError, type StepContext } from "./context";
import { render } from "./steps/render";
import { metadata } from "./steps/metadata";
import { research } from "./steps/research";
import { script } from "./steps/script";
import { thumbnail } from "./steps/thumbnail";
import { visuals } from "./steps/visuals";
import { voice } from "./steps/voice";
import { quality } from "./steps/quality";

const STEP_FNS: Record<StepId, (ctx: StepContext) => Promise<void>> = { research, script, voice, visuals, render, thumbnail, metadata, quality: (ctx) => quality(ctx) };

export type JobOutcome = "ready" | "error" | "cancelled" | "paused" | "interrupted" | "waiting";

/** Etapas que chamam o Claude (não rodam enquanto o limite do Pro estiver estourado). */
export const CLAUDE_STEPS: ReadonlySet<StepId> = new Set<StepId>(["research", "script", "thumbnail", "metadata", "quality"]);

/** Próxima etapa que falta num job (null = todas feitas). */
export function nextStep(stepsDone: readonly StepId[]): StepId | null {
  return STEPS.find((s) => !stepsDone.includes(s)) ?? null;
}

export type RunJobOptions = {
  /**
   * Usado durante a pausa pelo limite do Claude Pro: roda só as etapas que não usam o Claude
   * (voz, imagens, render) e para antes da próxima que usa. O job volta para a fila ("waiting").
   */
  stopBeforeClaude?: boolean;
};

/**
 * Processa um job. `stopSignal` = o worker está encerrando (o job volta para a fila e retoma depois).
 * Se o limite do Claude Pro estourar, o job volta para a fila e o worker pausa.
 */
export async function runJob(
  jobId: number,
  stopSignal: AbortSignal,
  echo: (m: string) => void = () => {},
  opts: RunJobOptions = {},
): Promise<JobOutcome> {
  const job = getJob(jobId);
  if (!job) return "error";
  const template = job.templateId ? getTemplate(job.templateId) : null;
  if (!template) {
    updateJob(jobId, { status: "error", error: "O molde deste job foi apagado." });
    addJobLog(jobId, null, "error", "O molde deste job foi apagado.");
    return "error";
  }
  const dir = jobDir(jobId);
  fs.mkdirSync(dir, { recursive: true });
  const { minutes, style } = effectiveSettings(job);
  updateJob(jobId, { status: "running", error: null, started_at: job.startedAt ?? new Date().toISOString(), attempts: job.attempts + 1 });

  const ac = new AbortController();
  const onStop = () => ac.abort();
  stopSignal.addEventListener("abort", onStop);
  let cancelled = false;
  // verifica a cada 2 s se o dono cancelou (para matar render/tts no meio)
  const watcher = setInterval(() => {
    const j = getJob(jobId);
    if (!j || j.status === "cancelled") {
      cancelled = true;
      ac.abort();
    }
  }, 2000);

  const done = new Set(job.stepsDone);
  let step: StepId | null = null;
  try {
    for (const s of STEPS) {
      if (done.has(s)) continue;
      if (opts.stopBeforeClaude && CLAUDE_STEPS.has(s)) {
        updateJob(jobId, { status: "queued", current_step: null, step_progress: null });
        addJobLog(jobId, s, "info", `Adiantei o que dava sem o Claude; “${STEP_LABELS[s]}” fica para quando o limite voltar.`);
        return "waiting";
      }
      step = s;
      updateJob(jobId, { current_step: s, step_progress: 0 });
      const ctx: StepContext = {
        job: getJob(jobId)!,
        template,
        dir,
        minutes,
        style,
        format: job.format,
        step: s,
        log: (m, level = "info") => {
          addJobLog(jobId, s, level, m);
          echo(`[job ${jobId}/${s}] ${m}`);
        },
        progress: (f) => updateJob(jobId, { step_progress: Math.max(0, Math.min(1, f)) }),
        checkCancelled: () => {
          if (ac.signal.aborted) throw new CancelledError();
        },
        signal: ac.signal,
      };
      ctx.log(`▶ ${STEP_LABELS[s]}`);
      const t0 = Date.now();
      await STEP_FNS[s](ctx);
      ctx.checkCancelled();
      done.add(s);
      updateJob(jobId, { steps_done: STEPS.filter((x) => done.has(x)), step_progress: 1 });
      ctx.log(`✔ ${STEP_LABELS[s]} (${Math.round((Date.now() - t0) / 1000)} s)`);
    }
    updateJob(jobId, { status: "ready", current_step: null, step_progress: null, finished_at: new Date().toISOString() });
    addJobLog(jobId, null, "info", "Pronto! O vídeo aparece na aba Upload.");
    return "ready";
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    const now = getJob(jobId);
    if (!now) {
      fs.rmSync(dir, { recursive: true, force: true }); // o dono apagou o job no meio
      return "cancelled";
    }
    if (cancelled || now.status === "cancelled") {
      updateJob(jobId, { status: "cancelled", step_progress: null });
      return "cancelled";
    }
    if (stopSignal.aborted) {
      updateJob(jobId, { status: "queued", step_progress: null });
      addJobLog(jobId, step, "warn", "Worker encerrado no meio da etapa; continua daqui quando ele voltar.");
      return "interrupted";
    }
    if (e instanceof ClaudeLimitError) {
      updateJob(jobId, { status: "queued", step_progress: null });
      addJobLog(jobId, step, "warn", `${msg} O job continua daqui quando o limite voltar.`);
      return "paused";
    }
    updateJob(jobId, { status: "error", error: `${step ? STEP_LABELS[step] + ": " : ""}${msg}`, step_progress: null });
    addJobLog(jobId, step, "error", msg);
    echo(`[job ${jobId}] ERRO: ${msg}`);
    if (e instanceof Error && e.stack) console.error(e.stack);
    return "error";
  } finally {
    clearInterval(watcher);
    stopSignal.removeEventListener("abort", onStop);
  }
}
