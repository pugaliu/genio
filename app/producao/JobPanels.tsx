"use client";

import { useState } from "react";
import type { Job } from "@/lib/jobs";
import { BUILTIN_STYLES, VISUAL_STYLES } from "@/lib/templateSchema";

type TemplateOpt = { id: number; name: string; targetMinutes: number; format?: "long" | "short"; shortSeconds?: number; visualStyle: string; aiModel?: string };

async function post(url: string, body: unknown) {
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error ?? `Erro ${r.status}`);
  return d;
}

/** "Escolher molde": molde + formato (longo/Short) + duração + estilo para um job que ainda não começou. */
export function ChooseTemplate({ job, templates, onDone, onCancel }: { job: Job; templates: TemplateOpt[]; onDone: () => void; onCancel?: () => void }) {
  const [templateId, setTemplateId] = useState<number | "">(job.templateId ?? templates[0]?.id ?? "");
  const [format, setFormat] = useState<"long" | "short">(job.format);
  const [minutes, setMinutes] = useState(job.format === "long" && job.targetMinutes ? String(job.targetMinutes) : "");
  const [seconds, setSeconds] = useState(job.format === "short" && job.targetMinutes ? String(Math.round(job.targetMinutes * 60)) : "45");
  const [style, setStyle] = useState(job.visualStyle ?? "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const tpl = templates.find((t) => t.id === templateId);

  // o molde traz o próprio formato (longo ou Short) e a duração
  const pickTemplate = (id: number) => {
    setTemplateId(id);
    const t = templates.find((x) => x.id === id);
    if (t?.format) setFormat(t.format);
    if (t?.format === "short" && t.shortSeconds) setSeconds(String(t.shortSeconds));
  };

  if (!templates.length) return <p className="text-sm text-amber-700 dark:text-amber-400">Crie um molde na aba Moldes para produzir este vídeo.</p>;

  async function save() {
    if (!templateId) return;
    setBusy(true);
    setErr(null);
    try {
      await post(`/api/jobs/${job.id}`, {
        action: "configure",
        templateId,
        format,
        targetMinutes: format === "short" ? Math.max(15, Math.min(180, Number(seconds) || 45)) / 60 : minutes ? Number(minutes) : null,
        visualStyle: style || null,
      });
      onDone();
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3 rounded-xl border border-accent/40 bg-accent-soft/50 p-4">
      <p className="text-sm font-semibold">🎨 Adaptar este vídeo a um molde</p>
      <div className="flex flex-wrap items-end gap-3 text-sm">
        <label className="text-xs">
          <span className="block text-muted">Molde</span>
          <select className="field" value={templateId} onChange={(e) => pickTemplate(Number(e.target.value))}>
            {templates.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </label>
        <div>
          <span className="block text-xs text-muted">Formato</span>
          <div className="inline-flex rounded-lg border border-line bg-surface p-0.5">
            {(["long", "short"] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFormat(f)}
                className={`rounded-md px-3 py-1.5 text-sm font-medium ${format === f ? "bg-accent-soft text-accent-ink" : "text-muted hover:text-foreground"}`}
              >
                {f === "long" ? "▭ Vídeo longo" : "▯ Short vertical"}
              </button>
            ))}
          </div>
        </div>
        {format === "short" ? (
          <label className="text-xs">
            <span className="block text-muted">Duração (s)</span>
            <input className="field w-24" type="number" min={15} max={180} step={5} value={seconds} onChange={(e) => setSeconds(e.target.value)} />
          </label>
        ) : (
          <label className="text-xs">
            <span className="block text-muted">Duração (min)</span>
            <input className="field w-24" type="number" min={1} max={60} placeholder={tpl ? String(tpl.targetMinutes) : ""} value={minutes} onChange={(e) => setMinutes(e.target.value)} />
          </label>
        )}
        <label className="text-xs">
          <span className="block text-muted">Estilo</span>
          <select className="field" value={style} onChange={(e) => setStyle(e.target.value)}>
            <option value="">do molde ({VISUAL_STYLES.find((s) => s.id === tpl?.visualStyle)?.label ?? "—"})</option>
            {BUILTIN_STYLES.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
        <button className="btn btn-primary" disabled={busy || !templateId} onClick={save}>
          {busy ? "…" : "✓ Usar este molde"}
        </button>
        {onCancel && (
          <button className="btn btn-ghost" onClick={onCancel}>
            Cancelar
          </button>
        )}
      </div>
      {err && <p className="text-xs text-red-600">{err}</p>}
      <p className="text-xs text-muted">O roteiro, a voz, o estilo de edição e a thumbnail seguem o molde escolhido.</p>
    </div>
  );
}

/** Avaliar a edição de um vídeo pronto: o molde aprende com isso. */
export function RateEdit({ job }: { job: Job }) {
  const [rating, setRating] = useState<1 | -1 | null>(null);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [learned, setLearned] = useState<string[] | null>(null);

  if (!job.templateId) return null;

  async function send() {
    if (!rating) return;
    setBusy(true);
    setMsg(null);
    try {
      const d = await post(`/api/jobs/${job.id}/feedback`, { rating, comment: comment.trim() || undefined });
      if (d.learned) {
        setLearned(d.learned.learned);
        setMsg(`🧠 O molde aprendeu: ${d.learned.changes}`);
      } else setMsg(d.warning ?? "Avaliação salva.");
      setComment("");
      setRating(null);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2 rounded-xl border border-line p-4">
      <p className="text-sm font-semibold">Como ficou a edição? <span className="font-normal text-muted">— o molde “{job.templateName}” aprende com a sua avaliação</span></p>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={`btn btn-sm ${rating === 1 ? "btn-primary" : "btn-secondary"}`} onClick={() => setRating(1)}>
          👍 Gostei
        </button>
        <button type="button" className={`btn btn-sm ${rating === -1 ? "btn-primary" : "btn-secondary"}`} onClick={() => setRating(-1)}>
          👎 Não gostei
        </button>
        <input
          className="field min-w-64 flex-1"
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder="O que manter ou mudar? Ex.: cortes mais rápidos, menos texto na tela, abrir com a cena de ação…"
          maxLength={1000}
        />
        <button type="button" className="btn btn-primary btn-sm" disabled={busy || !rating} onClick={send}>
          {busy ? "Aprendendo…" : "Enviar"}
        </button>
      </div>
      {msg && <p className="text-xs text-muted">{msg}</p>}
      {learned && (
        <ul className="list-disc pl-5 text-xs text-muted">
          {learned.map((l, i) => (
            <li key={i}>{l}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
