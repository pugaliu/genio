// Etapa 8 — quality (Fase 27): nota de qualidade com corte. O Claude avalia o vídeo pronto (quadros em grade,
// thumbnail, roteiro, título) com nota 0–10 por critério. Abaixo da nota de corte do molde, refaz só as partes
// fracas (até 2 vezes) e avalia de novo. O resultado vira uma avaliação automática que alimenta as regras aprendidas.
// Retomável: quality.json guarda cada rodada; se o worker parar no meio de uma correção, a retomada refaz o que falta.
import { ClaudeLimitError } from "../../lib/claude";
import { addAutoFeedback, learnFromFeedback, pendingFeedbackCount } from "../../lib/editLearning";
import {
  applyFixes,
  clearForRebuild,
  clearHints,
  criterionLabel,
  evaluate,
  feedbackComment,
  hasWork,
  needsOf,
  newQuality,
  planFixes,
  readQuality,
  videoMtime,
  writeQuality,
  type Ask,
  type FixDeps,
  type Needs,
  type QualityFile,
} from "../../lib/quality";
import type { StepContext } from "../context";
import { metadata } from "./metadata";
import { render } from "./render";
import { thumbnail } from "./thumbnail";
import { voice } from "./voice";

/** Avaliações automáticas acumuladas que disparam o aprendizado do molde (1 chamada a cada N vídeos). */
export const AUTO_LEARN_EVERY = 3;

export type QualityDeps = FixDeps & {
  ask?: Ask; // testes: troca a chamada ao Claude
  rebuild?: (needs: Needs) => Promise<void>; // testes: troca Voz/Render/Thumbnail/Metadados
  learn?: (templateId: number) => Promise<unknown>;
};

async function rebuildSteps(ctx: StepContext, needs: Needs) {
  const what = [needs.voice && "voz das frases novas", needs.render && "trechos do vídeo que mudaram", needs.thumbnail && "thumbnail", needs.metadata && "títulos"].filter(Boolean);
  ctx.log(`Refazendo: ${what.join(", ")}…`);
  if (needs.voice) await voice(ctx);
  ctx.checkCancelled();
  if (needs.render || needs.voice) await render(ctx);
  ctx.checkCancelled();
  if (needs.thumbnail) await thumbnail(ctx);
  ctx.checkCancelled();
  if (needs.metadata) await metadata(ctx);
}

