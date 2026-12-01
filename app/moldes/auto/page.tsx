"use client";

import { useEffect, useState } from "react";
import { PageHeader } from "@/components/EmptyTab";
import { LANGUAGES, type TemplateInput } from "@/lib/templateSchema";
import { TemplateForm } from "../_components/TemplateForm";
import { btn, input, Field } from "../_components/ui";

export default function AutoMoldePage() {
  const [description, setDescription] = useState("");
  const [linksText, setLinksText] = useState("");
  const [language, setLanguage] = useState("");
  const [running, setRunning] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<{ template: TemplateInput; durationMs: number } | null>(null);

  useEffect(() => {
    if (!running) return;
    const t0 = Date.now();
    const timer = setInterval(() => setElapsed(Math.round((Date.now() - t0) / 1000)), 1000);
    return () => clearInterval(timer);
  }, [running]);

  async function generate(e: React.FormEvent) {
    e.preventDefault();
    setRunning(true);
    setElapsed(0);
    setError(null);
    try {
      const links = linksText.split(/\s+/).map((s) => s.trim()).filter(Boolean);
      const res = await fetch("/api/templates/auto", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ description, links, language: language || undefined }),
      });
      const d = await res.json();
      if (!res.ok) setError(d.error ?? `HTTP ${res.status}`);
      else setDraft(d);
    } catch (err) {
      setError(String(err));
    } finally {
      setRunning(false);
    }
  }

  if (draft) {
    return (
      <div>
        <PageHeader title="Revise o molde gerado" description="O Claude preencheu tudo. Ajuste o que quiser e clique em Salvar molde." />
        <TemplateForm
          initial={draft.template}
          banner={
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">
              <span>✨ Rascunho gerado em {Math.round(draft.durationMs / 1000)} s. Ainda não foi salvo — revise e salve no fim da página.</span>
              <button type="button" className="underline" onClick={() => setDraft(null)}>
                Gerar de novo
              </button>
            </div>
          }
        />
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Novo molde automático"
        description="Descreva o canal e cole links de referência. O Claude pesquisa na web e monta o molde; você revisa antes de salvar."
      />
      <form onSubmit={generate} className="max-w-3xl space-y-4">
        <Field label="Descrição do canal" required hint="Tema, tom, para quem é, o que você quer vender (se tiver), o que não quer.">
          <textarea
            className={input}
            rows={6}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Ex.: Canal em inglês sobre mistérios de civilizações antigas, tom sério estilo documentário, vídeos de 20 min. Quero vender meu e-book sobre o Egito (https://…)."
            required
          />
        </Field>
        <Field label="Links de referência" hint="Um por linha: canais, vídeos ou página do seu produto (até 10).">
          <textarea
            className={`${input} font-mono text-xs`}
            rows={4}
            value={linksText}
            onChange={(e) => setLinksText(e.target.value)}
            placeholder={"https://www.youtube.com/@canal-que-inspira\nhttps://www.youtube.com/watch?v=..."}
          />
        </Field>
        <Field label="Idioma do vídeo" hint="Deixe em automático para o Claude decidir pela descrição.">
          <select className={input} value={language} onChange={(e) => setLanguage(e.target.value)}>
            <option value="">Automático</option>
            {LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.label} — {l.code}
              </option>
            ))}
          </select>
        </Field>
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" disabled={running || description.trim().length < 10} className={btn}>
            {running ? "Pesquisando…" : "✨ Gerar molde"}
          </button>
          {running && (
            <span className="text-sm text-zinc-500">
              O Claude está pesquisando as referências na web ({elapsed} s). Costuma levar de 1 a 4 minutos.
            </span>
          )}
        </div>
        {error && <p className="text-sm text-red-600 dark:text-red-400">❌ {error}</p>}
      </form>
    </div>
  );
}
