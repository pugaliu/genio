"use client";

import { useEffect, useState } from "react";
import {
  EDIT_PRESETS,
  PACES,
  TEXT_MIX,
  TRANSITIONS,
  VISUAL_STYLES,
  ZOOMS,
  type EditStyle,
  type TemplateInput,
} from "@/lib/templateSchema";
import { Field, input, Section } from "./ui";

type Feedback = { id: number; jobTitle: string | null; rating: 1 | -1; comment: string | null; applied: boolean; source?: "owner" | "auto"; createdAt: string };

/** Cartão de preset com a prévia animada (toca ao passar o mouse; o selecionado toca sempre). */
function PresetCard({ p, selected, onPick }: { p: (typeof EDIT_PRESETS)[number]; selected: boolean; onPick: () => void }) {
  const [hover, setHover] = useState(false);
  const pv = "preview" in p ? p.preview : p.visualStyle;
  const play = hover || selected;
  return (
    <button
      type="button"
      onClick={onPick}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      className={`group overflow-hidden rounded-xl border text-left transition ${selected ? "border-accent ring-2 ring-accent/40" : "border-line hover:border-accent"}`}
    >
      <div className="relative aspect-video bg-black">
        {play ? (
          <video src={`/style-previews/${pv}.mp4`} poster={`/style-previews/${pv}.jpg`} autoPlay muted loop playsInline className="h-full w-full object-cover" />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={`/style-previews/${pv}.jpg`} alt="" className="h-full w-full object-cover" />
        )}
        {selected && <span className="badge badge-info absolute left-2 top-2 bg-white/90 dark:bg-black/70">✓ escolhido</span>}
        {!play && <span className="absolute bottom-2 right-2 rounded-full bg-black/60 px-2 py-0.5 text-[10px] text-white">▶ prévia</span>}
      </div>
      <div className="p-3">
        <p className="text-sm font-semibold">{p.label}</p>
        <p className="mt-0.5 text-xs text-muted">{p.hint}</p>
      </div>
    </button>
  );
}

