"use client";

// Músicas por clima (V2 Fase 21): a pasta de músicas em subpastas por clima, importar e classificar faixas baixadas.
import { useEffect, useRef, useState } from "react";
import { SOUND_MOODS } from "@/lib/soundCatalog";

type Track = { file: string; name: string; size: number };
type Library = {
  dir: string;
  foldersReady: boolean;
  moods: { id: string; label: string; emoji: string; tracks: Track[] }[];
  loose: Track[];
  inbox: Track[];
  downloadsDir: string;
  inboxName: string;
};
type Features = { durationSec: number; bpm: number | null; pulse: number; loudnessDb: number; dynamicsDb: number; brightness: number };
type Guess = { mood: string; confidence: number; reason: string; by: "nome" | "som" | "claude" };
type Candidate = {
  file: string;
  name: string;
  size: number;
  origin: "solta" | "entrada" | "fora";
  already: string | null;
  tags: { title?: string; artist?: string; genre?: string; comment?: string };
  features: Features | null;
  guess: Guess;
};
type Row = Candidate & { mood: string; selected: boolean };

const ORIGIN: Record<Candidate["origin"], string> = { solta: "solta na pasta", entrada: "na _entrada", fora: "de fora (copia)" };
const mb = (n: number) => `${(n / 1024 / 1024).toFixed(1)} MB`;
const dur = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;
const preview = (file: string) => `/api/music/file?f=${encodeURIComponent(file)}`;

