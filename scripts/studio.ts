// Processo das tarefas do navegador (iniciado em segundo plano pelo app; também dá para rodar à mão):
//   npx tsx scripts/studio.ts connect <canalId>
//   npx tsx scripts/studio.ts upload <uploadId>
//   npx tsx scripts/studio.ts analytics 0      (lê o Painel do Studio de todos os canais conectados)
// Uma tarefa por vez (trava em settings.studio_task). Log em data/logs/upload/studio.log.
import { setConnectState } from "../lib/channels";
import { connectChannel } from "../lib/studio/connect";
import { log } from "../lib/studio/browser";
import { getStudioTask, setStudioTask, type StudioTaskKind } from "../lib/studio/runner";
import { uploadVideo } from "../lib/studio/upload";
import { refreshAnalytics } from "../lib/studio/analytics";
import { getUpload, setVideoUploadState, updateUpload } from "../lib/studio/uploads";

async function main() {
  const kind = process.argv[2] as StudioTaskKind;
  const id = Number(process.argv[3]);
  if (!["connect", "upload", "analytics"].includes(kind) || !Number.isInteger(id) || id < 0 || (kind !== "analytics" && id === 0)) {
    console.error("Uso: tsx scripts/studio.ts connect <canalId> | upload <uploadId> | analytics 0");
    process.exit(2);
  }
  const running = getStudioTask();
  // o app grava o pid do tsx (processo pai deste script): isso não é "outra tarefa"
  if (running && running.pid !== process.pid && running.pid !== process.ppid) {
    log(`Recusado: já existe uma tarefa (${running.kind} ${running.targetId}, pid ${running.pid}).`);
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
    else await uploadVideo(id);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    log(`ERRO (${kind} ${id}): ${msg}`);
    if (kind === "connect") setConnectState(id, "error", msg);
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
  process.exit(0);
}

main();