export async function quality(ctx: StepContext, deps: QualityDeps = {}) {
  const gate = ctx.template.qualityGate;
  const prev = readQuality(ctx.dir);
  const mtime = videoMtime(ctx.dir);

  // já avaliado e o vídeo não mudou (ex.: o dono refez só a thumbnail/títulos)
  if (prev && (prev.status === "done" || prev.status === "skipped") && prev.videoMtime === mtime && mtime != null) {
    ctx.log(prev.status === "done" ? `Nota de qualidade já feita: ${prev.overall}/10 (vídeo não mudou).` : "Nota de qualidade desligada neste molde.");
    return;
  }
  const requested = prev?.status === "requested";
  if (!gate.enabled && !requested) {
    writeQuality(ctx.dir, { ...newQuality(gate, false), status: "skipped", videoMtime: mtime, reason: "desligada no molde" });
    ctx.log("Nota de qualidade desligada neste molde (Moldes → Nota de qualidade). Etapa pulada.");
    return;
  }

  // continua uma avaliação que parou no meio (limite do Pro, worker desligado) ou começa uma nova
  const q: QualityFile = prev?.status === "running" ? prev : newQuality(gate, !requested);
  if (requested) q.maxRetries = 0;
  const save = () => writeQuality(ctx.dir, q);
  save();
  const topic = ctx.job.title || ctx.job.topic || ctx.job.ideaTitle || "";

  while (true) {
    ctx.checkCancelled();
    const last = q.rounds.at(-1);
    if (last?.needs && !last.rebuilt) {
      await (deps.rebuild ? deps.rebuild(last.needs) : rebuildSteps(ctx, last.needs));
      last.rebuilt = true;
      save();
      continue;
    }
    if (last?.final) break;

    const n = q.rounds.length + 1;
    ctx.log(n === 1 ? "Claude avaliando o vídeo pronto (quadros, thumbnail, roteiro e título)…" : `Avaliando de novo depois das correções (rodada ${n})…`);
    ctx.progress(Math.min(0.9, (n - 1) / (q.maxRetries + 1)));
    const { round, ev, material } = await evaluate({
      dir: ctx.dir,
      t: ctx.template,
      format: ctx.format,
      style: ctx.style,
      topic,
      cut: q.cut,
      fix: q.fix,
      previous: q.rounds,
      jobId: ctx.job.id,
      signal: ctx.signal,
      ask: deps.ask,
    });
    q.calls++;
    q.rounds.push(round);
    ctx.log(
      `Nota ${round.overall}/10 — ${Object.entries(round.scores)
        .filter(([, v]) => v != null)
        .map(([k, v]) => `${criterionLabel(k as never)} ${v}`)
        .join(" · ")}${round.weak.length ? ` · abaixo do corte (${q.cut}): ${round.weak.map(criterionLabel).join(", ")}` : " · tudo acima do corte"}`,
      round.weak.length ? "warn" : "info",
    );

    const retriesUsed = q.rounds.length - 1;
    if (!q.fix || !round.weak.length || retriesUsed >= q.maxRetries) {
      round.final = true;
      if (round.weak.length && q.fix && q.maxRetries > 0) ctx.log(`Depois de ${retriesUsed} correção(ões) ainda há critério abaixo do corte; o vídeo fica pronto com o aviso na aba Upload.`, "warn");
      save();
      break;
    }
    const plan = planFixes(ev, round.weak, material);
    const needs = needsOf(plan);
    if (!hasWork(needs)) {
      round.final = true;
      ctx.log(`Nada que dê para refazer sozinho em ${round.weak.map(criterionLabel).join(", ")}; o vídeo fica como está.`, "warn");
      save();
      break;
    }
    clearForRebuild(ctx.dir, needs, plan);
    round.needs = needs;
    save();
    round.applied = await applyFixes(ctx.dir, plan, { ...deps, log: ctx.log, checkCancelled: ctx.checkCancelled });
    ctx.log(`Correções (${round.applied.length}): ${round.applied.join("; ") || "nenhuma deu certo (refaz só o necessário)"}`);
    save();
  }

  const final = q.rounds.at(-1)!;
  q.status = "done";
  q.passed = final.weak.length === 0;
  q.overall = final.overall;
  q.videoMtime = videoMtime(ctx.dir);
  clearHints(ctx.dir);
  save();
  ctx.progress(1);
  ctx.log(q.passed ? `✔ Aprovado na nota de qualidade: ${q.overall}/10.` : `Nota final ${q.overall}/10, abaixo do corte em ${final.weak.map(criterionLabel).join(", ")}.`, q.passed ? "info" : "warn");

  // aprendizado: vira avaliação automática do molde; a cada N acumuladas, o molde atualiza as regras (1 chamada)
  if (!q.fix) return; // "Avaliar de novo" do dono: só mostra a nota
  try {
    addAutoFeedback(ctx.job.id, ctx.template.id, q.passed ? 1 : -1, feedbackComment(q));
    if (pendingFeedbackCount(ctx.template.id, "auto") >= AUTO_LEARN_EVERY) {
      ctx.log(`${AUTO_LEARN_EVERY} avaliações automáticas acumuladas: atualizando as regras aprendidas do molde…`);
      await (deps.learn ?? learnFromFeedback)(ctx.template.id);
      q.learned = true;
      save();
    }
  } catch (e) {
    if (e instanceof ClaudeLimitError) ctx.log("Limite do Claude: as regras do molde aprendem com esta nota na próxima vez.", "warn");
    else ctx.log(`A nota foi salva, mas o molde não aprendeu agora (${e instanceof Error ? e.message : String(e)}).`, "warn");
  }
}
