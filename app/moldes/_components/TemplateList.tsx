"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { LANGUAGES, VISUAL_STYLES, type ChannelOption, type Template } from "@/lib/templateSchema";
import { btn, btnGhost } from "./ui";

export function TemplateList() {
  const [data, setData] = useState<{ templates: Template[]; channels: ChannelOption[] } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/templates", { cache: "no-store" })
      .then((r) => r.json())
      .then(setData)
      .catch((e) => setError(String(e)));
  }, []);

  const channelName = (id: number | null) => data?.channels.find((c) => c.id === id)?.name;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-3">
        <Link href="/moldes/novo" className={btn}>
          + Novo molde (manual)
        </Link>
        <Link href="/moldes/auto" className={btnGhost}>
          ✨ Novo molde automático (Claude pesquisa)
        </Link>
      </div>

      {error && <p className="text-sm text-red-600">❌ {error}</p>}
      {!data && !error && <p className="text-sm text-zinc-500">Carregando…</p>}
      {data && data.templates.length === 0 && (
        <div className="rounded-lg border border-dashed border-zinc-300 p-10 text-center text-sm text-zinc-500 dark:border-zinc-700">
          Nenhum molde ainda. Crie um à mão ou deixe o Claude montar a partir de uma descrição e de links de referência.
        </div>
      )}

      {data && data.templates.length > 0 && (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {data.templates.map((t) => (
            <li key={t.id}>
              <Link
                href={`/moldes/${t.id}`}
                className="block h-full rounded-lg border border-zinc-200 p-4 hover:border-zinc-400 dark:border-zinc-800 dark:hover:border-zinc-600"
              >
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-semibold">{t.name}</h3>
                  <span className="shrink-0 rounded bg-zinc-100 px-1.5 py-0.5 text-xs text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                    {t.mode === "auto" ? "automático" : "manual"}
                  </span>
                </div>
                <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">{t.niche || "sem nicho"}</p>
                <dl className="mt-3 space-y-0.5 text-xs text-zinc-500">
                  <div>🌐 {LANGUAGES.find((l) => l.code === t.language)?.label ?? t.language} · ⏱️ {t.targetMinutes} min</div>
                  <div>
                    🎙️ {t.voiceId.replace(/^[a-z]{2}-[A-Z]{2}-/, "").replace(/Neural$/, "")} ({t.voiceRate}) · 🎬{" "}
                    {VISUAL_STYLES.find((s) => s.id === t.visualStyle)?.label}
                  </div>
                  <div>📺 {channelName(t.channelId) ?? "sem canal ligado"}</div>
                  {t.productName && <div>🛒 {t.productName}</div>}
                </dl>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
