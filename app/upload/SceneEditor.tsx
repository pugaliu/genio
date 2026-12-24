"use client";
// Editor de cenas (aba Upload): linha do tempo do vídeo em cenas (miniatura + narração). Por cena: trocar a imagem
// (nova busca, escolher entre opções ou enviar a sua), tirar a cena, editar a frase (só o áudio dela é refeito) e,
// no palitinho, trocar cenário/ação/humor. "Renderizar de novo" refaz só o necessário.
import { useCallback, useEffect, useState } from "react";
import { btn, btnGhost, input } from "@/app/moldes/_components/ui";
import type { SceneEditorData, SceneImageOption, SceneView } from "@/lib/sceneEdit";

type Data = SceneEditorData & { editable: boolean };

const fmt = (s: number | null) => (s == null ? "–" : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`);

const TYPE_LABEL: Record<SceneView["visualType"], string> = {
  stock_image: "imagem",
  text_card: "cartão de texto",
  quote: "citação",
  list: "lista",
  stat: "número",
  compare: "comparação",
  section: "corte em camadas",
  map: "mapa",
  stick: "animação",
};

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

export function SceneEditor({ videoId, onRerender }: { videoId: number; onRerender: () => void }) {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await fetch(`/api/videos/${videoId}/scenes`, { cache: "no-store" });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? `Erro ${r.status}`);
      setData(j as Data);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [videoId]);

  useEffect(() => {
    if (!open || data) return;
    let alive = true;
    fetch(`/api/videos/${videoId}/scenes`, { cache: "no-store" })
      .then(async (r) => {
        const j = await r.json();
        if (!alive) return;
        if (!r.ok) setError(j.error ?? `Erro ${r.status}`);
        else setData(j as Data);
      })
      .catch((e) => alive && setError(String(e)));
    return () => {
      alive = false;
    };
  }, [open, data, videoId]);

  /** Faz uma edição e atualiza a linha do tempo com o que o servidor devolveu. */
  const act = async (body: unknown, ok?: string) => {
    setBusy(true);
    setMsg(null);
    try {
      const j = await call(`/api/videos/${videoId}/scenes`, "POST", body);
      setData((d) => (d ? { ...(j as SceneEditorData), editable: d.editable } : d));
      if (ok) setMsg(ok);
      return true;
    } catch (e) {
      setMsg(`❌ ${e instanceof Error ? e.message : String(e)}`);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const rerender = async () => {
    if (!data) return;
    const voice = data.state.needsVoice;
    const txt = `Renderizar o vídeo de novo com as ${data.state.changes.length} mudança(s)?\n\n${
      voice ? "• A voz é gerada só para as frases editadas.\n" : ""
    }• Só os trechos do vídeo que mudaram são renderizados.\n• A thumbnail, o título e as tags ficam; a descrição é remontada (capítulos e créditos novos).\n\nO vídeo sai desta lista até ficar pronto (acompanhe na aba Produção).`;
    if (!confirm(txt)) return;
    setBusy(true);
    try {
      await call(`/api/videos/${videoId}/scenes`, "POST", { action: "rerender" });
      onRerender();
    } catch (e) {
      setMsg(`❌ ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(false);
    }
  };

  const scene = data?.scenes.find((s) => s.id === selected) ?? null;
  const totalSec = data?.scenes.reduce((a, s) => Math.max(a, (s.start ?? 0) + (s.duration ?? 0)), 0) ?? 0;

  return (
    <div className="space-y-3 border-t pt-4 border-line">
      <div className="flex flex-wrap items-center gap-2">
        <button className={btnGhost} onClick={() => setOpen(!open)}>
          {open ? "▾" : "▸"} 🎬 Cenas do vídeo
        </button>
        {data && (
          <span className="text-xs text-muted">
            {data.scenes.length} cenas · {fmt(totalSec)}
            {data.imageReview === "done" && " · imagens revisadas pelo Claude 🔍"}
            {data.imageReview === "pending" && " · o Claude ainda não conseguiu revisar as imagens"}
          </span>
        )}
        {data?.state.needsRender && (
          <span className="rounded bg-amber-100 px-1.5 py-0.5 text-xs text-amber-800 dark:bg-amber-950 dark:text-amber-300">
            {data.state.changes.length} mudança(s) ainda não estão no vídeo
          </span>
        )}
        {data?.state.needsRender && data.editable && (
          <button className={btn} disabled={busy} onClick={rerender} title="Refaz só o necessário: voz das frases editadas e os trechos do vídeo que mudaram">
            🎞️ Renderizar de novo
          </button>
        )}
      </div>

      {open && !data && !error && <p className="text-sm text-muted">Carregando as cenas…</p>}
      {open && error && <p className="text-sm text-red-600">{error}</p>}

      {open && data && (
        <>
          {!data.editable && <p className="text-xs text-muted">Este vídeo já foi para o YouTube: as cenas só podem ser vistas.</p>}
          {data.state.needsRender && (
            <details className="text-xs text-muted">
              <summary className="cursor-pointer">O que mudou</summary>
              <ul className="ml-4 list-disc">
                {data.state.changes.map((c, i) => (
                  <li key={i}>{c}</li>
                ))}
              </ul>
            </details>
          )}

          {/* linha do tempo: largura de cada cena proporcional à duração (com mínimo) */}
          <div className="flex gap-1 overflow-x-auto pb-2">
            {data.scenes.map((s) => (
              <button
                key={s.id}
                onClick={() => setSelected(selected === s.id ? null : s.id)}
                title={s.narration}
                style={{ width: `${Math.max(96, Math.min(220, (s.duration ?? 4) * 14))}px` }}
                className={`shrink-0 overflow-hidden rounded border text-left ${selected === s.id ? "border-accent ring-2 ring-accent" : s.edited ? "border-amber-500" : "border-line"}`}
              >
                <SceneThumb videoId={videoId} s={s} className="aspect-video w-full" />
                <div className="space-y-0.5 p-1">
                  <div className="flex items-center justify-between text-[10px] text-muted">
                    <span>
                      {s.index + 1} · {fmt(s.start)}
                    </span>
                    {s.edited ? (
                      <span className="text-amber-600">editada</span>
                    ) : s.review && !s.review.startsWith("Imagem aprovada") ? (
                      <span className="text-sky-600" title={s.review}>
                        🔍 trocada
                      </span>
                    ) : null}
                  </div>
                  <p className="line-clamp-2 text-[11px] leading-tight">{s.narration}</p>
                </div>
              </button>
            ))}
          </div>

          {scene ? (
            <SceneDetail
              key={scene.id}
              videoId={videoId}
              scene={scene}
              data={data}
              busy={busy}
              act={act}
              onDeleted={() => setSelected(null)}
              onNext={() => {
                const i = data.scenes.findIndex((x) => x.id === scene.id);
                const n = data.scenes[i + 1];
                if (n) setSelected(n.id);
              }}
            />
          ) : (
            <p className="text-xs text-muted">Clique numa cena para trocar a imagem, editar a frase ou tirar a cena.</p>
          )}
          {msg && <p className="text-sm">{msg}</p>}
          {error && <p className="text-sm text-red-600">{error}</p>}
          <button className="text-xs underline" onClick={load}>
            ↻ Recarregar cenas
          </button>
        </>
      )}
    </div>
  );
}

