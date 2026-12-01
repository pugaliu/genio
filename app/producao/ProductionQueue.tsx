"use client";

import { useCallback, useEffect, useState } from "react";
import { btn, btnGhost, input } from "@/app/moldes/_components/ui";
import type { Job, JobLog, WorkerInfo } from "@/lib/jobs";
import { STEP_LABELS, STEPS, type StepId } from "@/lib/steps";
import { VISUAL_STYLES } from "@/lib/templateSchema";
import { NightPanel } from "./NightPanel";


type TemplateOpt = { id: number; name: string; targetMinutes: number; visualStyle: string };
type ListData = { jobs: Job[]; worker: WorkerInfo; templates: TemplateOpt[]; musicCount: number };
type Detail = { job: Job; logs: JobLog[]; summary: { angle: string | null; sceneCount: number | null; imageCount: number | null } };

const STATUS: Record<Job["status"], { label: string; cls: string }> = {
  queued: { label: "na fila", cls: "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300" },
  running: { label: "produzindo", cls: "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300" },
  paused: { label: "pausado", cls: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300" },
  error: { label: "erro", cls: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300" },
  ready: { label: "pronto", cls: "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300" },
  cancelled: { label: "cancelado", cls: "bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400" },
};

const fmtDur = (s: number | null) => (s == null ? "" : `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`);
const localTime = (sqlUtc: string) => new Date(sqlUtc.replace(" ", "T") + (sqlUtc.endsWith("Z") ? "" : "Z")).toLocaleString("pt-BR");

async function post(url: string, body: unknown) {
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error ?? `Erro ${r.status}`);
  return j;
}

export function ProductionQueue() {
  const [data, setData] = useState<ListData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<number | null>(null);

  const load = useCallback(() => {
    fetch("/api/jobs", { cache: "no-store" })
      .then((r) => r.json())
      .then((d: ListData) => {
        setData(d);
        setError(null);
      })
      .catch((e) => setError(String(e)));
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 3000);
    return () => clearInterval(t);
  }, [load]);

  if (!data) return <p className="text-sm text-zinc-500">{error ? `❌ ${error}` : "Carregando…"}</p>;

  const queued = data.jobs.filter((j) => j.status === "queued").length;

  return (
    <div className="space-y-6">
      <NightPanel onChange={load} />
      <WorkerBar worker={data.worker} queued={queued} musicCount={data.musicCount} onChange={load} />
      <NewJobForm templates={data.templates} onCreated={load} />
      {error && <p className="text-sm text-red-600">❌ {error}</p>}
      {data.jobs.length === 0 ? (
        <div className="rounded-lg border border-dashed border-zinc-300 p-10 text-center text-sm text-zinc-500 dark:border-zinc-700">
          A fila está vazia. Adicione um vídeo acima (ou pela aba Ideias).
        </div>
      ) : (
        <ul className="space-y-3">
          {data.jobs.map((j) => (
            <JobCard key={j.id} job={j} open={open === j.id} onToggle={() => setOpen(open === j.id ? null : j.id)} onChange={load} />
          ))}
        </ul>
      )}
    </div>
  );
}

function WorkerBar({ worker, queued, musicCount, onChange }: { worker: WorkerInfo; queued: number; musicCount: number; onChange: () => void }) {
  const [busy, setBusy] = useState(false);
  const toggle = async (running: boolean) => {
    setBusy(true);
    try {
      await post("/api/queue", { running });
      onChange();
    } finally {
      setBusy(false);
    }
  };
  const state = !worker.alive
    ? { dot: "bg-zinc-400", text: "Worker parado — abra um PowerShell nesta pasta e rode: npm run worker" }
    : worker.status === "paused"
      ? {
          dot: "bg-amber-500",
          text: `Pausado pelo limite do Claude Pro até ${worker.pausedUntil ? localTime(worker.pausedUntil) : "?"} (retoma sozinho)${
            worker.currentJobId ? ` — adiantando o job #${worker.currentJobId} sem o Claude` : ""
          }`,
        }
      : worker.status === "running"
        ? { dot: "bg-blue-500 animate-pulse", text: `Produzindo o job #${worker.currentJobId}` }
        : { dot: "bg-green-500", text: worker.queueRunning ? "Worker pronto — produz assim que entrar algo na fila" : "Worker pronto — fila parada" };
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
      <span className={`h-2.5 w-2.5 rounded-full ${state.dot}`} />
      <span className="flex-1 text-sm">{state.text}</span>
      {worker.queueRunning ? (
        <button className={btnGhost} disabled={busy} onClick={() => toggle(false)} title="Termina o vídeo atual e não começa o próximo">
          ⏸ Pausar a fila
        </button>
      ) : (
        <button className={btn} disabled={busy} onClick={() => toggle(true)}>
          ▶ Produzir tudo{queued ? ` (${queued})` : ""}
        </button>
      )}
      {musicCount === 0 && (
        <p className="w-full text-xs text-amber-700 dark:text-amber-400">
          Sem músicas em assets/music: os vídeos saem só com a narração. Baixe faixas da Biblioteca de Áudio do YouTube e coloque nessa pasta.
        </p>
      )}
    </div>
  );
}

