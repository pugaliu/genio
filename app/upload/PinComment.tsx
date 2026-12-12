"use client";

// Comentário fixado com o link do produto (Fase 13): texto editável antes/depois do upload e status.
import { useEffect, useRef, useState } from "react";
import { input } from "@/app/moldes/_components/ui";

type Pin = { enabled: boolean; reason: string | null; text: string; custom: boolean; status: string | null; message: string | null; dueAt: string | null; attempts: number };

const LABEL: Record<string, [string, string]> = {
  pending: ["na agenda", "badge-info"],
  running: ["comentando…", "badge-info"],
  done: ["fixado ✓", "badge-ok"],
  error: ["não deu", "badge-bad"],
  off: ["desligado", "badge-muted"],
};

export function PinComment({ videoId, videoStatus }: { videoId: number; videoStatus: string }) {
  const [p, setP] = useState<Pin | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const edited = useRef(false); // o dono mexeu no texto: a atualização periódica não apaga

  useEffect(() => {
    let alive = true;
    const load = () =>
      fetch(`/api/videos/${videoId}/pin`, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d: Pin | null) => {
          if (!alive || !d) return;
          setP(d);
          if (!edited.current) setText(d.text);
        })
        .catch(() => {});
    void load();
    const t = setInterval(load, 15_000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [videoId]);

  if (!p) return null;
  if (!p.enabled && !p.status) return null; // sem produto no molde: nada a mostrar
  const post = async (body: Record<string, unknown>) => {
    setBusy(true);
    setErr(null);
    try {
      const r = await fetch(`/api/videos/${videoId}/pin`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error ?? `Erro ${r.status}`);
      setP(d);
      setText(d.text);
      edited.current = false;
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  const onYouTube = videoStatus === "scheduled" || videoStatus === "published";
  const [label, cls] = p.status ? (LABEL[p.status] ?? [p.status, "badge-muted"]) : ["depois do upload", "badge-muted"];
  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-medium">📌 Comentário fixado com o link</span>
        <span className={`badge ${cls}`}>{label}</span>
      </div>
      {!p.enabled && p.reason && <p className="text-xs text-muted">{p.reason}</p>}
      <textarea className={`${input} h-20 text-xs`} value={text} maxLength={800} disabled={busy || p.status === "running" || p.status === "done"} onChange={(e) => {
          edited.current = true;
          setText(e.target.value);
        }} />
      {p.message && <p className="text-xs text-muted">{p.message}</p>}
      {err && <p className="text-xs text-red-600">{err}</p>}
      <div className="flex flex-wrap gap-2 text-xs">
        {p.status !== "done" && p.status !== "running" && (
          <button className="underline disabled:opacity-50" disabled={busy || text.trim() === p.text.trim()} onClick={() => post({ action: "save", text })}>
            Salvar texto
          </button>
        )}
        {onYouTube && p.enabled && p.status !== "running" && p.status !== "done" && (
          <button className="underline disabled:opacity-50" disabled={busy} onClick={() => post({ action: "now" })}>
            {p.status === "error" ? "Tentar de novo" : "Comentar agora"}
          </button>
        )}
        {p.status === "pending" && (
          <button className="underline disabled:opacity-50" disabled={busy} onClick={() => post({ action: "off" })}>
            Não comentar neste vídeo
          </button>
        )}
      </div>
      <p className="text-xs text-muted">O link leva o utm do canal para onde o vídeo for. Vídeo agendado: o Gênio comenta e fixa depois da estreia (o worker precisa estar ligado).</p>
    </div>
  );
}
