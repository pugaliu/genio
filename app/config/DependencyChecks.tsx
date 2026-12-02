"use client";

import { useCallback, useEffect, useState } from "react";
import type { CheckResult } from "@/lib/deps";

type Response = { tools: CheckResult[]; app: CheckResult[]; checkedAt: string };

async function getChecks(): Promise<Response> {
  const res = await fetch("/api/config/checks", { cache: "no-store" });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

function CheckRow({ c }: { c: CheckResult }) {
  return (
    <li className="flex items-start gap-3 px-4 py-3">
      <span
        className={`mt-1 h-3 w-3 shrink-0 rounded-full ${c.ok ? "bg-emerald-500" : "bg-red-500"}`}
        aria-label={c.ok ? "ok" : "com problema"}
      />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4">
          <span className="font-medium">{c.label}</span>
          <span className={`font-mono text-sm ${c.ok ? "text-muted" : "text-red-600 dark:text-red-400"}`}>
            {c.ok ? c.version : c.detail}
          </span>
        </div>
        {c.ok && c.detail && <p className="mt-0.5 break-all font-mono text-xs text-muted">{c.detail}</p>}
        {!c.ok && c.hint && <p className="mt-1 text-sm text-muted">👉 {c.hint}</p>}
      </div>
    </li>
  );
}

function Group({ title, items }: { title: string; items: CheckResult[] }) {
  const allOk = items.every((c) => c.ok);
  return (
    <div>
      <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">
        {title} {allOk ? "— tudo certo ✅" : "— atenção ⚠️"}
      </h3>
      <ul className="card divide-y divide-line">
        {items.map((c) => (
          <CheckRow key={c.id} c={c} />
        ))}
      </ul>
    </div>
  );
}

export function DependencyChecks() {
  const [data, setData] = useState<Response | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchChecks = useCallback(
    () =>
      getChecks()
        .then((d) => {
          setData(d);
          setError(null);
        })
        .catch((e) => setError(String(e)))
        .finally(() => setLoading(false)),
    [],
  );

  const load = () => {
    setLoading(true);
    fetchChecks();
  };

  useEffect(() => {
    fetchChecks();
  }, [fetchChecks]);

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Dependências</h2>
        <button
          onClick={load}
          disabled={loading}
          className="btn btn-primary"
        >
          {loading ? "Verificando…" : "Verificar de novo"}
        </button>
      </div>
      {error && <p className="text-sm text-red-600">Erro ao verificar: {error}</p>}
      {!data && loading && <p className="text-sm text-muted">Verificando programas instalados…</p>}
      {data && (
        <>
          <Group title="Programas" items={data.tools} />
          <Group title="Gênio" items={data.app} />
          <p className="text-xs text-muted">
            Última verificação: {new Date(data.checkedAt).toLocaleString("pt-BR")}
          </p>
        </>
      )}
    </section>
  );
}
