"use client";

import { useState } from "react";
import type { ProductIdea } from "@/lib/productAuto";
import type { TemplateInput } from "@/lib/templateSchema";

/** "💡 Sugerir produto": o Claude sugere produtos que combinam com o nicho/público do molde. */
export function ProductIdeas({ template, onPick }: { template: TemplateInput; onPick: (p: ProductIdea) => void }) {
  const [ideas, setIdeas] = useState<ProductIdea[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function suggest() {
    setBusy(true);
    setErr(null);
    try {
      const r = await fetch("/api/templates/product-ideas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: template.name, niche: template.niche, audience: template.audience, goal: template.goal, language: template.language }),
      });
      const d = await r.json();
      if (!r.ok) setErr(d.error ?? `Erro ${r.status}`);
      else setIdeas(d.ideas);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mb-4">
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="btn btn-secondary btn-sm" disabled={busy || (!template.niche && !template.name)} onClick={suggest}>
          {busy ? "Pensando em produtos…" : "💡 Sugerir produto para este molde"}
        </button>
        <span className="text-xs text-muted">{busy ? "~20–40 s" : "O Claude sugere produtos que combinam com o nicho e o público."}</span>
      </div>
      {err && <p className="mt-2 text-xs text-red-600">{err}</p>}
      {ideas && (
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {ideas.map((p, i) => (
            <div key={i} className="card p-3 text-sm">
              <div className="flex items-start justify-between gap-2">
                <p className="font-semibold">{p.name}</p>
                <span className="chip shrink-0">{p.type}</span>
              </div>
              <p className="mt-1 text-xs text-muted">
                {p.price} · {p.why}
              </p>
              <p className="mt-2 rounded-lg bg-accent-soft px-2 py-1.5 text-xs text-accent-ink">“{p.pitch}”</p>
              <button type="button" className="btn btn-primary btn-sm mt-2" onClick={() => onPick(p)}>
                Usar este produto
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
