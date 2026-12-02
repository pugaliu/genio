"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { ChannelStats, Sale } from "@/lib/analytics";
import type { StudioTask } from "@/lib/studio/runner";

type State = { channels: ChannelStats[]; lastRun: string | null; sales: Sale[]; task: StudioTask | null; error?: string };

const input = "rounded-md border border-zinc-300 bg-white px-2 py-1.5 text-sm dark:border-zinc-700 dark:bg-zinc-900";
const btn = "rounded-md bg-zinc-900 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900";
const btnGhost = "rounded-md border border-zinc-300 px-3 py-1.5 text-sm disabled:opacity-50 dark:border-zinc-700";

const int = new Intl.NumberFormat("pt-BR");
const compact = new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 1 });
const money = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const fmtN = (n: number | null) => (n == null ? "—" : n >= 100_000 ? compact.format(n) : int.format(n));
const fmtH = (n: number | null) => (n == null ? "—" : new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 }).format(n));

function Tile({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-lg border border-zinc-200 p-3 dark:border-zinc-800">
      <p className="text-xs text-zinc-500">{label}</p>
      <p className="mt-0.5 text-2xl font-semibold tabular-nums tracking-tight">{value}</p>
      {sub && <p className="mt-0.5 text-xs text-zinc-500">{sub}</p>}
    </div>
  );
}

function delta(n: number | null) {
  if (n == null) return undefined;
  if (n === 0) return "sem mudança em 7 dias";
  return `${n > 0 ? "▲ +" : "▼ "}${int.format(n)} em 7 dias`;
}

export function PainelView() {
  const [st, setSt] = useState<State | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(() => {
    fetch("/api/painel", { cache: "no-store" })
      .then((r) => r.json())
      .then((d: State & { autoStarted?: boolean }) => {
        setSt(d);
        if (d.autoStarted) setMsg("Atualização do dia iniciada: o Gênio abre o Chrome de cada canal por ~1 minuto para ler o Studio.");
      })
      .catch(() => setMsg("Não consegui falar com o app."));
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 8000);
    return () => clearInterval(t);
  }, [load]);

  async function refresh() {
    setBusy(true);
    setMsg(null);
    const r = await fetch("/api/painel", { method: "POST" });
    const d = (await r.json()) as State;
    setSt(d);
    setMsg(d.error ?? "Atualizando: o Gênio abre o Chrome de cada canal por ~1 minuto para ler o Studio.");
    setBusy(false);
  }

  if (!st) return <p className="text-sm text-zinc-500">{msg ?? "Carregando…"}</p>;

  const connected = st.channels.filter((c) => c.connected);
  const sum = (f: (c: ChannelStats) => number | null) => {
    const vals = connected.map(f).filter((v): v is number => v != null);
    return vals.length ? vals.reduce((a, b) => a + b, 0) : null;
  };
  const salesAll = st.channels.reduce((a, c) => ({ q: a.q + c.salesTotal.quantity, v: a.v + c.salesTotal.amount }), { q: 0, v: 0 });
  const sales28 = st.channels.reduce((a, c) => ({ q: a.q + c.sales28.quantity, v: a.v + c.sales28.amount }), { q: 0, v: 0 });
  const updating = st.task?.kind === "analytics";

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <button className={btn} disabled={busy || !!st.task || !connected.length} onClick={refresh}>
          {updating ? "Atualizando…" : "↻ Atualizar agora"}
        </button>
        <span className="text-zinc-500">
          {st.lastRun ? `Última atualização iniciada em ${new Date(st.lastRun).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}.` : "Ainda não atualizado."} Atualiza sozinho 1x por dia.
        </span>
        {st.task && !updating && <span className="text-xs text-amber-600">O navegador está ocupado ({st.task.kind === "upload" ? "upload" : "conectar canal"}); o Painel atualiza depois.</span>}
      </div>
      {msg && <p className="rounded-md bg-zinc-50 p-3 text-sm text-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">{msg}</p>}

      {!connected.length ? (
        <p className="rounded-lg border border-dashed border-zinc-300 p-8 text-center text-sm text-zinc-500 dark:border-zinc-700">
          Nenhum canal conectado. Vá em <Link href="/config" className="underline">Config → Canais do YouTube</Link> e clique em “Conectar canal”.
        </p>
      ) : (
        <>
          <section>
            <h2 className="mb-2 text-sm font-semibold text-zinc-600 dark:text-zinc-400">Total ({connected.length} canal{connected.length > 1 ? "is" : ""})</h2>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
              <Tile label="Inscritos" value={fmtN(sum((c) => c.subscribers))} />
              <Tile label="Visualizações (28 dias)" value={fmtN(sum((c) => c.views28))} />
              <Tile label="Horas assistidas (28 dias)" value={fmtH(sum((c) => c.watchHours28))} />
              <Tile label="Receita estimada (28 dias)" value={sum((c) => c.revenue28) == null ? "—" : money.format(sum((c) => c.revenue28)!)} sub="só canais monetizados" />
              <Tile label="Vendas (28 dias)" value={money.format(sales28.v)} sub={`${int.format(sales28.q)} venda(s) · total ${money.format(salesAll.v)}`} />
            </div>
          </section>

          {connected.map((c) => (
            <section key={c.channelId}>
              <div className="mb-2 flex flex-wrap items-baseline gap-2">
                <h2 className="font-semibold">{c.name}</h2>
                {c.ytChannelId && (
                  <a className="text-xs text-zinc-500 underline" href={`https://studio.youtube.com/channel/${c.ytChannelId}/analytics`} target="_blank" rel="noreferrer">
                    abrir no Studio
                  </a>
                )}
                <span className="text-xs text-zinc-500">
                  {c.readAt ? `lido em ${new Date(c.readAt).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}` : "ainda sem leitura"}
                </span>
                {c.lastAttemptOk === false && (
                  <span className="text-xs text-amber-700 dark:text-amber-400">⚠ a última leitura falhou — mostrando o último valor salvo</span>
                )}
              </div>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
                <Tile label="Inscritos" value={fmtN(c.subscribers)} sub={delta(c.subscribersDelta7)} />
                <Tile label="Visualizações (28 dias)" value={fmtN(c.views28)} />
                <Tile label="Horas assistidas (28 dias)" value={fmtH(c.watchHours28)} />
                <Tile label="Receita estimada (28 dias)" value={c.revenueRaw ?? "—"} sub={c.revenueRaw ? undefined : "canal não monetizado"} />
                <Tile label="Vendas (28 dias)" value={money.format(c.sales28.amount)} sub={`${int.format(c.sales28.quantity)} venda(s) · total ${money.format(c.salesTotal.amount)}`} />
              </div>
            </section>
          ))}
        </>
      )}

      <SalesSection channels={st.channels} sales={st.sales} onChange={load} />
    </div>
  );
}

