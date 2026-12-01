"use client";

// Modo noturno: botão "Produzir durante a noite", estado da noite em andamento e resumo da manhã.
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { btn, btnGhost, input } from "@/app/moldes/_components/ui";
import type { WorkerInfo } from "@/lib/jobs";
import type { NightInfo, NightJobLine, NightSummary } from "@/lib/night";

type Data = NightInfo & { worker: WorkerInfo; note?: string | null };

const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "—");
const fmtTime = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) : "—");
const fmtDur = (s: number | null) => (s == null ? "" : `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`);
const fmtMin = (m: number) => (m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`);

async function post(body: unknown): Promise<Data> {
  const r = await fetch("/api/night", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error ?? `Erro ${r.status}`);
  return j as Data;
}

export function NightPanel({ onChange }: { onChange?: () => void }) {
  const [data, setData] = useState<Data | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [useDeadline, setUseDeadline] = useState(false);
  const [deadline, setDeadline] = useState("07:00");
  const [showLast, setShowLast] = useState(false);

  const load = useCallback(() => {
    fetch("/api/night", { cache: "no-store" })
      .then((r) => r.json())
      .then((d: Data) => setData(d))
      .catch(() => {});
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, [load]);

  const act = async (body: unknown) => {
    setBusy(true);
    setMsg(null);
    try {
      const d = await post(body);
      setData(d);
      if (d.note) setMsg(d.note);
      onChange?.();
    } catch (e) {
      setMsg(`❌ ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(false);
    }
  };

  if (!data) return null;
  const { active, activeSummary, last, queued, worker } = data;
  const unseen = last && !last.seenAt && last.summary;

  return (
    <div className="space-y-3">
      {active && activeSummary ? (
        <div className="space-y-3 rounded-lg border border-indigo-300 bg-indigo-50 p-4 dark:border-indigo-900 dark:bg-indigo-950/40">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-lg">🌙</span>
            <div className="flex-1 text-sm">
              <p className="font-semibold">Modo noturno ligado desde {fmtTime(active.startedAt)}</p>
              <p className="text-zinc-600 dark:text-zinc-400">
                {activeSummary.headline}
                {active.endsBy ? ` Não começa vídeo novo depois de ${fmt(active.endsBy)}.` : " Vai até a fila acabar."}
              </p>
              {activeSummary.pauses.activeUntil && (
                <p className="text-amber-700 dark:text-amber-400">
                  Limite do Claude Pro atingido: retoma sozinho às {fmtTime(activeSummary.pauses.activeUntil)} (enquanto isso, adianta voz, imagens e render).
                </p>
              )}
              {!worker.alive && (
                <p className="text-red-600 dark:text-red-400">
                  O worker não está rodando. Abra um PowerShell nesta pasta e rode: npm run worker
                </p>
              )}
            </div>
            <button
              className={btnGhost}
              disabled={busy}
              onClick={() => confirm("Parar o modo noturno? O vídeo que está sendo feito termina; nenhum novo começa.") && act({ action: "stop" })}
            >
              ■ Parar modo noturno
            </button>
          </div>
          <SummaryLists s={activeSummary} live />
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
          <span className="text-lg">🌙</span>
          <div className="min-w-0 flex-1 text-sm">
            <p className="font-semibold">Produzir durante a noite</p>
            <p className="text-xs text-zinc-500">
              Processa a fila inteira, um vídeo por vez. Se o limite do Claude Pro acabar, pausa sozinho e retoma quando voltar (adiantando
              voz, imagens e render no meio-tempo). Tenta de novo uma vez o que falhar, não deixa o PC dormir e de manhã mostra um resumo.
            </p>
            <label className="mt-2 flex flex-wrap items-center gap-2 text-xs">
              <input type="checkbox" checked={useDeadline} onChange={(e) => setUseDeadline(e.target.checked)} />
              Não começar vídeo novo depois das
              <input
                type="time"
                className={`${input} py-0.5`}
                style={{ width: "7.5rem" }}
                value={deadline}
                disabled={!useDeadline}
                onChange={(e) => setDeadline(e.target.value)}
              />
              <span className="text-zinc-500">(o que estiver em andamento termina)</span>
            </label>
          </div>
          <button
            className={btn}
            disabled={busy || queued === 0}
            title={queued === 0 ? "A fila está vazia" : undefined}
            onClick={() => act({ action: "start", endsBy: useDeadline && deadline ? deadline : null })}
          >
            🌙 Produzir durante a noite{queued ? ` (${queued})` : ""}
          </button>
        </div>
      )}
      {msg && <p className="text-sm text-zinc-600 dark:text-zinc-400">{msg}</p>}

      {last?.summary &&
        (unseen || showLast ? (
          <MorningSummary s={last.summary} unseen={!!unseen} busy={busy} onSeen={() => act({ action: "seen", id: last.id })} onHide={() => setShowLast(false)} />
        ) : (
          <button className="text-xs text-zinc-500 underline" onClick={() => setShowLast(true)}>
            Ver o resumo da última noite ({fmt(last.summary.finishedAt)})
          </button>
        ))}
    </div>
  );
}

