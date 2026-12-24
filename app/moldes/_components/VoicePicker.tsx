"use client";
// Escolha da voz: cartões das vozes do Estúdio (com ▶ em cada um, para comparar rápido) e a lista das outras.
import { useMemo, useRef, useState } from "react";
import type { Voice } from "@/lib/voices";
import { btnGhost, input } from "./ui";

const genderLabel = (g: string) => (g === "Male" ? "masculina" : g === "Female" ? "feminina" : g);
const isStudio = (id: string) => id.startsWith("studio:");

export function VoicePicker({ voices, value, rate, language, onChange }: { voices: Voice[]; value: string; rate: string; language: string; onChange: (id: string) => void }) {
  const [gender, setGender] = useState<"todas" | "Male" | "Female">("todas");
  const [state, setState] = useState<{ id: string; loading: boolean; error?: string } | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);

  const studio = useMemo(() => voices.filter((v) => isStudio(v.id)), [voices]);
  const others = useMemo(() => {
    const rest = voices.filter((v) => !isStudio(v.id));
    const exact = rest.filter((v) => v.locale === language);
    const list = exact.length ? exact : rest.filter((v) => v.locale.slice(0, 2) === language.slice(0, 2));
    return value && !isStudio(value) && !list.some((v) => v.id === value) ? [{ id: value, locale: language, gender: "?", personalities: "voz atual" }, ...list] : list;
  }, [voices, language, value]);
  const missing = isStudio(value) && !studio.some((v) => v.id === value);

  async function play(id: string) {
    audio.current?.pause();
    if (state?.id === id && !state.loading && !state.error) return setState(null);
    setState({ id, loading: true });
    try {
      const res = await fetch("/api/voices/preview", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ voiceId: id, rate, language }) });
      const d = await res.json();
      if (!res.ok) return setState({ id, loading: false, error: d.error ?? `HTTP ${res.status}` });
      const a = new Audio(d.url);
      audio.current = a;
      a.onended = () => setState((s) => (s?.id === id ? null : s));
      await a.play();
      setState({ id, loading: false });
    } catch (e) {
      setState({ id, loading: false, error: String(e) });
    }
  }
  const icon = (id: string) => (state?.id !== id ? "▶" : state.loading ? "…" : state.error ? "▶" : "■");

  return (
    <div className="space-y-4">
      {studio.length > 0 && (
        <div>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-medium">Vozes do Estúdio <span className="font-normal text-muted">({studio.length}, as mais naturais)</span></p>
            <div className="flex gap-1">
              {(["todas", "Male", "Female"] as const).map((g) => (
                <button key={g} type="button" onClick={() => setGender(g)} className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${gender === g ? "bg-accent-soft text-accent" : "text-muted hover:text-foreground"}`}>
                  {g === "todas" ? "Todas" : g === "Male" ? "Masculinas" : "Femininas"}
                </button>
              ))}
            </div>
          </div>
          <div role="radiogroup" aria-label="Voz do Estúdio" className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {studio
              .filter((v) => gender === "todas" || v.gender === gender)
              .map((v) => (
                <div key={v.id} className={`flex items-center gap-3 rounded-xl border p-3 transition ${value === v.id ? "border-accent ring-2 ring-accent/30" : "border-line hover:border-accent/50"}`}>
                  <button type="button" onClick={() => play(v.id)} aria-label={`Ouvir ${v.name}`} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent-soft text-sm text-accent">
                    {icon(v.id)}
                  </button>
                  <button type="button" role="radio" aria-checked={value === v.id} onClick={() => onChange(v.id)} className="min-w-0 flex-1 text-left">
                    <span className="block text-sm font-medium">{v.name}</span>
                    <span className="block text-xs text-muted">{v.personalities.replace(/^Estúdio · /, "")}</span>
                  </button>
                </div>
              ))}
          </div>
          {!language.startsWith("pt") && <p className="mt-2 text-xs text-muted">Estas vozes nasceram falando português do Brasil; em outro idioma podem ter sotaque. Ouça a amostra antes de escolher.</p>}
        </div>
      )}
      {missing && <p className="text-sm text-red-600 dark:text-red-400">Este molde usa uma voz do Estúdio, que não está instalada neste PC. Dê dois cliques em Instalar-Vozes.bat na pasta do Gênio ou escolha outra voz abaixo.</p>}
      <div>
        <p className="mb-2 text-sm font-medium">{studio.length ? "Outras vozes" : "Voz"} <span className="font-normal text-muted">({others.length} para {language})</span></p>
        <div className="flex items-center gap-2">
          <select className={input} value={isStudio(value) ? "" : value} onChange={(e) => e.target.value && onChange(e.target.value)}>
            {isStudio(value) && <option value="">Usando uma voz do Estúdio</option>}
            {others.map((v) => (
              <option key={v.id} value={v.id}>
                {v.id.replace(/^[a-z]{2}-[A-Z]{2}-/, "").replace(/Neural$/, "")} · {genderLabel(v.gender)} · {v.personalities}
              </option>
            ))}
          </select>
          <button type="button" className={`${btnGhost} shrink-0`} disabled={isStudio(value) || !value} onClick={() => play(value)}>
            {icon(value)} Ouvir
          </button>
        </div>
      </div>
      {state?.error && <p className="text-sm text-red-600 dark:text-red-400">{state.error}</p>}
    </div>
  );
}
