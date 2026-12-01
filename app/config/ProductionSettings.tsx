"use client";

import { useEffect, useState } from "react";

type Settings = {
  pexelsKey: string;
  pixabayKey: string;
  musicDir: string;
  defaultMusicDir: string;
  effectiveMusicDir: string;
  musicTracks: number;
  musicVolume: number;
};

const input = "w-full rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-sm dark:border-zinc-700 dark:bg-zinc-900";
const btn = "rounded-md bg-zinc-900 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900";

export function ProductionSettings() {
  const [s, setS] = useState<Settings | null>(null);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    fetch("/api/settings", { cache: "no-store" })
      .then((r) => r.json())
      .then(setS)
      .catch(() => {});
  }, []);

  if (!s) return null;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!s) return;
    setSaving(true);
    setMsg(null);
    try {
      const res = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pexelsKey: s.pexelsKey, pixabayKey: s.pixabayKey, musicDir: s.musicDir, musicVolume: s.musicVolume }),
      });
      const data = await res.json();
      if (!res.ok) setMsg({ ok: false, text: data.error ?? `HTTP ${res.status}` });
      else {
        setS(data);
        setMsg({ ok: true, text: "Salvo." });
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="rounded-lg border border-zinc-200 p-6 dark:border-zinc-800">
      <h2 className="text-lg font-semibold">Produção</h2>
      <p className="mt-1 text-sm text-zinc-500">Imagens e música de fundo usadas na produção dos vídeos.</p>
      <form onSubmit={save} className="mt-4 grid gap-4 sm:grid-cols-2">
        <label className="text-sm">
          <span className="font-medium">Chave do Pexels (opcional, grátis)</span>
          <input className={input} value={s.pexelsKey} onChange={(e) => setS({ ...s, pexelsKey: e.target.value })} placeholder="pexels.com/api" />
        </label>
        <label className="text-sm">
          <span className="font-medium">Chave do Pixabay (opcional, grátis)</span>
          <input className={input} value={s.pixabayKey} onChange={(e) => setS({ ...s, pixabayKey: e.target.value })} placeholder="pixabay.com/api/docs" />
        </label>
        <label className="text-sm sm:col-span-2">
          <span className="font-medium">Pasta de músicas</span>
          <input className={input} value={s.musicDir} onChange={(e) => setS({ ...s, musicDir: e.target.value })} placeholder={s.defaultMusicDir} />
          <span className="mt-1 block text-xs text-zinc-500">
            Em uso: {s.effectiveMusicDir} — {s.musicTracks} faixa(s).{" "}
            {s.musicTracks === 0 && "Baixe faixas na Biblioteca de Áudio do YouTube Studio e coloque nessa pasta."}
          </span>
        </label>
        <label className="text-sm">
          <span className="font-medium">Volume da música ({Math.round(s.musicVolume * 100)}%)</span>
          <input type="range" min={0} max={0.5} step={0.01} className="w-full" value={s.musicVolume} onChange={(e) => setS({ ...s, musicVolume: Number(e.target.value) })} />
        </label>
        <div className="flex items-end gap-3">
          <button className={btn} disabled={saving}>{saving ? "Salvando…" : "Salvar"}</button>
          {msg && <span className={`text-sm ${msg.ok ? "text-green-600" : "text-red-600"}`}>{msg.text}</span>}
        </div>
      </form>
    </section>
  );
}
