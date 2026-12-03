"use client";

// "Aprender estilo" (Fase 12): prints de um vídeo de referência → o Claude cria um estilo novo → prévia de 20 s →
// o dono aprova (o estilo aparece em Moldes → Estilo de edição), pede um ajuste por escrito, ajusta à mão ou apaga.
import { useCallback, useEffect, useState } from "react";
import { PageHeader } from "@/components/EmptyTab";
import {
  DECORATIONS,
  LEARNED_BACKGROUNDS,
  LEARNED_FONTS,
  PHOTO_FILTERS,
  PHOTO_FRAMES,
  PHOTO_MOTIONS,
  TEXT_ANIMATIONS,
  TEXT_BOXES,
  type LearnedStyleSpec,
} from "@/remotion/learned";
import { btn, btnGhost, Field, input, Section } from "../_components/ui";

type Preview = { status: "none" | "rendering" | "ready" | "error"; error?: string; updatedAt?: string; vertical?: boolean };
type Learned = {
  id: number;
  name: string;
  description: string;
  spec: LearnedStyleSpec;
  edit: { pace: number; transition: string; zoom: string; textMix: string };
  status: "draft" | "approved";
  sourceDir: string | null;
  notes: string;
  createdAt: string;
  preview: Preview;
  usedBy: { id: number; name: string }[];
};

/** Reduz o print no navegador (máx. 1600 px) antes de enviar. */
async function shrink(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, fail) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => fail(new Error(`Não consegui abrir ${file.name}.`));
      i.src = url;
    });
    const k = Math.min(1, 1600 / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = Math.round(img.width * k);
    c.height = Math.round(img.height * k);
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", 0.88);
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, { cache: "no-store", ...init, headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) } });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error ?? `HTTP ${r.status}`);
  return d as T;
}

function useElapsed(running: boolean) {
  const [s, setS] = useState(0);
  useEffect(() => {
    if (!running) return;
    const t0 = Date.now();
    Promise.resolve().then(() => setS(0));
    const t = setInterval(() => setS(Math.round((Date.now() - t0) / 1000)), 1000);
    return () => clearInterval(t);
  }, [running]);
  return s;
}

