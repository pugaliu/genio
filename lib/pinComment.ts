// Comentário fixado com o link do produto (Fase 13).
// Depois do upload, o vídeo ganha um comentário "pendente" (texto + a partir de quando dá para comentar: agora se
// for público/não listado, a hora da estreia se for agendado). O worker e o fim de cada tarefa do navegador começam
// o próximo comentário vencido (tarefa "comment" do processo do navegador, lib/studio/comment.ts): abre o vídeo no
// Chrome do canal, comenta como o canal e fixa. No máximo 3 tentativas por vídeo; nunca em loop.
// Este arquivo NÃO importa o Playwright (seguro nas rotas do Next).
import { getChannel } from "./channels";
import { getDb } from "./db";
import { jobDir } from "./jobs";
import { productLinkFor } from "./metadataCompose";
import { pinnedCommentText, retagProductLinks } from "./productLinks";
import { getStudioTask, startStudioTask } from "./studio/runner";
import { getTemplate, type Template } from "./templates";
import { getVideo, type Video } from "./videos";

export const PIN_MAX_ATTEMPTS = 3;
/** Depois da estreia, espera um pouco (o vídeo agendado demora alguns minutos para abrir os comentários). */
export const PIN_AFTER_PUBLISH_MS = 10 * 60_000;
/** Tentativa que falhou: tenta de novo depois disso. */
export const PIN_RETRY_MS = 2 * 3600_000;

export type PinState = { status: Video["pinStatus"]; message?: string | null; dueAt?: string | null; attempt?: boolean };

export function setPinState(videoId: number, s: PinState) {
  const sets = ["pin_status = ?", "pin_message = ?", "updated_at = datetime('now')"];
  const vals: unknown[] = [s.status, s.message ?? null];
  if (s.dueAt !== undefined) {
    sets.push("pin_due_at = ?");
    vals.push(s.dueAt);
  }
  if (s.attempt) sets.push("pin_attempts = pin_attempts + 1");
  getDb()
    .prepare(`UPDATE videos SET ${sets.join(", ")} WHERE id = ?`)
    .run(...vals, videoId);
}

/** Molde do vídeo (pelo job). */
export function templateOfVideo(v: Pick<Video, "templateId">): Template | null {
  return v.templateId ? getTemplate(v.templateId) : null;
}

/** Texto sugerido do comentário (link com utm do canal, medium=comentario). "" = o molde não tem produto/link. */
export function defaultPinComment(v: Video, t: Template | null, channelSlug?: string | null): string {
  if (!t || !t.productUrl || !v.jobId) return "";
  return pinnedCommentText(t, productLinkFor(t, jobDir(v.jobId), "comentario", channelSlug));
}

/** O texto final do comentário para o canal de destino (o editado pelo dono ou o sugerido, com o utm do canal). */
export function pinCommentFor(v: Video, t: Template | null, channelSlug: string | null): string {
  if (!t || !t.productUrl || !v.jobId) return v.pinComment?.trim() ?? "";
  const link = productLinkFor(t, jobDir(v.jobId), "comentario", channelSlug);
  const text = v.pinComment?.trim() ? v.pinComment.trim() : pinnedCommentText(t, link);
  return retagProductLinks(text, t.productUrl, link);
}

/**
 * Chamado no fim de um upload que deu certo: marca o comentário como pendente (ou "off" com o motivo).
 * Privado não aceita comentários; agendado só depois da estreia.
 */
export function schedulePinAfterUpload(videoId: number, o: { visibility: Video["visibility"]; scheduledAt: string | null; channelSlug: string | null; now?: Date }): string {
  const v = getVideo(videoId);
  if (!v) return "";
  const t = templateOfVideo(v);
  if (!t || !t.productUrl || !t.productPromo.pinComment) {
    if (v.pinStatus) setPinState(videoId, { status: null, message: null, dueAt: null });
    return "";
  }
  const text = pinCommentFor(v, t, o.channelSlug);
  if (!text) return "";
  getDb().prepare("UPDATE videos SET pin_comment = ?, pin_attempts = 0 WHERE id = ?").run(text, videoId);
  const now = o.now ?? new Date();
  if (o.visibility === "private") {
    setPinState(videoId, { status: "off", message: "Vídeo privado não aceita comentários. Fixe à mão quando ele ficar público.", dueAt: null });
    return "off";
  }
  const due = o.visibility === "scheduled" && o.scheduledAt ? new Date(new Date(o.scheduledAt).getTime() + PIN_AFTER_PUBLISH_MS) : new Date(now.getTime() + 60_000);
  setPinState(videoId, {
    status: "pending",
    message: o.visibility === "scheduled" ? `Comenta e fixa o link depois da estreia (${due.toLocaleString("pt-BR")}).` : "Comenta e fixa o link em seguida.",
    dueAt: due.toISOString(),
  });
  return "pending";
}

