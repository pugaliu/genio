"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  DYNAMICS,
  EDIT_PRESETS,
  FPS_OPTIONS,
  MUSIC_SOURCES,
  PACES,
  TEXT_MIX,
  TRANSITIONS,
  VISUAL_STYLES,
  ZOOMS,
  type EditStyle,
  type TemplateInput,
} from "@/lib/templateSchema";
import { SOUND_MOODS } from "@/lib/soundCatalog";
import { autoCine, CINE, CINE_IDS } from "@/remotion/stick/cine/look";
import { DOC_FONTS, DOC_LINES, DOC_PALETTES, type DocLook } from "@/remotion/doc/look";
import { Field, input, Section } from "./ui";

/** Estilo aprendido aprovado (Fase 12), como vem de /api/learned-styles?approved=1. */
type Learned = { id: number; name: string; description: string; edit: { pace: number; transition: string; zoom: string; textMix: string }; preview: { status: string } };

function LearnedCard({ s, selected, onPick }: { s: Learned; selected: boolean; onPick: () => void }) {
  const [hover, setHover] = useState(false);
  const ready = s.preview.status === "ready";
  const play = ready && (hover || selected);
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
          <video src={`/api/learned-styles/${s.id}/preview?file=mp4`} autoPlay muted loop playsInline className="h-full w-full object-cover" />
        ) : ready ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={`/api/learned-styles/${s.id}/preview?file=jpg`} alt="" className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full items-center justify-center text-xs text-white/70">sem prévia</div>
        )}
        {selected && <span className="badge badge-info absolute left-2 top-2 bg-white/90 dark:bg-black/70">✓ escolhido</span>}
        <span className="absolute bottom-2 left-2 rounded-full bg-black/60 px-2 py-0.5 text-[10px] text-white">🎓 aprendido</span>
      </div>
      <div className="p-3">
        <p className="text-sm font-semibold">{s.name}</p>
        <p className="mt-0.5 line-clamp-2 text-xs text-muted">{s.description}</p>
      </div>
    </button>
  );
}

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

/** Amostra pintada na cor do canal: letra e linha são desenhos do próprio Remotion usados como máscara (scripts/make-doc-samples.ts). */
function DocSample({ look }: { look: DocLook }) {
  const pal = DOC_PALETTES.find((p) => p.id === look.palette)!;
  const mask = (file: string, color: string) => ({ background: color, WebkitMask: `url(/style-previews/doc/${file}.png) center/100% 100%`, mask: `url(/style-previews/doc/${file}.png) center/100% 100%` });
  return (
    <div role="img" aria-label="Amostra da cor, da letra e da linha do canal" className="relative aspect-video">
      <div className="absolute inset-0" style={mask(`letra-${look.font}`, "#fff")} />
      <div className="absolute inset-0" style={mask(`letra-${look.font}-cor`, pal.accent)} />
      <div className="absolute inset-0" style={mask(`linha-${look.line}`, pal.accent)} />
    </div>
  );
}

