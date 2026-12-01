"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { HuntResult, IdeaCard, SearchInfo } from "@/lib/ideas";

type State = {
  hasKey: boolean;
  quota: { used: number; limit: number };
  recent: SearchInfo[];
  templates: { id: number; name: string }[];
  templateId: number | null;
  result: HuntResult | null;
};

const input = "w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-900";
const btn = "rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900";
const btnSm = "rounded-md bg-zinc-900 px-2.5 py-1 text-xs font-medium text-white disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900";
const btnGhostSm = "rounded-md border border-zinc-300 px-2.5 py-1 text-xs disabled:opacity-50 dark:border-zinc-700";
const chip = "rounded-full bg-zinc-100 px-2 py-0.5 text-xs text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300";

const EXAMPLES = [
  "cace 15 ideias do nicho aquarismo, em inglês, últimos 30 dias",
  "10 ideias de história antiga em português, vídeos de mais de 20 minutos",
  "ideias de pinturas famosas em inglês, último ano",
];

const compact = new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 1 });
const fmt = (n: number | null | undefined) => (n == null ? "—" : compact.format(n));

function fmtDuration(sec: number | null) {
  if (!sec) return "";
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}` : `${m}:${String(s).padStart(2, "0")}`;
}

function ago(iso: string | null) {
  if (!iso) return "";
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86400_000);
  if (days < 1) return "hoje";
  if (days < 30) return `há ${days} dia${days > 1 ? "s" : ""}`;
  if (days < 365) return `há ${Math.floor(days / 30)} ${Math.floor(days / 30) > 1 ? "meses" : "mês"}`;
  return `há ${Math.floor(days / 365)} ano${days >= 730 ? "s" : ""}`;
}

function scoreClass(score: number | null) {
  if (score == null) return "bg-zinc-500";
  if (score >= 20) return "bg-red-600";
  if (score >= 5) return "bg-orange-500";
  if (score >= 2) return "bg-amber-500";
  return "bg-zinc-500";
}

async function postJson(url: string, body: unknown, method = "POST") {
  const r = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await r.json().catch(() => ({}));
  return { ok: r.ok, data };
}

export function IdeasHunt() {
  const [st, setSt] = useState<State | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState<null | "hunt" | "refresh">(null);
  const [error, setError] = useState<string | null>(null);
  const [showDiscarded, setShowDiscarded] = useState(false);

  const load = useCallback(async (searchId?: number) => {
    const r = await fetch(`/api/ideas${searchId ? `?searchId=${searchId}` : ""}`, { cache: "no-store" });
    const data = (await r.json()) as State;
    setSt((prev) => ({ ...data, result: data.result ?? (searchId ? null : (prev?.result ?? null)) }));
    if (data.result) setText(data.result.search.queryText);
  }, []);

  useEffect(() => {
    fetch("/api/ideas", { cache: "no-store" })
      .then((r) => r.json())
      .then((data: State) => setSt(data))
      .catch(() => setError("Não consegui falar com o app."));
  }, []);

  async function hunt(refresh = false) {
    if (text.trim().length < 3) return;
    setBusy(refresh ? "refresh" : "hunt");
    setError(null);
    try {
      const { ok, data } = await postJson("/api/ideas", { text, refresh });
      if (!ok) {
        setError(data.error ?? "Erro ao caçar ideias.");
        if (data.quota) setSt((s) => (s ? { ...s, quota: data.quota } : s));
      } else setSt(data as State);
    } catch {
      setError("Não consegui falar com o app.");
    } finally {
      setBusy(null);
    }
  }

  function patchIdea(idea: IdeaCard) {
    setSt((s) => (s?.result ? { ...s, result: { ...s.result, ideas: s.result.ideas.map((i) => (i.id === idea.id ? idea : i)) } } : s));
  }

  async function setTemplate(id: number) {
    setSt((s) => (s ? { ...s, templateId: id } : s));
    await postJson("/api/ideas", { templateId: id }, "PATCH");
  }

  async function removeSearch(id: number) {
    const r = await fetch(`/api/ideas?searchId=${id}`, { method: "DELETE" });
    const data = (await r.json()) as State;
    setSt((s) => (s ? { ...s, ...data, result: s.result?.search.id === id ? null : s.result } : s));
  }

  const ideas = useMemo(() => {
    const list = st?.result?.ideas ?? [];
    return showDiscarded ? list : list.filter((i) => i.status !== "discarded");
  }, [st?.result, showDiscarded]);

  if (!st) return <p className="text-sm text-zinc-500">Carregando…</p>;

  const res = st.result;
  const discardedCount = res?.ideas.filter((i) => i.status === "discarded").length ?? 0;
  const quotaLeft = st.quota.limit - st.quota.used;

  return (
    <div className="space-y-6">
      {!st.hasKey && (
        <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-200">
          Falta a chave grátis da YouTube Data API. Vá na aba <Link href="/config" className="font-semibold underline">Config</Link> → “YouTube Data API” (lá tem o passo a passo).
        </div>
      )}

      <form
        className="space-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          hunt(false);
        }}
      >
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            className={input}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Ex.: cace 15 ideias do nicho pinturas, em inglês, últimos 30 dias"
            maxLength={500}
          />
          <button className={`${btn} shrink-0`} disabled={!!busy || !st.hasKey || text.trim().length < 3}>
            {busy === "hunt" ? "Caçando…" : "🔎 Caçar ideias"}
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
          <span>Exemplos:</span>
          {EXAMPLES.map((ex) => (
            <button key={ex} type="button" className="rounded-full border border-zinc-300 px-2 py-0.5 hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800" onClick={() => setText(ex)}>
              {ex}
            </button>
          ))}
          <span className="ml-auto">
            Cota da API hoje: {st.quota.used.toLocaleString("pt-BR")} / {st.quota.limit.toLocaleString("pt-BR")}
          </span>
        </div>
      </form>

      {busy === "hunt" && (
        <p className="text-sm text-zinc-500">O Claude está entendendo o pedido e depois o Gênio busca no YouTube… (≈ 20–60 s na primeira vez; pedidos repetidos vêm do cache na hora)</p>
      )}
      {error && <p className="rounded-md bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">{error}</p>}

      {res && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-zinc-200 p-4 text-sm dark:border-zinc-800">
            <div className="space-y-2">
              <p className="font-medium">{res.search.params.summary || res.search.queryText}</p>
              <div className="flex flex-wrap gap-1.5">
                {res.search.params.queries.map((q) => (
                  <span key={q} className={chip}>“{q}”</span>
                ))}
                <span className={chip}>idioma {res.search.params.language}</span>
                {res.search.params.regionCode && <span className={chip}>país {res.search.params.regionCode}</span>}
                <span className={chip}>{res.search.params.publishedWithinDays ? `últimos ${res.search.params.publishedWithinDays} dias` : "qualquer data"}</span>
                <span className={chip}>
                  {res.search.params.minDurationMinutes}
                  {res.search.params.maxDurationMinutes ? `–${res.search.params.maxDurationMinutes}` : "+"} min
                </span>
                <span className={chip}>≥ {fmt(res.search.params.minViews)} views</span>
              </div>
              <p className="text-xs text-zinc-500">
                {res.fromCache.results
                  ? `Do cache (busca de ${new Date(res.search.createdAt).toLocaleString("pt-BR")}) — não gastou cota nem o Claude.`
                  : `Busca nova: gastou ${res.search.quotaUnits} unidades de cota${res.fromCache.params ? " (parâmetros do cache, sem Claude)" : " + 1 chamada ao Claude"}.`}
                {res.stats && ` ${res.stats.candidates} vídeos analisados → ${res.stats.filtered} mostrados.`}
              </p>
            </div>
            <button
              type="button"
              className={btnGhostSm}
              disabled={!!busy || quotaLeft < 400}
              onClick={() => hunt(true)}
              title="Busca de novo no YouTube (views atualizadas). Gasta cota, não gasta o Claude."
            >
              {busy === "refresh" ? "Atualizando…" : `↻ Atualizar (≈ ${res.search.params.queries.length * 100 + 2} unidades)`}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span className="font-medium">Molde para a fila:</span>
            {st.templates.length ? (
              <select className="rounded-md border border-zinc-300 bg-white px-2 py-1 text-sm dark:border-zinc-700 dark:bg-zinc-900" value={st.templateId ?? ""} onChange={(e) => setTemplate(Number(e.target.value))}>
                {st.templates.map((t) => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
            ) : (
              <span className="text-amber-600">
                nenhum molde ainda — <Link href="/moldes" className="underline">crie um na aba Moldes</Link>
              </span>
            )}
            {discardedCount > 0 && (
              <label className="ml-auto flex items-center gap-1.5 text-xs text-zinc-500">
                <input type="checkbox" checked={showDiscarded} onChange={(e) => setShowDiscarded(e.target.checked)} />
                mostrar descartadas ({discardedCount})
              </label>
            )}
          </div>

          {ideas.length === 0 ? (
            <p className="rounded-lg border border-dashed border-zinc-300 p-8 text-center text-sm text-zinc-500 dark:border-zinc-700">
              Nenhum vídeo passou nos filtros. Tente um período maior, outro termo, ou peça vídeos mais curtos / com menos views.
            </p>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {ideas.map((idea, i) => (
                <IdeaCardView key={idea.id} idea={idea} rank={i + 1} templateId={st.templateId} onChange={patchIdea} />
              ))}
            </div>
          )}
        </section>
      )}

      {st.recent.length > 0 && (
        <section>
          <h2 className="mb-2 text-sm font-semibold text-zinc-600 dark:text-zinc-400">Buscas recentes (abrir não gasta cota)</h2>
          <ul className="divide-y divide-zinc-200 rounded-lg border border-zinc-200 text-sm dark:divide-zinc-800 dark:border-zinc-800">
            {st.recent.map((s) => (
              <li key={s.id} className={`flex items-center gap-3 px-3 py-2 ${res?.search.id === s.id ? "bg-zinc-50 dark:bg-zinc-900" : ""}`}>
                <button type="button" className="flex-1 truncate text-left hover:underline" onClick={() => load(s.id)}>
                  {s.queryText}
                </button>
                <span className="shrink-0 text-xs text-zinc-500">
                  {s.resultCount} ideias · {new Date(s.createdAt).toLocaleDateString("pt-BR")}
                  {s.expired && " · antiga"}
                </span>
                <button type="button" className="shrink-0 text-xs text-zinc-400 hover:text-red-600" title="Apagar do histórico" onClick={() => removeSearch(s.id)}>
                  ✕
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function IdeaCardView({ idea, rank, templateId, onChange }: { idea: IdeaCard; rank: number; templateId: number | null; onChange: (i: IdeaCard) => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function addToQueue() {
    if (!templateId) return;
    setBusy(true);
    setErr(null);
    const { ok, data } = await postJson("/api/jobs", { templateId, ideaId: idea.id });
    setBusy(false);
    if (!ok) setErr(data.error ?? "Erro ao adicionar.");
    else onChange({ ...idea, status: "queued" });
  }

  async function setStatus(status: "new" | "discarded") {
    setBusy(true);
    const { ok, data } = await postJson(`/api/ideas/${idea.id}`, { status }, "PATCH");
    setBusy(false);
    if (ok) onChange(data.idea);
    else setErr(data.error ?? "Erro.");
  }

  return (
    <article className={`flex flex-col overflow-hidden rounded-lg border border-zinc-200 dark:border-zinc-800 ${idea.status === "discarded" ? "opacity-50" : ""}`}>
      <a href={idea.url} target="_blank" rel="noreferrer" className="relative block aspect-video bg-zinc-200 dark:bg-zinc-800">
        {idea.thumbnailUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={idea.thumbnailUrl} alt="" loading="lazy" className="h-full w-full object-cover" />
        )}
        <span className={`absolute left-2 top-2 rounded-md px-2 py-0.5 text-sm font-bold text-white shadow ${scoreClass(idea.score)}`} title="Pontuação outlier: views do vídeo ÷ média de views por vídeo do canal">
          {idea.score == null ? "?" : `${idea.score >= 10 ? Math.round(idea.score) : idea.score.toFixed(1)}×`}
        </span>
        <span className="absolute right-2 top-2 rounded bg-black/70 px-1.5 text-xs text-white">#{rank}</span>
        {idea.durationSec ? <span className="absolute bottom-2 right-2 rounded bg-black/80 px-1.5 text-xs text-white">{fmtDuration(idea.durationSec)}</span> : null}
      </a>
      <div className="flex flex-1 flex-col gap-2 p-3">
        <a href={idea.url} target="_blank" rel="noreferrer" className="line-clamp-2 text-sm font-semibold hover:underline" title={idea.title}>
          {idea.title}
        </a>
        <p className="text-xs text-zinc-600 dark:text-zinc-400">
          {idea.channelId ? (
            <a href={`https://www.youtube.com/channel/${idea.channelId}`} target="_blank" rel="noreferrer" className="hover:underline">{idea.channelTitle}</a>
          ) : (
            idea.channelTitle
          )}{" "}
          · {idea.channelSubscribers == null ? "inscritos ocultos" : `${fmt(idea.channelSubscribers)} inscritos`}
        </p>
        <dl className="grid grid-cols-3 gap-1 text-center text-xs">
          <div className="rounded bg-zinc-50 py-1 dark:bg-zinc-900">
            <dt className="text-zinc-500">views</dt>
            <dd className="font-semibold">{fmt(idea.views)}</dd>
          </div>
          <div className="rounded bg-zinc-50 py-1 dark:bg-zinc-900" title={idea.channelVideoCount ? `${idea.channelVideoCount} vídeos no canal` : undefined}>
            <dt className="text-zinc-500">média canal</dt>
            <dd className="font-semibold">{fmt(idea.channelAvgViews)}</dd>
          </div>
          <div className="rounded bg-zinc-50 py-1 dark:bg-zinc-900">
            <dt className="text-zinc-500">publicado</dt>
            <dd className="font-semibold">{ago(idea.publishedAt)}</dd>
          </div>
        </dl>
        <div className="mt-auto flex items-center gap-2 pt-1">
          {idea.status === "queued" ? (
            <Link href="/producao" className="text-xs font-medium text-green-600">✓ Na fila — ver Produção</Link>
          ) : idea.status === "discarded" ? (
            <button className={btnGhostSm} disabled={busy} onClick={() => setStatus("new")}>Restaurar</button>
          ) : (
            <>
              <button className={btnSm} disabled={busy || !templateId} onClick={addToQueue} title={templateId ? undefined : "Crie um molde primeiro"}>
                {busy ? "…" : "＋ Adicionar à fila"}
              </button>
              <button className={btnGhostSm} disabled={busy} onClick={() => setStatus("discarded")}>Descartar</button>
            </>
          )}
        </div>
        {err && <p className="text-xs text-red-600">{err}</p>}
      </div>
    </article>
  );
}
