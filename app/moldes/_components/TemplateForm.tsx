"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CLAUDE_MODELS,
  LANGUAGES,
  MOMENT_SUGGESTIONS,
  THUMBNAIL_PRESETS,

  type ChannelOption,
  type TemplateInput,
} from "@/lib/templateSchema";
import type { Voice } from "@/lib/voices";
import { btn, btnGhost, input, Field, Section } from "./ui";
import { EditStyleSection } from "./EditStyleSection";
import { CaptionSection } from "./CaptionSection";
import { QualitySection } from "./QualitySection";
import { TitleSection } from "./TitleSection";
import { ProductIdeas } from "./ProductIdeas";

type Props = {
  initial: TemplateInput;
  templateId?: number; // sem id → cria um novo
  banner?: React.ReactNode;
};

export function TemplateForm({ initial, templateId, banner }: Props) {
  const router = useRouter();
  const [t, setT] = useState<TemplateInput>(initial);
  const [linksText, setLinksText] = useState(initial.referenceLinks.join("\n"));
  const [voices, setVoices] = useState<Voice[]>([]);
  const [channels, setChannels] = useState<ChannelOption[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [preview, setPreview] = useState<{ loading: boolean; url?: string; error?: string }>({ loading: false });
  const audioRef = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    fetch("/api/voices")
      .then((r) => r.json())
      .then((d) => setVoices(d.voices ?? []))
      .catch(() => {});
    fetch("/api/templates")
      .then((r) => r.json())
      .then((d) => setChannels(d.channels ?? []))
      .catch(() => {});
  }, []);

  const set = <K extends keyof TemplateInput>(k: K, v: TemplateInput[K]) => {
    setSaved(false);
    setT((p) => ({ ...p, [k]: v }));
  };
  const setRules = (k: keyof TemplateInput["scriptRules"], v: string) => set("scriptRules", { ...t.scriptRules, [k]: v });
  const setThumb = (k: keyof TemplateInput["thumbnailStyle"], v: string) =>
    set("thumbnailStyle", { ...t.thumbnailStyle, [k]: v } as TemplateInput["thumbnailStyle"]);

  // Vozes do idioma escolhido (mesmo código; se não houver, mesmo idioma base).
  const langVoices = useMemo(() => {
    const exact = voices.filter((v) => v.locale === t.language);
    const list = exact.length ? exact : voices.filter((v) => v.locale.slice(0, 2) === t.language.slice(0, 2));
    if (t.voiceId && !list.some((v) => v.id === t.voiceId))
      return [{ id: t.voiceId, locale: t.language, gender: "?", personalities: "voz atual" }, ...list];
    return list;
  }, [voices, t.language, t.voiceId]);

  function changeLanguage(code: string) {
    const first = voices.find((v) => v.locale === code) ?? voices.find((v) => v.locale.slice(0, 2) === code.slice(0, 2));
    setSaved(false);
    setT((p) => ({ ...p, language: code, voiceId: p.voiceId.startsWith(code) ? p.voiceId : (first?.id ?? p.voiceId) }));
  }

  const rateNum = parseInt(t.voiceRate, 10) || 0;

  async function playPreview() {
    setPreview({ loading: true });
    try {
      const res = await fetch("/api/voices/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ voiceId: t.voiceId, rate: t.voiceRate }),
      });
      const d = await res.json();
      if (!res.ok) return setPreview({ loading: false, error: d.error ?? `HTTP ${res.status}` });
      setPreview({ loading: false, url: d.url });
      setTimeout(() => audioRef.current?.play().catch(() => {}), 50);
    } catch (e) {
      setPreview({ loading: false, error: String(e) });
    }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const referenceLinks = linksText
      .split(/\s+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const body: TemplateInput = { ...t, referenceLinks };
    try {
      const res = await fetch(templateId ? `/api/templates/${templateId}` : "/api/templates", {
        method: templateId ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const d = await res.json();
      if (!res.ok) return setError(d.error ?? `HTTP ${res.status}`);
      setSaved(true);
      if (!templateId) router.push(`/moldes/${d.template.id}`);
    } catch (err) {
      setError(String(err));
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!templateId || !confirm(`Apagar o molde “${t.name}”? Isso não pode ser desfeito.`)) return;
    const res = await fetch(`/api/templates/${templateId}`, { method: "DELETE" });
    if (res.ok) router.push("/moldes");
    else setError((await res.json().catch(() => ({}))).error ?? "Não consegui apagar.");
  }

  return (
    <form onSubmit={save} className="space-y-6">
      {banner}

      {templateId && (
        <div className="card flex flex-wrap items-center justify-between gap-3 p-4">
          <div className="text-sm">
            <p className="font-semibold">🏗️ Kit do canal</p>
            <p className="text-muted">Banner, foto de perfil, marca d&apos;água, texto do “Sobre” e 3 playlists — você aprova e o Gênio aplica no Studio.</p>
          </div>
          <Link href={`/moldes/${templateId}/canal`} className="btn btn-primary btn-sm">
            Montar canal
          </Link>
        </div>
      )}

      <Section title="Canal">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nome do molde" required>
            <input className={input} value={t.name} onChange={(e) => set("name", e.target.value)} placeholder="Ex.: Mistérios da História" required />
          </Field>
          <Field
            label="Canal do YouTube"
            hint={channels.length ? "Cada canal tem um molde só." : "Nenhum canal conectado ainda — o botão “Conectar canal” chega na Fase 7. Dá para ligar depois."}
          >
            <select
              className={input}
              value={t.channelId ?? ""}
              onChange={(e) => set("channelId", e.target.value ? Number(e.target.value) : null)}
            >
              <option value="">— sem canal por enquanto —</option>
              {channels.map((c) => (
                <option key={c.id} value={c.id} disabled={c.templateId != null && c.templateId !== templateId}>
                  {c.name}
                  {c.ytChannelName ? ` (${c.ytChannelName})` : ""}
                  {c.templateId != null && c.templateId !== templateId ? " — já tem molde" : ""}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Nicho">
            <input className={input} value={t.niche} onChange={(e) => set("niche", e.target.value)} placeholder="Ex.: história antiga, aquarismo, finanças" />
          </Field>
          <Field label="Idioma do vídeo">
            <select className={input} value={t.language} onChange={(e) => changeLanguage(e.target.value)}>
              {LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label} — {l.code}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Objetivo do canal">
            <textarea className={input} rows={2} value={t.goal} onChange={(e) => set("goal", e.target.value)} placeholder="Ex.: vender o curso X e chegar a 10 mil inscritos" />
          </Field>
          <Field label="Público">
            <textarea className={input} rows={2} value={t.audience} onChange={(e) => set("audience", e.target.value)} placeholder="Ex.: adultos curiosos 25–45 anos, iniciantes" />
          </Field>
          <Field label="Formato dos vídeos" hint="É o padrão deste molde; dá para trocar em cada vídeo, na Produção.">
            <div className="flex w-fit rounded-lg border border-line p-0.5" role="radiogroup" aria-label="Formato dos vídeos">
              {(["long", "short"] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  role="radio"
                  aria-checked={t.format === f}
                  onClick={() => set("format", f)}
                  className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${t.format === f ? "bg-accent-soft text-accent-ink" : "text-muted hover:text-foreground"}`}
                >
                  {f === "long" ? "▭ Vídeo longo" : "▯ Short vertical"}
                </button>
              ))}
            </div>
          </Field>
          {t.format === "short" ? (
            <Field label={`Duração-alvo: ${t.shortSeconds} s`} hint="Histórias curtas costumam render entre 30 e 50 s; um fato só, entre 15 e 25 s.">
              <input type="range" min={15} max={180} step={5} value={t.shortSeconds} onChange={(e) => set("shortSeconds", Number(e.target.value))} className="w-full" />
            </Field>
          ) : (
            <Field label={`Duração-alvo: ${t.targetMinutes} min`} hint="Vídeos longos: de 8 a 60 minutos.">
              <input type="range" min={8} max={60} value={t.targetMinutes} onChange={(e) => set("targetMinutes", Number(e.target.value))} className="w-full" />
            </Field>
          )}
          <Field
            label="Versão do Claude que faz os vídeos"
            hint={`${CLAUDE_MODELS.find((m) => m.id === t.aiModel)?.hint ?? ""} Dá para trocar só num vídeo, na Produção.`}
          >
            <select className={input} value={t.aiModel} onChange={(e) => set("aiModel", e.target.value as TemplateInput["aiModel"])}>
              {CLAUDE_MODELS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </Field>
        </div>
      </Section>

      <Section title="Voz">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Voz" hint={voices.length ? `${langVoices.length} vozes para ${t.language}` : "Carregando vozes…"}>
            <select className={input} value={t.voiceId} onChange={(e) => set("voiceId", e.target.value)}>
              {langVoices.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.id.replace(/^[a-z]{2}-[A-Z]{2}-/, "").replace(/Neural$/, "")} · {v.gender === "Male" ? "masculina" : v.gender === "Female" ? "feminina" : v.gender} · {v.personalities}
                </option>
              ))}
            </select>
          </Field>
          <Field label={`Velocidade: ${t.voiceRate}`} hint="0% = normal. Narração de documentário costuma ficar entre -5% e +10%.">
            <input
              type="range"
              min={-30}
              max={30}
              step={5}
              value={rateNum}
              onChange={(e) => {
                const n = Number(e.target.value);
                set("voiceRate", `${n >= 0 ? "+" : ""}${n}%`);
              }}
              className="w-full"
            />
          </Field>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <button type="button" onClick={playPreview} disabled={preview.loading || !t.voiceId} className={btnGhost}>
            {preview.loading ? "Gerando amostra…" : "▶ Ouvir amostra"}
          </button>
          {preview.url && <audio ref={audioRef} src={preview.url} controls className="h-8" />}
          {preview.error && <span className="text-sm text-red-600 dark:text-red-400">❌ {preview.error}</span>}
        </div>
      </Section>

      <EditStyleSection
        t={t}
        setT={(fn) => {
          setSaved(false);
          setT(fn);
        }}
        templateId={templateId}
      />

      <CaptionSection
        t={t}
        setT={(fn) => {
          setSaved(false);
          setT(fn);
        }}
      />

      <QualitySection
        t={t}
        setT={(fn) => {
          setSaved(false);
          setT(fn);
        }}
      />

      <TitleSection
        t={t}
        setT={(fn) => {
          setSaved(false);
          setT(fn);
        }}
        templateId={templateId}
      />

      <Section title="Thumbnail e divulgação">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Estilo de thumbnail" hint={THUMBNAIL_PRESETS.find((p) => p.id === t.thumbnailStyle.preset)?.hint}>
            <select className={input} value={t.thumbnailStyle.preset} onChange={(e) => setThumb("preset", e.target.value)}>
              {THUMBNAIL_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Detalhes da thumbnail">
            <textarea className={input} rows={2} value={t.thumbnailStyle.notes} onChange={(e) => setThumb("notes", e.target.value)} placeholder="Cores, fonte, elementos, o que evitar" />
          </Field>
          <label className="flex items-start gap-2 text-sm sm:col-span-2">
            <input
              type="checkbox"
              className="mt-1"
              checked={t.thumbnailStyle.references !== false}
              onChange={(e) => set("thumbnailStyle", { ...t.thumbnailStyle, references: e.target.checked })}
            />
            <span>
              Aprender com as thumbnails de sucesso do nicho
              <span className="block text-xs text-muted">
                Antes de criar, o Claude olha as thumbnails dos vídeos outliers do mesmo nicho (da aba Ideias) e cria no mesmo padrão de sucesso, no
                estilo deste canal e com as imagens do vídeo. Só inspiração: nunca copia texto, composição, rosto ou marca.
              </span>
            </span>
          </label>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-1" checked={t.syntheticContent} onChange={(e) => set("syntheticContent", e.target.checked)} />
            <span>
              Conteúdo sintético realista
              <span className="block text-xs text-muted">
                Marca a divulgação de “conteúdo alterado ou sintético” no YouTube Studio ao enviar.
              </span>
            </span>
          </label>
        </div>
      </Section>

      <Section title="Regras de roteiro">
        <div className="grid gap-4">
          <Field label="Gancho (primeiros 30–60 s)">
            <textarea className={input} rows={3} value={t.scriptRules.hook} onChange={(e) => setRules("hook", e.target.value)} placeholder="Ex.: começar com a cena mais intrigante e uma pergunta que só será respondida no fim" />
          </Field>
          <Field label="Estrutura">
            <textarea className={input} rows={4} value={t.scriptRules.structure} onChange={(e) => setRules("structure", e.target.value)} placeholder="Ex.: 5–7 capítulos; cada um abre com um mini-gancho; resumo e conclusão no final" />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="CTA de inscrição (frase)">
              <input className={input} value={t.scriptRules.subscribeCta} onChange={(e) => setRules("subscribeCta", e.target.value)} placeholder="Ex.: Se você curte histórias assim, se inscreva." />
            </Field>
            <Field label="Momento do CTA">
              <input className={input} list="moments" value={t.scriptRules.subscribeCtaMoment} onChange={(e) => setRules("subscribeCtaMoment", e.target.value)} />
            </Field>
          </div>
        </div>
      </Section>

      <Section title="Produto (opcional)">
        <ProductIdeas
          template={t}
          onPick={(p) => {
            setSaved(false);
            setT((prev) => ({ ...prev, productName: p.name, productPitch: p.pitch, productMoment: p.moment || prev.productMoment }));
          }}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nome do produto">
            <input className={input} value={t.productName} onChange={(e) => set("productName", e.target.value)} />
          </Field>
          <Field label="Link">
            <input className={input} type="url" value={t.productUrl} onChange={(e) => set("productUrl", e.target.value)} placeholder="https://…" />
          </Field>
          <Field label="Frase da chamada">
            <textarea className={input} rows={2} value={t.productPitch} onChange={(e) => set("productPitch", e.target.value)} placeholder="Ex.: O link do meu guia completo está na descrição." />
          </Field>
          <Field label="Momento da chamada">
            <input className={input} list="moments" value={t.productMoment} onChange={(e) => set("productMoment", e.target.value)} />
          </Field>
        </div>
        <div className="mt-4 space-y-3 rounded-lg bg-surface-2 p-3">
          <p className="text-sm font-medium">
            Divulgação{" "}
            <Link className="link text-xs font-normal" href="/produtos">
              📘 criar um infoproduto na aba Produtos
            </Link>
          </p>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={t.productPromo.onScreen} onChange={(e) => set("productPromo", { ...t.productPromo, onScreen: e.target.checked })} />
            Cartão animado na tela na cena da chamada (nome do produto + “link na descrição”)
          </label>
          {t.productPromo.onScreen && (
            <Field label="Linha de baixo do cartão" hint="Vazio = “Link na descrição” no idioma do vídeo.">
              <input className={input} maxLength={60} value={t.productPromo.onScreenText} onChange={(e) => set("productPromo", { ...t.productPromo, onScreenText: e.target.value })} />
            </Field>
          )}
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={t.productPromo.pinComment} onChange={(e) => set("productPromo", { ...t.productPromo, pinComment: e.target.checked })} />
            Ao postar, comentar com o link e fixar o comentário (vídeo agendado: depois da estreia)
          </label>
          {t.productPromo.pinComment && (
            <Field label="Texto do comentário" hint="Vazio = a frase da chamada + o link. Use {link} para escolher onde o link entra. Dá para editar por vídeo na aba Upload.">
              <textarea className={input} rows={2} maxLength={800} value={t.productPromo.commentText} onChange={(e) => set("productPromo", { ...t.productPromo, commentText: e.target.value })} placeholder="📌 Meu guia completo está aqui: {link}" />
            </Field>
          )}
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={t.productPromo.utm} onChange={(e) => set("productPromo", { ...t.productPromo, utm: e.target.checked })} />
            Link com <code>utm</code> diferente por canal (para saber de qual canal veio cada venda)
          </label>
        </div>
      </Section>

      <Section title="Observações e referências">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Observações">
            <textarea className={input} rows={6} value={t.notes} onChange={(e) => set("notes", e.target.value)} placeholder="Tom de voz, palavras a evitar, fontes confiáveis…" />
          </Field>
          <Field label="Links de referência" hint="Um por linha (canais ou vídeos que inspiram o molde).">
            <textarea className={`${input} font-mono text-xs`} rows={6} value={linksText} onChange={(e) => { setSaved(false); setLinksText(e.target.value); }} placeholder="https://www.youtube.com/@canal" />
          </Field>
        </div>
      </Section>

      <datalist id="moments">
        {MOMENT_SUGGESTIONS.map((m) => (
          <option key={m} value={m} />
        ))}
      </datalist>

      <div className="sticky bottom-0 flex flex-wrap items-center gap-3 border-t bg-background/85 py-3 backdrop-blur-xl border-line">
        <button type="submit" disabled={saving} className={btn}>
          {saving ? "Salvando…" : templateId ? "Salvar alterações" : "Salvar molde"}
        </button>
        <button type="button" onClick={() => router.push("/moldes")} className={btnGhost}>
          Voltar
        </button>
        {templateId && (
          <button type="button" onClick={remove} className="ml-auto text-sm text-red-600 hover:underline dark:text-red-400">
            Apagar molde
          </button>
        )}
        {saved && <span className="text-sm text-emerald-600">✅ Salvo</span>}
        {error && <span className="text-sm text-red-600 dark:text-red-400">❌ {error}</span>}
      </div>
    </form>
  );
}
