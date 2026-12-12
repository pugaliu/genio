"use client";

// Aba Produtos (Fase 13): ideias → sumário (aprovar) → capítulos escritos pelo worker → vendas → PDF/capa/mockup.
import { useCallback, useEffect, useState } from "react";
import {
  chapterToText,
  chapterWords,
  COVER_LAYOUTS,
  infoKind,
  INFO_KINDS,
  type InfoDesign,
  type InfoIdea,
  type InfoOutline,
  type Infoproduct,
  type InfoSales,
} from "@/lib/infoproductSchema";

type TemplateLite = { id: number; name: string; language: string; niche: string; productName: string; productUrl: string; infoproductId: number | null };
type ListResp = { products: Infoproduct[]; templates: TemplateLite[]; ideas: InfoIdea[]; worker: { alive: boolean; pausedUntil: string | null } };
type OneResp = { product: Infoproduct; stale: boolean; worker: { alive: boolean; pausedUntil: string | null; queueRunning: boolean; busyJob: number | null } };

const STATUS: Record<Infoproduct["status"], [string, string]> = {
  idea: ["Ideia", "badge-muted"],
  outline: ["Sumário para aprovar", "badge-warn"],
  writing: ["Escrevendo", "badge-info"],
  building: ["Gerando arquivos", "badge-info"],
  ready: ["Pronto", "badge-ok"],
  error: ["Parou", "badge-bad"],
};