function SceneThumb({ videoId, s, className }: { videoId: number; s: SceneView; className?: string }) {
  const [failed, setFailed] = useState(false);
  const src = s.image
    ? `/api/videos/${videoId}/asset?f=${encodeURIComponent(s.image)}&v=${s.imageVersion}`
    : `/api/videos/${videoId}/scenes/frame?scene=${s.id}`;
  return (
    <div className={`${className ?? ""} surface-2 relative overflow-hidden`}>
      {!failed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={`cena ${s.index + 1}`} loading="lazy" className="h-full w-full object-cover" onError={() => setFailed(true)} />
      ) : (
        <div className="flex h-full items-center justify-center p-1 text-center text-[10px] text-muted">
          {s.stick ? `${(s.stick.place ?? s.stick.setting).replaceAll("_", " ")} · ${s.stick.action}` : TYPE_LABEL[s.visualType]}
        </div>
      )}
    </div>
  );
}

function SceneDetail({
  videoId,
  scene,
  data,
  busy,
  act,
  onDeleted,
  onNext,
}: {
  videoId: number;
  scene: SceneView;
  data: Data;
  busy: boolean;
  act: (body: unknown, ok?: string) => Promise<boolean>;
  onDeleted: () => void;
  onNext: () => void;
}) {
  const [text, setText] = useState(scene.narration);
  const [picking, setPicking] = useState(false);
  const editable = data.editable;
  const n = scene.index + 1;

  return (
    <div className="card grid gap-4 p-3 md:grid-cols-[minmax(0,320px)_1fr]">
      <div className="space-y-2">
        <SceneThumb videoId={videoId} s={scene} className="aspect-video w-full rounded" />
        <p className="text-xs text-muted">
          Cena {n} de {data.scenes.length} · {fmt(scene.start)} · {scene.duration ? `${scene.duration.toFixed(1)} s` : "–"} · {TYPE_LABEL[scene.visualType]}
          {scene.chapterTitle ? ` · capítulo “${scene.chapterTitle}”` : ""}
        </p>
        {scene.heading && <p className="text-xs">Texto na tela: “{scene.heading}”</p>}
        {scene.credit && (
          <p className="text-xs text-muted">
            Imagem: {scene.credit.title} — {scene.credit.author} ({scene.credit.license},{" "}
            <a className="underline" href={scene.credit.sourceUrl} target="_blank" rel="noreferrer">
              {scene.credit.provider}
            </a>
            )
          </p>
        )}
        {scene.review && <p className="text-xs text-sky-700 dark:text-sky-400">🔍 {scene.review}</p>}
        {scene.audio && <audio controls preload="none" className="w-full" src={`/api/videos/${videoId}/asset?f=${encodeURIComponent(scene.audio)}`} />}
        {!scene.audio && <p className="text-xs text-amber-700 dark:text-amber-400">A voz desta frase será gerada no próximo render.</p>}
      </div>

      <div className="space-y-3">
        <div className="space-y-1">
          <span className="text-sm font-medium">Frase (narração)</span>
          <textarea className={`${input} h-28 text-sm`} value={text} disabled={!editable || busy} onChange={(e) => setText(e.target.value)} />
          <div className="flex flex-wrap items-center gap-2">
            <button
              className={btn}
              disabled={!editable || busy || text.trim() === scene.narration || !text.trim()}
              onClick={() => act({ action: "narration", scene: scene.id, text }, `✔ Frase da cena ${n} salva (só o áudio dela será refeito).`)}
            >
              Salvar frase
            </button>
            {text !== scene.narration && (
              <button className={btnGhost} onClick={() => setText(scene.narration)}>
                Desfazer
              </button>
            )}
            <span className="text-xs text-muted">{text.trim().split(/\s+/).filter(Boolean).length} palavras</span>
          </div>
        </div>

        {scene.stick && <StickControls scene={scene} data={data} busy={busy} act={act} />}

        {scene.visualType !== "stick" && (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-medium">Imagem</span>
              <button className={btnGhost} disabled={!editable || busy} onClick={() => setPicking(!picking)}>
                🔍 {picking ? "Fechar busca" : "Trocar imagem"}
              </button>
              <label className={`${btnGhost} cursor-pointer ${!editable || busy ? "pointer-events-none opacity-50" : ""}`}>
                ⬆ Enviar a minha
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    e.target.value = "";
                    if (!f) return;
                    const fd = new FormData();
                    fd.append("scene", scene.id);
                    fd.append("file", f);
                    await act(fd, `✔ Sua imagem entrou na cena ${n}.`);
                  }}
                />
              </label>
            </div>
            {picking && (
              <ImagePicker
                videoId={videoId}
                scene={scene}
                busy={busy}
                onPick={async (query, o) => {
                  if (await act({ action: "image", scene: scene.id, query, provider: o.provider, imageId: o.id }, `✔ Nova imagem na cena ${n}.`)) setPicking(false);
                }}
              />
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 border-t pt-3 border-line">
          <button
            className={`${btnGhost} text-red-600`}
            disabled={!editable || busy || data.scenes.length <= 1}
            onClick={async () => {
              if (!confirm(`Tirar a cena ${n} do vídeo?\n\n“${scene.narration.slice(0, 200)}”`)) return;
              if (await act({ action: "delete", scene: scene.id }, `✔ Cena ${n} tirada.`)) onDeleted();
            }}
          >
            🗑 Tirar cena
          </button>
          <button className={btnGhost} onClick={onNext} disabled={scene.index >= data.scenes.length - 1}>
            Próxima cena →
          </button>
        </div>
      </div>
    </div>
  );
}

function StickControls({ scene, data, busy, act }: { scene: SceneView; data: Data; busy: boolean; act: (body: unknown, ok?: string) => Promise<boolean> }) {
  const st = scene.stick!;
  type Field = "setting" | "stickAction" | "mood" | "odd" | "shot";
  const change = (field: Field, value: string) =>
    act({ action: "stick", scene: scene.id, [field]: value }, `✔ Cena ${scene.index + 1} atualizada.`);
  const sel = (label: string, field: Field, value: string, options: readonly string[], none?: string) => (
    <label className="space-y-1 text-sm">
      <span className="block font-medium">{label}</span>
      <select className={input} value={value} disabled={!data.editable || busy} onChange={(e) => change(field, e.target.value)}>
        {none !== undefined && <option value="">{none}</option>}
        {options.map((o) => (
          <option key={o} value={o}>
            {o.replaceAll("_", " ")}
          </option>
        ))}
      </select>
    </label>
  );
  return (
    <div className="space-y-1">
      <div className="grid gap-2 sm:grid-cols-3">
        <label className="space-y-1 text-sm">
          <span className="block font-medium">Cenário</span>
          <select className={input} value={data.stickOptions.varied ? (st.place ?? st.setting) : st.setting} disabled={!data.editable || busy} onChange={(e) => change("setting", e.target.value)}>
            {[...new Set(data.stickOptions.settings.map((o) => o.group))].map((g) => (
              <optgroup key={g} label={g}>
                {data.stickOptions.settings.filter((o) => o.group === g).map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        {sel("Ação", "stickAction", st.action, data.stickOptions.actions)}
        {sel("Humor", "mood", st.mood, data.stickOptions.moods)}
        {sel("Estranheza", "odd", st.odd?.[0] ?? "", data.stickOptions.odds, "nenhuma")}
        {data.stickOptions.shots && sel("Câmera", "shot", st.shot ?? "", data.stickOptions.shots, "automática")}
      </div>
      {scene.backdrop && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted">Variação: {scene.backdrop}</span>
          <button type="button" className="underline disabled:opacity-50" disabled={!data.editable || busy} onClick={() => act({ action: "backdrop", scene: scene.id }, `✔ Cena ${scene.index + 1}: outro cenário sorteado.`)}>
            🎲 Outro cenário
          </button>
        </div>
      )}
      <p className="text-xs text-muted">A animação é desenhada em código: a mudança aparece quando renderizar de novo.</p>
    </div>
  );
}

function ImagePicker({
  videoId,
  scene,
  busy,
  onPick,
}: {
  videoId: number;
  scene: SceneView;
  busy: boolean;
  onPick: (query: string, o: SceneImageOption) => void;
}) {
  const [q, setQ] = useState(scene.searchTerms[0] ?? "");
  const [searched, setSearched] = useState<string | null>(null);
  const [results, setResults] = useState<SceneImageOption[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const search = async (query: string) => {
    if (!query.trim()) return;
    setLoading(true);
    setErr(null);
    try {
      const j = await call(`/api/videos/${videoId}/scenes/search?scene=${scene.id}&q=${encodeURIComponent(query.trim())}`, "GET");
      setResults(j.results as SceneImageOption[]);
      setSearched(query.trim());
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-2 rounded border p-2 border-line">
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          search(q);
        }}
      >
        <input className={input} value={q} onChange={(e) => setQ(e.target.value)} placeholder="o que buscar (em inglês acha mais)" />
        <button className={btn} disabled={loading || !q.trim()}>
          {loading ? "Buscando…" : "Buscar"}
        </button>
      </form>
      {scene.searchTerms.length > 1 && (
        <div className="flex flex-wrap gap-1">
          {scene.searchTerms.map((t) => (
            <button
              key={t}
              className="chip text-xs"
              onClick={() => {
                setQ(t);
                search(t);
              }}
            >
              {t}
            </button>
          ))}
        </div>
      )}
      {err && <p className="text-xs text-red-600">{err}</p>}
      {results && !results.length && <p className="text-xs text-muted">Nada encontrado para “{searched}”. Tente outras palavras (em inglês costuma achar mais).</p>}
      {results && results.length > 0 && (
        <div className="grid max-h-96 grid-cols-2 gap-2 overflow-y-auto sm:grid-cols-3 lg:grid-cols-4">
          {results.map((o) => (
            <button
              key={`${o.provider}-${o.id}`}
              disabled={busy}
              onClick={() => onPick(searched ?? q, o)}
              title={`${o.title} — ${o.author} (${o.license})`}
              className="group overflow-hidden rounded border text-left border-line hover:border-accent disabled:opacity-50"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={o.thumb} alt={o.title} loading="lazy" referrerPolicy="no-referrer" className="aspect-video w-full object-cover" />
              <div className="p-1 text-[10px] leading-tight text-muted">
                <p className="line-clamp-1">{o.title}</p>
                <p>
                  {o.provider} · {o.license}
                  {o.width ? ` · ${o.width}×${o.height}` : ""}
                </p>
              </div>
            </button>
          ))}
        </div>
      )}
      {busy && <p className="text-xs text-muted">Baixando e preparando a imagem…</p>}
    </div>
  );
}