type DueRow = { id: number; channel_id: number | null; youtube_video_id: string | null; pin_due_at: string; pin_attempts: number };

/** Vídeos com comentário vencido (na ordem), que ainda podem tentar. */
export function dueComments(now = new Date()): DueRow[] {
  const rows = getDb()
    .prepare(
      `SELECT id, channel_id, youtube_video_id, pin_due_at, pin_attempts FROM videos
        WHERE pin_status = 'pending' AND pin_due_at IS NOT NULL AND pin_attempts < ? AND status IN ('scheduled','published')
        ORDER BY pin_due_at`,
    )
    .all(PIN_MAX_ATTEMPTS) as DueRow[];
  return rows.filter((r) => new Date(r.pin_due_at).getTime() <= now.getTime());
}

/** O que impede comentar agora (null = pode). */
export function pinBlocker(videoId: number): string | null {
  const v = getVideo(videoId);
  if (!v) return "Vídeo não encontrado.";
  if (!v.pinComment?.trim()) return "O vídeo está sem texto de comentário.";
  if (!v.channelId) return "O vídeo não tem canal.";
  const ch = getChannel(v.channelId);
  if (!ch?.ytChannelId) return "O canal não está conectado.";
  const yt = (getDb().prepare("SELECT youtube_video_id FROM videos WHERE id = ?").get(videoId) as { youtube_video_id: string | null } | undefined)?.youtube_video_id;
  if (!yt) return "Não sei o link do vídeo no YouTube (o upload não devolveu o link).";
  return null;
}

/** Começa o próximo comentário vencido, se o navegador estiver livre. */
export function startNextPinComment(now = new Date()): { started: number | null; reason?: string } {
  if (getStudioTask()) return { started: null, reason: "navegador ocupado" };
  for (const r of dueComments(now)) {
    const blocker = pinBlocker(r.id);
    if (blocker) {
      setPinState(r.id, { status: "error", message: blocker });
      continue;
    }
    setPinState(r.id, { status: "running", message: "Abrindo o vídeo no Chrome do canal…", attempt: true });
    const s = startStudioTask("comment", r.id);
    if (!s.ok) {
      setPinState(r.id, { status: "pending", message: s.error });
      return { started: null, reason: s.error };
    }
    return { started: r.id };
  }
  return { started: null };
}

/** Falhou: tenta de novo mais tarde (até PIN_MAX_ATTEMPTS) ou fica como erro. */
export function pinFailed(videoId: number, message: string, now = new Date()) {
  const a = (getDb().prepare("SELECT pin_attempts FROM videos WHERE id = ?").get(videoId) as { pin_attempts: number } | undefined)?.pin_attempts ?? PIN_MAX_ATTEMPTS;
  if (a >= PIN_MAX_ATTEMPTS) setPinState(videoId, { status: "error", message: `${message} (desisti depois de ${a} tentativas; dá para fixar à mão)` });
  else setPinState(videoId, { status: "pending", message: `${message} Tento de novo mais tarde.`, dueAt: new Date(now.getTime() + PIN_RETRY_MS).toISOString() });
}

/** O dono pede "comentar agora" / "tentar de novo". */
export function retryPinNow(videoId: number) {
  getDb().prepare("UPDATE videos SET pin_attempts = 0 WHERE id = ?").run(videoId);
  setPinState(videoId, { status: "pending", message: "Na fila para comentar e fixar.", dueAt: new Date().toISOString() });
}

/** Processo do navegador morreu no meio: o comentário volta a pendente (ou erro, se acabaram as tentativas). */
export function reconcilePinComments() {
  const t = getStudioTask();
  const rows = getDb().prepare("SELECT id FROM videos WHERE pin_status = 'running'").all() as { id: number }[];
  for (const r of rows) if (!(t?.kind === "comment" && t.targetId === r.id)) pinFailed(r.id, "O Chrome fechou antes de terminar o comentário.");
}
