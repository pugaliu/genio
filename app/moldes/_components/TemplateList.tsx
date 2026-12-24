"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { LANGUAGES, stylePreviewImage, VISUAL_STYLES, type ChannelOption, type Template } from "@/lib/templateSchema";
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
        <Link href="/moldes/produto" className={btnGhost}>
          🛍 Novo molde de produto
        </Link>
        <Link href="/moldes/estilo" className={btnGhost}>
          🎓 Aprender estilo
        </Link>
        <Link href="/moldes/biblioteca" className={btnGhost}>
          🧩 Biblioteca do palitinho
        </Link>
        <Link href="/moldes/sons" className={btnGhost}>
          🔊 Sons e músicas
        </Link>
      </div>

      {error && <p className="text-sm text-red-600">❌ {error}</p>}
      {!data && !error && <p className="text-sm text-muted">Carregando…</p>}
      {data && data.templates.length === 0 && (
        <div className="card border-dashed p-10 text-center text-sm text-muted">
          Nenhum molde ainda. Crie um à mão ou deixe o Claude montar a partir de uma descrição e de links de referência.
        </div>
      )}

      {data && data.templates.length > 0 && (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {data.templates.map((t) => (
            <li key={t.id}>
              <Link
                href={`/moldes/${t.id}`}
                className="card block h-full overflow-hidden card-hover"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={stylePreviewImage(t)} alt="" className="aspect-[16/7] w-full object-cover" />
                <div className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-semibold">{t.name}</h3>
                  <span className="shrink-0 chip">
                    {t.mode === "auto" ? "automático" : "manual"}
                  </span>
                </div>
                <p className="mt-1 text-sm text-muted">{t.niche || "sem nicho"}</p>
                <dl className="mt-3 space-y-0.5 text-xs text-muted">
                  <div>🌐 {LANGUAGES.find((l) => l.code === t.language)?.label ?? t.language} · ⏱️ {t.format === "short" ? `Short de ${t.shortSeconds} s` : `${t.targetMinutes} min`}</div>
                  <div>
                    🎙️ {t.voiceId.replace(/^[a-z]{2}-[A-Z]{2}-/, "").replace(/Neural$/, "")} ({t.voiceRate}) · 🎬{" "}
                    {t.visualStyle === "aprendido" ? "🎓 estilo aprendido" : VISUAL_STYLES.find((s) => s.id === t.visualStyle)?.label} · ⚡ ritmo {t.editStyle.pace}/5{t.editStyle.fps !== 30 ? ` · ${t.editStyle.fps} qps` : ""}
                  </div>
                  <div>📺 {channelName(t.channelId) ?? "sem canal ligado"}</div>
                  {t.productName && <div>🛒 {t.productName}</div>}
                  {t.editStyle.learned.length > 0 && <div>🧠 {t.editStyle.learned.length} regra(s) aprendida(s)</div>}
                </dl>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