function Segmented<T extends string | number>({ value, options, onChange }: { value: T; options: readonly { id: T; label: string; name?: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="inline-flex flex-wrap rounded-lg border border-line p-0.5">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          onClick={() => onChange(o.id)}
          title={o.name}
          className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${value === o.id ? "bg-accent-soft text-accent-ink" : "text-muted hover:text-foreground"}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function EditStyleSection({
  t,
  setT,
  templateId,
}: {
  t: TemplateInput;
  setT: (fn: (p: TemplateInput) => TemplateInput) => void;
  templateId?: number;
}) {
  const e = t.editStyle;
  const [feedback, setFeedback] = useState<Feedback[]>([]);
  useEffect(() => {
    if (!templateId) return;
    fetch(`/api/templates/${templateId}/feedback`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setFeedback(d.feedback ?? []))
      .catch(() => {});
  }, [templateId]);

  const setE = (patch: Partial<EditStyle>) => setT((p) => ({ ...p, editStyle: { ...p.editStyle, ...patch } }));
  const pick = (id: string) => {
    const p = EDIT_PRESETS.find((x) => x.id === id)!;
    setT((prev) => ({
      ...prev,
      visualStyle: p.visualStyle,
      burnSubtitles: p.burnSubtitles,
      editStyle: { ...prev.editStyle, preset: p.id, ...p.edit },
    }));
  };
  const owner = feedback.filter((f) => f.source !== "auto");
  const likes = owner.filter((f) => f.rating > 0).length;
  const dislikes = owner.length - likes;
  const autos = feedback.length - owner.length;

  return (
    <Section title="Estilo de edição">
      <p className="mb-3 text-sm text-muted">
        Escolha um estilo pronto (passe o mouse para ver a prévia) e ajuste. O motor segue este estilo em todo vídeo do molde, e ele vai
        <strong> aprendendo</strong> com as suas avaliações (👍/👎 na aba Produção).
      </p>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {EDIT_PRESETS.map((p) => (
          <PresetCard key={p.id} p={p} selected={e.preset === p.id} onPick={() => pick(p.id)} />
        ))}
      </div>

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <Field label="Visual" hint={VISUAL_STYLES.find((s) => s.id === t.visualStyle)?.hint}>
          <select className={input} value={t.visualStyle} onChange={(ev) => setT((p) => ({ ...p, visualStyle: ev.target.value as TemplateInput["visualStyle"] }))}>
            {VISUAL_STYLES.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </Field>
        <Field
          label={`Ritmo da história: ${PACES.find((x) => x.id === e.pace)?.name ?? e.pace}`}
          hint={`${PACES.find((x) => x.id === e.pace)?.hint ?? ""} O roteiro marca o ritmo de cada trecho em volta deste nível (acelera no clímax, desacelera na reflexão).`}
        >
          <div className="flex items-center gap-2 text-xs text-muted">
            <span>🐢</span>
            <Segmented value={e.pace} options={PACES} onChange={(v) => setE({ pace: v })} />
            <span>⚡</span>
          </div>
        </Field>
        <Field label="Transição entre cenas">
          <Segmented value={e.transition} options={TRANSITIONS} onChange={(v) => setE({ transition: v })} />
        </Field>
        <Field label="Zoom nas imagens">
          <Segmented value={e.zoom} options={ZOOMS} onChange={(v) => setE({ zoom: v })} />
        </Field>
        <Field label="Texto na tela" hint={TEXT_MIX.find((x) => x.id === e.textMix)?.hint}>
          <Segmented value={e.textMix} options={TEXT_MIX} onChange={(v) => setE({ textMix: v })} />
        </Field>
        <Field label={e.musicVolume == null ? "Volume da música: o da Config" : `Volume da música: ${Math.round(e.musicVolume * 100)}%`}>
          <div className="flex items-center gap-3">
            <label className="flex items-center gap-1.5 text-xs">
              <input type="checkbox" checked={e.musicVolume == null} onChange={(ev) => setE({ musicVolume: ev.target.checked ? null : 0.15 })} />
              usar o da Config
            </label>
            {e.musicVolume != null && (
              <input type="range" min={0} max={0.5} step={0.01} value={e.musicVolume} onChange={(ev) => setE({ musicVolume: Number(ev.target.value) })} className="flex-1" />
            )}
          </div>
        </Field>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Field label="Suas regras de edição" hint="O motor segue isto à risca. Ex.: “abrir sempre com a cena mais tensa”, “uma fala em balão a cada 3 cenas”.">
          <textarea className={input} rows={5} value={e.rules} onChange={(ev) => setE({ rules: ev.target.value })} maxLength={3000} />
        </Field>
        <div>
          <p className="text-sm font-medium">
            🧠 Aprendido com as avaliações{" "}
            <span className="text-xs font-normal text-muted">
              ({likes} 👍 · {dislikes} 👎{autos ? ` · ${autos} 🤖 notas do Claude` : ""})
            </span>
          </p>
          {e.learned.length ? (
            <ul className="mt-2 space-y-1.5">
              {e.learned.map((l, i) => (
                <li key={i} className="flex items-start gap-2 rounded-lg bg-accent-soft px-3 py-2 text-sm text-accent-ink">
                  <span className="flex-1">{l}</span>
                  <button type="button" className="text-xs opacity-60 hover:opacity-100" title="Esquecer esta regra" onClick={() => setE({ learned: e.learned.filter((_, j) => j !== i) })}>
                    ✕
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-xs text-muted">Nada ainda. Avalie os vídeos prontos deste molde na aba Produção (👍/👎 + o que mudar) e as regras aparecem aqui.</p>
          )}
          {feedback.length > 0 && (
            <details className="mt-3 text-xs text-muted">
              <summary className="cursor-pointer">Ver avaliações ({feedback.length})</summary>
              <ul className="mt-2 space-y-1">
                {feedback.map((f) => (
                  <li key={f.id}>
                    {f.source === "auto" ? "🤖" : f.rating > 0 ? "👍" : "👎"} {f.jobTitle ?? "vídeo"}
                    {f.comment ? ` — “${f.comment}”` : ""}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      </div>
    </Section>
  );
}
