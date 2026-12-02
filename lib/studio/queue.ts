// Fila automática de upload: vídeos com status "queued_upload" são enviados UM POR VEZ, sozinhos, na ordem da fila.
// Quem dá a partida: o fim de cada upload (scripts/studio.ts), o worker e as rotas do app — sempre via
// startNextQueuedUpload(), que só começa se o navegador estiver livre e a fila não estiver pausada.
// Sem Playwright aqui (seguro para as rotas do Next).
import { getChannel, isDailyBlocked, type Channel } from "../channels";
import { getDb } from "../db";
import { getSetting, setSetting } from "../settings";
import { getVideo, type Video } from "../videos";
import { log } from "./browser";
import { getStudioTask, startStudioTask } from "./runner";
import { createUpload, setVideoUploadState, updateUpload, type UploadVisibility } from "./uploads";

export const QUEUE_PAUSED_KEY = "upload_queue_paused";
const MIN_LEAD_MS = 60 * 60_000; // horário livre: pelo menos 1 h no futuro (dá tempo de enviar)
const REPLAN_LEAD_MS = 30 * 60_000; // na hora de enviar, se faltar menos que isso, reagenda

export const isQueuePaused = () => getSetting(QUEUE_PAUSED_KEY) === "1";
export const setQueuePaused = (paused: boolean) => setSetting(QUEUE_PAUSED_KEY, paused ? "1" : null);

const localDay = (d: Date) => d.toLocaleDateString("en-CA"); // AAAA-MM-DD no fuso do PC
const dayDiff = (a: string, b: string) => Math.round((new Date(`${a}T12:00:00`).getTime() - new Date(`${b}T12:00:00`).getTime()) / 86400_000);

/** Dias (AAAA-MM-DD) já ocupados por vídeos agendados/na fila deste canal. */
function takenDays(channelId: number, exceptVideoId?: number): string[] {
  const rows = getDb()
    .prepare(
      `SELECT scheduled_at FROM videos WHERE channel_id = ? AND id IS NOT ? AND scheduled_at IS NOT NULL AND visibility = 'scheduled'
         AND status IN ('queued_upload','uploading','awaiting_review','scheduled')`,
    )
    .all(channelId, exceptVideoId ?? null) as { scheduled_at: string }[];
  return rows.map((r) => localDay(new Date(r.scheduled_at)));
}

/**
 * Próximo horário livre do canal: no horário padrão (upload_time), respeitando "1 vídeo a cada N dias"
 * em relação aos vídeos já agendados/na fila. Função pura o suficiente para testar (aceita `now` e `taken`).
 */
export function nextFreeSlot(ch: Pick<Channel, "uploadTime" | "uploadEveryDays">, taken: string[], now = new Date()): Date {
  const [hh, mm] = ch.uploadTime.split(":").map(Number);
  const every = Math.max(1, ch.uploadEveryDays);
  for (let i = 0; i < 400; i++) {
    const d = new Date(now);
    d.setDate(now.getDate() + i);
    d.setHours(hh, mm, 0, 0);
    if (d.getTime() < now.getTime() + MIN_LEAD_MS) continue;
    const day = localDay(d);
    if (taken.every((t) => Math.abs(dayDiff(day, t)) >= every)) return d;
  }
  throw new Error("Não achei horário livre no próximo ano.");
}

export function slotFor(channelId: number, exceptVideoId?: number): Date {
  const ch = getChannel(channelId);
  if (!ch) throw new Error("Canal não encontrado.");
  return nextFreeSlot(ch, takenDays(channelId, exceptVideoId));
}

export type EnqueueInput = { channelId: number; visibility: UploadVisibility; scheduledAt?: string | null; autoSlot?: boolean };

