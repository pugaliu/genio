"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { btn, btnGhost, input } from "@/app/moldes/_components/ui";
import type { WorkerInfo } from "@/lib/jobs";
import { tagsLength } from "@/lib/metadata";
import { STEPS } from "@/lib/steps";
import { ACCENTS, type ThumbOption, type ThumbOptionInput } from "@/lib/thumbnailSchema";
import { THUMBNAIL_PRESETS } from "@/lib/templateSchema";
import type { Video } from "@/lib/videos";
import type { Channel } from "@/lib/channels";
import type { StudioTask } from "@/lib/studio/runner";
import type { Upload } from "@/lib/studio/uploads";
import { QueueBar, ScheduledList, UploadPanel } from "./UploadPanel";
import { deleteVideo } from "@/components/deleteVideo";
import { SceneEditor } from "./SceneEditor";
import { QualityCard } from "./QualityCard";
import { PinComment } from "./PinComment";
import type { QueueItem } from "@/lib/studio/queue";

type ThumbView = ThumbOption & { index: number; selected: boolean; url: string };
type Detail = {
  video: Video;
  thumbnails: ThumbView[];
  images: { scene: string; title: string }[];
  chapters: { start: number; title: string }[];
  limits: { title: number; description: number; tagsTotal: number };
};

const fmtDur = (s: number | null) => (s == null ? "" : `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`);