async function api<T>(url: string, body?: unknown, method = body ? "POST" : "GET"): Promise<T> {
  const r = await fetch(url, { method, cache: "no-store", headers: body ? { "Content-Type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((d as { error?: string }).error ?? `Erro ${r.status}`);
  return d as T;
}

const lines = (s: string) => s.split("\n").map((x) => x.trim()).filter(Boolean);

export function ProdutosView() {
  const [data, setData] = useState<ListResp | null>(null);
  const [templateId, setTemplateId] = useState<number | null>(null);
  const [hint, setHint] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<number | null>(null);

  const load = useCallback(async (tid: number | null) => {
    try {
      const d = await api<ListResp>(`/api/products${tid ? `?templateId=${tid}` : ""}`);
      setData(d);
      if (tid == null && d.templates.length) setTemplateId((cur) => cur ?? d.templates[0].id);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, []);

  useEffect(() => {
    let alive = true;
    api<ListResp>(`/api/products${templateId ? `?templateId=${templateId}` : ""}`)
      .then((d) => {
        if (!alive) return;
        setData(d);
        if (templateId == null && d.templates.length) setTemplateId(d.templates[0].id);
      })
      .catch((e) => alive && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      alive = false;
    };
  }, [templateId]);

  const suggest = async () => {
    if (!templateId) return;
    setBusy("suggest");
    setError(null);
    try {
      const d = await api<{ ideas: InfoIdea[] }>("/api/products", { action: "suggest", templateId, hint });
      setData((cur) => (cur ? { ...cur, ideas: d.ideas } : cur));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const choose = async (idea: InfoIdea) => {
    setBusy(`create-${idea.title}`);
    setError(null);
    try {
      const d = await api<{ product: Infoproduct }>("/api/products", { action: "create", templateId, idea });
      await load(templateId);
      setOpenId(d.product.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  if (!data) return <p className="text-sm text-muted">{error ?? "Carregando…"}</p>;
  if (openId) return <ProductDetail id={openId} templates={data.templates} onBack={() => (setOpenId(null), void load(templateId))} />;

  return (
    <div className="space-y-6">
      {error && <p className="rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-600">{error}</p>}
      <section className="card p-4">
        <h2 className="font-semibold">✨ Novo produto a partir de um molde</h2>
        {!data.templates.length ? (
          <p className="mt-2 text-sm text-muted">Crie um molde primeiro (aba Moldes): as ideias combinam com o nicho e o público do canal.</p>
        ) : (
          <>
            <div className="mt-3 flex flex-wrap items-end gap-2">
              <label className="text-sm">
                <span className="mb-1 block font-medium">Molde</span>
                <select className="field py-1.5" value={templateId ?? ""} onChange={(e) => setTemplateId(Number(e.target.value))}>
                  {data.templates.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                      {t.niche ? ` — ${t.niche}` : ""}
                    </option>
                  ))}
                </select>
              </label>
              <label className="min-w-64 flex-1 text-sm">
                <span className="mb-1 block font-medium">Pedido (opcional)</span>
                <input className="field w-full py-1.5" value={hint} onChange={(e) => setHint(e.target.value)} placeholder="Ex.: algo barato para iniciantes; quero um minicurso" />
              </label>
              <button className="btn btn-primary" disabled={!!busy || !templateId} onClick={suggest}>
                {busy === "suggest" ? "Pensando… (1–2 min)" : data.ideas.length ? "↻ Outras ideias (1 chamada)" : "✨ Sugerir ideias (1 chamada)"}
              </button>
            </div>
            <p className="mt-2 text-xs text-muted">Tipos: {INFO_KINDS.map((k) => `${k.emoji} ${k.label}`).join(" · ")}</p>
            {data.ideas.length > 0 && (
              <div className="mt-4 grid gap-3 md:grid-cols-2">
                {data.ideas.map((idea) => {
                  const k = infoKind(idea.kind);
                  return (
                    <div key={idea.title} className="rounded-xl border border-line p-3">
                      <div className="flex items-start justify-between gap-2">
                        <span className="chip">
                          {k.emoji} {k.label}
                        </span>
                        {idea.price && <span className="text-xs font-semibold text-muted">{idea.price}</span>}
                      </div>
                      <h3 className="mt-2 font-semibold leading-snug">{idea.title}</h3>
                      {idea.subtitle && <p className="text-sm text-muted">{idea.subtitle}</p>}
                      <p className="mt-2 text-sm">{idea.promise}</p>
                      {idea.why && <p className="mt-1 text-xs text-muted">Por quê: {idea.why}</p>}
                      <button className="btn btn-secondary btn-sm mt-3" disabled={!!busy} onClick={() => choose(idea)}>
                        {busy === `create-${idea.title}` ? "Criando…" : "Escolher esta"}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </section>

      <section>
        <h2 className="mb-2 font-semibold">Meus produtos</h2>
        {!data.products.length ? (
          <p className="card border-dashed p-6 text-center text-sm text-muted">Nenhum produto ainda.</p>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {data.products.map((p) => {
              const k = infoKind(p.kind);
              const [label, cls] = STATUS[p.status];
              const total = p.outline?.chapters.length ?? 0;
              return (
                <button key={p.id} className="card card-hover flex gap-3 p-3 text-left" onClick={() => setOpenId(p.id)}>
                  {p.files.cover ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={`/api/products/${p.id}/file?file=cover&v=${encodeURIComponent(p.filesAt ?? "")}`} alt="" className="h-24 w-16 flex-none rounded object-cover" />
                  ) : (
                    <span className="flex h-24 w-16 flex-none items-center justify-center rounded bg-surface-2 text-3xl">{k.emoji}</span>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-1.5">
                      <span className={`badge ${cls}`}>{label}</span>
                      <span className="text-xs text-muted">{k.label}</span>
                    </span>
                    <span className="mt-1 block font-semibold leading-snug">{p.outline?.title ?? p.title}</span>
                    <span className="block text-xs text-muted">
                      {p.templateName ? `Molde: ${p.templateName}` : "Sem molde"}
                      {total ? ` · ${p.chapters.length}/${total} ${p.kind === "minicurso" ? "aulas" : "capítulos"}` : ""}
                    </span>
                    {p.message && <span className="mt-1 block truncate text-xs text-muted">{p.message}</span>}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

// ───────────────────────── detalhe ─────────────────────────

function ProductDetail({ id, templates, onBack }: { id: number; templates: TemplateLite[]; onBack: () => void }) {
  const [v, setV] = useState<OneResp | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setV(await api<OneResp>(`/api/products/${id}`));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [id]);

  useEffect(() => {
    api<OneResp>(`/api/products/${id}`)
      .then(setV)
      .catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, [id]);
  const status = v?.product.status;
  useEffect(() => {
    if (status !== "writing" && status !== "building") return;
    const t = setInterval(load, 4000);
    return () => clearInterval(t);
  }, [status, load]);

  const act = async (action: string, body: Record<string, unknown> = {}, ok?: string) => {
    setBusy(action);
    setError(null);
    setNote(null);
    try {
      const d = await api<OneResp & { jobs?: number[]; template?: { name: string } }>(`/api/products/${id}`, { action, ...body });
      setV(d);
      if (d.jobs) setNote(`${d.jobs.length} aula(s) foram para a fila da Produção.`);
      else if (d.template) setNote(`Molde “${d.template.name}” atualizado com este produto.`);
      else if (ok) setNote(ok);
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      return false;
    } finally {
      setBusy(null);
    }
  };

  const remove = async () => {
    if (!confirm("Apagar este produto e os arquivos? Não dá para desfazer.")) return;
    await api(`/api/products/${id}`, undefined, "DELETE").catch(() => {});
    onBack();
  };

  if (!v) return <p className="text-sm text-muted">{error ?? "Carregando…"}</p>;
  const p = v.product;
  const k = infoKind(p.kind);
  const [label, cls] = STATUS[p.status];
  const total = p.outline?.chapters.length ?? 0;
  const unit = p.kind === "minicurso" ? "Aula" : "Capítulo";

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <button className="btn btn-ghost btn-sm" onClick={onBack}>
          ← Produtos
        </button>
        <span className={`badge ${cls}`}>{label}</span>
        <span className="text-sm text-muted">
          {k.emoji} {k.label} · {p.templateName ? `molde ${p.templateName}` : "sem molde"} · {p.language}
        </span>
        <button className="btn btn-ghost btn-sm ml-auto text-red-600" onClick={remove}>
          Apagar
        </button>
      </div>
      <h2 className="text-xl font-bold">{p.outline?.title ?? p.title}</h2>
      {p.message && <p className="rounded-lg bg-accent-soft px-3 py-2 text-sm text-accent-ink">{p.message}</p>}
      {p.status === "writing" && !v.worker.alive && <p className="text-xs text-amber-600">O worker está desligado; o Gênio tenta ligá-lo sozinho. Se não andar, rode “npm run worker”.</p>}
      {p.status === "writing" && v.worker.queueRunning && v.worker.busyJob && (
        <p className="text-xs text-muted">O worker está produzindo um vídeo agora; o produto continua quando a fila de vídeos parar ou terminar.</p>
      )}
      {error && <p className="rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-600">{error}</p>}
      {note && <p className="rounded-lg bg-emerald-500/10 px-3 py-2 text-sm text-emerald-700">{note}</p>}

      {!p.outline ? (
        <IdeaStep p={p} busy={busy} onOutline={(hint) => act("outline", { hint })} />
      ) : (
        <OutlineEditor
          key={`${p.id}-${p.updatedAt}-${p.status}`}
          p={p}
          busy={busy}
          onSave={(outline, design) => act("save-outline", { outline, design }, "Salvo.")}
          onRedo={(hint) => act("outline", { hint })}
          onApprove={() => act("approve")}
        />
      )}

      {total > 0 && p.status !== "idea" && p.status !== "outline" && (
        <section className="card p-4">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-semibold">
              {unit}s escritos: {p.chapters.length} de {total}
            </h3>
            {p.status === "error" && (
              <button className="btn btn-primary btn-sm ml-auto" disabled={!!busy} onClick={() => act("resume")}>
                ▶ Continuar
              </button>
            )}
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-surface-2">
            <div className="h-full bg-accent transition-all" style={{ width: `${Math.round((p.chapters.length / total) * 100)}%` }} />
          </div>
          <div className="mt-4 space-y-2">
            {p.chapters.map((c, i) => (
              <ChapterRow key={`${i}-${p.updatedAt}`} index={i} unit={unit} p={p} busy={busy} act={act} />
            ))}
          </div>
        </section>
      )}

      {p.sales && <SalesEditor key={p.updatedAt} sales={p.sales} busy={busy} onSave={(sales) => act("save-sales", { sales }, "Texto de vendas salvo. Gere os arquivos de novo para atualizar o vendas.txt.")} />}

      {p.chapters.length > 0 && (
        <section className="card p-4">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-semibold">📦 Arquivos</h3>
            {v.stale && <span className="badge badge-warn">o texto mudou depois dos arquivos</span>}
            <button className="btn btn-secondary btn-sm ml-auto" disabled={!!busy || p.status === "writing" || p.status === "building"} onClick={() => act("build", {}, "Arquivos gerados.")}>
              {busy === "build" ? "Gerando pelo Chrome…" : p.files.pdf ? "🖨️ Gerar de novo" : "🖨️ Gerar arquivos"}
            </button>
          </div>
          {p.files.pdf ? (
            <div className="mt-3 grid gap-4 md:grid-cols-[180px_1fr]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/api/products/${p.id}/file?file=cover&v=${encodeURIComponent(p.filesAt ?? "")}`} alt="Capa" className="w-full rounded-lg border border-line" />
              <div className="space-y-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {p.files.mockup && <img src={`/api/products/${p.id}/file?file=mockup&v=${encodeURIComponent(p.filesAt ?? "")}`} alt="Mockup" className="w-full max-w-xl rounded-lg border border-line" />}
                <div className="flex flex-wrap gap-2 text-sm">
                  <a className="btn btn-primary btn-sm" href={`/api/products/${p.id}/file?file=pdf`} target="_blank" rel="noreferrer">
                    📄 Abrir o PDF
                  </a>
                  <a className="btn btn-secondary btn-sm" href={`/api/products/${p.id}/file?file=pdf&download=1`}>
                    Baixar PDF
                  </a>
                  <a className="btn btn-secondary btn-sm" href={`/api/products/${p.id}/file?file=cover&download=1`}>
                    Baixar capa
                  </a>
                  {p.files.mockup && (
                    <a className="btn btn-secondary btn-sm" href={`/api/products/${p.id}/file?file=mockup&download=1`}>
                      Baixar mockup
                    </a>
                  )}
                  {p.files.sales && (
                    <a className="btn btn-secondary btn-sm" href={`/api/products/${p.id}/file?file=sales&download=1`}>
                      Baixar texto de vendas
                    </a>
                  )}
                </div>
                <p className="text-xs text-muted">Pasta: data/infoproducts/{p.id}/</p>
              </div>
            </div>
          ) : (
            <p className="mt-2 text-sm text-muted">Os arquivos são gerados sozinhos quando tudo estiver escrito. Dá para gerar antes, com o que já existe.</p>
          )}
        </section>
      )}

      {p.status === "ready" && <UseInTemplate p={p} templates={templates} busy={busy} act={act} />}
    </div>
  );
}

function IdeaStep({ p, busy, onOutline }: { p: Infoproduct; busy: string | null; onOutline: (hint: string) => void }) {
  const [hint, setHint] = useState("");
  return (
    <section className="card p-4">
      <p className="text-sm">{p.idea.subtitle}</p>
      <p className="mt-1 text-sm text-muted">Promessa: {p.idea.promise}</p>
      <div className="mt-3 flex flex-wrap items-end gap-2">
        <input className="field min-w-64 flex-1 py-1.5" value={hint} onChange={(e) => setHint(e.target.value)} placeholder="Pedido para o sumário (opcional)" />
        <button className="btn btn-primary" disabled={!!busy} onClick={() => onOutline(hint)}>
          {busy === "outline" ? "Montando o sumário… (1–2 min)" : "📑 Fazer o sumário (1 chamada)"}
        </button>
      </div>
    </section>
  );
}

function OutlineEditor({
  p,
  busy,
  onSave,
  onRedo,
  onApprove,
}: {
  p: Infoproduct;
  busy: string | null;
  onSave: (o: InfoOutline, d: InfoDesign) => Promise<boolean>;
  onRedo: (hint: string) => void;
  onApprove: () => void;
}) {
  const [o, setO] = useState<InfoOutline>(p.outline!);
  const [d, setD] = useState<InfoDesign>(p.design);
  const [hint, setHint] = useState("");
  const [open, setOpen] = useState(p.status === "outline");
  const locked = p.chapters.length; // capítulos já escritos não saem
  const editable = p.status !== "writing" && p.status !== "building";
  const setCh = (i: number, patch: Partial<InfoOutline["chapters"][number]>) => setO({ ...o, chapters: o.chapters.map((c, j) => (j === i ? { ...c, ...patch } : c)) });
  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < locked || j >= o.chapters.length || i < locked) return;
    const cs = [...o.chapters];
    [cs[i], cs[j]] = [cs[j], cs[i]];
    setO({ ...o, chapters: cs });
  };
  const inp = "field w-full py-1.5";
  return (
    <section className="card p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-semibold">📑 Sumário e capa</h3>
        {!open && (
          <button className="btn btn-ghost btn-sm" onClick={() => setOpen(true)}>
            Ver / editar
          </button>
        )}
        {p.status === "outline" && (
          <button className="btn btn-primary btn-sm ml-auto" disabled={!!busy} onClick={async () => (await onSave(o, d)) && onApprove()}>
            {busy === "approve" ? "…" : `✅ Aprovar e escrever (${o.chapters.length + 1} chamadas)`}
          </button>
        )}
      </div>
      {open && (
        <div className="mt-3 space-y-3">
          <div className="grid gap-3 md:grid-cols-2">
            <label className="text-sm">
              <span className="mb-1 block font-medium">Título</span>
              <input className={inp} value={o.title} disabled={!editable} onChange={(e) => setO({ ...o, title: e.target.value })} />
            </label>
            <label className="text-sm">
              <span className="mb-1 block font-medium">Subtítulo</span>
              <input className={inp} value={o.subtitle} disabled={!editable} onChange={(e) => setO({ ...o, subtitle: e.target.value })} />
            </label>
            <label className="text-sm">
              <span className="mb-1 block font-medium">Promessa</span>
              <textarea className={inp} rows={2} value={o.promise} disabled={!editable} onChange={(e) => setO({ ...o, promise: e.target.value })} />
            </label>
            <label className="text-sm">
              <span className="mb-1 block font-medium">Para quem</span>
              <textarea className={inp} rows={2} value={o.audience} disabled={!editable} onChange={(e) => setO({ ...o, audience: e.target.value })} />
            </label>
            <label className="text-sm md:col-span-2">
              <span className="mb-1 block font-medium">Bônus (opcional)</span>
              <input className={inp} value={o.bonus} disabled={!editable} onChange={(e) => setO({ ...o, bonus: e.target.value })} />
            </label>
          </div>
          <ol className="space-y-2">
            {o.chapters.map((c, i) => (
              <li key={i} className="rounded-lg border border-line p-2">
                <div className="flex items-center gap-2">
                  <span className="w-6 text-sm font-bold text-muted">{i + 1}</span>
                  <input className={inp} value={c.title} disabled={!editable} onChange={(e) => setCh(i, { title: e.target.value })} />
                  {editable && i >= locked && (
                    <span className="flex flex-none gap-1">
                      <button className="btn btn-ghost btn-sm" onClick={() => move(i, -1)} title="Subir">
                        ↑
                      </button>
                      <button className="btn btn-ghost btn-sm" onClick={() => move(i, 1)} title="Descer">
                        ↓
                      </button>
                      <button className="btn btn-ghost btn-sm" disabled={o.chapters.length <= 2} onClick={() => setO({ ...o, chapters: o.chapters.filter((_, j) => j !== i) })} title="Tirar">
                        ✕
                      </button>
                    </span>
                  )}
                  {i < locked && <span className="badge badge-ok flex-none">escrito</span>}
                </div>
                <textarea className={`${inp} mt-1 text-xs`} rows={2} value={c.summary} disabled={!editable || i < locked} onChange={(e) => setCh(i, { summary: e.target.value })} />
                <textarea
                  className={`${inp} mt-1 text-xs`}
                  rows={3}
                  value={c.points.join("\n")}
                  disabled={!editable || i < locked}
                  onChange={(e) => setCh(i, { points: e.target.value.split("\n") })}
                  placeholder="O que entra (um por linha)"
                />
              </li>
            ))}
          </ol>
          {editable && o.chapters.length < 12 && (
            <button className="btn btn-ghost btn-sm" onClick={() => setO({ ...o, chapters: [...o.chapters, { title: "Novo capítulo", summary: "Sobre o quê.", points: ["Ponto"] }] })}>
              + Capítulo
            </button>
          )}
          <div className="grid gap-3 rounded-lg bg-surface-2 p-3 sm:grid-cols-4">
            <label className="text-sm">
              <span className="mb-1 block font-medium">Capa</span>
              <select className={inp} value={d.layout} onChange={(e) => setD({ ...d, layout: e.target.value as InfoDesign["layout"] })}>
                {COVER_LAYOUTS.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm">
              <span className="mb-1 block font-medium">Fundo</span>
              <input type="color" className="h-9 w-full rounded" value={d.bg} onChange={(e) => setD({ ...d, bg: e.target.value })} />
            </label>
            <label className="text-sm">
              <span className="mb-1 block font-medium">Destaque</span>
              <input type="color" className="h-9 w-full rounded" value={d.accent} onChange={(e) => setD({ ...d, accent: e.target.value })} />
            </label>
            <label className="text-sm">
              <span className="mb-1 block font-medium">Autor na capa</span>
              <input className={inp} value={d.author} onChange={(e) => setD({ ...d, author: e.target.value })} />
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              className="btn btn-secondary"
              disabled={!!busy}
              onClick={() =>
                onSave({ ...o, chapters: o.chapters.map((c) => ({ ...c, points: c.points.map((x) => x.trim()).filter(Boolean).length ? c.points.map((x) => x.trim()).filter(Boolean) : ["-"] })) }, d)
              }
            >
              {busy === "save-outline" ? "Salvando…" : "💾 Salvar (grátis)"}
            </button>
            {!p.chapters.length && editable && (
              <>
                <input className="field min-w-56 flex-1 py-1.5" value={hint} onChange={(e) => setHint(e.target.value)} placeholder="Pedido para refazer o sumário" />
                <button className="btn btn-ghost" disabled={!!busy} onClick={() => onRedo(hint)}>
                  {busy === "outline" ? "Refazendo…" : "↻ Refazer com o Claude (1 chamada)"}
                </button>
              </>
            )}
          </div>
          {p.chapters.length > 0 && <p className="text-xs text-muted">Capa e textos valem no próximo “Gerar arquivos”.</p>}
        </div>
      )}
    </section>
  );
}

function ChapterRow({
  index,
  unit,
  p,
  busy,
  act,
}: {
  index: number;
  unit: string;
  p: Infoproduct;
  busy: string | null;
  act: (a: string, b?: Record<string, unknown>, ok?: string) => Promise<boolean>;
}) {
  const c = p.chapters[index];
  const [mode, setMode] = useState<"closed" | "view" | "edit">("closed");
  const [title, setTitle] = useState(c.title);
  const [text, setText] = useState(() => chapterToText(c));
  const [takeaway, setTakeaway] = useState(c.takeaway);
  const [hint, setHint] = useState("");
  const locked = p.status === "writing" || p.status === "building";
  return (
    <div className="rounded-lg border border-line">
      <button className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm" onClick={() => setMode(mode === "closed" ? "view" : "closed")}>
        <span className="font-semibold">
          {unit} {index + 1}: {c.title}
        </span>
        <span className="ml-auto text-xs text-muted">{chapterWords(c)} palavras</span>
      </button>
      {mode !== "closed" && (
        <div className="border-t border-line p-3">
          {mode === "view" ? (
            <pre className="max-h-96 overflow-auto whitespace-pre-wrap font-sans text-sm">{chapterToText(c)}</pre>
          ) : (
            <div className="space-y-2">
              <input className="field w-full py-1.5" value={title} onChange={(e) => setTitle(e.target.value)} />
              <textarea className="field w-full py-1.5 font-mono text-xs" rows={18} value={text} onChange={(e) => setText(e.target.value)} />
              <p className="text-xs text-muted">
                Blocos separados por linha em branco. <code>## subtítulo</code> · <code>- tópico</code> · <code>1. passo</code> · <code>[ ] caixinha</code> · <code>&gt; citação</code> ·{" "}
                <code>! dica</code> · <code>? exercício</code> · <code># Tabela: Coluna 1 | Coluna 2</code> · <code>**negrito**</code>
              </p>
              <textarea className="field w-full py-1.5 text-sm" rows={2} value={takeaway} onChange={(e) => setTakeaway(e.target.value)} placeholder="Resumo do capítulo" />
              <button className="btn btn-primary btn-sm" disabled={!!busy} onClick={async () => (await act("save-chapter", { index, title, text, takeaway }, "Capítulo salvo.")) && setMode("view")}>
                💾 Salvar (grátis)
              </button>
            </div>
          )}
          {!locked && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {mode === "view" && (
                <button className="btn btn-secondary btn-sm" onClick={() => setMode("edit")}>
                  ✏️ Editar
                </button>
              )}
              <input className="field min-w-48 flex-1 py-1 text-sm" value={hint} onChange={(e) => setHint(e.target.value)} placeholder="Pedido para reescrever (opcional)" />
              <button className="btn btn-ghost btn-sm" disabled={!!busy} onClick={() => act("rewrite-chapter", { index, hint }, "Reescrito.")}>
                {busy === "rewrite-chapter" ? "Reescrevendo… (1–3 min)" : "↻ Reescrever com o Claude (1 chamada)"}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function SalesEditor({ sales, busy, onSave }: { sales: InfoSales; busy: string | null; onSave: (s: InfoSales) => void }) {
  const [s, setS] = useState(sales);
  const [open, setOpen] = useState(false);
  const inp = "field w-full py-1.5 text-sm";
  const listField = (key: "benefits" | "forWho" | "notForWho" | "whatYouGet" | "bonus", label: string) => (
    <label className="text-sm">
      <span className="mb-1 block font-medium">{label} (um por linha)</span>
      <textarea className={inp} rows={4} value={s[key].join("\n")} onChange={(e) => setS({ ...s, [key]: e.target.value.split("\n") })} />
    </label>
  );
  const clean = (): InfoSales => ({
    ...s,
    benefits: lines(s.benefits.join("\n")),
    forWho: lines(s.forWho.join("\n")),
    notForWho: lines(s.notForWho.join("\n")),
    whatYouGet: lines(s.whatYouGet.join("\n")),
    bonus: lines(s.bonus.join("\n")),
  });
  const copy = (t: string) => navigator.clipboard?.writeText(t).catch(() => {});
  return (
    <section className="card p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-semibold">💬 Texto de vendas</h3>
        <button className="btn btn-ghost btn-sm" onClick={() => setOpen(!open)}>
          {open ? "Fechar" : "Ver / editar"}
        </button>
      </div>
      <p className="mt-2 text-lg font-bold">{s.headline}</p>
      <p className="text-sm text-muted">{s.subheadline}</p>
      <p className="mt-2 text-sm">
        <strong>{s.price}</strong>
        {s.priceAnchor && <span className="ml-2 text-muted line-through">{s.priceAnchor}</span>}
      </p>
      <p className="mt-2 rounded-lg bg-surface-2 px-3 py-2 text-sm">
        🎙️ Chamada nos vídeos: “{s.videoPitch}”{" "}
        <button className="link text-xs" onClick={() => copy(s.videoPitch)}>
          copiar
        </button>
      </p>
      {open && (
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          <label className="text-sm md:col-span-2">
            <span className="mb-1 block font-medium">Título da página</span>
            <input className={inp} value={s.headline} onChange={(e) => setS({ ...s, headline: e.target.value })} />
          </label>
          <label className="text-sm md:col-span-2">
            <span className="mb-1 block font-medium">Subtítulo</span>
            <input className={inp} value={s.subheadline} onChange={(e) => setS({ ...s, subheadline: e.target.value })} />
          </label>
          <label className="text-sm md:col-span-2">
            <span className="mb-1 block font-medium">Abertura</span>
            <textarea className={inp} rows={5} value={s.opening} onChange={(e) => setS({ ...s, opening: e.target.value })} />
          </label>
          {listField("benefits", "Benefícios")}
          {listField("whatYouGet", "O que recebe")}
          {listField("forWho", "Para quem é")}
          {listField("notForWho", "Para quem não é")}
          {listField("bonus", "Bônus")}
          <label className="text-sm">
            <span className="mb-1 block font-medium">Garantia</span>
            <textarea className={inp} rows={4} value={s.guarantee} onChange={(e) => setS({ ...s, guarantee: e.target.value })} />
          </label>
          <label className="text-sm md:col-span-2">
            <span className="mb-1 block font-medium">Perguntas frequentes (uma por linha: pergunta | resposta)</span>
            <textarea
              className={inp}
              rows={5}
              value={s.faq.map((f) => `${f.q} | ${f.a}`).join("\n")}
              onChange={(e) =>
                setS({
                  ...s,
                  faq: e.target.value
                    .split("\n")
                    .map((l) => l.split("|"))
                    .filter((x) => x[0]?.trim())
                    .map(([q, ...a]) => ({ q: q.trim(), a: a.join("|").trim() || "-" })),
                })
              }
            />
          </label>
          <label className="text-sm">
            <span className="mb-1 block font-medium">Botão</span>
            <input className={inp} value={s.cta} onChange={(e) => setS({ ...s, cta: e.target.value })} />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="text-sm">
              <span className="mb-1 block font-medium">Preço</span>
              <input className={inp} value={s.price} onChange={(e) => setS({ ...s, price: e.target.value })} />
            </label>
            <label className="text-sm">
              <span className="mb-1 block font-medium">“De” (âncora)</span>
              <input className={inp} value={s.priceAnchor} onChange={(e) => setS({ ...s, priceAnchor: e.target.value })} />
            </label>
          </div>
          <label className="text-sm md:col-span-2">
            <span className="mb-1 block font-medium">Descrição curta (Kiwify)</span>
            <textarea className={inp} rows={2} value={s.shortDescription} onChange={(e) => setS({ ...s, shortDescription: e.target.value })} />
          </label>
          <label className="text-sm md:col-span-2">
            <span className="mb-1 block font-medium">Chamada falada nos vídeos</span>
            <textarea className={inp} rows={2} value={s.videoPitch} onChange={(e) => setS({ ...s, videoPitch: e.target.value })} />
          </label>
          <div className="md:col-span-2">
            <button className="btn btn-primary btn-sm" disabled={!!busy} onClick={() => onSave(clean())}>
              💾 Salvar texto de vendas
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

function UseInTemplate({
  p,
  templates,
  busy,
  act,
}: {
  p: Infoproduct;
  templates: TemplateLite[];
  busy: string | null;
  act: (a: string, b?: Record<string, unknown>, ok?: string) => Promise<boolean>;
}) {
  const linked = templates.find((t) => t.infoproductId === p.id);
  const [tid, setTid] = useState<number | null>(linked?.id ?? p.templateId ?? templates[0]?.id ?? null);
  const cur = templates.find((t) => t.id === tid);
  const [url, setUrl] = useState(cur?.infoproductId === p.id ? cur.productUrl : "");
  return (
    <section className="card p-4">
      <h3 className="font-semibold">🚀 Vender nos vídeos</h3>
      <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-muted">
        <li>Cadastre o produto na Kiwify com o PDF, a capa e o texto de vendas (passo a passo em docs/PENDENTE.md).</li>
        <li>Cole aqui o link de checkout (ou da página de vendas) e leve o produto para o molde.</li>
        <li>Os próximos vídeos do molde falam do produto, mostram o cartão animado na tela, põem o link (com utm do canal) na descrição e fixam um comentário com o link.</li>
      </ol>
      <div className="mt-3 flex flex-wrap items-end gap-2">
        <label className="text-sm">
          <span className="mb-1 block font-medium">Molde</span>
          <select className="field py-1.5" value={tid ?? ""} onChange={(e) => setTid(Number(e.target.value))}>
            {templates.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
                {t.infoproductId === p.id ? " (já usa este produto)" : ""}
              </option>
            ))}
          </select>
        </label>
        <label className="min-w-64 flex-1 text-sm">
          <span className="mb-1 block font-medium">Link da Kiwify</span>
          <input className="field w-full py-1.5" type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://pay.kiwify.com.br/…" />
        </label>
        <button className="btn btn-primary" disabled={!!busy || !tid} onClick={() => act("use-in-template", { templateId: tid, url })}>
          {busy === "use-in-template" ? "Salvando…" : "Usar no molde"}
        </button>
      </div>
      {cur && cur.productName && cur.infoproductId !== p.id && <p className="mt-2 text-xs text-amber-600">O molde já divulga “{cur.productName}”: ele será trocado por este produto.</p>}
      {p.kind === "minicurso" && (
        <div className="mt-4 border-t border-line pt-3">
          <p className="text-sm">As aulas do minicurso podem virar vídeos: cada aula entra na fila da Produção com o molde do produto (as aulas são produzidas como os outros vídeos).</p>
          <button
            className="btn btn-secondary btn-sm mt-2"
            disabled={!!busy || !p.templateId}
            onClick={() => confirm(`Colocar ${p.outline?.chapters.length ?? 0} aulas na fila da Produção?`) && act("lessons")}
          >
            🎬 Mandar aulas para a Produção
          </button>
        </div>
      )}
    </section>
  );
}
