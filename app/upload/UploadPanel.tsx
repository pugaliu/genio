"use client";

import Link from "next/link";
import { useState } from "react";
import type { Channel } from "@/lib/channels";
import type { StudioTask } from "@/lib/studio/runner";
import type { Upload, UploadVisibility } from "@/lib/studio/uploads";
import type { Video } from "@/lib/videos";

const input = "rounded-md border border-zinc-300 bg-white px-2 py-1.5 text-sm dark:border-zinc-700 dark:bg-zinc-900";
const btn = "rounded-md bg-red-600 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50";

const VIS_LABEL: Record<UploadVisibility, string> = { scheduled: "Agendar", private: "Privado", unlisted: "Não listado", public: "Público (agora)" };

/** Amanhã às 10:00 no horário do PC, no formato do <input type="datetime-local">. */
function defaultWhen(): string {
  const d = new Date(Date.now() + 86400_000);
  d.setHours(10, 0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function UploadPanel({
  video,
  channels,
  upload,
  task,
  onChange,
}: {
  video: Video;
  channels: Channel[];
  upload: Upload | null;
  task: StudioTask | null;
  onChange: () => void;
}) {
  const connected = channels.filter((c) => c.ytChannelId);
  const [channelId, setChannelId] = useState<number | "">(video.channelId && connected.some((c) => c.id === video.channelId) ? video.channelId : (connected[0]?.id ?? ""));
  const [visibility, setVisibility] = useState<UploadVisibility>("private");
  const [when, setWhen] = useState(defaultWhen());
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const ch = channels.find((c) => c.id === channelId);
  const templateChannel = channels.find((c) => c.id === video.channelId);

  async function start() {
    if (!ch) return;
    setBusy(true);
    setErr(null);
    try {
      const r = await fetch(`/api/videos/${video.id}/upload`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channelId: ch.id, visibility, scheduledAt: visibility === "scheduled" ? new Date(when).toISOString() : null }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) setErr(d.error ?? `Erro ${r.status}`);
      onChange();
    } finally {
      setBusy(false);
    }
  }

  // ── em andamento ──
  if (video.status === "uploading" || video.status === "awaiting_review" || video.status === "queued_upload") {
    const review = video.status === "awaiting_review";
    return (
      <div className={`mt-2 rounded-md p-3 text-sm ${review ? "bg-amber-50 text-amber-900 dark:bg-amber-950 dark:text-amber-200" : "bg-blue-50 text-blue-900 dark:bg-blue-950 dark:text-blue-200"}`}>
        <p className="font-medium">{review ? "👉 Sua vez: confira a janela do Chrome" : "⏳ Enviando pelo Chrome…"}</p>
        {upload?.message && <p className="mt-1">{upload.message}</p>}
        <p className="mt-1 text-xs opacity-75">Não feche a janela do Chrome enquanto o envio não terminar.</p>
      </div>
    );
  }

  // ── já foi ──
  if (video.status === "scheduled" || video.status === "published") {
    return (
      <div className="mt-2 rounded-md bg-green-50 p-3 text-sm text-green-900 dark:bg-green-950 dark:text-green-200">
        <p className="font-medium">
          {video.status === "scheduled" && video.scheduledAt
            ? `✓ Agendado para ${new Date(video.scheduledAt).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}`
            : `✓ No YouTube (${VIS_LABEL[video.visibility]})`}
          {templateChannel ? ` · ${templateChannel.ytChannelName ?? templateChannel.name}` : ""}
        </p>
        {video.youtubeUrl && (
          <a className="underline" href={video.youtubeUrl} target="_blank" rel="noreferrer">
            {video.youtubeUrl}
          </a>
        )}
      </div>
    );
  }

  // ── pronto / precisa de atenção: formulário ──
  return (
    <div className="mt-2 space-y-2 rounded-md border border-zinc-200 p-3 text-sm dark:border-zinc-800">
      {video.status === "needs_attention" && (
        <div className="rounded bg-red-50 p-2 text-xs text-red-800 dark:bg-red-950 dark:text-red-300">
          <p className="font-medium">⚠ Precisa de atenção: {video.error ?? upload?.error}</p>
          {upload?.screenshotDir && <p className="mt-1 break-all opacity-80">Screenshots: {upload.screenshotDir}</p>}
        </div>
      )}
      {video.status === "ready" && video.error && <p className="text-xs text-amber-700 dark:text-amber-400">{video.error}</p>}
      {connected.length === 0 ? (
        <p className="text-xs text-amber-700 dark:text-amber-400">
          Nenhum canal conectado. Vá em <Link href="/config" className="underline">Config → Canais do YouTube</Link> e clique em “Conectar canal”.
        </p>
      ) : (
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-xs">
            <span className="block text-zinc-500">Canal</span>
            <select className={input} value={channelId} onChange={(e) => setChannelId(Number(e.target.value))}>
              {connected.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.ytChannelName ?? c.name}
                  {c.id === video.channelId ? " (do molde)" : ""}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs">
            <span className="block text-zinc-500">Visibilidade</span>
            <select className={input} value={visibility} onChange={(e) => setVisibility(e.target.value as UploadVisibility)}>
              {(Object.keys(VIS_LABEL) as UploadVisibility[]).map((v) => (
                <option key={v} value={v}>{VIS_LABEL[v]}</option>
              ))}
            </select>
          </label>
          {visibility === "scheduled" && (
            <label className="text-xs">
              <span className="block text-zinc-500">Data e hora (horário do PC)</span>
              <input type="datetime-local" className={input} value={when} step={900} onChange={(e) => setWhen(e.target.value)} />
            </label>
          )}
          <button className={btn} disabled={busy || !ch || !!task} onClick={start} title={task ? "Espere a tarefa do navegador em andamento terminar" : undefined}>
            {busy ? "Abrindo…" : ch?.reviewBeforeSchedule ? "▶ Preencher no Studio (você confirma)" : "▶ Enviar para o YouTube"}
          </button>
        </div>
      )}
      {ch && (
        <p className="text-xs text-zinc-500">
          {ch.reviewBeforeSchedule
            ? "Modo “Revisar antes de agendar”: o Gênio abre o Chrome, preenche tudo e espera VOCÊ clicar no último botão."
            : "O Gênio vai clicar no último botão sozinho."}
          {video.channelId && channelId !== video.channelId && " ⚠ Este não é o canal do molde."}
        </p>
      )}
      {err && <p className="text-xs text-red-600">{err}</p>}
    </div>
  );
}

/** Aba "Agendados": vídeos agendados/publicados, por canal. */
export function ScheduledList({ videos, channels }: { videos: Video[]; channels: Channel[] }) {
  const done = videos.filter((v) => v.status === "scheduled" || v.status === "published");
  if (!done.length) return <p className="text-sm text-zinc-500">Nenhum vídeo agendado ainda.</p>;
  const groups = new Map<number | null, Video[]>();
  for (const v of done) groups.set(v.channelId, [...(groups.get(v.channelId) ?? []), v]);
  return (
    <div className="space-y-4">
      {[...groups.entries()].map(([cid, list]) => {
        const c = channels.find((x) => x.id === cid);
        const sorted = [...list].sort((a, b) => (a.scheduledAt ?? "9").localeCompare(b.scheduledAt ?? "9"));
        return (
          <section key={cid ?? 0}>
            <h3 className="mb-1 text-sm font-semibold">{c ? (c.ytChannelName ?? c.name) : "Canal apagado"}</h3>
            <ul className="divide-y divide-zinc-200 rounded-md border border-zinc-200 text-sm dark:divide-zinc-800 dark:border-zinc-800">
              {sorted.map((v) => (
                <li key={v.id} className="flex flex-wrap items-center gap-3 px-3 py-2">
                  <span className="w-36 shrink-0 text-xs text-zinc-500">
                    {v.status === "scheduled" && v.scheduledAt
                      ? new Date(v.scheduledAt).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })
                      : VIS_LABEL[v.visibility]}
                  </span>
                  <span className="flex-1 truncate">{v.title}</span>
                  {v.youtubeUrl && (
                    <a className="text-xs underline" href={v.youtubeUrl} target="_blank" rel="noreferrer">abrir</a>
                  )}
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
