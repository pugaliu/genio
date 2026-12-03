"use client";

// Nota de qualidade (Fase 27): o que o Claude achou do vídeo pronto, critério por critério, e o que foi refeito.
import { useCallback, useEffect, useState } from "react";
import { btnGhost } from "@/app/moldes/_components/ui";
import type { QualityFile } from "@/lib/quality";
import type { QualityCriterion, QualityGate } from "@/lib/templateSchema";

type Data = {
  quality: QualityFile | null;
  criteria: { id: QualityCriterion; label: string; hint: string }[];
  gate: QualityGate | null;
  jobStatus: string | null;
  currentStep: string | null;
};

function color(v: number, cut: number) {
  if (v >= cut) return "bg-emerald-500";
  if (v >= cut - 2) return "bg-amber-500";
  return "bg-red-500";
}

export function QualityCard({ videoId }: { videoId: number }) {
  const [d, setD] = useState<Data | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(() => {
    fetch(`/api/videos/${videoId}/quality`, { cache: "no-store" })
      .then((r) => r.json())
      .then((j: Data) => setD(j))
      .catch(() => {});
  }, [videoId]);
  useEffect(load, [load]);
  const working = d?.jobStatus === "running" || d?.jobStatus === "queued";
  useEffect(() => {
    if (!working) return;
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, [working, load]);

  if (!d) return null;
  const q = d.quality;
  const last = q?.rounds.at(-1);
  const first = q?.rounds[0];

  const again = async () => {
    if (!confirm("Pedir ao Claude para avaliar este vídeo de novo? Gasta 1 chamada; só mostra a nota (não muda o vídeo).")) return;
    setBusy(true);
    setMsg(null);
    try {
      const r = await fetch(`/api/videos/${videoId}/quality`, { method: "POST" });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error ?? `Erro ${r.status}`);
      setMsg("Na fila: a nota aparece aqui em instantes (o worker precisa estar ligado).");
      load();
    } catch (e) {
      setMsg(`❌ ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card p-4">
      <div className="flex flex-wrap items-center gap-3">
        <span className="font-semibold">⭐ Nota de qualidade</span>
        {q?.status === "done" && last && (
          <>
            <span className={`rounded px-2 py-0.5 text-sm font-bold text-white ${color(last.overall, q.cut)}`}>{last.overall}/10</span>
            <span className="text-sm">
              {q.passed ? "✔ todos os critérios na nota de corte" : "⚠️ abaixo da nota de corte"} ({q.cut})
            </span>
            {q.rounds.length > 1 && first && (
              <span className="text-xs text-muted">
                1ª avaliação {first.overall} → refeito {q.rounds.length - 1}x → {last.overall}
              </span>
            )}
          </>
        )}
        {q?.status === "skipped" && <span className="text-sm text-muted">Desligada no molde (Moldes → Nota de qualidade).</span>}
        {(q?.status === "running" || q?.status === "requested" || (working && d.currentStep === "quality")) && <span className="text-sm text-muted">Avaliando…</span>}
        {!q && <span className="text-sm text-muted">Este vídeo ainda não foi avaliado (feito antes da nota de qualidade).</span>}
        <span className="flex-1" />
        <button className={btnGhost} disabled={busy || working || d.jobStatus !== "ready"} onClick={again} title="Gasta 1 chamada do Claude">
          🔍 Avaliar de novo
        </button>
      </div>
      {msg && <p className="mt-2 text-sm">{msg}</p>}

      {last && q?.status === "done" && (
        <div className="mt-3 grid gap-4 lg:grid-cols-2">
          <ul className="space-y-2">
            {d.criteria.map((c) => {
              const v = last.scores[c.id];
              if (v == null) return null;
              const before = first && q.rounds.length > 1 ? first.scores[c.id] : null;
              return (
                <li key={c.id} className="text-sm" title={c.hint}>
                  <div className="flex items-center gap-2">
                    <span className="w-36 shrink-0">{c.label}</span>
                    <div className="h-2 flex-1 rounded bg-surface-2">
                      <div className={`h-2 rounded ${color(v, q.cut)}`} style={{ width: `${v * 10}%` }} />
                    </div>
                    <span className="w-16 text-right font-mono">
                      {before != null && before !== v ? <span className="text-muted">{before}→</span> : null}
                      {v}
                    </span>
                  </div>
                  {last.notes[c.id] && <p className="ml-36 pl-2 text-xs text-muted">{last.notes[c.id]}</p>}
                </li>
              );
            })}
          </ul>
          <div className="space-y-2 text-sm">
            {last.summary && <p>{last.summary}</p>}
            {q.rounds.some((r) => r.applied.length) && (
              <details open>
                <summary className="cursor-pointer font-medium">O que o Gênio refez sozinho</summary>
                <ol className="mt-1 list-decimal space-y-1 pl-5 text-xs">
                  {q.rounds
                    .filter((r) => r.applied.length)
                    .map((r, i) => (
                      <li key={i}>
                        Nota {r.overall} (fraco: {r.weak.map((w) => d.criteria.find((c) => c.id === w)?.label ?? w).join(", ")}) → {r.applied.join("; ")}
                      </li>
                    ))}
                </ol>
              </details>
            )}
            {[...new Set(q.rounds.flatMap((r) => r.lessons))].length > 0 && (
              <details>
                <summary className="cursor-pointer font-medium">Lições para os próximos vídeos</summary>
                <ul className="mt-1 list-disc space-y-1 pl-5 text-xs">
                  {[...new Set(q.rounds.flatMap((r) => r.lessons))].map((l) => (
                    <li key={l}>{l}</li>
                  ))}
                </ul>
                <p className="mt-1 text-xs text-muted">Elas entram nas regras aprendidas do molde (junto com as suas avaliações 👍/👎).</p>
              </details>
            )}
            <p className="text-xs text-muted">
              {q.calls} chamada(s) do Claude na avaliação. O Claude vê quadros do vídeo e a thumbnail e lê o roteiro e os tempos (não ouve o áudio).
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
