// Aba Upload: vídeos prontos (com título, descrição, tags e thumbnail escolhida), canais, estado dos uploads e fila.
import { connection } from "next/server";
import { listChannels } from "@/lib/channels";
import { getWorkerInfo } from "@/lib/jobs";
import { isQueuePaused, listQueue, startNextQueuedUpload } from "@/lib/studio/queue";
import { reconcileStudio } from "@/lib/studio/state";
import { latestUploadFor } from "@/lib/studio/uploads";
import { listVideos } from "@/lib/videos";

export async function GET() {
  await connection();
  // se o PC reiniciou no meio da fila, ela continua quando a aba Upload é aberta (ou pelo worker)
  if (!reconcileStudio()) startNextQueuedUpload();
  const task = reconcileStudio();
  const videos = listVideos();
  const uploads = Object.fromEntries(videos.map((v) => [v.id, latestUploadFor(v.id)]));
  return Response.json({ videos, worker: getWorkerInfo(), channels: listChannels(), uploads, task, queue: listQueue(), queuePaused: isQueuePaused() });
}