function NewJobForm({ templates, onCreated }: { templates: TemplateOpt[]; onCreated: () => void }) {
  const [templateId, setTemplateId] = useState<number | "">("");
  const [topic, setTopic] = useState("");
  const [minutes, setMinutes] = useState("");
  const [style, setStyle] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const tpl = templates.find((t) => t.id === templateId);

  if (!templates.length)
    return <p className="text-sm text-zinc-500">Crie um molde na aba Moldes antes de produzir.</p>;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!templateId || !topic.trim()) return;
    setBusy(true);
    setMsg(null);
    try {
      await post("/api/jobs", {
        templateId,
        topic,
        targetMinutes: minutes ? Number(minutes) : null,
        visualStyle: style || null,
      });
      setTopic("");
      setMsg("Adicionado à fila.");
      onCreated();
    } catch (err) {
      setMsg(`❌ ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-3 rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
      <h2 className="text-sm font-semibold">Novo vídeo</h2>
      <div className="grid gap-3 sm:grid-cols-[1fr_2fr]">
        <select className={input} value={templateId} onChange={(e) => setTemplateId(e.target.value ? Number(e.target.value) : "")} required>
          <option value="">Molde…</option>
          {templates.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
        <input
          className={input}
          placeholder="Tema ou título de referência (ex.: A história do azul ultramarino)"
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          maxLength={500}
          required
        />
      </div>
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <label className="flex items-center gap-2">
          Duração (min)
          <input
            className={`${input} w-24`}
            type="number"
            min={1}
            max={60}
            step={1}
            placeholder={tpl ? String(tpl.targetMinutes) : "do molde"}
            value={minutes}
            onChange={(e) => setMinutes(e.target.value)}
          />
        </label>
        <label className="flex items-center gap-2">
          Estilo
          <select className={`${input} w-44`} value={style} onChange={(e) => setStyle(e.target.value)}>
            <option value="">{tpl ? `do molde (${VISUAL_STYLES.find((s) => s.id === tpl.visualStyle)?.label})` : "do molde"}</option>
            {VISUAL_STYLES.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
        <button className={btn} disabled={busy || !templateId || !topic.trim()}>
          + Adicionar à fila
        </button>
        {msg && <span className="text-zinc-600 dark:text-zinc-400">{msg}</span>}
      </div>
      <p className="text-xs text-zinc-500">Dica: teste um molde novo primeiro com 2 min antes de mandar um vídeo longo.</p>
    </form>
  );
}

function Stepper({ job }: { job: Job }) {
  return (
    <ol className="flex flex-wrap gap-1.5">
      {STEPS.map((s) => {
        const done = job.stepsDone.includes(s);
        const current = job.currentStep === s && job.status !== "ready";
        const failed = current && job.status === "error";
        const pct = current && job.stepProgress != null ? Math.round(job.stepProgress * 100) : null;
        const cls = done
          ? "border-green-300 bg-green-50 text-green-800 dark:border-green-900 dark:bg-green-950 dark:text-green-300"
          : failed
            ? "border-red-300 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-300"
            : current && job.status === "running"
              ? "border-blue-300 bg-blue-50 text-blue-800 dark:border-blue-900 dark:bg-blue-950 dark:text-blue-300"
              : "border-zinc-200 text-zinc-400 dark:border-zinc-800";
        return (
          <li key={s} className={`relative overflow-hidden rounded border px-2 py-0.5 text-xs ${cls}`}>
            {current && job.status === "running" && pct != null && (
              <span className="absolute inset-y-0 left-0 bg-blue-200/60 dark:bg-blue-800/40" style={{ width: `${pct}%` }} />
            )}
            <span className="relative">
              {done ? "✓ " : failed ? "✗ " : ""}
              {STEP_LABELS[s]}
              {current && job.status === "running" && pct != null ? ` ${pct}%` : ""}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function JobCard({ job, open, onToggle, onChange }: { job: Job; open: boolean; onToggle: () => void; onChange: () => void }) {
  const [detail, setDetail] = useState<Detail | null>(null);
  const [busy, setBusy] = useState(false);
  const [redoStep, setRedoStep] = useState<StepId>("script");

  useEffect(() => {
    if (!open) return;
    const load = () =>
      fetch(`/api/jobs/${job.id}`, { cache: "no-store" })
        .then((r) => r.json())
        .then(setDetail)
        .catch(() => {});
    load();
    const t = setInterval(load, 3000);
    return () => clearInterval(t);
  }, [open, job.id]);

  const act = async (body: unknown) => {
    setBusy(true);
    try {
      await post(`/api/jobs/${job.id}`, body);
      onChange();
    } catch (e) {
      alert(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    if (!confirm("Apagar este job e os arquivos dele?")) return;
    setBusy(true);
    await fetch(`/api/jobs/${job.id}`, { method: "DELETE" });
    setBusy(false);
    onChange();
  };

  const st = STATUS[job.status];
  return (
    <li className="rounded-lg border border-zinc-200 dark:border-zinc-800">
      <div className="flex flex-wrap items-start gap-3 p-4">
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-zinc-400">#{job.id}</span>
            <span className={`rounded px-1.5 py-0.5 text-xs ${st.cls}`}>{st.label}</span>
            <h3 className="font-semibold">{job.title ?? job.topic ?? job.ideaTitle ?? "(ideia)"}</h3>
          </div>
          <p className="text-xs text-zinc-500">
            {job.templateName ?? "molde apagado"}
            {job.title && job.topic ? ` · tema: ${job.topic}` : ""}
            {job.targetMinutes ? ` · ${job.targetMinutes} min` : ""}
            {job.visualStyle ? ` · estilo ${job.visualStyle}` : ""}
            {job.durationSec ? ` · vídeo de ${fmtDur(job.durationSec)}` : ""}
          </p>
          <Stepper job={job} />
          {job.status === "error" && job.error && <p className="text-sm text-red-600 dark:text-red-400">{job.error}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          {(job.status === "error" || job.status === "cancelled") && (
            <button className={btn} disabled={busy} onClick={() => act({ action: "retry" })}>
              ↻ Tentar de novo
            </button>
          )}
          {(job.status === "queued" || job.status === "running") && (
            <button className={btnGhost} disabled={busy} onClick={() => act({ action: "cancel" })}>
              Cancelar
            </button>
          )}
          <button className={btnGhost} onClick={onToggle}>
            {open ? "Fechar" : "Detalhes"}
          </button>
        </div>
      </div>

      {open && (
        <div className="space-y-4 border-t border-zinc-200 p-4 dark:border-zinc-800">
          {job.status === "ready" && (
            <video controls preload="metadata" className="w-full max-w-3xl rounded bg-black" src={`/api/jobs/${job.id}/video?v=${job.updatedAt}`} />
          )}
          {detail?.summary.angle && (
            <p className="text-sm">
              <span className="font-medium">Ângulo:</span> {detail.summary.angle}
            </p>
          )}
          {detail && (detail.summary.sceneCount != null || detail.summary.imageCount != null) && (
            <p className="text-xs text-zinc-500">
              {detail.summary.sceneCount != null && `${detail.summary.sceneCount} cenas`}
              {detail.summary.imageCount != null && ` · ${detail.summary.imageCount} imagens com crédito`}
              {` · arquivos em data/jobs/${job.id}/`}
            </p>
          )}
          <div className="max-h-80 overflow-y-auto rounded bg-zinc-50 p-3 font-mono text-xs dark:bg-zinc-900">
            {!detail ? (
              "Carregando log…"
            ) : (
              detail.logs.map((l) => (
                <div key={l.id} className={l.level === "error" ? "text-red-600" : l.level === "warn" ? "text-amber-700 dark:text-amber-400" : ""}>
                  <span className="text-zinc-400">{localTime(l.createdAt).slice(-8)} </span>
                  {l.step && <span className="text-zinc-500">[{STEP_LABELS[l.step as StepId] ?? l.step}] </span>}
                  {l.message}
                </div>
              ))
            )}
          </div>
          {job.status !== "running" && (
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span>Refazer a partir de</span>
              <select className={`${input} w-36`} value={redoStep} onChange={(e) => setRedoStep(e.target.value as StepId)}>
                {STEPS.map((s) => (
                  <option key={s} value={s}>
                    {STEP_LABELS[s]}
                  </option>
                ))}
              </select>
              <button
                className={btnGhost}
                disabled={busy}
                onClick={() => confirm(`Apagar o que foi feito a partir de “${STEP_LABELS[redoStep]}” e refazer?`) && act({ action: "redo", step: redoStep })}
              >
                ↻ Refazer
              </button>
              <button className={`${btnGhost} ml-auto text-red-600`} disabled={busy} onClick={remove}>
                Apagar job
              </button>
            </div>
          )}
        </div>
      )}
    </li>
  );
}