export function MusicLibrarySettings() {
  const [lib, setLib] = useState<Library | null>(null);
  const [scanDir, setScanDir] = useState("");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const fetchLibrary = () => fetch("/api/music", { cache: "no-store" }).then((r) => (r.ok ? (r.json() as Promise<Library>) : null));
  const load = async () => {
    const data = await fetchLibrary();
    if (data) setLib(data);
  };
  useEffect(() => {
    fetchLibrary()
      .then((data) => {
        if (!data) return;
        setLib(data);
        setScanDir((d) => d || data.downloadsDir);
      })
      .catch(() => {});
  }, []);

  if (!lib) return null;
  const totalMood = lib.moods.reduce((a, m) => a + m.tracks.length, 0);

  async function call<T>(label: string, url: string, init?: RequestInit): Promise<T | null> {
    setBusy(label);
    setMsg(null);
    try {
      const r = await fetch(url, init);
      const data = await r.json().catch(() => ({}));
      if (!r.ok) {
        setMsg({ ok: false, text: data.error ?? `HTTP ${r.status}` });
        return null;
      }
      return data as T;
    } finally {
      setBusy(null);
    }
  }

  async function createFolders() {
    const d = await call<Library & { created: string[] }>("folders", "/api/music", { method: "POST" });
    if (d) {
      setLib(d);
      setMsg({ ok: true, text: d.created.length ? `Criei ${d.created.length} pasta(s) em ${d.dir}.` : "As pastas já existiam." });
    }
  }

  async function scan() {
    const d = await call<{ candidates: Candidate[] }>("scan", "/api/music/scan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dir: scanDir.trim() || null }),
    });
    if (!d) return;
    setRows(d.candidates.map((c) => ({ ...c, mood: c.already ?? c.guess.mood, selected: !c.already })));
    setMsg({ ok: true, text: d.candidates.length ? `${d.candidates.length} faixa(s) encontrada(s). Confira o clima de cada uma e importe.` : "Nenhuma faixa nova encontrada." });
  }

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    const form = new FormData();
    for (const f of Array.from(files)) form.append("files", f);
    const d = await call<{ saved: string[]; errors: string[] }>("upload", "/api/music/upload", { method: "POST", body: form });
    if (fileInput.current) fileInput.current.value = "";
    if (!d) return;
    if (d.errors.length) setMsg({ ok: false, text: d.errors.join(" · ") });
    await load();
    await scan();
  }

  async function askClaude() {
    if (!rows) return;
    const targets = rows.filter((r) => r.selected).slice(0, 60);
    if (!targets.length) return setMsg({ ok: false, text: "Marque as faixas que o Claude deve classificar." });
    const d = await call<{ guesses: Guess[] }>("claude", "/api/music/classify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ items: targets.map((t) => ({ name: t.name, tags: t.tags, features: t.features })) }),
    });
    if (!d) return;
    const byFile = new Map(targets.map((t, i) => [t.file, d.guesses[i]]));
    setRows(rows.map((r) => (byFile.get(r.file) ? { ...r, guess: byFile.get(r.file)!, mood: byFile.get(r.file)!.mood } : r)));
    setMsg({ ok: true, text: `O Claude classificou ${targets.length} faixa(s) (1 chamada). Confira e importe.` });
  }

  async function importSelected() {
    if (!rows) return;
    const items = rows.filter((r) => r.selected).map((r) => ({ file: r.file, mood: r.mood }));
    if (!items.length) return setMsg({ ok: false, text: "Nenhuma faixa marcada." });
    const d = await call<{ results: { file: string; ok: boolean; action?: string; error?: string }[]; library: Library }>("import", "/api/music/import", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ items }),
    });
    if (!d) return;
    setLib({ ...lib!, ...d.library });
    const done = new Set(d.results.filter((x) => x.ok).map((x) => x.file));
    const fails = d.results.filter((x) => !x.ok);
    setRows(rows.filter((r) => !done.has(r.file)));
    setMsg({ ok: !fails.length, text: `${done.size} faixa(s) organizada(s) por clima.${fails.length ? ` Falharam: ${fails.map((f) => `${f.file.split(/[\\/]/).pop()} (${f.error})`).join(", ")}` : ""}` });
  }

  async function moveTrack(file: string, mood: string) {
    const d = await call<{ results: { ok: boolean; error?: string }[]; library: Library }>("move", "/api/music/import", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ items: [{ file, mood }] }),
    });
    if (d) {
      setLib({ ...lib!, ...d.library });
      if (!d.results[0]?.ok) setMsg({ ok: false, text: d.results[0]?.error ?? "Não consegui mover." });
    }
  }

  const setRow = (file: string, patch: Partial<Row>) => setRows((rs) => rs?.map((r) => (r.file === file ? { ...r, ...patch } : r)) ?? null);
  const allSelected = !!rows?.length && rows.every((r) => r.selected);

  return (
    <section className="card p-6">
      <h2 className="text-lg font-semibold">🎵 Músicas por clima</h2>
      <p className="mt-1 text-sm text-muted">
        Cada clima tem uma subpasta em <code className="text-xs">{lib.dir}</code>. O roteiro marca o clima de cada capítulo e o vídeo usa a
        subpasta certa, trocando de música com uma transição suave. Clima sem faixas usa as soltas ou a trilha gerada em código (conforme o molde).
      </p>

      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6">
        {lib.moods.map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => setOpen(open === m.id ? null : m.id)}
            className={`rounded-lg border px-2 py-1.5 text-left text-sm ${open === m.id ? "border-accent" : "border-line"} ${m.tracks.length ? "" : "opacity-60"}`}
          >
            <span>{m.emoji} {m.label}</span>
            <span className="block text-xs text-muted">{m.tracks.length} faixa(s)</span>
          </button>
        ))}
      </div>
      <p className="mt-2 text-xs text-muted">
        {totalMood} faixa(s) classificadas · {lib.loose.length} solta(s) na pasta · {lib.inbox.length} na {lib.inboxName}
        {!lib.foldersReady && " · as subpastas dos climas ainda não existem"}
      </p>

      {open && (
        <div className="mt-3 rounded-lg border border-line p-3">
          {(() => {
            const m = lib.moods.find((x) => x.id === open)!;
            if (!m.tracks.length) return <p className="text-sm text-muted">Nenhuma faixa em {m.label}. Importe abaixo.</p>;
            return (
              <ul className="space-y-2">
                {m.tracks.map((t) => (
                  <li key={t.file} className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="min-w-0 flex-1 truncate" title={t.file}>{t.name}</span>
                    <audio src={preview(t.file)} controls preload="none" className="h-8 w-52" />
                    <select className="field py-1 text-sm" value={m.id} disabled={!!busy} onChange={(e) => moveTrack(t.file, e.target.value)} title="Trocar o clima (move de subpasta)">
                      {SOUND_MOODS.map((x) => (
                        <option key={x.id} value={x.id}>{x.emoji} {x.label}</option>
                      ))}
                    </select>
                  </li>
                ))}
              </ul>
            );
          })()}
        </div>
      )}

      <div className="mt-5 border-t border-line pt-4">
        <h3 className="font-medium">Importar e classificar músicas baixadas</h3>
        <p className="mt-1 text-xs text-muted">
          Baixe faixas na Biblioteca de áudio do YouTube Studio (filtro “Sem atribuição necessária”). O Gênio procura na pasta abaixo (e nas
          subpastas dela), nas faixas soltas e na {lib.inboxName}; sugere o clima pelo nome e pelo som (andamento, batida, volume, brilho), você
          confere e ele copia para a subpasta do clima. Nada é apagado da pasta de origem.
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <input className="field min-w-0 flex-1 py-1.5" value={scanDir} onChange={(e) => setScanDir(e.target.value)} placeholder={lib.downloadsDir} />
          <button type="button" className="btn btn-primary" disabled={!!busy} onClick={scan}>
            {busy === "scan" ? "Procurando e ouvindo…" : "🔎 Procurar músicas"}
          </button>
          <button type="button" className="btn btn-secondary" disabled={!!busy} onClick={() => fileInput.current?.click()}>
            {busy === "upload" ? "Enviando…" : "⬆️ Enviar arquivos"}
          </button>
          <input ref={fileInput} type="file" accept="audio/*,.mp3,.wav,.m4a,.aac,.ogg,.flac" multiple hidden onChange={(e) => upload(e.target.files)} />
          {!lib.foldersReady && (
            <button type="button" className="btn btn-ghost" disabled={!!busy} onClick={createFolders}>
              📁 Criar pastas dos climas
            </button>
          )}
        </div>

        {rows && rows.length > 0 && (
          <div className="mt-4">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <label className="flex items-center gap-1">
                <input type="checkbox" checked={allSelected} onChange={(e) => setRows(rows.map((r) => ({ ...r, selected: e.target.checked })))} /> todas
              </label>
              <span className="text-muted">{rows.filter((r) => r.selected).length} marcada(s)</span>
              <span className="flex-1" />
              <button type="button" className="btn btn-secondary btn-sm" disabled={!!busy} onClick={askClaude} title="1 chamada ao Claude (até 60 faixas): ele lê os nomes e as medidas, não ouve o áudio">
                {busy === "claude" ? "Perguntando…" : "🤖 Pedir ao Claude (1 chamada)"}
              </button>
              <button type="button" className="btn btn-primary btn-sm" disabled={!!busy} onClick={importSelected}>
                {busy === "import" ? "Importando…" : "✅ Importar marcadas"}
              </button>
            </div>
            <ul className="mt-3 space-y-2">
              {rows.map((r) => (
                <li key={r.file} className="rounded-lg border border-line p-2 text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <input type="checkbox" checked={r.selected} onChange={(e) => setRow(r.file, { selected: e.target.checked })} />
                    <span className="min-w-0 flex-1 truncate font-medium" title={r.file}>{r.name}</span>
                    <span className="badge badge-muted">{ORIGIN[r.origin]}</span>
                    {r.already && <span className="badge badge-warn">já está em {r.already}</span>}
                    <audio src={preview(r.file)} controls preload="none" className="h-8 w-52" />
                    <select className="field py-1 text-sm" value={r.mood} onChange={(e) => setRow(r.file, { mood: e.target.value, selected: true })}>
                      {SOUND_MOODS.map((x) => (
                        <option key={x.id} value={x.id}>{x.emoji} {x.label}</option>
                      ))}
                    </select>
                  </div>
                  <p className="mt-1 text-xs text-muted">
                    Sugestão: {SOUND_MOODS.find((m) => m.id === r.guess.mood)?.label} ({r.guess.by === "claude" ? "Claude" : r.guess.by === "nome" ? "pelo nome" : "pelo som"}
                    {r.guess.confidence < 0.5 ? ", confira" : ""}) — {r.guess.reason}
                    {r.features && ` · ${dur(r.features.durationSec)}${r.features.bpm ? ` · ${r.features.bpm} bpm` : ""}`} · {mb(r.size)}
                    {r.tags.genre && ` · gênero: ${r.tags.genre}`}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        )}
        {msg && <p className={`mt-3 text-sm ${msg.ok ? "text-green-600" : "text-red-600"}`}>{msg.text}</p>}
      </div>
    </section>
  );
}
