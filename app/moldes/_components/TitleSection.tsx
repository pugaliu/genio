"use client";

// Títulos inteligentes (Fase 30): opções do molde + o que o Gênio já mediu (CTR por ângulo).
import { useEffect, useState } from "react";
import { TITLE_ANGLES, type TemplateInput } from "@/lib/templateSchema";
import { Field, Section } from "./ui";

type Stats = {
  metric: "ctr" | "views" | null;
  stats: { angle: string; videos: number; avgCtr: number | null; avgViews: number | null }[];
  top: { title: string; angle: string | null; views: number | null; ctr: number | null }[];
  recent: string[];
  measured: number;
};

const label = (id: string | null) => TITLE_ANGLES.find((a) => a.id === id)?.label ?? (id === "manual" ? "escrito à mão" : "—");

function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { id: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="inline-flex flex-wrap rounded-lg border border-line p-0.5">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          onClick={() => onChange(o.id)}
          className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${value === o.id ? "bg-accent-soft text-accent-ink" : "text-muted hover:text-foreground"}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function TitleSection({ t, setT, templateId }: { t: TemplateInput; setT: (fn: (p: TemplateInput) => TemplateInput) => void; templateId?: number }) {
  const s = t.titleStyle;
  const set = (patch: Partial<TemplateInput["titleStyle"]>) => setT((p) => ({ ...p, titleStyle: { ...p.titleStyle, ...patch } }));
  const [stats, setStats] = useState<Stats | null>(null);
  useEffect(() => {
    if (!templateId) return;
    fetch(`/api/templates/${templateId}/titles`, { cache: "no-store" })
      .then((r) => r.json())
      .then(setStats)
      .catch(() => {});
  }, [templateId]);

  return (
    <Section title="Títulos">
      <p className="mb-3 text-sm text-muted">
        O Claude escreve os títulos olhando os títulos outliers do nicho (aba Ideias), os seus que mais funcionaram e os últimos 10 do canal, numa chamada só.
        O Gênio descarta os que repetem a abertura ou a estrutura dos últimos títulos e mostra os 3 melhores. Cada título é marcado com um ângulo
        (curiosidade, número, conflito…) e o Painel mede o CTR de cada vídeo para o molde aprender quais ângulos funcionam.
      </p>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label={`Tamanho máximo: ${s.maxLength} caracteres`} hint="O YouTube corta em ~60–70 no celular. Shorts: no máximo 60.">
          <input type="range" min={40} max={100} step={5} value={s.maxLength} onChange={(e) => set({ maxLength: Number(e.target.value) })} className="w-full" />
        </Field>
        <Field label="Palavras em MAIÚSCULAS">
          <Segmented
            value={s.caps}
            options={[
              { id: "nenhuma", label: "Nenhuma" },
              { id: "uma-palavra", label: "No máx. 1" },
              { id: "livre", label: "Livre" },
            ]}
            onChange={(v) => set({ caps: v })}
          />
        </Field>
        <Field label="Emoji no título">
          <Segmented
            value={s.emojis}
            options={[
              { id: "nao", label: "Sem emoji" },
              { id: "um", label: "No máx. 1" },
            ]}
            onChange={(v) => set({ emojis: v })}
          />
        </Field>
      </div>
      {templateId && stats && (
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <div>
            <p className="text-sm font-medium">📊 Ângulos medidos neste canal</p>
            {stats.metric ? (
              <ul className="mt-2 space-y-1 text-sm">
                {stats.stats.map((a, i) => (
                  <li key={a.angle} className="flex items-center gap-2">
                    <span className="w-5 text-muted">{i + 1}.</span>
                    <span className="flex-1">{label(a.angle)}</span>
                    <span className="tabular-nums text-muted">
                      {stats.metric === "ctr" ? `${a.avgCtr?.toFixed(1).replace(".", ",")}% CTR` : `${Math.round(a.avgViews ?? 0)} views`} · {a.videos} vídeo{a.videos > 1 ? "s" : ""}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-xs text-muted">
                Ainda poucos dados ({stats.measured} vídeo(s) medidos). Com 4+ vídeos no ar e lidos pelo Painel, o ranking aparece aqui e vira uma regra aprendida (“📊 Títulos”).
              </p>
            )}
          </div>
          <div>
            <p className="text-sm font-medium">🏆 Seus títulos que mais funcionaram</p>
            {stats.top.length ? (
              <ul className="mt-2 space-y-1 text-xs">
                {stats.top.map((o, i) => (
                  <li key={i} className="flex gap-2">
                    <span className="flex-1">“{o.title}”</span>
                    <span className="shrink-0 text-muted">{o.ctr != null ? `${o.ctr.toFixed(1).replace(".", ",")}% CTR` : `${o.views ?? 0} views`} · {label(o.angle)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-xs text-muted">Nenhum vídeo medido ainda.</p>
            )}
          </div>
        </div>
      )}
    </Section>
  );
}
