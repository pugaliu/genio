// Aba Upload: vídeos prontos (com título, descrição, tags e thumbnail escolhida), canais e estado dos uploads.
import { connection } from "next/server";
import { listChannels } from "@/lib/channels";
import { getWorkerInfo } from "@/lib/jobs";
import { reconcileStudio } from "@/lib/studio/state";
import { latestUploadFor } from "@/lib/studio/uploads";
import { listVideos } from "@/lib/videos";

export async function GET() {
  await connection();
  const task = reconcileStudio();
  const videos = listVideos();
  const uploads = Object.fromEntries(videos.map((v) => [v.id, latestUploadFor(v.id)]));
  return Response.json({ videos, worker: getWorkerInfo(), channels: listChannels(), uploads, task });
}
