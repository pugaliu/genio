"use client";

// Kit do canal (Fase 15): "Montar canal" → o Claude monta banner, foto de perfil, marca d'água, "Sobre" e 3 playlists
// (1 chamada) → o Gênio desenha as imagens → o dono ajusta (grátis), aprova e manda aplicar no Studio pelo Chrome.
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { PageHeader } from "@/components/EmptyTab";
import {
  ABOUT_MAX,
  AVATAR_LAYOUTS,
  BANNER,
  BANNER_DESKTOP,
  BANNER_LAYOUTS,
  BANNER_SAFE,
  contrastRatio,
  WATERMARK_LAYOUTS,
  type ChannelKitSpec,
  type ChannelKitView,
  type KitItemResult,
} from "@/lib/channelKitSchema";
import { btn, btnGhost, Field, input, Section } from "./ui";

type View = {
  kit: ChannelKitView | null;
  template: { id: number; name: string; language: string; productUrl: string };
  channel: { id: number; name: string; ytChannelId: string | null; ytChannelName: string | null; review: boolean } | null;
  blocker: string | null;
  busy: string | null;
};

const pct = (n: number) => `${n * 100}%`;

/** Recorte central do banner (como o YouTube mostra em cada aparelho). */
function BannerCrop({ src, w, h, label }: { src: string; w: number; h: number; label: string }) {
  return (
    <div>
      <div className="relative w-full overflow-hidden rounded-lg border border-black/10" style={{ aspectRatio: `${w} / ${h}` }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt={label}
          className="absolute max-w-none"
          style={{ width: pct(BANNER.w / w), left: pct(-(BANNER.w - w) / 2 / w), top: pct(-(BANNER.h - h) / 2 / h) }}
        />
      </div>
      <p className="mt-1 text-xs text-muted">{label}</p>
    </div>
  );
}

async function fileToDataUrl(file: File): Promise<string> {
  return new Promise((ok, fail) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result));
    r.onerror = () => fail(new Error(`Não consegui ler ${file.name}.`));
    r.readAsDataURL(file);
  });
}

function ResultLine({ label, r }: { label: string; r?: KitItemResult }) {
  if (!r) return null;
  return (
    <li>
      {r.ok ? "✅" : "⚠️"} <strong>{label}</strong>: {r.message}
    </li>
  );
}

