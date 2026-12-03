"use client";

// Nota de qualidade com corte (Fase 27): configuração por molde.
import { QUALITY_CRITERIA, type TemplateInput } from "@/lib/templateSchema";
import { Field, input, Section } from "./ui";

export function QualitySection({ t, setT }: { t: TemplateInput; setT: (fn: (p: TemplateInput) => TemplateInput) => void }) {
  const g = t.qualityGate;
  const set = (patch: Partial<TemplateInput["qualityGate"]>) => setT((p) => ({ ...p, qualityGate: { ...p.qualityGate, ...patch } }));
  return (
    <Section title="Nota de qualidade">
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" className="mt-1" checked={g.enabled} onChange={(e) => set({ enabled: e.target.checked })} />
        <span>
          <strong>Avaliar cada vídeo pronto</strong> — o Claude olha quadros do vídeo e a thumbnail, lê o roteiro e o título e dá nota de 0 a 10 em:{" "}
          {QUALITY_CRITERIA.map((c) => c.label.toLowerCase()).join(", ")}. Abaixo da nota de corte, o Gênio refaz só as partes fracas (frases do gancho/ritmo,
          imagens que não combinam, thumbnail, título) e avalia de novo. As notas também ensinam o molde (regras aprendidas).
        </span>
      </label>
      {g.enabled && (
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <Field label={`Nota de corte: ${g.minScore.toFixed(1)}`} hint="Cada critério precisa chegar nela. 7 = bom, publicável; 8 = exigente.">
            <input type="range" min={5} max={9.5} step={0.5} value={g.minScore} onChange={(e) => set({ minScore: Number(e.target.value) })} className="w-full" />
          </Field>
          <Field label="Refazer as partes fracas" hint="Cada vez: 1 avaliação a mais (+ thumbnail/títulos se forem eles). Voz e render rodam no PC, sem Claude.">
            <select className={input} value={g.maxRetries} onChange={(e) => set({ maxRetries: Number(e.target.value) })}>
              <option value={0}>Não refazer (só dar a nota)</option>
              <option value={1}>Até 1 vez</option>
              <option value={2}>Até 2 vezes</option>
            </select>
          </Field>
        </div>
      )}
      <p className="mt-2 text-xs text-muted">
        Gasto do limite do Claude Pro: 1 chamada por vídeo quando passa direto; até {1 + g.maxRetries * 3} quando precisa refazer. Desligado, a etapa é pulada.
      </p>
    </Section>
  );
}