/** Cor, letra e linha-assinatura do canal de documentário. */
function DocLookPicker({ look, onChange }: { look: DocLook | null; onChange: (l: DocLook | null) => void }) {
  const cur: DocLook = look ?? { palette: "campanha", font: "placa", line: "rota" };
  const pal = DOC_PALETTES.find((p) => p.id === cur.palette)!;
  const set = (patch: Partial<DocLook>) => onChange({ ...cur, ...patch });
  return (
    <div className="mt-5 rounded-xl border border-line p-4">
      <p className="text-sm font-semibold">Identidade do canal</p>
      <p className="mt-0.5 text-xs text-muted">
        Uma cor, uma letra e uma linha que aparecem em toda cena, para o canal ser reconhecido num quadro só. O Gênio escolhe pelo nicho e não repete a de outro molde seu. Vale para os vídeos novos.
      </p>
      {look ? (
        <div className="mt-3 grid gap-4 lg:grid-cols-[1fr_300px]">
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              {DOC_PALETTES.map((p) => (
                <button key={p.id} type="button" title={p.hint} onClick={() => set({ palette: p.id })} className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs ${cur.palette === p.id ? "border-accent ring-2 ring-accent/40" : "border-line hover:border-accent"}`}>
                  <span className="flex h-5 w-8 items-end overflow-hidden rounded" style={{ background: p.base }}>
                    <span className="h-1.5 w-full" style={{ background: p.accent }} />
                  </span>
                  {p.label}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-3">
              <label className="text-xs text-muted">
                Letra
                <select className={input} value={cur.font} onChange={(ev) => set({ font: ev.target.value as DocLook["font"] })}>
                  {DOC_FONTS.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
                </select>
              </label>
              <label className="text-xs text-muted">
                Linha
                <select className={input} value={cur.line} onChange={(ev) => set({ line: ev.target.value as DocLook["line"] })}>
                  {DOC_LINES.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
                </select>
              </label>
              <button type="button" className="self-end pb-2 text-xs underline" onClick={() => onChange(null)}>
                deixar o Gênio escolher ao salvar
              </button>
            </div>
          </div>
          <div className="overflow-hidden rounded-lg" style={{ background: pal.base }}>
            <DocSample look={cur} />
          </div>
        </div>
      ) : (
        <p className="mt-3 text-xs">
          Automática: o Gênio escolhe quando você salvar.{" "}
          <button type="button" className="underline" onClick={() => onChange(cur)}>
            escolher agora
          </button>
        </p>
      )}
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

  const [learned, setLearned] = useState<Learned[]>([]);
  useEffect(() => {
    fetch("/api/learned-styles?approved=1", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setLearned(d.styles ?? []))
      .catch(() => {});
  }, []);
  const pickLearned = (s: Learned) =>
    setT((prev) => ({
      ...prev,
      visualStyle: "aprendido",
      learnedStyleId: s.id,
      editStyle: { ...prev.editStyle, preset: `aprendido:${s.id}`, ...(s.edit as Partial<EditStyle>) },
    }));
  const visualValue = t.visualStyle === "aprendido" ? `aprendido:${t.learnedStyleId ?? ""}` : t.visualStyle;
  const onVisual = (v: string) => {
    if (v.startsWith("aprendido:")) {
      const s = learned.find((x) => x.id === Number(v.slice(10)));
      if (s) setT((p) => ({ ...p, visualStyle: "aprendido", learnedStyleId: s.id }));
    } else setT((p) => ({ ...p, visualStyle: v as TemplateInput["visualStyle"], learnedStyleId: null }));
  };
  const currentLearned = t.visualStyle === "aprendido" ? learned.find((x) => x.id === t.learnedStyleId) : undefined;

  const setE = (patch: Partial<EditStyle>) => setT((p) => ({ ...p, editStyle: { ...p.editStyle, ...patch } }));
  const auto = autoCine(t.visualStyle, e.preset);
  const pick = (id: string) => {
    const p = EDIT_PRESETS.find((x) => x.id === id)!;
    setT((prev) => ({
      ...prev,
      visualStyle: p.visualStyle,
      learnedStyleId: null,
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
        {learned.map((s) => (
          <LearnedCard key={`l${s.id}`} s={s} selected={t.visualStyle === "aprendido" && t.learnedStyleId === s.id} onPick={() => pickLearned(s)} />
        ))}
      </div>
      <p className="mt-2 text-xs text-muted">
        Quer o estilo de outro vídeo? <Link href="/moldes/estilo" className="underline">🎓 Aprender estilo</Link>: coloque 5 a 10 prints numa pasta e o Gênio cria um estilo novo, com prévia
        para você aprovar.
      </p>

      {(t.visualStyle === "noir" || t.visualStyle === "palitinho") && (
        <div className="mt-5">
          <Field
            label="Direção de cinema"
            hint="Como a animação é filmada: personagens de tinta com roupa, luz de lâmpada, closes no rosto e objetos em tela cheia, com cortes dentro da cena. Vale para os próximos roteiros; vídeos já feitos não mudam."
          >
            <select className={input} value={e.cine ?? "auto"} onChange={(ev) => setE({ cine: ev.target.value as EditStyle["cine"] })}>
              <option value="auto">Automática{` (agora: ${auto ? CINE[auto].label : "desenho clássico"})`}</option>
              {CINE_IDS.map((id) => (
                <option key={id} value={id}>
                  {{ noir: "Noir: noite, luz âmbar e um vermelho só", torto: "Mundo torto: cor viva, violeta e turquesa", lampiao: "Lampião: suspense na roça" }[id]}
                </option>
              ))}
              <option value="classico">Desenho clássico (como era antes)</option>
            </select>
          </Field>
        </div>
      )}
      {t.visualStyle === "documentario" && <DocLookPicker look={e.docLook ?? null} onChange={(docLook) => setE({ docLook })} />}

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <Field
          label="Visual"
          hint={
            t.visualStyle === "aprendido"
              ? currentLearned
                ? `Estilo aprendido: ${currentLearned.description}`
                : "Escolha um estilo aprendido aprovado (o que estava aqui foi apagado ou ainda não foi aprovado)."
              : VISUAL_STYLES.find((s) => s.id === t.visualStyle)?.hint
          }
        >
          <select className={input} value={visualValue} onChange={(ev) => onVisual(ev.target.value)}>
            {VISUAL_STYLES.filter((s) => s.id !== "aprendido").map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
            {(learned.length > 0 || t.visualStyle === "aprendido") && (
              <optgroup label="Estilos aprendidos">
                {learned.map((s) => (
                  <option key={s.id} value={`aprendido:${s.id}`}>
                    🎓 {s.name}
                  </option>
                ))}
                {t.visualStyle === "aprendido" && !currentLearned && <option value={visualValue}>🎓 (estilo não encontrado)</option>}
              </optgroup>
            )}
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
          <label className="mt-2 flex items-start gap-2 text-xs">
            <input type="checkbox" className="mt-0.5" checked={e.visualLink ?? true} onChange={(ev) => setE({ visualLink: ev.target.checked })} />
            <span>Emenda visual: em algumas trocas, o fim de uma cena vira o começo da outra (mudança de lugar ou de capítulo).</span>
          </label>
          <label className="mt-1 flex items-start gap-2 text-xs">
            <input type="checkbox" className="mt-0.5" checked={e.beatCuts ?? true} onChange={(ev) => setE({ beatCuts: ev.target.checked })} />
            <span>Cortar no ritmo da música: a imagem troca na batida mais próxima (a voz não muda).</span>
          </label>
        </Field>
        <Field label="Zoom nas imagens">
          <Segmented value={e.zoom} options={ZOOMS} onChange={(v) => setE({ zoom: v })} />
        </Field>
        <Field label={`Movimento: ${DYNAMICS.find((x) => x.id === e.dynamics)?.label ?? e.dynamics}`} hint={DYNAMICS.find((x) => x.id === e.dynamics)?.hint}>
          <Segmented value={e.dynamics} options={DYNAMICS} onChange={(v) => setE({ dynamics: v })} />
        </Field>
        <Field label={`Quadros por segundo: ${e.fps}`} hint={`${FPS_OPTIONS.find((x) => x.id === e.fps)?.hint ?? ""} Vale para os vídeos novos (os prontos mantêm o deles).`}>
          <Segmented value={e.fps} options={FPS_OPTIONS} onChange={(v) => setE({ fps: v })} />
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
        <Field label="Música de fundo" hint={MUSIC_SOURCES.find((x) => x.id === e.musicSource)?.hint}>
          <Segmented value={e.musicSource} options={MUSIC_SOURCES} onChange={(v) => setE({ musicSource: v })} />
        </Field>
        <Field
          label="Clima da música"
          hint={
            e.musicMood === "auto"
              ? "O roteiro escolhe o clima de cada vídeo (pelo tema). Vale para a trilha gerada e para as subpastas da sua pasta de músicas."
              : "Todo vídeo do molde usa este clima."
          }
        >
          <div className="flex items-center gap-2">
            <select className={input} value={e.musicMood} onChange={(ev) => setE({ musicMood: ev.target.value })} disabled={e.musicSource === "nenhuma"}>
              <option value="auto">Automático (o roteiro escolhe)</option>
              {SOUND_MOODS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.emoji} {m.label}
                </option>
              ))}
            </select>
            {e.musicMood !== "auto" && e.musicSource !== "nenhuma" && (
              <audio key={e.musicMood} src={`/api/sounds/music/${e.musicMood}`} controls preload="none" className="h-9 w-56 shrink-0" />
            )}
          </div>
        </Field>
        <Field label="Efeitos sonoros" hint="Whoosh/impacto do ritmo e os efeitos que o roteiro marca na palavra certa (susto, sino, moeda…). Sons que faltarem, o Claude cria e guarda.">
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={e.soundEffects} onChange={(ev) => setE({ soundEffects: ev.target.checked })} />
            ligados
            <Link href="/moldes/sons" className="ml-2 text-xs underline">
              🔊 ver a biblioteca de sons
            </Link>
          </label>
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