export default function AprenderEstiloPage() {
  const [styles, setStyles] = useState<Learned[]>([]);
  const [inbox, setInbox] = useState("");
  const [folders, setFolders] = useState<{ name: string; prints: number }[]>([]);
  const [name, setName] = useState("");
  const [dir, setDir] = useState("");
  const [hint, setHint] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const elapsed = useElapsed(running);

  const load = useCallback(
    () =>
      api<{ styles: Learned[]; inbox: string; folders: { name: string; prints: number }[] }>("/api/learned-styles").then((d) => {
        setStyles(d.styles);
        setInbox(d.inbox);
        setFolders(d.folders);
      }),
    [],
  );
  useEffect(() => {
    api<{ styles: Learned[]; inbox: string; folders: { name: string; prints: number }[] }>("/api/learned-styles")
      .then((d) => {
        setStyles(d.styles);
        setInbox(d.inbox);
        setFolders(d.folders);
      })
      .catch((e) => setError(String(e)));
  }, []);
  // enquanto alguma prévia renderiza, atualiza a cada 3 s
  const anyRendering = styles.some((s) => s.preview.status === "rendering");
  useEffect(() => {
    if (!anyRendering) return;
    const t = setInterval(() => load().catch(() => {}), 3000);
    return () => clearInterval(t);
  }, [anyRendering, load]);

  async function learn(e: React.FormEvent) {
    e.preventDefault();
    setRunning(true);
    setError(null);
    setWarning(null);
    try {
      const images = files.length ? await Promise.all(files.slice(0, 20).map(shrink)) : [];
      const d = await api<{ style: Learned; warning: string | null }>("/api/learned-styles", {
        method: "POST",
        body: JSON.stringify({ name, hint, dir: images.length ? "" : dir, images }),
      });
      setWarning(d.warning);
      setFiles([]);
      setName("");
      setHint("");
      await api(`/api/learned-styles/${d.style.id}/preview`, { method: "POST", body: JSON.stringify({}) });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setRunning(false);
    }
  }

  return (
    <div>
      <PageHeader
        title="🎓 Aprender estilo"
        description="Coloque de 5 a 10 prints de um vídeo de referência numa pasta. O Claude olha os prints e cria um estilo visual novo (só o jeito: cores, molduras, letras, texturas). Você vê uma prévia de 20 s e aprova."
      />

      <form onSubmit={learn} className="max-w-3xl space-y-4">
        <Section title="1. Os prints">
          <ol className="mb-3 list-decimal space-y-1 pl-5 text-sm text-muted">
            <li>Abra o vídeo de referência e tire 5 a 10 prints de momentos diferentes (tecla Print Screen ou Win+Shift+S), em tela cheia.</li>
            <li>
              Salve numa pasta dentro de <code className="text-xs">{inbox || "data\\aprender-estilo"}</code> (ex.: <code className="text-xs">…\aprender-estilo\meu-estilo</code>) — ou escolha os arquivos aqui embaixo.
            </li>
          </ol>
          {folders.length > 0 && (
            <div className="mb-3 flex flex-wrap gap-2">
              {folders.map((f) => (
                <button
                  key={f.name}
                  type="button"
                  onClick={() => {
                    setDir(f.name);
                    setFiles([]);
                  }}
                  className={`chip ${dir === f.name && !files.length ? "ring-2 ring-accent/50" : ""}`}
                >
                  📁 {f.name} · {f.prints} print(s)
                </button>
              ))}
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Pasta dos prints" hint="Nome da subpasta de aprender-estilo ou o caminho completo (C:\…).">
              <input className={input} value={dir} onChange={(e) => setDir(e.target.value)} placeholder="meu-estilo" disabled={files.length > 0} />
            </Field>
            <Field label="…ou escolha os arquivos" hint={files.length ? `${files.length} imagem(ns) escolhida(s)` : "JPG ou PNG, 5 a 10 imagens."}>
              <input className={input} type="file" accept="image/png,image/jpeg,image/webp" multiple onChange={(e) => setFiles(Array.from(e.target.files ?? []))} />
            </Field>
          </div>
        </Section>
        <Section title="2. Detalhes (opcional)">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Nome do estilo" hint="Se deixar vazio, o Claude dá um nome.">
              <input className={input} value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="Ex.: Neon anos 80" />
            </Field>
            <Field label="O que você gostou nesse vídeo?" hint="Ajuda o Claude a focar no que importa.">
              <textarea className={input} rows={2} value={hint} onChange={(e) => setHint(e.target.value)} maxLength={1500} placeholder="Ex.: as fotos com borda branca e o fundo de papel" />
            </Field>
          </div>
        </Section>
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" className={btn} disabled={running || (!dir.trim() && !files.length)}>
            {running ? `Olhando os prints… ${elapsed} s` : "🎓 Aprender estilo"}
          </button>
          <span className="text-xs text-muted">Gasta 1 chamada ao Claude. A prévia de 20 s é feita no seu PC (sem Claude), leva 1–3 min.</span>
        </div>
        {error && <p className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800 dark:border-red-800 dark:bg-red-950 dark:text-red-200">{error}</p>}
        {warning && <p className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">{warning}</p>}
      </form>

      <h2 className="mb-3 mt-10 text-lg font-semibold">Estilos aprendidos</h2>
      {styles.length === 0 && <p className="text-sm text-muted">Nenhum ainda.</p>}
      <div className="grid gap-5 lg:grid-cols-2">
        {styles.map((s) => (
          <StyleCard key={s.id} s={s} reload={load} />
        ))}
      </div>
    </div>
  );
}

function StyleCard({ s, reload }: { s: Learned; reload: () => Promise<void> }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [feedback, setFeedback] = useState("");
  const [vertical, setVertical] = useState(!!s.preview.vertical);
  const [spec, setSpec] = useState<LearnedStyleSpec>(s.spec);
  const [manual, setManual] = useState(false);
  const elapsed = useElapsed(busy === "refine");

  async function run(label: string, fn: () => Promise<unknown>) {
    setBusy(label);
    setErr(null);
    try {
      await fn();
      await reload();
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  }
  const preview = (v = vertical) => api(`/api/learned-styles/${s.id}/preview`, { method: "POST", body: JSON.stringify({ vertical: v }) });
  const patch = (body: object) => api(`/api/learned-styles/${s.id}`, { method: "PATCH", body: JSON.stringify(body) });
  const setP = <K extends keyof LearnedStyleSpec>(k: K, v: LearnedStyleSpec[K]) => setSpec((p) => ({ ...p, [k]: v }));
  const q = encodeURIComponent(s.preview.updatedAt ?? "");

  return (
    <div className="card overflow-hidden">
      <div className={`relative bg-black ${s.preview.vertical ? "mx-auto aspect-[9/16] max-h-[520px]" : "aspect-video"}`}>
        {s.preview.status === "ready" ? (
          <video key={q} src={`/api/learned-styles/${s.id}/preview?file=mp4&v=${q}`} poster={`/api/learned-styles/${s.id}/preview?file=jpg&v=${q}`} controls loop muted playsInline className="h-full w-full object-contain" />
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-2 p-4 text-center text-sm text-white/80">
            {s.preview.status === "rendering" ? (
              <>
                <span className="animate-pulse">🎞️ Gerando a prévia de 20 s…</span>
                <span className="text-xs text-white/60">Feita no seu PC, sem gastar o Claude. Leva 1–3 min.</span>
              </>
            ) : s.preview.status === "error" ? (
              <span className="text-red-300">A prévia falhou: {s.preview.error}</span>
            ) : (
              <span>Sem prévia ainda.</span>
            )}
          </div>
        )}
        <span className={`badge absolute left-2 top-2 ${s.status === "approved" ? "badge-ok" : "badge-warn"}`}>{s.status === "approved" ? "✓ aprovado" : "rascunho"}</span>
      </div>
      <div className="space-y-3 p-4">
        <div>
          <h3 className="font-semibold">{s.name}</h3>
          <p className="mt-1 text-sm text-muted">{s.description}</p>
          {s.notes && <p className="mt-1 text-xs text-muted">ℹ️ {s.notes}</p>}
          <p className="mt-1 text-xs text-muted">
            Edição sugerida: ritmo {s.edit.pace}/5 · {s.edit.transition} · zoom {s.edit.zoom} · texto {s.edit.textMix}
            {s.usedBy.length > 0 && <> · usado em {s.usedBy.map((t) => t.name).join(", ")}</>}
          </p>
          <div className="mt-2 flex gap-1">
            {Object.entries(s.spec.palette).map(([k, c]) => (
              <span key={k} title={k} className="h-5 w-5 rounded border border-line" style={{ background: c }} />
            ))}
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {s.status === "draft" ? (
            <button className={btn} disabled={!!busy || s.preview.status !== "ready"} title={s.preview.status !== "ready" ? "Veja a prévia antes de aprovar" : ""} onClick={() => run("approve", () => patch({ status: "approved" }))}>
              ✅ Aprovar
            </button>
          ) : (
            <button className={btnGhost} disabled={!!busy} onClick={() => run("draft", () => patch({ status: "draft" }))}>
              Voltar para rascunho
            </button>
          )}
          <button className={btnGhost} disabled={!!busy || s.preview.status === "rendering"} onClick={() => run("preview", () => preview())}>
            🎞️ Gerar prévia de novo
          </button>
          <label className="flex items-center gap-1 text-xs text-muted">
            <input type="checkbox" checked={vertical} onChange={(e) => setVertical(e.target.checked)} /> como Short (vertical)
          </label>
          <button className={btnGhost} disabled={!!busy} onClick={() => {
              setSpec(s.spec);
              setManual((m) => !m);
            }}>
            🎨 Ajustar à mão
          </button>
          <button
            className={btnGhost}
            disabled={!!busy}
            onClick={() => {
              const n = prompt("Novo nome do estilo:", s.name);
              if (n && n.trim().length >= 2) run("rename", () => patch({ name: n.trim() }));
            }}
          >
            Renomear
          </button>
          <button className={btnGhost} disabled={!!busy} onClick={() => confirm(`Apagar o estilo “${s.name}”?`) && run("delete", () => api(`/api/learned-styles/${s.id}`, { method: "DELETE" }))}>
            🗑️ Apagar
          </button>
        </div>

        <div className="flex gap-2">
          <input className={input} value={feedback} onChange={(e) => setFeedback(e.target.value)} placeholder="Pedir ajuste: ex. fundo mais escuro, fotos sem moldura, letras maiores…" maxLength={1500} />
          <button
            className={btnGhost}
            disabled={!!busy || feedback.trim().length < 3}
            onClick={() =>
              run("refine", async () => {
                await api(`/api/learned-styles/${s.id}/refine`, { method: "POST", body: JSON.stringify({ feedback }) });
                setFeedback("");
                await preview();
              })
            }
          >
            {busy === "refine" ? `Ajustando… ${elapsed} s` : "✏️ Ajustar"}
          </button>
        </div>
        <p className="text-xs text-muted">O ajuste por escrito gasta 1 chamada ao Claude e gera uma prévia nova. Ajustar à mão não gasta nada.</p>

        {manual && (
          <div className="space-y-3 rounded-lg border border-line p-3">
            <div className="flex flex-wrap gap-3">
              {(Object.keys(spec.palette) as (keyof LearnedStyleSpec["palette"])[]).map((k) => (
                <label key={k} className="flex flex-col items-center text-[11px] text-muted">
                  <input type="color" value={spec.palette[k]} onChange={(e) => setP("palette", { ...spec.palette, [k]: e.target.value })} />
                  {{ background: "fundo", surface: "caixas", text: "texto", accent: "destaque", accent2: "destaque 2" }[k]}
                </label>
              ))}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Sel label="Fundo" value={spec.background} options={LEARNED_BACKGROUNDS} onChange={(v) => setP("background", v as LearnedStyleSpec["background"])} />
              <Sel label="Fonte dos títulos" value={spec.headingFont} options={LEARNED_FONTS} onChange={(v) => setP("headingFont", v as LearnedStyleSpec["headingFont"])} />
              <Sel label="Fonte do texto" value={spec.bodyFont} options={LEARNED_FONTS} onChange={(v) => setP("bodyFont", v as LearnedStyleSpec["bodyFont"])} />
              <Sel label="Moldura das fotos" value={spec.photo.frame} options={PHOTO_FRAMES} onChange={(v) => setP("photo", { ...spec.photo, frame: v as LearnedStyleSpec["photo"]["frame"] })} />
              <Sel label="Filtro das fotos" value={spec.photo.filter} options={PHOTO_FILTERS} onChange={(v) => setP("photo", { ...spec.photo, filter: v as LearnedStyleSpec["photo"]["filter"] })} />
              <Sel label="Movimento das fotos" value={spec.photo.motion} options={PHOTO_MOTIONS} onChange={(v) => setP("photo", { ...spec.photo, motion: v as LearnedStyleSpec["photo"]["motion"] })} />
              <Sel label="Caixa do texto" value={spec.text.box} options={TEXT_BOXES} onChange={(v) => setP("text", { ...spec.text, box: v as LearnedStyleSpec["text"]["box"] })} />
              <Sel label="Animação do texto" value={spec.text.animation} options={TEXT_ANIMATIONS} onChange={(v) => setP("text", { ...spec.text, animation: v as LearnedStyleSpec["text"]["animation"] })} />
              <Sel label="Enfeites" value={spec.decoration} options={DECORATIONS} onChange={(v) => setP("decoration", v as LearnedStyleSpec["decoration"])} />
              <Field label={`Quadros por segundo: ${spec.stepFps}`} hint="30 = fluido; 8–12 = quadro a quadro.">
                <input type="range" min={6} max={30} value={spec.stepFps} onChange={(e) => setP("stepFps", Number(e.target.value))} className="w-full" />
              </Field>
            </div>
            <div className="flex flex-wrap gap-4 text-xs">
              {(
                [
                  ["grain", "Grão de filme"],
                  ["scanlines", "Linhas de TV"],
                  ["flicker", "Brilho piscando"],
                  ["lightLeak", "Vazamento de luz"],
                ] as const
              ).map(([k, l]) => (
                <label key={k} className="flex items-center gap-1">
                  <input type="checkbox" checked={spec.overlays[k]} onChange={(e) => setP("overlays", { ...spec.overlays, [k]: e.target.checked })} /> {l}
                </label>
              ))}
              <label className="flex items-center gap-1">
                <input type="checkbox" checked={spec.uppercase} onChange={(e) => setP("uppercase", e.target.checked)} /> Títulos em MAIÚSCULAS
              </label>
              <label className="flex items-center gap-1">
                <input type="checkbox" checked={spec.photo.shadow} onChange={(e) => setP("photo", { ...spec.photo, shadow: e.target.checked })} /> Sombra nas fotos
              </label>
            </div>
            <button
              className={btn}
              disabled={!!busy}
              onClick={() =>
                run("save", async () => {
                  await patch({ spec });
                  await preview();
                  setManual(false);
                })
              }
            >
              Salvar e gerar prévia
            </button>
          </div>
        )}

        <details className="text-xs text-muted">
          <summary className="cursor-pointer">Prints usados</summary>
          <div className="mt-2 space-y-2">
            {[1, 2].map((n) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={n} src={`/api/learned-styles/${s.id}/preview?file=prints-${n}`} alt="" className="w-full rounded" onError={(e) => ((e.target as HTMLImageElement).style.display = "none")} />
            ))}
            {s.sourceDir && <p>Pasta: {s.sourceDir}</p>}
          </div>
        </details>
        {err && <p className="text-sm text-red-600">{err}</p>}
      </div>
    </div>
  );
}

function Sel({ label, value, options, onChange }: { label: string; value: string; options: readonly { id: string; label: string }[]; onChange: (v: string) => void }) {
  return (
    <Field label={label}>
      <select className={input} value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.label}
          </option>
        ))}
      </select>
    </Field>
  );
}
