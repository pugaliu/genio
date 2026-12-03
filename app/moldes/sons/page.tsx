"use client";

// Sons e músicas (Fase 25): efeitos sonoros prontos por clima, trilhas geradas em código por clima e os sons que o
// Claude criou quando um roteiro pediu algo que não existia. Dá para ouvir tudo, criar um som (1 chamada) e apagar.
import { useCallback, useEffect, useState } from "react";
import { PageHeader } from "@/components/EmptyTab";
import { btn, btnGhost, Field, input, Section } from "../_components/ui";

type Mood = { id: string; label: string; emoji: string };
type CatalogItem = { id: string; label: string; moods: string[]; use: string; duration: number };
type MusicMood = Mood & { hint: string };
type LibSound = { id: string; name: string; mood: string; description: string; duration: number; layers: number; uses: number; sourceJob: number | null; createdAt: string };
type Data = { moods: Mood[]; catalog: CatalogItem[]; music: MusicMood[]; library: LibSound[] };

function Play({ src, label }: { src: string; label?: string }) {
  const [on, setOn] = useState(false);
  if (!on)
    return (
      <button type="button" className={btnGhost} onClick={() => setOn(true)} title="Ouvir">
        ▶ {label ?? "Ouvir"}
      </button>
    );
  return <audio src={src} controls autoPlay className="h-8 w-52" />;
}

