// Processo das tarefas do navegador (iniciado em segundo plano pelo app; também dá para rodar à mão):
//   npx tsx scripts/studio.ts connect <canalId>
//   npx tsx scripts/studio.ts upload <uploadId>
//   npx tsx scripts/studio.ts analytics 0      (lê o Painel do Studio de todos os canais conectados)
//   npx tsx scripts/studio.ts kit <moldeId>    (aplica o kit do canal aprovado: imagens, Sobre e playlists)
//   npx tsx scripts/studio.ts comment <videoId> (comenta o link do produto no vídeo e fixa)
// Uma tarefa por vez (trava em settings.studio_task). Log em data/logs/upload/studio.log.
import { setConnectState } from "../lib/channels";
import { connectChannel } from "../lib/studio/connect";
import { log } from "../lib/studio/browser";
import { getStudioTask, setStudioTask, type StudioTaskKind } from "../lib/studio/runner";
import { uploadVideo } from "../lib/studio/upload";
import { refreshAnalytics } from "../lib/studio/analytics";
import { applyKit } from "../lib/studio/kit";
import { pinCommentTask } from "../lib/studio/comment";
import { pinFailed, startNextPinComment } from "../lib/pinComment";
import { setKitApply } from "../lib/channelKit";
import { getUpload, setVideoUploadState, updateUpload } from "../lib/studio/uploads";
import { isQueuePaused, listQueue, startNextQueuedUpload } from "../lib/studio/queue";

const QUEUE_GAP_MS = 45_000; // pausa entre um upload e o próximo

async function main() {
  const kind = process.argv[2] as StudioTaskKind;
  const id = Number(process.argv[3]);
  if (!["connect", "upload", "analytics", "kit", "comment"].includes(kind) || !Number.isInteger(id) || id < 0 || (kind !== "analytics" && id === 0)) {
    console.error("Uso: tsx scripts/studio.ts connect <canalId> | upload <uploadId> | analytics 0 | kit <moldeId> | comment <videoId>");
    process.exit(2);
  }
  const running = getStudioTask();
  // o app grava o pid do tsx (processo pai deste script): isso não é "outra tarefa"
  if (running && running.pid !== process.pid && running.pid !== process.ppid) {
    log(`Recusado: já existe uma tarefa (${running.kind} ${running.targetId}, pid ${running.pid}).`);
    if (kind === "kit") setKitApply(id, { status: "error", message: "Outra tarefa do navegador estava rodando. Tente de novo." });
    if (kind === "comment") pinFailed(id, "Outra tarefa do navegador estava rodando.");
    if (kind === "upload") {
      const up = getUpload(id);
      if (up?.status === "running") {
        updateUpload(id, { status: "aborted", error: "Outra tarefa do navegador estava rodando.", message: "Outra tarefa do navegador estava rodando." });
        setVideoUploadState(up.videoId, "ready");
      }
    }
    process.exit(1);
  }
  setStudioTask({ pid: process.pid, kind, targetId: id, startedAt: new Date().toISOString() });
  try {
    if (kind === "connect") await connectChannel(id);
    else if (kind === "analytics") await refreshAnalytics();
    else if (kind === "kit") await applyKit(id);
    else if (kind === "comment") await pinCommentTask(id);
    else await uploadVideo(id);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    log(`ERRO (${kind} ${id}): ${msg}`);
    if (kind === "connect") setConnectState(id, "error", msg);
    else if (kind === "kit") setKitApply(id, { status: "error", message: msg });
    else if (kind === "comment") pinFailed(id, msg);
    else if (kind === "upload") {
      const up = getUpload(id);
      if (up && up.status === "running") {
        updateUpload(id, { status: "error", error: msg, message: msg });
        setVideoUploadState(up.videoId, "needs_attention", { error: msg });
      }
    }
  } finally {
    const t = getStudioTask();
    if (!t || t.pid === process.pid) setStudioTask(null);
  }
  // fila automática: depois de uma pausa normal, começa o próximo vídeo (num processo novo)
  const nextUpload = kind !== "connect" && !isQueuePaused() && listQueue().some((q) => !q.blocked);
  // comentários fixados vencidos (Fase 13): o próximo sai logo, se não houver upload esperando
  if (!nextUpload && kind !== "connect") {
    try {
      const r = startNextPinComment();
      if (r.started) log(`Comentário fixado: começando o do vídeo ${r.started}.`);
    } catch (e) {
      log(`Comentário fixado: erro ao começar o próximo (${e instanceof Error ? e.message : e}).`);
    }
  }
  if (nextUpload) {
    log(`Fila: próximo vídeo em ${QUEUE_GAP_MS / 1000} s…`);
    await new Promise((r) => setTimeout(r, QUEUE_GAP_MS));
    try {
      const r = startNextQueuedUpload();
      if (!r.started && r.reason) log(`Fila: não comecei o próximo (${r.reason}).`);
    } catch (e) {
      log(`Fila: erro ao começar o próximo (${e instanceof Error ? e.message : e}).`);
    }
  }
  process.exit(0);
}

main();
