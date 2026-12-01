// Aba Upload: vídeos prontos (com título, descrição, tags e thumbnail escolhida).
import { connection } from "next/server";
import { getWorkerInfo } from "@/lib/jobs";
import { listVideos } from "@/lib/videos";

export async function GET() {
  await connection();
  return Response.json({ videos: listVideos(), worker: getWorkerInfo() });
}