export function ChannelKitEditor() {
  const { id } = useParams<{ id: string }>();
  const [v, setV] = useState<View | null>(null);
  const [spec, setSpec] = useState<ChannelKitSpec | null>(null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hint, setHint] = useState("");
  const [guides, setGuides] = useState(true);
  const [photoIndex, setPhotoIndex] = useState(0);

  const apply = useCallback((d: View) => {
    setV(d);
    if (d.kit) setSpec(d.kit.spec);
    setDirty(false);
  }, []);

  const load = useCallback(async (): Promise<View | null> => {
    const r = await fetch(`/api/templates/${id}/kit`, { cache: "no-store" }).catch(() => null);
    return r?.ok ? ((await r.json()) as View) : null;
  }, [id]);

  useEffect(() => {
    fetch(`/api/templates/${id}/kit`, { cache: "no-store" })
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) setError(d.error ?? `HTTP ${r.status}`);
        else apply(d as View);
      })
      .catch((e) => setError(String(e)));
  }, [id, apply]);

  // enquanto aplica no Studio, atualiza o andamento
  const running = v?.kit?.apply.status === "running";
  useEffect(() => {
    if (!running) return;
    const t = setInterval(async () => {
      const d = await load();
      if (d) {
        setV(d);
        if (d.kit?.apply.status !== "running") clearInterval(t);
      }
    }, 3000);
    return () => clearInterval(t);
  }, [running, load]);

  async function post(label: string, body: object) {
    setBusy(label);
    setError(null);
    try {
      const r = await fetch(`/api/templates/${id}/kit`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const d = await r.json();
      if (!r.ok) {
        setError(d.error ?? `Erro ${r.status}`);
        if (d.kit !== undefined) setV(d);
        return null;
      }
      apply(d);
      return d;
    } catch (e) {
      setError(String(e));
      return null;
    } finally {
      setBusy(null);
    }
  }

  if (error && !v) return <p className="text-sm text-red-600">❌ {error}</p>;
  if (!v) return <p className="text-sm text-muted">Carregando…</p>;

  const kit = v.kit;
  const img = (f: "banner" | "avatar" | "watermark") => (kit?.files[f] ? `/api/templates/${id}/kit/image?file=${f}&v=${kit.files[f]}` : null);
  const set = (fn: (s: ChannelKitSpec) => ChannelKitSpec) => {
    setSpec((s) => (s ? fn(structuredClone(s)) : s));
    setDirty(true);
  };
  const lowContrast = spec ? contrastRatio(spec.colors.text, spec.colors.bg) < 3 : false;

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Kit do canal: ${v.template.name}`}
        description="Banner 2560x1440, foto de perfil, marca d'água, texto do “Sobre” e 3 playlists. Você confere, ajusta e aprova; depois o Gênio aplica no YouTube Studio pelo Chrome do canal."
        actions={
          <Link href={`/moldes/${id}`} className={btnGhost}>
            ← Voltar ao molde
          </Link>
        }
      />

      {error && <p className="rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-600">❌ {error}</p>}

      {!kit ? (
        <Section title="Montar canal">
          <p className="mb-3 text-sm text-muted">
            O Claude lê o molde (nicho, público, estilo, produto) e monta a identidade do canal numa chamada só (~30–60 s). Depois o Gênio desenha as imagens
            (~1 min na primeira vez). Nada vai para o YouTube sem você aprovar.
          </p>
          <Field label="Pedido (opcional)" hint="Ex.: cores escuras com dourado; playlists por época histórica; banner com a frase “História sem enrolação”.">
            <textarea className={input} rows={2} value={hint} onChange={(e) => setHint(e.target.value)} />
          </Field>
          <button type="button" className={`${btn} mt-3`} disabled={!!busy} onClick={() => post("generate", { action: "generate", hint })}>
            {busy === "generate" ? "Montando o canal… (~1–2 min)" : "🏗️ Montar canal"}
          </button>
        </Section>
      ) : (
        spec && (
          <>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className={`badge ${kit.status === "approved" ? "badge-ok" : "badge-warn"}`}>{kit.status === "approved" ? "Aprovado" : "Esperando sua aprovação"}</span>
              {kit.apply.status === "success" && <span className="badge badge-ok">Aplicado no Studio</span>}
              {kit.apply.status === "partial" && <span className="badge badge-warn">Aplicado em parte</span>}
              {kit.apply.status === "error" && <span className="badge badge-bad">Falhou no Studio</span>}
              {running && <span className="badge badge-info">Aplicando no Studio…</span>}
              {dirty && <span className="badge badge-muted">Mudanças não salvas</span>}
            </div>
            {kit.renderError && <p className="rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-600">❌ {kit.renderError}</p>}

            <Section title="Banner (2560x1440)">
              {img("banner") ? (
                <div className="space-y-3">
                  <div className="relative overflow-hidden rounded-lg border border-black/10">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={img("banner")!} alt="Banner" className="block w-full" />
                    {guides && (
                      <>
                        <div
                          className="pointer-events-none absolute left-0 right-0 border-y-2 border-dashed border-sky-400/80"
                          style={{ top: pct((BANNER.h - BANNER_DESKTOP.h) / 2 / BANNER.h), height: pct(BANNER_DESKTOP.h / BANNER.h) }}
                        />
                        <div
                          className="pointer-events-none absolute border-2 border-dashed border-lime-400"
                          style={{
                            left: pct((BANNER.w - BANNER_SAFE.w) / 2 / BANNER.w),
                            width: pct(BANNER_SAFE.w / BANNER.w),
                            top: pct((BANNER.h - BANNER_SAFE.h) / 2 / BANNER.h),
                            height: pct(BANNER_SAFE.h / BANNER.h),
                          }}
                        />
                      </>
                    )}
                  </div>
                  <label className="flex items-center gap-2 text-xs text-muted">
                    <input type="checkbox" checked={guides} onChange={(e) => setGuides(e.target.checked)} />
                    Mostrar as áreas: <span className="text-lime-600">verde = aparece em todo lugar (celular)</span> ·{" "}
                    <span className="text-sky-600">azul = faixa do computador</span> · o resto só aparece na TV
                  </label>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <BannerCrop src={img("banner")!} w={BANNER_DESKTOP.w} h={BANNER_DESKTOP.h} label="Como aparece no computador" />
                    <BannerCrop src={img("banner")!} w={BANNER_SAFE.w} h={BANNER_SAFE.h} label="Como aparece no celular" />
                  </div>
                </div>
              ) : (
                <p className="text-sm text-muted">Ainda sem imagem: clique em “Salvar e redesenhar”.</p>
              )}
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={!!busy}
                  onClick={async () => {
                    const d = await post("photo", { action: "photo", index: photoIndex + 1 });
                    if (d?.photo) setPhotoIndex(d.photo.index);
                  }}
                >
                  {busy === "photo" ? "Trocando…" : "🔄 Trocar a foto de fundo"}
                </button>
                <label className={`btn btn-secondary btn-sm ${busy ? "pointer-events-none opacity-50" : "cursor-pointer"}`}>
                  {busy === "photo-upload" ? "Enviando…" : "📁 Usar uma imagem minha"}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      e.target.value = "";
                      if (f) post("photo-upload", { action: "photo-upload", image: await fileToDataUrl(f) });
                    }}
                  />
                </label>
                {kit.hasPhoto && (
                  <button type="button" className="btn btn-ghost btn-sm" disabled={!!busy} onClick={() => post("photo-remove", { action: "photo-remove" })}>
                    Sem foto (só cores)
                  </button>
                )}
                {img("banner") && (
                  <a className="link text-xs" href={`${img("banner")}&download=1`}>
                    Baixar banner
                  </a>
                )}
              </div>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <Field label="Layout">
                  <select className={input} value={spec.banner.layout} onChange={(e) => set((s) => ((s.banner.layout = e.target.value as typeof s.banner.layout), s))}>
                    {BANNER_LAYOUTS.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.label} — {l.hint}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Nome do canal">
                  <input className={input} maxLength={40} value={spec.channelName} onChange={(e) => set((s) => ((s.channelName = e.target.value), s))} />
                </Field>
                <Field label="Texto grande do banner" hint="Até 40 caracteres.">
                  <input className={input} maxLength={40} value={spec.banner.headline} onChange={(e) => set((s) => ((s.banner.headline = e.target.value), s))} />
                </Field>
                <Field label="Palavra em destaque" hint="Uma palavra do texto grande, pintada na cor de destaque.">
                  <input className={input} maxLength={40} value={spec.banner.highlight} onChange={(e) => set((s) => ((s.banner.highlight = e.target.value), s))} />
                </Field>
                <Field label="Frase (promessa do canal)" hint="Até 80 caracteres; curta fica melhor no celular.">
                  <input className={input} maxLength={80} value={spec.banner.tagline} onChange={(e) => set((s) => ((s.banner.tagline = e.target.value), s))} />
                </Field>
                <Field label="Etiqueta" hint="Ex.: “Vídeo novo toda terça”. Vazio = sem etiqueta.">
                  <input className={input} maxLength={36} value={spec.banner.badge} onChange={(e) => set((s) => ((s.banner.badge = e.target.value), s))} />
                </Field>
              </div>
              <div className="mt-4 flex flex-wrap gap-4">
                {(
                  [
                    ["bg", "Fundo"],
                    ["bg2", "Fundo 2"],
                    ["accent", "Destaque"],
                    ["text", "Texto"],
                  ] as const
                ).map(([k, label]) => (
                  <label key={k} className="flex items-center gap-2 text-sm">
                    <input type="color" value={spec.colors[k]} onChange={(e) => set((s) => ((s.colors[k] = e.target.value), s))} />
                    {label}
                  </label>
                ))}
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={spec.banner.photo} onChange={(e) => set((s) => ((s.banner.photo = e.target.checked), s))} />
                  Usar a foto de fundo
                </label>
              </div>
              {lowContrast && <p className="mt-2 text-xs text-amber-600">⚠ O texto e o fundo têm pouco contraste; o texto pode ficar difícil de ler.</p>}
            </Section>

            <div className="grid gap-6 lg:grid-cols-2">
              <Section title="Foto de perfil (800x800)">
                <div className="flex items-center gap-4">
                  {img("avatar") ? (
                    <>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={img("avatar")!} alt="Foto de perfil" className="h-32 w-32 rounded-full border border-black/10" />
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={img("avatar")!} alt="" className="h-10 w-10 rounded-full border border-black/10" />
                    </>
                  ) : (
                    <p className="text-sm text-muted">Sem imagem ainda.</p>
                  )}
                </div>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <Field label="Layout">
                    <select className={input} value={spec.avatar.layout} onChange={(e) => set((s) => ((s.avatar.layout = e.target.value as typeof s.avatar.layout), s))}>
                      {AVATAR_LAYOUTS.map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.label}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Iniciais" hint="1 a 3 letras.">
                    <input className={input} maxLength={3} value={spec.avatar.monogram} onChange={(e) => set((s) => ((s.avatar.monogram = e.target.value.toUpperCase()), s))} />
                  </Field>
                </div>
                {img("avatar") && (
                  <a className="link mt-2 inline-block text-xs" href={`${img("avatar")}&download=1`}>
                    Baixar foto de perfil
                  </a>
                )}
              </Section>

              <Section title="Marca d'água (150x150)">
                <div className="relative h-32 overflow-hidden rounded-lg bg-gradient-to-br from-slate-700 to-slate-900">
                  <span className="absolute left-3 top-3 text-xs text-white/60">assim aparece no canto do vídeo</span>
                  {img("watermark") && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={img("watermark")!} alt="Marca d'água" className="absolute bottom-3 right-3 h-14 w-14 opacity-90" />
                  )}
                </div>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <Field label="Layout">
                    <select
                      className={input}
                      value={spec.watermark.layout}
                      onChange={(e) => set((s) => ((s.watermark.layout = e.target.value as typeof s.watermark.layout), s))}
                    >
                      {WATERMARK_LAYOUTS.map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.label}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Texto do botão" hint="Até 14 caracteres.">
                    <input className={input} maxLength={14} value={spec.watermark.text} onChange={(e) => set((s) => ((s.watermark.text = e.target.value.toUpperCase()), s))} />
                  </Field>
                </div>
              </Section>
            </div>

            <Section title="Sobre (descrição do canal)">
              <textarea className={input} rows={7} maxLength={ABOUT_MAX} value={spec.about} onChange={(e) => set((s) => ((s.about = e.target.value), s))} />
              <p className="mt-1 text-xs text-muted">
                {spec.about.length}/{ABOUT_MAX} caracteres. A 1ª frase é a que aparece na busca.
                {v.template.productUrl && !spec.about.includes(v.template.productUrl) && " (O link do produto do molde não está no texto.)"}
              </p>
              <Field label="Palavras-chave do canal" hint="Separadas por vírgula. O Gênio ainda não preenche no Studio: copie em Configurações → Canal → Palavras-chave.">
                <input
                  className={input}
                  value={spec.keywords.join(", ")}
                  onChange={(e) =>
                    set(
                      (s) => (
                        (s.keywords = e.target.value
                          .split(",")
                          .map((x) => x.trim())
                          .filter(Boolean)
                          .slice(0, 15)),
                        s
                      ),
                    )
                  }
                />
              </Field>
            </Section>

            <Section title="3 playlists">
              <div className="grid gap-4 md:grid-cols-3">
                {spec.playlists.map((pl, i) => (
                  <div key={i} className="space-y-2">
                    <Field label={`Playlist ${i + 1}`}>
                      <input className={input} maxLength={150} value={pl.title} onChange={(e) => set((s) => ((s.playlists[i].title = e.target.value), s))} />
                    </Field>
                    <textarea
                      className={input}
                      rows={3}
                      placeholder="Descrição"
                      value={pl.description}
                      onChange={(e) => set((s) => ((s.playlists[i].description = e.target.value), s))}
                    />
                  </div>
                ))}
              </div>
              <p className="mt-2 text-xs text-muted">O Gênio cria as playlists vazias e públicas; playlists com o mesmo nome que já existem no canal não são criadas de novo.</p>
            </Section>

            {kit.notes && (
              <p className="rounded-lg bg-accent-soft px-3 py-2 text-sm text-accent-ink">
                <strong>Por que assim:</strong> {kit.notes}
              </p>
            )}

            <Section title="Salvar, refazer e aprovar">
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" className={btn} disabled={!!busy || running} onClick={() => post("save", { action: "save", spec })}>
                  {busy === "save" ? "Redesenhando… (~1 min)" : "💾 Salvar e redesenhar"}
                </button>
                <button
                  type="button"
                  className={btn}
                  disabled={!!busy || dirty || running || kit.status === "approved" || !kit.files.banner}
                  title={dirty ? "Salve as mudanças antes de aprovar." : undefined}
                  onClick={() => post("approve", { action: "approve" })}
                >
                  ✅ Aprovar o kit
                </button>
              </div>
              <div className="mt-4">
                <Field label="Refazer com o Claude (1 chamada)" hint="Diga o que mudar; o Claude parte do kit atual. Suas edições não salvas se perdem.">
                  <textarea className={input} rows={2} value={hint} onChange={(e) => setHint(e.target.value)} placeholder="Ex.: cores mais claras e playlists por nível (iniciante, intermediário, avançado)" />
                </Field>
                <button type="button" className={`${btnGhost} mt-2`} disabled={!!busy || running} onClick={() => post("generate", { action: "generate", hint })}>
                  {busy === "generate" ? "Refazendo… (~1–2 min)" : "✨ Refazer com o Claude"}
                </button>
              </div>
            </Section>

            <Section title="Aplicar no YouTube Studio">
              <p className="text-sm text-muted">
                {v.channel
                  ? `Canal: ${v.channel.ytChannelName ?? v.channel.name}${v.channel.ytChannelId ? ` (${v.channel.ytChannelId})` : " — não conectado"}. `
                  : "Este molde ainda não tem canal. "}
                O Gênio abre o Chrome desse canal, confere que é o canal certo, envia a foto, o banner e a marca d&apos;água, escreve o “Sobre” e cria as playlists.
                {v.channel?.review && " Como “Revisar antes de agendar” está ligado neste canal, quem clica em “Publicar” (e em “Criar” das playlists) é você."}
              </p>
              <button
                type="button"
                className="btn btn-youtube mt-3"
                disabled={!!busy || running || !!v.blocker || !!v.busy || dirty}
                onClick={() => post("apply", { action: "apply" })}
              >
                {running ? "Aplicando…" : "▶ Aplicar no YouTube Studio"}
              </button>
              {(v.blocker || v.busy) && !running && <p className="mt-2 text-xs text-amber-600">⚠ {v.blocker ?? v.busy}</p>}
              {kit.apply.message && <p className="mt-3 text-sm">{kit.apply.message}</p>}
              {(kit.apply.result.banner || kit.apply.result.playlists) && (
                <ul className="mt-2 space-y-1 text-sm">
                  <ResultLine label="Foto do perfil" r={kit.apply.result.avatar} />
                  <ResultLine label="Banner" r={kit.apply.result.banner} />
                  <ResultLine label="Marca d'água" r={kit.apply.result.watermark} />
                  <ResultLine label="Sobre" r={kit.apply.result.about} />
                  {kit.apply.result.playlists?.map((p, i) => (
                    <ResultLine key={i} label={`Playlist “${p.title}”`} r={p} />
                  ))}
                </ul>
              )}
              {kit.apply.at && <p className="mt-2 text-xs text-muted">Última aplicação: {new Date(kit.apply.at.replace(" ", "T") + "Z").toLocaleString("pt-BR")}</p>}
            </Section>
          </>
        )
      )}
    </div>
  );
}