function SalesSection({ channels, sales, onChange }: { channels: ChannelStats[]; sales: Sale[]; onChange: () => void }) {
  const [channelId, setChannelId] = useState<number | "">(channels[0]?.channelId ?? "");
  const [date, setDate] = useState(() => new Date().toLocaleDateString("en-CA"));
  const [quantity, setQuantity] = useState(1);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const nameOf = (id: number | null) => channels.find((c) => c.channelId === id)?.name ?? "sem canal";

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    const value = Number(amount.replace(/\./g, "").replace(",", "."));
    if (!Number.isFinite(value) || value < 0) return setErr("Valor inválido (ex.: 97,00).");
    setBusy(true);
    const r = await fetch("/api/sales", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ channelId: channelId || null, date, quantity, amount: value, note: note || null }),
    });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) return setErr(d.error ?? "Erro ao salvar.");
    setAmount("");
    setNote("");
    setQuantity(1);
    onChange();
  }

  async function remove(id: number) {
    if (!confirm("Apagar esta venda?")) return;
    await fetch(`/api/sales/${id}`, { method: "DELETE" });
    onChange();
  }

  return (
    <section className="rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
      <h2 className="font-semibold">Vendas (registro manual)</h2>
      <p className="mt-1 text-xs text-zinc-500">Anote as vendas do produto divulgado nos vídeos. Entram nos totais acima (por canal e geral).</p>
      <form onSubmit={add} className="mt-3 flex flex-wrap items-end gap-2">
        <label className="text-xs">
          <span className="block text-zinc-500">Canal</span>
          <select className={input} value={channelId} onChange={(e) => setChannelId(e.target.value ? Number(e.target.value) : "")}>
            {channels.map((c) => (
              <option key={c.channelId} value={c.channelId}>{c.name}</option>
            ))}
            <option value="">sem canal</option>
          </select>
        </label>
        <label className="text-xs">
          <span className="block text-zinc-500">Data</span>
          <input type="date" className={input} value={date} onChange={(e) => setDate(e.target.value)} required />
        </label>
        <label className="text-xs">
          <span className="block text-zinc-500">Qtd.</span>
          <input type="number" min={1} className={`${input} w-20`} value={quantity} onChange={(e) => setQuantity(Math.max(1, Number(e.target.value) || 1))} />
        </label>
        <label className="text-xs">
          <span className="block text-zinc-500">Valor total (R$)</span>
          <input className={`${input} w-28`} value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="97,00" inputMode="decimal" required />
        </label>
        <label className="min-w-40 flex-1 text-xs">
          <span className="block text-zinc-500">Observação</span>
          <input className={`${input} w-full`} value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} placeholder="opcional" />
        </label>
        <button className={btnGhost} disabled={busy}>+ Registrar venda</button>
      </form>
      {err && <p className="mt-2 text-xs text-red-600">{err}</p>}
      {sales.length > 0 && (
        <table className="mt-4 w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-zinc-500">
              <th className="py-1 font-normal">Data</th>
              <th className="py-1 font-normal">Canal</th>
              <th className="py-1 text-right font-normal">Qtd.</th>
              <th className="py-1 text-right font-normal">Valor</th>
              <th className="py-1 pl-3 font-normal">Observação</th>
              <th />
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {sales.map((s) => (
              <tr key={s.id}>
                <td className="py-1.5">{new Date(`${s.date}T12:00:00`).toLocaleDateString("pt-BR")}</td>
                <td className="py-1.5">{nameOf(s.channelId)}</td>
                <td className="py-1.5 text-right tabular-nums">{s.quantity}</td>
                <td className="py-1.5 text-right tabular-nums">{money.format(s.amount)}</td>
                <td className="py-1.5 pl-3 text-zinc-500">{s.note}</td>
                <td className="py-1.5 text-right">
                  <button className="text-xs text-zinc-400 hover:text-red-600" onClick={() => remove(s.id)} title="Apagar">✕</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
