// Canais do YouTube: um perfil de Chrome por canal em data/browser-profiles/<slug>/.
// O login é sempre feito pelo dono na janela do Chrome; o Gênio só lê o ID/nome do canal ativo no Studio.
import fs from "node:fs";
import path from "node:path";
import { getDb } from "./db";
import { BROWSER_PROFILES_DIR } from "./paths";

export type ConnectStatus = "waiting_login" | "connected" | "error" | null;

export type Channel = {
  id: number;
  slug: string;
  name: string;
  ytChannelId: string | null;
  ytChannelName: string | null;
  connectedAt: string | null;
  connectStatus: ConnectStatus;
  connectMessage: string | null;
  reviewBeforeSchedule: boolean;
  uploadTime: string; // "HH:MM" (horário do PC) para o próximo horário livre
  uploadEveryDays: number; // 1 vídeo a cada N dias
  dailyUploadBlockedUntil: string | null;
  templateName: string | null;
};

type Row = {
  id: number;
  slug: string;
  name: string;
  yt_channel_id: string | null;
  yt_channel_name: string | null;
  connected_at: string | null;
  connect_status: ConnectStatus;
  connect_message: string | null;
  review_before_schedule: number;
  upload_time: string;
  upload_every_days: number;
  daily_upload_blocked_until: string | null;
  template_name: string | null;
};

const fromRow = (r: Row): Channel => ({
  id: r.id,
  slug: r.slug,
  name: r.name,
  ytChannelId: r.yt_channel_id,
  ytChannelName: r.yt_channel_name,
  connectedAt: r.connected_at,
  connectStatus: r.connect_status,
  connectMessage: r.connect_message,
  reviewBeforeSchedule: !!r.review_before_schedule,
  uploadTime: r.upload_time ?? "10:00",
  uploadEveryDays: r.upload_every_days ?? 1,
  dailyUploadBlockedUntil: r.daily_upload_blocked_until,
  templateName: r.template_name,
});

const SELECT = `SELECT c.*, (SELECT t.name FROM templates t WHERE t.channel_id = c.id) AS template_name FROM channels c`;

export function listChannels(): Channel[] {
  return (getDb().prepare(`${SELECT} ORDER BY c.name COLLATE NOCASE`).all() as Row[]).map(fromRow);
}

export function getChannel(id: number): Channel | null {
  const r = getDb().prepare(`${SELECT} WHERE c.id = ?`).get(id) as Row | undefined;
  return r ? fromRow(r) : null;
}

export function profileDir(slug: string): string {
  const dir = path.join(BROWSER_PROFILES_DIR, slug);
  if (path.dirname(dir) !== BROWSER_PROFILES_DIR) throw new Error("Perfil inválido.");
  return dir;
}

function slugify(name: string): string {
  return (
    name
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "canal"
  );
}

export function createChannel(name: string): Channel {
  const clean = name.trim();
  if (clean.length < 2) throw new Error("Dê um nome ao canal.");
  const db = getDb();
  const base = slugify(clean);
  let slug = base;
  for (let i = 2; db.prepare("SELECT 1 FROM channels WHERE slug = ?").get(slug) || fs.existsSync(/*turbopackIgnore: true*/ path.join(/*turbopackIgnore: true*/ BROWSER_PROFILES_DIR, slug)); i++) slug = `${base}-${i}`;
  const r = db.prepare("INSERT INTO channels (slug, name) VALUES (?, ?)").run(slug, clean);
  return getChannel(Number(r.lastInsertRowid))!;
}

export function updateChannel(id: number, p: Partial<{ name: string; reviewBeforeSchedule: boolean; uploadTime: string; uploadEveryDays: number }>) {
  const sets: string[] = [];
  const vals: unknown[] = [];
  if (p.name !== undefined) {
    if (p.name.trim().length < 2) throw new Error("Dê um nome ao canal.");
    sets.push("name = ?");
    vals.push(p.name.trim());
  }
  if (p.uploadTime !== undefined) {
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(p.uploadTime)) throw new Error("Horário inválido (use HH:MM).");
    sets.push("upload_time = ?");
    vals.push(p.uploadTime);
  }
  if (p.uploadEveryDays !== undefined) {
    if (!(Number.isInteger(p.uploadEveryDays) && p.uploadEveryDays >= 1 && p.uploadEveryDays <= 30)) throw new Error("Frequência inválida (1 a 30 dias).");
    sets.push("upload_every_days = ?");
    vals.push(p.uploadEveryDays);
  }
  if (p.reviewBeforeSchedule !== undefined) {
    sets.push("review_before_schedule = ?");
    vals.push(p.reviewBeforeSchedule ? 1 : 0);
  }
  if (!sets.length) return;
  sets.push("updated_at = datetime('now')");
  getDb().prepare(`UPDATE channels SET ${sets.join(", ")} WHERE id = ?`).run(...vals, id);
}

export function setConnectState(id: number, status: ConnectStatus, message: string | null) {
  getDb().prepare("UPDATE channels SET connect_status = ?, connect_message = ?, updated_at = datetime('now') WHERE id = ?").run(status, message, id);
}

export function setConnected(id: number, ytChannelId: string, ytChannelName: string | null) {
  getDb()
    .prepare(
      `UPDATE channels SET yt_channel_id = ?, yt_channel_name = ?, connected_at = datetime('now'),
              connect_status = 'connected', connect_message = NULL, updated_at = datetime('now') WHERE id = ?`,
    )
    .run(ytChannelId, ytChannelName, id);
}

export function setDailyBlock(id: number, until: Date | null) {
  getDb().prepare("UPDATE channels SET daily_upload_blocked_until = ? WHERE id = ?").run(until ? until.toISOString() : null, id);
}

export function isDailyBlocked(c: Channel): boolean {
  return !!c.dailyUploadBlockedUntil && new Date(c.dailyUploadBlockedUntil).getTime() > Date.now();
}

/** Apaga o canal e a pasta do perfil do Chrome (o login daquele perfil some). */
export function deleteChannel(id: number): boolean {
  const c = getChannel(id);
  if (!c) return false;
  getDb().prepare("DELETE FROM channels WHERE id = ?").run(id);
  try {
    fs.rmSync(profileDir(c.slug), { recursive: true, force: true });
  } catch {
    // o Chrome pode estar com o perfil aberto; a pasta fica para trás sem problema
  }
  return true;
}
