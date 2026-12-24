"use client";

import { useCallback, useEffect, useState } from "react";
import { deleteVideo } from "@/components/deleteVideo";
import { btn, btnGhost, input } from "@/app/moldes/_components/ui";
import type { Job, JobLog, WorkerInfo } from "@/lib/jobs";
import { STEP_LABELS, STEPS, type StepId } from "@/lib/steps";
import { BUILTIN_STYLES, CLAUDE_MODELS, claudeModelLabel, VISUAL_STYLES } from "@/lib/templateSchema";
import { NightPanel } from "./NightPanel";
import { ChooseTemplate, RateEdit } from "./JobPanels";


type TemplateOpt = { id: number; name: string; targetMinutes: number; format?: "long" | "short"; shortSeconds?: number; visualStyle: string; aiModel?: string };
type ListData = { jobs: Job[]; worker: WorkerInfo; templates: TemplateOpt[]; musicCount: number };
type Detail = { job: Job; logs: JobLog[]; summary: { angle: string | null; sceneCount: number | null; imageCount: number | null } };

const STATUS: Record<Job["status"], { label: string; cls: string }> = {
  queued: { label: "na fila", cls: "text-foreground/85 surface-2" },
  running: { label: "produzindo", cls: "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300" },
  paused: { label: "pausado", cls: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300" },
  error: { label: "erro", cls: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300" },
  ready: { label: "pronto", cls: "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300" },
  cancelled: { label: "cancelado", cls: "text-muted surface-2" },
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

  if (!data) return <p className="text-sm text-muted">{error ? `❌ ${error}` : "Carregando…"}</p>;

  const queued = data.jobs.filter((j) => j.status === "queued").length;

  return (
    <div className="space-y-6">
      <NightPanel onChange={load} />
      <WorkerBar worker={data.worker} queued={queued} musicCount={data.musicCount} onChange={load} />
      <NewJobForm templates={data.templates} onCreated={load} />
      {error && <p className="text-sm text-red-600">❌ {error}</p>}
      {data.jobs.length === 0 ? (
        <div className="card border-dashed p-10 text-center text-sm text-muted">
          A fila está vazia. Adicione um vídeo acima (ou pela aba Ideias).
        </div>
      ) : (
        <ul className="space-y-3">
          {data.jobs.map((j) => (
            <JobCard key={j.id} job={j} templates={data.templates} open={open === j.id} onToggle={() => setOpen(open === j.id ? null : j.id)} onChange={load} />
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
    ? { dot: "bg-amber-400", text: "Ligando o worker sozinho… (leva alguns segundos)" }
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
    <div className="card flex flex-wrap items-center gap-3 p-4">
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
  const [format, setFormat] = useState<"long" | "short">("long");
  const [seconds, setSeconds] = useState("45");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const tpl = templates.find((t) => t.id === templateId);

  // o molde traz o próprio formato (longo ou Short) e a duração
  const pickTemplate = (id: number | "") => {
    setTemplateId(id);
    const t = templates.find((x) => x.id === id);
    if (t?.format) setFormat(t.format);
    if (t?.format === "short" && t.shortSeconds) setSeconds(String(t.shortSeconds));
  };

  if (!templates.length)
    return <p className="text-sm text-muted">Crie um molde na aba Moldes antes de produzir.</p>;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!templateId || !topic.trim()) return;
    setBusy(true);
    setMsg(null);
    try {
      await post("/api/jobs", {
        templateId,
        topic,
        targetMinutes: format === "short" ? Math.max(15, Math.min(180, Number(seconds) || 45)) / 60 : minutes ? Number(minutes) : null,
        visualStyle: style || null,
        format,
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
    <form onSubmit={submit} className="card space-y-3 p-4">
      <h2 className="text-sm font-semibold">Novo vídeo</h2>
      <div className="grid gap-3 sm:grid-cols-[1fr_2fr]">
        <select className={input} value={templateId} onChange={(e) => pickTemplate(e.target.value ? Number(e.target.value) : "")} required>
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
        <div className="flex rounded-lg border border-line p-0.5" role="radiogroup" aria-label="Formato">
          {(["long", "short"] as const).map((f) => (
            <button
              key={f}
              type="button"
              role="radio"
              aria-checked={format === f}
              onClick={() => setFormat(f)}
              className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${format === f ? "bg-accent-soft text-accent-ink" : "text-muted hover:text-foreground"}`}
            >
              {f === "long" ? "▭ Vídeo longo" : "▯ Short vertical"}
            </button>
          ))}
        </div>
        {format === "short" ? (
          <label className="flex items-center gap-2">
            Duração (s)
            <input className={`${input} w-24`} type="number" min={15} max={180} step={5} value={seconds} onChange={(e) => setSeconds(e.target.value)} />
          </label>
        ) : (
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
        )}
        <label className="flex items-center gap-2">
          Estilo
          <select className={`${input} w-44`} value={style} onChange={(e) => setStyle(e.target.value)}>
            <option value="">{tpl ? `do molde (${VISUAL_STYLES.find((s) => s.id === tpl.visualStyle)?.label})` : "do molde"}</option>
            {BUILTIN_STYLES.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
        <button className={btn} disabled={busy || !templateId || !topic.trim()}>
          + Adicionar à fila
        </button>
        {msg && <span className="text-muted">{msg}</span>}
      </div>
      <p className="text-xs text-muted">Dica: teste um molde novo primeiro com 2 min antes de mandar um vídeo longo.</p>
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
              : "border-line text-muted";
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

function JobCard({ job, templates, open, onToggle, onChange }: { job: Job; templates: TemplateOpt[]; open: boolean; onToggle: () => void; onChange: () => void }) {
  const [adjust, setAdjust] = useState(false);
  const needsTemplate = !job.templateId && job.status !== "ready";
  const canAdjust = !!job.templateId && job.stepsDone.length === 0 && (job.status === "queued" || job.status === "error");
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
  const makeShort = async () => {
    setBusy(true);
    try {
      await post(`/api/jobs/${job.id}/short`, {});
      onChange();
    } catch (e) {
      alert(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    await deleteVideo(job.id, job.title ?? job.topic ?? job.ideaTitle, setBusy, onChange);
  };

  const st = STATUS[job.status];
  return (
    <li className="card">
      <div className="flex flex-wrap items-start gap-3 p-4">
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-muted">#{job.id}</span>
            <span className={`rounded px-1.5 py-0.5 text-xs ${st.cls}`}>{needsTemplate ? "aguardando molde" : st.label}</span>
            {job.format === "short" && <span className="badge badge-info">▯ Short{job.sourceJobId ? ` de #${job.sourceJobId}` : ""}</span>}
            <h3 className="font-semibold">{job.title ?? job.topic ?? job.ideaTitle ?? "(ideia)"}</h3>
          </div>
          <p className="text-xs text-muted">
            {job.templateName ?? (needsTemplate ? "sem molde" : "molde apagado")}
            {job.title && job.topic ? ` · tema: ${job.topic}` : ""}
            {job.targetMinutes ? (job.format === "short" ? ` · ${Math.round(job.targetMinutes * 60)} s` : ` · ${job.targetMinutes} min`) : ""}
            {job.visualStyle ? ` · estilo ${job.visualStyle}` : ""}
            {job.durationSec ? ` · vídeo de ${fmtDur(job.durationSec)}` : ""}
          </p>
          {!needsTemplate && job.status !== "ready" && job.status !== "cancelled" && (
            <label className="flex flex-wrap items-center gap-2 text-xs text-muted" title="Versão do Claude que faz este vídeo. Vale para as próximas etapas (ex.: refazer o roteiro com outra versão).">
              🤖 Claude:
              <select
                className={`${input} w-auto py-0.5 text-xs`}
                value={job.aiModel ?? ""}
                disabled={busy || job.status === "running"}
                onChange={(e) => act({ action: "model", model: e.target.value || null })}
              >
                <option value="">do molde ({claudeModelLabel(templates.find((t) => t.id === job.templateId)?.aiModel) || "—"})</option>
                {CLAUDE_MODELS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </label>
          )}
          {(job.status === "ready" || job.status === "cancelled") && job.aiModel && <p className="text-xs text-muted">🤖 feito com {claudeModelLabel(job.aiModel)}</p>}
          {needsTemplate ? (
            <ChooseTemplate job={job} templates={templates} onDone={onChange} />
          ) : adjust ? (
            <ChooseTemplate job={job} templates={templates} onDone={() => { setAdjust(false); onChange(); }} onCancel={() => setAdjust(false)} />
          ) : (
            <Stepper job={job} />
          )}
          {job.status === "error" && job.error && <p className="text-sm text-red-600 dark:text-red-400">{job.error}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          {(job.status === "error" || job.status === "cancelled") && (
            <button className={btn} disabled={busy} onClick={() => act({ action: "retry" })}>
              ↻ Tentar de novo
            </button>
          )}
          {canAdjust && !adjust && (
            <button className={btnGhost} disabled={busy} onClick={() => setAdjust(true)} title="Trocar molde, formato, duração ou estilo">
              🎨 Ajustar
            </button>
          )}
          {(job.status === "queued" || job.status === "running") && (
            <button className={btnGhost} disabled={busy} onClick={() => act({ action: "cancel" })}>
              Cancelar
            </button>
          )}
          {job.status === "ready" && job.format !== "short" && (
            <button className={btnGhost} disabled={busy} onClick={makeShort} title="O Claude escolhe o melhor trecho (20–58 s) e o Gênio monta um Short vertical reaproveitando voz e imagens">
              ✂ Fazer Short
            </button>
          )}
          <button className={btnGhost} onClick={onToggle}>
            {open ? "Fechar" : "Detalhes"}
          </button>
          {job.status !== "running" && (
            <button className={`${btnGhost} text-red-600 dark:text-red-400`} disabled={busy} onClick={remove}>
              🗑 Excluir vídeo
            </button>
          )}
        </div>
      </div>

      {open && (
        <div className="space-y-4 border-t p-4 border-line">
          {job.status === "ready" && <RateEdit job={job} />}
          {job.status === "ready" && (
            <video
              controls
              preload="metadata"
              className={`rounded-lg bg-black ${job.format === "short" ? "max-h-[70vh] w-auto max-w-full" : "w-full max-w-3xl"}`}
              src={`/api/jobs/${job.id}/video?v=${job.updatedAt}`}
            />
          )}
          {detail?.summary.angle && (
            <p className="text-sm">
              <span className="font-medium">Ângulo:</span> {detail.summary.angle}
            </p>
          )}
          {detail && (detail.summary.sceneCount != null || detail.summary.imageCount != null) && (
            <p className="text-xs text-muted">
              {detail.summary.sceneCount != null && `${detail.summary.sceneCount} cenas`}
              {detail.summary.imageCount != null && ` · ${detail.summary.imageCount} imagens com crédito`}
              {` · arquivos em data/jobs/${job.id}/`}
            </p>
          )}
          <div className="max-h-80 overflow-y-auto rounded p-3 font-mono text-xs surface-2">
            {!detail ? (
              "Carregando log…"
            ) : (
              detail.logs.map((l) => (
                <div key={l.id} className={l.level === "error" ? "text-red-600" : l.level === "warn" ? "text-amber-700 dark:text-amber-400" : ""}>
                  <span className="text-muted">{localTime(l.createdAt).slice(-8)} </span>
                  {l.step && <span className="text-muted">[{STEP_LABELS[l.step as StepId] ?? l.step}] </span>}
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
            </div>
          )}
        </div>
      )}
    </li>
  );
}