export default function SoundsPage() {
  const [data, setData] = useState<Data | null>(null);
  const [mood, setMood] = useState<string>("todos");
  const [variation, setVariation] = useState<Record<string, number>>({});
  const [name, setName] = useState("");
  const [newMood, setNewMood] = useState("suspense");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    const r = await fetch("/api/sounds", { cache: "no-store" });
    setData((await r.json()) as Data);
  }, []);
  useEffect(() => {
    Promise.resolve()
      .then(load)
      .catch(() => {});
  }, [load]);

  async function create() {
    setBusy(true);
    setMsg(null);
    try {
      const r = await fetch("/api/sounds", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, mood: newMood, description }) });
      const j = (await r.json()) as { error?: string; logs?: string[] };
      if (!r.ok) setMsg({ ok: false, text: j.error ?? "Falhou." });
      else {
        setMsg({ ok: true, text: (j.logs ?? []).join(" ") || "Som criado." });
        setName("");
        setDescription("");
        await load();
      }
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    if (!confirm(`Apagar o som "${id}" da biblioteca? Vídeos já feitos não mudam.`)) return;
    await fetch(`/api/sounds/${id}`, { method: "DELETE" });
    await load();
  }

  const label = (id: string) => data?.moods.find((m) => m.id === id);
  const shown = data ? data.catalog.filter((s) => mood === "todos" || s.moods.includes(mood)) : [];

  return (
    <div>
      <PageHeader
        title="🔊 Sons e músicas"
        description="Tudo é gerado em código (sintetizador próprio + FFmpeg): nada baixado, nada pago, sem direitos autorais. O roteiro marca em que palavra cada efeito entra; se precisar de um som que não existe, o Claude cria a receita e ele fica guardado aqui."
      />

      {!data ? (
        <p className="text-sm text-muted">Carregando…</p>
      ) : (
        <>
          <Section title="Trilhas geradas por clima">
            <p className="mb-3 text-sm text-muted">
              Usadas quando o molde pede “Gerada” ou quando sua pasta de músicas está vazia. Cada clima tem 4 variações (cada vídeo pega uma). A primeira vez que você ouve leva alguns segundos para
              gerar. Na sua pasta de músicas, subpastas com o nome do clima (ex.: <code>terror</code>) também são usadas no clima certo.
            </p>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {data.music.map((m) => {
                const v = variation[m.id] ?? 0;
                return (
                  <div key={m.id} className="rounded-xl border border-line p-3 text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium">
                        {m.emoji} {m.label} <code className="text-[11px] text-muted">{m.id}</code>
                      </span>
                      <select className="rounded border border-line bg-transparent px-1 text-xs" value={v} onChange={(e) => setVariation({ ...variation, [m.id]: Number(e.target.value) })}>
                        {[0, 1, 2, 3].map((i) => (
                          <option key={i} value={i}>
                            variação {i + 1}
                          </option>
                        ))}
                      </select>
                    </div>
                    <p className="mt-1 text-xs text-muted">{m.hint}</p>
                    <div className="mt-2">
                      <Play key={`${m.id}-${v}`} src={`/api/sounds/music/${m.id}?v=${v}`} />
                    </div>
                  </div>
                );
              })}
            </div>
          </Section>

          <Section title="Sons criados pelo Claude">
            {data.library.length === 0 ? (
              <p className="text-sm text-muted">Nenhum ainda. Eles aparecem aqui sozinhos quando um roteiro pedir um som que não existe, ou crie um abaixo.</p>
            ) : (
              <ul className="space-y-2">
                {data.library.map((s) => (
                  <li key={s.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-line p-3 text-sm">
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">
                        {s.name} <span className="rounded bg-accent-soft px-1.5 py-0.5 text-[11px] text-accent-ink">{label(s.mood)?.emoji} {label(s.mood)?.label ?? s.mood}</span>
                      </p>
                      <p className="text-xs text-muted">{s.description}</p>
                      <p className="text-[11px] text-muted">
                        id <code>{s.id}</code> · {s.duration} s · {s.layers} camada(s) · usado em {s.uses} vídeo(s){s.sourceJob ? ` · criado no job #${s.sourceJob}` : ""}
                      </p>
                    </div>
                    <Play src={`/api/sounds/${s.id}`} />
                    <button type="button" className={btnGhost} onClick={() => remove(s.id)}>
                      🗑️ Apagar
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Section title="Criar um som agora (1 chamada ao Claude)">
            <div className="grid gap-4 lg:grid-cols-[1fr_200px]">
              <Field label="Nome" hint="Vira o id que o roteiro usa (ex.: “Rugido de dragão” → rugido-de-dragao).">
                <input className={input} value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="Rugido de dragão" />
              </Field>
              <Field label="Clima">
                <select className={input} value={newMood} onChange={(e) => setNewMood(e.target.value)}>
                  {data.moods.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.emoji} {m.label}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <Field label="Como soa" hint="Ex.: rugido grave e rouco que cresce e termina num chiado, uns 2 segundos.">
              <textarea className={input} rows={2} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={300} />
            </Field>
            <div className="mt-3 flex items-center gap-3">
              <button type="button" className={btn} disabled={busy || name.trim().length < 2 || description.trim().length < 5} onClick={create}>
                {busy ? "Criando e conferindo…" : "✨ Criar som"}
              </button>
              {msg && <span className={`text-sm ${msg.ok ? "text-green-600" : "text-red-600"}`}>{msg.text}</span>}
            </div>
          </Section>

          <Section title={`Efeitos prontos (${data.catalog.length})`}>
            <div className="mb-3 flex flex-wrap gap-1.5">
              {[{ id: "todos", label: "Todos", emoji: "🎚️" }, ...data.moods].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMood(m.id)}
                  className={`rounded-full border px-2.5 py-1 text-xs ${mood === m.id ? "border-accent bg-accent-soft text-accent-ink" : "border-line hover:border-accent"}`}
                >
                  {m.emoji} {m.label}
                </button>
              ))}
            </div>
            <ul className="grid gap-2 lg:grid-cols-2">
              {shown.map((s) => (
                <li key={s.id} className="flex items-center gap-3 rounded-xl border border-line p-3 text-sm">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">
                      {s.label} <code className="text-[11px] text-muted">{s.id}</code>
                    </p>
                    <p className="text-xs text-muted">{s.use}</p>
                    <p className="text-[11px] text-muted">{s.moods.map((m) => `${label(m)?.emoji ?? ""} ${label(m)?.label ?? m}`).join(" · ")}</p>
                  </div>
                  <Play src={`/api/sounds/${s.id}`} />
                </li>
              ))}
            </ul>
          </Section>
        </>
      )}
    </div>
  );
}