function MorningSummary({ s, unseen, busy, onSeen, onHide }: { s: NightSummary; unseen: boolean; busy: boolean; onSeen: () => void; onHide: () => void }) {
  const how = { running: "ainda rodando", done: "a fila terminou", deadline: "parou no horário-limite", stopped: "parado por você" }[s.status];
  return (
    <div className="space-y-3 rounded-lg border border-zinc-300 p-4 dark:border-zinc-700">
      <div className="flex flex-wrap items-start gap-3">
        <div className="flex-1">
          <h2 className="font-semibold">☀️ Resumo da noite</h2>
          <p className="text-sm">{s.headline}</p>
          <p className="text-xs text-zinc-500">
            {fmt(s.startedAt)} → {fmt(s.finishedAt)} ({how}, {fmtMin(s.elapsedMin)}) · pausas pelo limite do Claude: {s.pauses.count}
            {s.pauses.count ? ` (${fmtMin(s.pauses.totalMin)} parado)` : ""} · chamadas ao Claude: {s.claude.calls}
          </p>
        </div>
        {unseen ? (
          <button className={btn} disabled={busy} onClick={onSeen}>
            Ok, li o resumo
          </button>
        ) : (
          <button className={btnGhost} onClick={onHide}>
            Fechar
          </button>
        )}
      </div>
      <SummaryLists s={s} />
    </div>
  );
}

function SummaryLists({ s, live = false }: { s: NightSummary; live?: boolean }) {
  return (
    <div className="space-y-3 text-sm">
      {s.ready.length > 0 && (
        <Section title={`✅ Prontos (${s.ready.length})`} extra={<Link href="/upload" className="text-xs underline">ver na aba Upload</Link>}>
          {s.ready.map((l) => (
            <li key={l.id}>
              <span className="text-zinc-400">#{l.id}</span> {l.title}
              {l.durationSec ? <span className="text-zinc-500"> · {fmtDur(l.durationSec)}</span> : null}
              {l.retried && <span className="text-zinc-500"> · deu certo na segunda tentativa</span>}
            </li>
          ))}
        </Section>
      )}
      {s.failed.length > 0 && (
        <Section title={`❌ Com erro (${s.failed.length})`}>
          {s.failed.map((l) => (
            <FailedLine key={l.id} l={l} />
          ))}
        </Section>
      )}
      {s.pending.length > 0 && (
        <Section title={live ? `⏳ Na fila / em andamento (${s.pending.length})` : `⏸ Não terminados (${s.pending.length})`}>
          {s.pending.map((l) => (
            <li key={l.id}>
              <span className="text-zinc-400">#{l.id}</span> {l.title}
              {l.stepLabel && <span className="text-zinc-500"> · em {l.stepLabel}</span>}
              {!live && l.reason && <span className="text-zinc-500"> — {l.reason}</span>}
            </li>
          ))}
        </Section>
      )}
      {s.cancelled.length > 0 && (
        <Section title={`Cancelados (${s.cancelled.length})`}>
          {s.cancelled.map((l) => (
            <li key={l.id}>
              <span className="text-zinc-400">#{l.id}</span> {l.title}
            </li>
          ))}
        </Section>
      )}
      {!live && !s.failed.length && !s.pending.length && !s.ready.length && <p className="text-zinc-500">Nenhum vídeo foi processado.</p>}
      {!live && (s.failed.length > 0 || s.pending.length > 0) && (
        <p className="text-xs text-zinc-500">
          Para tentar de novo, use “↻ Tentar de novo” no job (lá embaixo) — ele continua de onde parou, sem refazer o que já ficou pronto.
        </p>
      )}
    </div>
  );
}

function FailedLine({ l }: { l: NightJobLine }) {
  return (
    <li className="space-y-0.5">
      <div>
        <span className="text-zinc-400">#{l.id}</span> {l.title}
        {l.stepLabel && <span className="text-zinc-500"> · parou em {l.stepLabel}</span>}
        {l.retried && <span className="text-zinc-500"> · falhou também na segunda tentativa</span>}
      </div>
      {l.reason && <div className="text-red-700 dark:text-red-400">Por quê: {l.reason}</div>}
      {l.error && <div className="truncate font-mono text-xs text-zinc-500" title={l.error}>{l.error}</div>}
    </li>
  );
}

function Section({ title, extra, children }: { title: string; extra?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div>
      <div className="flex items-center gap-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-zinc-500">{title}</h3>
        {extra}
      </div>
      <ul className="mt-1 space-y-1">{children}</ul>
    </div>
  );
}