export function enqueueVideo(videoId: number, p: EnqueueInput): Video {
  const v = getVideo(videoId);
  if (!v) throw new Error("Vídeo não encontrado.");
  if (!["ready", "needs_attention"].includes(v.status)) throw new Error(`“${v.title}” já está na fila, sendo enviado ou no YouTube.`);
  if (!v.videoPath) throw new Error(`“${v.title}” não tem arquivo de vídeo.`);
  const ch = getChannel(p.channelId);
  if (!ch?.ytChannelId) throw new Error("Conecte o canal primeiro (Config → Canais do YouTube).");
  let scheduledAt: string | null = null;
  const auto = p.visibility === "scheduled" && (p.autoSlot || !p.scheduledAt);
  if (p.visibility === "scheduled") {
    scheduledAt = auto ? slotFor(ch.id, v.id).toISOString() : new Date(p.scheduledAt!).toISOString();
    if (new Date(scheduledAt).getTime() < Date.now() + 15 * 60_000) throw new Error("A data/hora precisa ser pelo menos 15 minutos no futuro.");
  }
  getDb()
    .prepare(
      `UPDATE videos SET status = 'queued_upload', channel_id = ?, visibility = ?, scheduled_at = ?, auto_slot = ?,
              upload_queued_at = datetime('now'), error = NULL, updated_at = datetime('now') WHERE id = ?`,
    )
    .run(ch.id, p.visibility, scheduledAt, auto ? 1 : 0, v.id);
  return getVideo(v.id)!;
}

export function dequeueVideo(videoId: number): boolean {
  return (
    getDb()
      .prepare("UPDATE videos SET status = 'ready', upload_queued_at = NULL, updated_at = datetime('now') WHERE id = ? AND status = 'queued_upload'")
      .run(videoId).changes > 0
  );
}

export type QueueItem = { videoId: number; position: number; title: string | null; channelId: number | null; visibility: UploadVisibility; scheduledAt: string | null; autoSlot: boolean; blocked: string | null };

export function listQueue(): QueueItem[] {
  const rows = getDb()
    .prepare("SELECT id, title, channel_id, visibility, scheduled_at, auto_slot FROM videos WHERE status = 'queued_upload' ORDER BY upload_queued_at, id")
    .all() as { id: number; title: string | null; channel_id: number | null; visibility: UploadVisibility; scheduled_at: string | null; auto_slot: number }[];
  return rows.map((r, i) => {
    const ch = r.channel_id ? getChannel(r.channel_id) : null;
    const blocked = !ch?.ytChannelId
      ? "canal não conectado"
      : isDailyBlocked(ch)
        ? `limite diário do YouTube até ${new Date(ch.dailyUploadBlockedUntil!).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}`
        : null;
    return { videoId: r.id, position: i + 1, title: r.title, channelId: r.channel_id, visibility: r.visibility, scheduledAt: r.scheduled_at, autoSlot: !!r.auto_slot, blocked };
  });
}

/** Começa o próximo vídeo da fila, se o navegador estiver livre e a fila não estiver pausada. */
export function startNextQueuedUpload(): { started: number | null; reason?: string } {
  if (isQueuePaused()) return { started: null, reason: "fila pausada" };
  if (getStudioTask()) return { started: null, reason: "navegador ocupado" };
  const item = listQueue().find((q) => !q.blocked);
  if (!item) return { started: null, reason: "nada na fila" };
  const ch = getChannel(item.channelId!)!;
  let scheduledAt = item.scheduledAt;
  if (item.visibility === "scheduled" && (!scheduledAt || new Date(scheduledAt).getTime() < Date.now() + REPLAN_LEAD_MS)) {
    // o horário passou (PC desligado, limite diário…): vai para o próximo horário livre
    scheduledAt = slotFor(ch.id, item.videoId).toISOString();
    getDb().prepare("UPDATE videos SET scheduled_at = ?, auto_slot = 1 WHERE id = ?").run(scheduledAt, item.videoId);
    log(`Fila: o horário do vídeo ${item.videoId} já tinha passado; reagendado para ${new Date(scheduledAt).toLocaleString("pt-BR")}`);
  }
  const up = createUpload({ videoId: item.videoId, channelId: ch.id, review: ch.reviewBeforeSchedule, visibility: item.visibility, scheduledAt });
  const r = startStudioTask("upload", up.id);
  if (!r.ok) {
    updateUpload(up.id, { status: "aborted", error: r.error, message: r.error });
    setVideoUploadState(item.videoId, "queued_upload");
    return { started: null, reason: r.error };
  }
  log(`Fila: começando o vídeo ${item.videoId} (${item.position}º da fila)`);
  return { started: item.videoId };
}
