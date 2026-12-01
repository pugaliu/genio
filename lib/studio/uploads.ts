// Tentativas de upload (tabela uploads) + estado do vídeo durante o envio. Sem Playwright: usado também pelas rotas.
import { getDb } from "../db";
import type { VideoStatus } from "../videos";

export type UploadVisibility = "scheduled" | "public" | "unlisted" | "private";
export type UploadStatus = "running" | "success" | "error" | "aborted";

export type Upload = {
  id: number;
  videoId: number;
  channelId: number | null;
  status: UploadStatus;
  step: string | null;
  message: string | null;
  error: string | null;
  review: boolean;
  visibility: UploadVisibility | null;
  scheduledAt: string | null;
  youtubeUrl: string | null;
  screenshotDir: string | null;
  startedAt: string;
  finishedAt: string | null;
};

type Row = {
  id: number;
  video_id: number;
  channel_id: number | null;
  status: UploadStatus;
  step: string | null;
  message: string | null;
  error: string | null;
  review: number;
  visibility: UploadVisibility | null;
  scheduled_at: string | null;
  youtube_url: string | null;
  screenshot_dir: string | null;
  started_at: string;
  finished_at: string | null;
};

const fromRow = (r: Row): Upload => ({
  id: r.id,
  videoId: r.video_id,
  channelId: r.channel_id,
  status: r.status,
  step: r.step,
  message: r.message,
  error: r.error,
  review: !!r.review,
  visibility: r.visibility,
  scheduledAt: r.scheduled_at,
  youtubeUrl: r.youtube_url,
  screenshotDir: r.screenshot_dir,
  startedAt: r.started_at,
  finishedAt: r.finished_at,
});

export function getUpload(id: number): Upload | null {
  const r = getDb().prepare("SELECT * FROM uploads WHERE id = ?").get(id) as Row | undefined;
  return r ? fromRow(r) : null;
}

export function latestUploadFor(videoId: number): Upload | null {
  const r = getDb().prepare("SELECT * FROM uploads WHERE video_id = ? ORDER BY id DESC LIMIT 1").get(videoId) as Row | undefined;
  return r ? fromRow(r) : null;
}

export function createUpload(p: { videoId: number; channelId: number; review: boolean; visibility: UploadVisibility; scheduledAt: string | null }): Upload {
  const db = getDb();
  const id = db.transaction(() => {
    const r = db
      .prepare("INSERT INTO uploads (video_id, channel_id, status, review, visibility, scheduled_at, message) VALUES (?, ?, 'running', ?, ?, ?, 'Abrindo o Chrome…')")
      .run(p.videoId, p.channelId, p.review ? 1 : 0, p.visibility, p.scheduledAt);
    db.prepare(
      "UPDATE videos SET channel_id = ?, visibility = ?, scheduled_at = ?, status = 'uploading', error = NULL, updated_at = datetime('now') WHERE id = ?",
    ).run(p.channelId, p.visibility, p.scheduledAt, p.videoId);
    return Number(r.lastInsertRowid);
  })();
  return getUpload(id)!;
}

export function updateUpload(id: number, p: Partial<{ status: UploadStatus; step: string; message: string; error: string | null; youtubeUrl: string; screenshotDir: string }>) {
  const map: Record<string, string> = { status: "status", step: "step", message: "message", error: "error", youtubeUrl: "youtube_url", screenshotDir: "screenshot_dir" };
  const sets: string[] = [];
  const vals: unknown[] = [];
  for (const [k, v] of Object.entries(p)) {
    if (v === undefined) continue;
    sets.push(`${map[k]} = ?`);
    vals.push(v);
  }
  if (p.status && p.status !== "running") sets.push("finished_at = datetime('now')");
  if (!sets.length) return;
  getDb().prepare(`UPDATE uploads SET ${sets.join(", ")} WHERE id = ?`).run(...vals, id);
}

export function setVideoUploadState(
  videoId: number,
  status: VideoStatus,
  extra: Partial<{ error: string | null; youtubeUrl: string; youtubeVideoId: string | null }> = {},
) {
  const sets = ["status = ?", "updated_at = datetime('now')"];
  const vals: unknown[] = [status];
  if (extra.error !== undefined) {
    sets.push("error = ?");
    vals.push(extra.error);
  }
  if (extra.youtubeUrl !== undefined) {
    sets.push("youtube_url = ?", "youtube_video_id = ?", "uploaded_at = datetime('now')");
    vals.push(extra.youtubeUrl, extra.youtubeVideoId ?? null);
  }
  getDb().prepare(`UPDATE videos SET ${sets.join(", ")} WHERE id = ?`).run(...vals, videoId);
}

/** Uploads que ficaram "running" de um processo que morreu (PC reiniciou, janela fechada à força…). */
export function failOrphanUploads(message: string) {
  const db = getDb();
  const rows = db.prepare("SELECT id, video_id FROM uploads WHERE status = 'running'").all() as { id: number; video_id: number }[];
  for (const r of rows) {
    updateUpload(r.id, { status: "error", error: message, message });
    setVideoUploadState(r.video_id, "needs_attention", { error: message });
  }
  return rows.length;
}
