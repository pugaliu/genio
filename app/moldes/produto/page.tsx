"use client";

import { useEffect, useState } from "react";
import { PageHeader } from "@/components/EmptyTab";
import { EDIT_PRESETS, LANGUAGES, type TemplateInput } from "@/lib/templateSchema";
import { TemplateForm } from "../_components/TemplateForm";
import { btn, Field, input } from "../_components/ui";

type Option = { angle: string; template: TemplateInput };

export default function ProdutoMoldePage() {
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [description, setDescription] = useState("");
  const [language, setLanguage] = useState("");
  const [running, setRunning] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [options, setOptions] = useState<Option[] | null>(null);
  const [chosen, setChosen] = useState<Option | null>(null);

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
      const res = await fetch("/api/templates/product", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, url: url.trim(), description, language: language || undefined }),
      });
      const d = await res.json();
      if (!res.ok) setError(d.error ?? `HTTP ${res.status}`);
      else setOptions(d.options);
    } catch (err) {
      setError(String(err));
    } finally {
      setRunning(false);
    }
  }

  if (chosen) {
    return (
      <div>
        <PageHeader title="Revise o molde de produto" description="Ajuste o que quiser e clique em Salvar molde no fim da página." />
        <TemplateForm
          initial={chosen.template}
          banner={
            <div className="card flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
              <span>
                🛍 Molde para vender <strong>{name}</strong>: {chosen.angle}
              </span>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setChosen(null)}>
                ← Ver as outras opções
              </button>
            </div>
          }
        />
      </div>
    );
  }

  if (options) {
    return (
      <div>
        <PageHeader title="Escolha um molde" description={`3 jeitos de montar um canal que vende “${name}”. Escolha um para revisar e salvar.`} />
        <div className="grid gap-4 lg:grid-cols-3">
          {options.map((o, i) => {
            const preset = EDIT_PRESETS.find((p) => p.id === o.template.editStyle.preset);
            return (
              <div key={i} className="card flex flex-col overflow-hidden">
                <video src={`/style-previews/${o.template.visualStyle}.mp4`} poster={`/style-previews/${o.template.visualStyle}.jpg`} autoPlay muted loop playsInline className="aspect-video w-full bg-black object-cover" />
                <div className="flex flex-1 flex-col gap-2 p-4 text-sm">
                  <p className="text-base font-semibold">{o.template.name}</p>
                  <p className="text-muted">{o.angle}</p>
                  <div className="flex flex-wrap gap-1.5">
                    <span className="chip">{preset?.label ?? o.template.visualStyle}</span>
                    <span className="chip">{o.template.targetMinutes} min</span>
                    <span className="chip">{o.template.language}</span>
                  </div>
                  <p className="rounded-lg bg-accent-soft px-3 py-2 text-xs text-accent-ink">“{o.template.productPitch}” · {o.template.productMoment}</p>
                  <button className="btn btn-primary mt-auto" onClick={() => setChosen(o)}>
                    Usar este molde
                  </button>
                </div>
              </div>
            );
          })}
        </div>
        <button className="btn btn-ghost mt-4" onClick={() => setOptions(null)}>
          ← Mudar o produto
        </button>
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Novo molde de produto"
        description="Diga o que você quer vender. O Claude cria 3 moldes de canal diferentes pensados para vender esse produto (conteúdo bom primeiro, produto no momento certo)."
      />
      <form onSubmit={generate} className="card max-w-3xl space-y-4 p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nome do produto" required>
            <input className={input} value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Guia de Aquarismo para Iniciantes" required />
          </Field>
          <Field label="Link do produto" hint="Opcional. Se tiver, o Claude lê a página.">
            <input className={input} type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" />
          </Field>
        </div>
        <Field label="O que é e para quem" required hint="O que o produto resolve, preço, quem compra, o tom que você quer.">
          <textarea
            className={input}
            rows={5}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Ex.: E-book de R$ 37 que ensina a montar o primeiro aquário sem matar os peixes. Público: iniciantes de 20–40 anos."
            required
          />
        </Field>
        <Field label="Idioma dos vídeos">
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
          <button type="submit" className={btn} disabled={running || name.trim().length < 2 || description.trim().length < 10}>
            {running ? "Criando moldes…" : "🛍 Criar moldes para este produto"}
          </button>
          {running && <span className="text-sm text-muted">O Claude está montando 3 opções ({elapsed} s). Costuma levar de 1 a 3 minutos.</span>}
        </div>
        {error && <p className="text-sm text-red-600 dark:text-red-400">❌ {error}</p>}
      </form>
    </div>
  );
}
