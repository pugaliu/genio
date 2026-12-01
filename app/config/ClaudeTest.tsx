"use client";

import { useCallback, useEffect, useState } from "react";
import type { ClaudeUsageSummary } from "@/lib/claude";

type Status = { pause: { until: string; reason: string | null } | null; usage: ClaudeUsageSummary };
type TestResult = { titles: string[]; durationMs: number; attempts: number; model: string };

const btn =
  "rounded-md bg-zinc-900 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900";

export function ClaudeTest() {
  const [topic, setTopic] = useState("aquarismo para iniciantes");
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<TestResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<Status | null>(null);

  const loadStatus = useCallback(
    () =>
      fetch("/api/claude/status", { cache: "no-store" })
        .then((r) => r.json())
        .then(setStatus)
        .catch(() => {}),
    [],
  );

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  async function runTest(e: React.FormEvent) {
    e.preventDefault();
    setRunning(true);
    setError(null);
    setResult(null);
    try {
      const res = await fetch("/api/claude/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic }),
      });
      const data = await res.json();
      if (!res.ok) setError(data.error ?? `HTTP ${res.status}`);
      else setResult(data);
    } catch (err) {
      setError(String(err));
    } finally {
      setRunning(false);
      loadStatus();
    }
  }

  async function resume() {
    const res = await fetch("/api/claude/status", { method: "DELETE" });
    setStatus(await res.json());
  }

  const today = status?.usage.today;

  return (
    <section className="space-y-4">
      <h2 className="text-lg font-semibold">Motor Claude</h2>

      {status?.pause && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-200">
          <span>
            ⏸️ Limite do Claude Pro atingido. A fila está pausada até{" "}
            <strong>{new Date(status.pause.until).toLocaleString("pt-BR")}</strong>.
          </span>
          <button onClick={resume} className="rounded-md border border-amber-400 px-3 py-1 font-medium">
            Retomar agora
          </button>
        </div>
      )}

      <form onSubmit={runTest} className="flex flex-wrap items-center gap-3">
        <input
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          placeholder="Tema do vídeo"
          className="min-w-64 flex-1 rounded-md border border-zinc-300 bg-transparent px-3 py-1.5 text-sm dark:border-zinc-700"
        />
        <button type="submit" disabled={running || topic.trim().length < 2} className={btn}>
          {running ? "Pensando…" : "Testar: pedir 3 títulos"}
        </button>
      </form>

      {running && <p className="text-sm text-zinc-500">Chamando o Claude (costuma levar 5–20 s)…</p>}
      {error && <p className="text-sm text-red-600 dark:text-red-400">❌ {error}</p>}
      {result && (
        <div className="rounded-lg border border-emerald-300 p-4 dark:border-emerald-800">
          <ol className="list-decimal space-y-1 pl-5">
            {result.titles.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ol>
          <p className="mt-2 text-xs text-zinc-500">
            ✅ {(result.durationMs / 1000).toFixed(1)} s · modelo {result.model} · {result.attempts}{" "}
            {result.attempts === 1 ? "tentativa" : "tentativas"}
          </p>
        </div>
      )}

      {today && (
        <p className="text-xs text-zinc-500">
          Consumo de hoje: {today.calls} chamadas ({today.ok} ok, {today.failed} com falha, {today.limited} por limite) ·{" "}
          {(today.inputTokens + today.outputTokens).toLocaleString("pt-BR")} tokens ·{" "}
          {Math.round(today.durationMs / 1000)} s. Logs em <code>data/logs/claude/</code>.
        </p>
      )}
    </section>
  );
}
