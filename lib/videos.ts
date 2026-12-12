// Vídeos prontos (aba Upload): título, descrição, tags e thumbnail editáveis. Uma linha por job em `videos`.
import fs from "node:fs";
import path from "node:path";
import { getDb } from "./db";
import { jobDir } from "./jobs";
import { cleanTags, cleanTitle, LIMITS, stripAngles } from "./metadata";
import { angleForTitle } from "./titleAngle";

export type VideoStatus = "ready" | "queued_upload" | "uploading" | "awaiting_review" | "scheduled" | "published" | "needs_attention";

export type Video = {
  id: number;
  jobId: number | null;
  channelId: number | null;
  title: string | null;
  titleOptions: string[];
  description: string | null;
  tags: string[];
  videoPath: string | null;
  thumbnailPath: string | null; // caminho absoluto da thumbnail escolhida
  thumbnailOptions: string[]; // caminhos absolutos
  durationSec: number | null;
  visibility: "scheduled" | "public" | "unlisted" | "private";
  scheduledAt: string | null;
  status: VideoStatus;
  youtubeUrl: string | null;
  error: string | null;
  updatedAt: string;
  /** comentário fixado com o link do produto (Fase 13) */
  pinComment: string | null;
  pinStatus: "pending" | "running" | "done" | "error" | "off" | null;
  pinMessage: string | null;
  pinDueAt: string | null;
  // do job
  jobTitle: string | null;
  jobStatus: string | null;
  jobStepsDone: string[];
  templateId: number | null;
  templateName: string | null;
  language: string | null;
};

type Row = {
  id: number;
  job_id: number | null;
  channel_id: number | null;
  title: string | null;
  title_options: string | null;
  description: string | null;
  tags: string | null;
  video_path: string | null;
  thumbnail_path: string | null;
  thumbnail_options: string | null;
  duration_sec: number | null;
  visibility: Video["visibility"];
  scheduled_at: string | null;
  status: VideoStatus;
  youtube_url: string | null;
  error: string | null;
  updated_at: string;
  pin_comment: string | null;
  pin_status: Video["pinStatus"];
  pin_message: string | null;
  pin_due_at: string | null;
  job_title: string | null;
  job_status: string | null;
  steps_done: string | null;
  template_id: number | null;
  template_name: string | null;
  language: string | null;
};

const arr = (s: string | null): string[] => {
  if (!s) return [];
  try {
    const v = JSON.parse(s);
    return Array.isArray(v) ? v.map(String) : [];
  } catch {
    return [];
  }
};

function fromRow(r: Row): Video {
  return {
    id: r.id,
    jobId: r.job_id,
    channelId: r.channel_id,
    title: r.title,
    titleOptions: arr(r.title_options),
    description: r.description,
    tags: arr(r.tags),
    videoPath: r.video_path,
    thumbnailPath: r.thumbnail_path,
    thumbnailOptions: arr(r.thumbnail_options),
    durationSec: r.duration_sec,
    visibility: r.visibility,
    scheduledAt: r.scheduled_at,
    status: r.status,
    youtubeUrl: r.youtube_url,
    error: r.error,
    updatedAt: r.updated_at,
    pinComment: r.pin_comment ?? null,
    pinStatus: r.pin_status ?? null,
    pinMessage: r.pin_message ?? null,
    pinDueAt: r.pin_due_at ?? null,
    jobTitle: r.job_title,
    jobStatus: r.job_status,
    jobStepsDone: arr(r.steps_done),
    templateId: r.template_id,
    templateName: r.template_name,
    language: r.language,
  };
}

const SELECT = `SELECT v.*, j.title AS job_title, j.status AS job_status, j.steps_done, j.template_id,
                       t.name AS template_name, t.language
                  FROM videos v
                  LEFT JOIN jobs j ON j.id = v.job_id
                  LEFT JOIN templates t ON t.id = j.template_id`;

/** Vídeos cujo job terminou (aparecem na aba Upload). */
export function listVideos(): Video[] {
  return (getDb().prepare(`${SELECT} WHERE j.status = 'ready' ORDER BY v.id DESC`).all() as Row[]).map(fromRow);
}

export function getVideo(id: number): Video | null {
  const r = getDb().prepare(`${SELECT} WHERE v.id = ?`).get(id) as Row | undefined;
  return r ? fromRow(r) : null;
}

export function getVideoByJob(jobId: number): Video | null {
  const r = getDb().prepare(`${SELECT} WHERE v.job_id = ?`).get(jobId) as Row | undefined;
  return r ? fromRow(r) : null;
}

/** Garante a linha do vídeo (o render já cria; isto cobre jobs antigos). */
export function ensureVideoRow(jobId: number, channelId: number | null): number {
  const db = getDb();
  const r = db.prepare("SELECT id FROM videos WHERE job_id = ?").get(jobId) as { id: number } | undefined;
  if (r) return r.id;
  const file = path.join(jobDir(jobId), "video.mp4");
  const job = db.prepare("SELECT title, duration_sec FROM jobs WHERE id = ?").get(jobId) as { title: string | null; duration_sec: number | null } | undefined;
  const ins = db
    .prepare("INSERT INTO videos (job_id, channel_id, title, video_path, duration_sec, status) VALUES (?, ?, ?, ?, ?, 'ready')")
    .run(jobId, channelId, job?.title ?? null, fs.existsSync(file) ? file : null, job?.duration_sec ?? null);
  return Number(ins.lastInsertRowid);
}

export type VideoPatch = Partial<{
  title: string;
  titleOptions: string[];
  description: string;
  tags: string[];
  thumbnailPath: string | null;
  thumbnailOptions: string[];
  pinComment: string | null;
}>;

/** Atualiza os campos editáveis (com a limpeza/limites do YouTube). */
export function updateVideo(id: number, p: VideoPatch) {
  const sets: string[] = [];
  const vals: unknown[] = [];
  const set = (col: string, v: unknown) => {
    sets.push(`${col} = ?`);
    vals.push(v);
  };
  if (p.title !== undefined) {
    set("title", cleanTitle(p.title));
    // Fase 30: ângulo do título em uso (uma das opções do Claude, ou "manual"), para aprender com o CTR
    const row = getDb().prepare("SELECT job_id FROM videos WHERE id = ?").get(id) as { job_id: number | null } | undefined;
    set("title_angle", row?.job_id ? angleForTitle(jobDir(row.job_id), p.title) : "manual");
  }
  if (p.titleOptions !== undefined) set("title_options", JSON.stringify(p.titleOptions.map(cleanTitle)));
  if (p.description !== undefined) set("description", stripAngles(p.description).slice(0, LIMITS.description));
  if (p.tags !== undefined) set("tags", JSON.stringify(cleanTags(p.tags)));
  if (p.thumbnailPath !== undefined) set("thumbnail_path", p.thumbnailPath);
  if (p.thumbnailOptions !== undefined) set("thumbnail_options", JSON.stringify(p.thumbnailOptions));
  if (p.pinComment !== undefined) set("pin_comment", p.pinComment?.trim() ? stripAngles(p.pinComment.trim()).slice(0, 800) : null);
  if (!sets.length) return;
  sets.push("updated_at = datetime('now')");
  getDb()
    .prepare(`UPDATE videos SET ${sets.join(", ")} WHERE id = ?`)
    .run(...vals, id);
}

/** Status em que o dono ainda pode editar (antes de ir para o YouTube). */
export const isEditable = (v: Video) => v.status === "ready" || v.status === "needs_attention";