async function call(url: string, method: string, body?: unknown) {
  const r = await fetch(url, {
    method,
    headers: body instanceof FormData ? undefined : { "Content-Type": "application/json" },
    body: body instanceof FormData ? body : body === undefined ? undefined : JSON.stringify(body),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error ?? `Erro ${r.status}`);
  return j;
}

const STATUS_LABEL: Record<Video["status"], string> = {
  ready: "pronto para agendar",
  queued_upload: "na fila de upload",
  uploading: "enviando",
  awaiting_review: "esperando sua revisão",
  scheduled: "agendado",
  published: "publicado",
  needs_attention: "precisa de atenção",
};

export function UploadList() {
  const [videos, setVideos] = useState<Video[] | null>(null);
  const [worker, setWorker] = useState<WorkerInfo | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [channels, setChannels] = useState<Channel[]>([]);
  const [uploads, setUploads] = useState<Record<number, Upload | null>>({});
  const [task, setTask] = useState<StudioTask | null>(null);
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [queuePaused, setQueuePaused] = useState(false);
  const [tab, setTab] = useState<"todo" | "scheduled">("todo");

  const load = useCallback(() => {
    fetch("/api/videos", { cache: "no-store" })
      .then((r) => r.json())
      .then((d: { videos: Video[]; worker: WorkerInfo; channels: Channel[]; uploads: Record<number, Upload | null>; task: StudioTask | null; queue: QueueItem[]; queuePaused: boolean }) => {
        setQueue(d.queue ?? []);
        setQueuePaused(!!d.queuePaused);
        setVideos(d.videos);
        setWorker(d.worker);
        setChannels(d.channels ?? []);
        setUploads(d.uploads ?? {});
        setTask(d.task ?? null);
        setError(null);
      })
      .catch((e) => setError(String(e)));
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, [load]);

  if (!videos) return <p className="text-sm text-muted">{error ? `❌ ${error}` : "Carregando…"}</p>;
  if (!videos.length)
    return (
      <div className="card border-dashed p-10 text-center text-sm text-muted">
        Nenhum vídeo pronto ainda. Os vídeos aparecem aqui quando terminam na aba Produção.
      </div>
    );

  return (
    <div className="space-y-4">
      <p className="rounded-md p-3 text-xs text-muted surface-2">
        Revise título, descrição, tags e thumbnail; depois escolha canal, visibilidade e data. O Gênio abre o Chrome do canal e preenche tudo no YouTube Studio (um vídeo por vez).
      </p>
      <div className="flex gap-1 border-b text-sm border-line">
        {(["todo", "scheduled"] as const).map((t) => (
          <button key={t} onClick={() => setTab(t)} className={`-mb-px border-b-2 px-3 py-1.5 ${tab === t ? "border-accent font-medium text-accent-ink" : "border-transparent text-muted"}`}>
            {t === "todo" ? `Para enviar (${videos.filter((v) => v.status !== "scheduled" && v.status !== "published").length})` : `Agendados (${videos.filter((v) => v.status === "scheduled" || v.status === "published").length})`}
          </button>
        ))}
      </div>
      {error && <p className="text-sm text-red-600">❌ {error}</p>}
      <QueueBar queue={queue} paused={queuePaused} task={task} readyCount={videos.filter((v) => v.status === "ready").length} onChange={load} />
      {tab === "scheduled" ? (
        <ScheduledList videos={videos} channels={channels} />
      ) : (
        <ul className="space-y-3">
          {videos
            .filter((v) => v.status !== "scheduled" && v.status !== "published")
            .map((v) => (
              <VideoCard key={v.id} video={v} worker={worker} open={open === v.id} onToggle={() => setOpen(open === v.id ? null : v.id)} onChange={load}>
                <UploadPanel video={v} channels={channels} upload={uploads[v.id] ?? null} task={task} queueItem={queue.find((q) => q.videoId === v.id)} onChange={load} />
              </VideoCard>
            ))}
        </ul>
      )}
    </div>
  );
}

function VideoCard({
  video,
  worker,
  open,
  onToggle,
  onChange,
  children,
}: {
  video: Video;
  worker: WorkerInfo | null;
  open: boolean;
  onToggle: () => void;
  onChange: () => void;
  children?: React.ReactNode;
}) {
  // a nota de qualidade (Fase 27) não conta: vídeos antigos sem nota têm o cartão "Avaliar de novo"
  const missing = STEPS.filter((s) => s !== "quality" && !video.jobStepsDone.includes(s));
  const [busy, setBusy] = useState(false);
  const thumbUrl = video.thumbnailPath
    ? `/api/videos/${video.id}/asset?f=${encodeURIComponent("thumbnails/" + video.thumbnailPath.split(/[\\/]/).pop())}&v=${encodeURIComponent(video.updatedAt)}`
    : null;

  const generateMissing = async () => {
    setBusy(true);
    try {
      await call(`/api/videos/${video.id}/regenerate`, "POST", { what: "missing" });
      onChange();
    } catch (e) {
      alert(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <li className="card">
      <div className="flex flex-wrap items-start gap-4 p-4">
        <div className="aspect-video w-48 shrink-0 overflow-hidden rounded surface-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {thumbUrl ? <img src={thumbUrl} alt="thumbnail" className="h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center text-xs text-muted">sem thumbnail</div>}
        </div>
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-muted">job #{video.jobId}</span>
            <span className={`rounded px-1.5 py-0.5 text-xs ${video.status === "needs_attention" ? "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300" : video.status === "awaiting_review" || video.status === "uploading" ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300" : "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300"}`}>{STATUS_LABEL[video.status]}</span>
          </div>
          <h3 className="font-semibold">{video.title ?? video.jobTitle}</h3>
          <p className="text-xs text-muted">
            {video.templateName ?? "molde apagado"} · {fmtDur(video.durationSec)} · {video.tags.length} tags
            {video.titleOptions.length ? ` · ${video.titleOptions.length} opções de título` : ""}
          </p>
          {missing.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-amber-700 dark:text-amber-400">
              <span>Este vídeo foi feito antes da thumbnail/metadados automáticos.</span>
              <button className={btnGhost} disabled={busy} onClick={generateMissing}>
                ✨ Gerar thumbnail e metadados
              </button>
              {worker && !worker.alive && <span>(ligando o worker…)</span>}
            </div>
          )}
          {children}
        </div>
        <div className="flex flex-wrap gap-2">
          <button className={btnGhost} onClick={onToggle}>
            {open ? "Fechar" : "Revisar e editar"}
          </button>
          {video.jobId != null && video.status !== "uploading" && video.status !== "awaiting_review" && (
            <button className={`${btnGhost} text-red-600 dark:text-red-400`} disabled={busy} onClick={() => deleteVideo(video.jobId!, video.title ?? video.jobTitle, setBusy, onChange)}>
              🗑 Excluir vídeo
            </button>
          )}
        </div>
      </div>
      {open && <VideoEditor videoId={video.id} worker={worker} onChange={onChange} />}
    </li>
  );
}

// ───────────────────────── editor ─────────────────────────

function Counter({ n, max }: { n: number; max: number }) {
  return <span className={`text-xs ${n > max ? "text-red-600" : "text-muted"}`}>{n}/{max}</span>;
}

function VideoEditor({ videoId, worker, onChange }: { videoId: number; worker: WorkerInfo | null; onChange: () => void }) {
  const [d, setD] = useState<Detail | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [tagsText, setTagsText] = useState("");
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const apply = useCallback((det: Detail, resetFields: boolean) => {
    setD(det);
    if (resetFields) {
      setTitle(det.video.title ?? "");
      setDescription(det.video.description ?? "");
      setTagsText(det.video.tags.join(", "));
      setDirty(false);
    }
  }, []);

  const load = useCallback(
    async (resetFields: boolean) => {
      const r = await fetch(`/api/videos/${videoId}`, { cache: "no-store" });
      if (r.ok) apply((await r.json()) as Detail, resetFields);
    },
    [videoId, apply],
  );

  useEffect(() => {
    let alive = true;
    fetch(`/api/videos/${videoId}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((det: Detail | null) => {
        if (alive && det) apply(det, true);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [videoId, apply]);

  if (!d) return <div className="border-t p-4 text-sm border-line text-muted">Carregando…</div>;
  const v = d.video;
  const editable = v.status === "ready" || v.status === "needs_attention";
  const tags = tagsText.split(",").map((t) => t.trim()).filter(Boolean);

  const save = async () => {
    setSaving(true);
    setMsg(null);
    try {
      await call(`/api/videos/${videoId}`, "PATCH", { title, description, tags });
      await load(true);
      onChange();
      setMsg("✔ Salvo.");
    } catch (e) {
      setMsg(`❌ ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setSaving(false);
    }
  };

  const regenerate = async (what: "thumbnail" | "metadata") => {
    const txt =
      what === "thumbnail"
        ? "Pedir ao Claude novas thumbnails? As atuais (e os títulos/descrição, que vêm depois) serão substituídos."
        : "Pedir ao Claude novos títulos, descrição e tags? Suas edições de texto serão substituídas.";
    if (!confirm(txt)) return;
    try {
      await call(`/api/videos/${videoId}/regenerate`, "POST", { what });
      onChange();
    } catch (e) {
      alert(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <div className="grid gap-6 border-t p-4 lg:grid-cols-2 border-line">
      <div className="space-y-4">
        <video controls preload="metadata" className="w-full rounded bg-black" src={`/api/jobs/${v.jobId}/video`} />

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium">Título</span>
            <Counter n={title.length} max={d.limits.title} />
          </div>
          <input
            className={input}
            value={title}
            disabled={!editable}
            onChange={(e) => {
              setTitle(e.target.value);
              setDirty(true);
            }}
          />
          {v.titleOptions.length > 0 && (
            <div className="space-y-1">
              <span className="text-xs text-muted">Opções do Claude (clique para usar):</span>
              {v.titleOptions.map((t, i) => (
                <button
                  key={i}
                  disabled={!editable}
                  onClick={() => {
                    setTitle(t);
                    setDirty(true);
                  }}
                  className={`block w-full rounded border px-2 py-1 text-left text-sm ${t === title ? "border-accent bg-accent-soft" : "hover:bg-surface-2 border-line"}`}
                >
                  {i + 1}. {t}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium">Descrição</span>
            <Counter n={description.length} max={d.limits.description} />
          </div>
          <textarea
            className={`${input} h-72 font-mono text-xs`}
            value={description}
            disabled={!editable}
            onChange={(e) => {
              setDescription(e.target.value);
              setDirty(true);
            }}
          />
          <div className="flex flex-wrap items-center gap-2">
            <p className="flex-1 text-xs text-muted">Inclui o link do produto, os capítulos (tempos das cenas) e os créditos das imagens. Mantenha os capítulos começando em 0:00.</p>
            <button
              className="text-xs underline disabled:opacity-50"
              disabled={!editable}
              title="Sem Claude: usa o texto de abertura salvo, os capítulos, o produto atual do molde e os créditos"
              onClick={async () => {
                if (!confirm("Remontar a descrição? Suas edições na descrição serão substituídas (o título e as tags não mudam).")) return;
                try {
                  await call(`/api/videos/${videoId}/regenerate`, "POST", { what: "description" });
                  const r = await fetch(`/api/videos/${videoId}`, { cache: "no-store" });
                  const det = (await r.json()) as Detail;
                  setD(det);
                  setDescription(det.video.description ?? "");
                  setMsg("✔ Descrição remontada.");
                } catch (e) {
                  alert(e instanceof Error ? e.message : String(e));
                }
              }}
            >
              ↻ Remontar descrição
            </button>
          </div>
        </div>

        <PinComment videoId={videoId} videoStatus={v.status} />

        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium">Tags (separadas por vírgula)</span>
            <Counter n={tagsLength(tags)} max={d.limits.tagsTotal} />
          </div>
          <textarea
            className={`${input} h-24 text-xs`}
            value={tagsText}
            disabled={!editable}
            onChange={(e) => {
              setTagsText(e.target.value);
              setDirty(true);
            }}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button className={btn} disabled={!editable || !dirty || saving} onClick={save}>
            {saving ? "Salvando…" : "Salvar textos"}
          </button>
          {dirty && (
            <button className={btnGhost} onClick={() => load(true)}>
              Desfazer
            </button>
          )}
          <button className={btnGhost} disabled={!editable} onClick={() => regenerate("metadata")} title="Gasta uma chamada curta do Claude">
            ✨ Novos títulos/descrição
          </button>
          {msg && <span className="text-sm">{msg}</span>}
        </div>
        {worker && !worker.alive && <p className="text-xs text-amber-700 dark:text-amber-400">Para gerar de novo com o Claude, o worker precisa estar ligado (npm run worker).</p>}
      </div>

      <Thumbnails detail={d} editable={editable} reload={() => load(false).then(onChange)} onRegenerate={() => regenerate("thumbnail")} />

      <div className="lg:col-span-2">
        <QualityCard videoId={videoId} />
      </div>

      <div className="lg:col-span-2">
        <SceneEditor videoId={videoId} onRerender={onChange} />
      </div>
    </div>
  );
}

// ───────────────────────── thumbnails ─────────────────────────

function Thumbnails({ detail, editable, reload, onRegenerate }: { detail: Detail; editable: boolean; reload: () => Promise<void> | void; onRegenerate: () => void }) {
  const v = detail.video;
  const [editing, setEditing] = useState<number | null>(null); // índice; -1 = nova
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const act = async (body: unknown) => {
    setBusy(true);
    try {
      await call(`/api/videos/${v.id}/thumbnail`, "POST", body);
      await reload();
    } catch (e) {
      alert(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const upload = async (f: File) => {
    const fd = new FormData();
    fd.append("file", f);
    await act(fd);
  };

  const base = editing != null ? (editing >= 0 ? detail.thumbnails[editing] : detail.thumbnails.find((t) => !t.custom)) : null;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium">Thumbnail</span>
        <span className="text-xs text-muted">1280×720, clique para escolher</span>
      </div>
      {detail.thumbnails.length === 0 && <p className="text-sm text-muted">Sem thumbnails ainda.</p>}
      <div className="grid grid-cols-2 gap-3">
        {detail.thumbnails.map((t) => (
          <div key={t.file} className={`overflow-hidden rounded border-2 ${t.selected ? "border-blue-500" : "border-transparent"}`}>
            <button className="block w-full" disabled={!editable || busy} onClick={() => !t.selected && act({ action: "select", index: t.index })}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={t.url} alt={t.text} className="aspect-video w-full object-cover" />
            </button>
            <div className="flex items-center gap-1 px-2 py-1 text-xs surface-2">
              <span className="flex-1 truncate">
                {t.selected ? "✔ " : ""}
                {t.custom ? "imagem enviada" : `${t.preset} · “${t.text}”`}
              </span>
              {editable && !t.custom && (
                <button className="underline" disabled={busy} onClick={() => setEditing(t.index)}>
                  editar
                </button>
              )}
              {editable && detail.thumbnails.length > 1 && (
                <button className="text-red-600 underline" disabled={busy} onClick={() => confirm("Apagar esta opção?") && act({ action: "remove", index: t.index })}>
                  apagar
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
      {editable && (
        <div className="flex flex-wrap gap-2">
          {detail.thumbnails.some((t) => !t.custom) && (
            <button className={btnGhost} disabled={busy} onClick={() => setEditing(-1)}>
              + Nova variação
            </button>
          )}
          <button className={btnGhost} disabled={busy} onClick={() => fileRef.current?.click()}>
            ⬆ Enviar imagem própria
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) upload(f);
            }}
          />
          <button className={btnGhost} disabled={busy} onClick={onRegenerate} title="Gasta uma chamada curta do Claude">
            ✨ Novas thumbnails (Claude)
          </button>
        </div>
      )}
      {busy && <p className="text-xs text-muted">Trabalhando… (renderizar leva de 5 s a 1 min)</p>}
      {editing != null && (
        <ThumbEditor
          key={editing}
          videoId={v.id}
          index={editing}
          initial={base ?? null}
          images={detail.images}
          onClose={() => setEditing(null)}
          onDone={async () => {
            setEditing(null);
            await reload();
          }}
        />
      )}
    </div>
  );
}

const BLANK: ThumbOptionInput = {
  preset: "impacto",
  text: "",
  highlight: "",
  subText: "",
  bigNumber: "",
  leftLabel: "",
  rightLabel: "",
  accent: ACCENTS[0],
  imageScene: null,
  image2Scene: null,
};

function ThumbEditor({
  videoId,
  index,
  initial,
  images,
  onClose,
  onDone,
}: {
  videoId: number;
  index: number;
  initial: ThumbOptionInput | null;
  images: { scene: string; title: string }[];
  onClose: () => void;
  onDone: () => Promise<void>;
}) {
  const pick = (o: ThumbOptionInput | null): ThumbOptionInput =>
    o
      ? {
          preset: o.preset,
          text: o.text,
          highlight: o.highlight,
          subText: o.subText,
          bigNumber: o.bigNumber,
          leftLabel: o.leftLabel,
          rightLabel: o.rightLabel,
          accent: o.accent,
          imageScene: o.imageScene,
          image2Scene: o.image2Scene,
        }
      : BLANK;
  const [o, setO] = useState<ThumbOptionInput>(pick(initial));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [pickFor, setPickFor] = useState<"imageScene" | "image2Scene" | null>(null);
  const set = <K extends keyof ThumbOptionInput>(k: K, val: ThumbOptionInput[K]) => setO((p) => ({ ...p, [k]: val }));
  const imgUrl = (scene: string | null) => (scene ? `/api/videos/${videoId}/asset?f=${encodeURIComponent(`images/${scene}.jpg`)}` : null);

  const render = async () => {
    setBusy(true);
    setErr(null);
    try {
      await call(`/api/videos/${videoId}/thumbnail`, "POST", { action: "render", index, option: o });
      await onDone();
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const field = (label: string, k: "text" | "highlight" | "subText" | "bigNumber" | "leftLabel" | "rightLabel", max: number, hint?: string) => (
    <label className="block text-xs">
      <span className="mb-0.5 block font-medium">
        {label} {hint && <span className="font-normal text-muted">— {hint}</span>}
      </span>
      <input className={input} maxLength={max} value={o[k]} onChange={(e) => set(k, e.target.value)} />
    </label>
  );

  return (
    <div className="card space-y-3 p-3">
      <div className="flex items-center justify-between">
        <span className="text-sm font-semibold">{index >= 0 ? `Editar opção ${index + 1}` : "Nova variação"}</span>
        <button className="text-xs underline" onClick={onClose}>
          fechar
        </button>
      </div>
      <label className="block text-xs">
        <span className="mb-0.5 block font-medium">Layout</span>
        <select className={input} value={o.preset} onChange={(e) => set("preset", e.target.value as ThumbOptionInput["preset"])}>
          {THUMBNAIL_PRESETS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label} — {p.hint}
            </option>
          ))}
        </select>
      </label>
      {field("Texto grande", "text", 60, "2 a 5 palavras")}
      {field("Palavras em destaque", "highlight", 40, "copie do texto acima")}
      {field("Etiqueta", "subText", 30, "opcional")}
      {o.preset === "numero" && field("Número grande", "bigNumber", 12, "ex.: 97%")}
      {o.preset === "comparacao" && (
        <div className="grid grid-cols-2 gap-2">
          {field("Rótulo esquerdo", "leftLabel", 24)}
          {field("Rótulo direito", "rightLabel", 24)}
        </div>
      )}
      <div className="text-xs">
        <span className="mb-1 block font-medium">Cor de destaque</span>
        <div className="flex gap-2">
          {ACCENTS.map((c) => (
            <button
              key={c}
              title={c}
              onClick={() => set("accent", c)}
              className={`h-7 w-7 rounded-full border-2 ${o.accent === c ? "border-blue-500" : "border-line"}`}
              style={{ background: c }}
            />
          ))}
        </div>
      </div>
      <div className="flex flex-wrap gap-3 text-xs">
        {(["imageScene", ...(o.preset === "comparacao" ? ["image2Scene"] : [])] as ("imageScene" | "image2Scene")[]).map((k) => (
          <div key={k}>
            <span className="mb-1 block font-medium">{k === "imageScene" ? (o.preset === "comparacao" ? "Imagem esquerda" : "Imagem de fundo") : "Imagem direita"}</span>
            <button onClick={() => setPickFor(pickFor === k ? null : k)} className="block w-40 overflow-hidden rounded border border-line">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {o[k] ? <img src={imgUrl(o[k])!} alt="" className="aspect-video w-full object-cover" /> : <div className="flex aspect-video items-center justify-center text-muted">escolher</div>}
            </button>
          </div>
        ))}
      </div>
      {pickFor && (
        <div className="max-h-64 overflow-y-auto rounded border p-2 border-line">
          <div className="grid grid-cols-4 gap-2">
            {images.map((im) => (
              <button
                key={im.scene}
                title={`${im.scene}: ${im.title}`}
                onClick={() => {
                  set(pickFor, im.scene);
                  setPickFor(null);
                }}
                className={`overflow-hidden rounded border-2 ${o[pickFor] === im.scene ? "border-blue-500" : "border-transparent"}`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={imgUrl(im.scene)!} alt={im.title} loading="lazy" className="aspect-video w-full object-cover" />
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="flex items-center gap-2">
        <button className={btn} disabled={busy || !o.text.trim()} onClick={render}>
          {busy ? "Renderizando…" : "Renderizar"}
        </button>
        {err && <span className="text-xs text-red-600">❌ {err}</span>}
      </div>
    </div>
  );
}
