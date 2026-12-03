"use client";

// Seção "Legendas" do molde (Fase 29): galeria de estilos com prévia animada, opções por estilo, "Criar estilo de
// legenda" (descrição ou print → Claude), salvar os seus estilos e escolher entre queimar no vídeo e/ou enviar .srt.
import { useEffect, useMemo, useRef, useState } from "react";
import { CaptionView } from "@/remotion/captions/CaptionView";
import {
  CAPTION_ANIMATIONS,
  CAPTION_BACKGROUNDS,
  CAPTION_FONTS,
  CAPTION_HIGHLIGHTS,
  CAPTION_POSITIONS,
  CAPTION_PRESETS,
  captionAtTime,
  presetStyle,
  regroupCaptions,
  SAMPLE_DURATION,
  sampleCaptions,
  type CaptionStyle,
} from "@/remotion/captions/style";
import { stylePreviewImage, type TemplateInput } from "@/lib/templateSchema";
import { btn, btnGhost, Field, input, Section } from "./ui";

type Saved = { id: number; name: string; description: string | null; style: CaptionStyle };

const BACKDROPS = [
  "linear-gradient(160deg, #1e3a5f 0%, #4a6b8a 45%, #c9a26b 100%)",
  "linear-gradient(200deg, #2d1b3d 0%, #7a3b5e 50%, #f0a868 100%)",
  "linear-gradient(170deg, #0f2a1d 0%, #3d6b4f 55%, #b8c99a 100%)",
  "linear-gradient(190deg, #111827 0%, #374151 60%, #9ca3af 100%)",
];

/** Prévia ao vivo: desenha o quadro 1920x1080 (ou 1080x1920) reduzido ao tamanho da caixa e anima com rAF. */
function LivePreview({ style, playing, vertical = false, backdrop = BACKDROPS[0] }: { style: CaptionStyle; playing: boolean; vertical?: boolean; backdrop?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0);
  const [tLive, setT] = useState(1.6);
  const t = playing ? tLive : 1.6;
  const W = vertical ? 1080 : 1920;
  const H = vertical ? 1920 : 1080;
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setScale(el.clientWidth / W));
    ro.observe(el);
    return () => ro.disconnect();
  }, [W]);
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      setT(((now - t0) / 1000) % SAMPLE_DURATION);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing]);
  const caps = useMemo(() => regroupCaptions(sampleCaptions(), style.wordsPerLine), [style.wordsPerLine]);
  return (
    <div ref={box} className="relative w-full overflow-hidden bg-black" style={{ aspectRatio: `${W} / ${H}`, background: backdrop }}>
      {scale > 0 && (
        <div style={{ position: "absolute", left: 0, top: 0, width: W, height: H, transform: `scale(${scale})`, transformOrigin: "top left" }}>
          <CaptionView caption={captionAtTime(caps, t)} t={t} width={W} height={H} style={style} />
        </div>
      )}
    </div>
  );
}

function StyleCard({
  label,
  hint,
  style,
  selected,
  onPick,
  onDelete,
  image,
  backdrop,
}: {
  label: string;
  hint: string;
  style: CaptionStyle | null;
  selected: boolean;
  onPick: () => void;
  onDelete?: () => void;
  image?: string;
  backdrop: string;
}) {
  const [hover, setHover] = useState(false);
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onPick}
      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && onPick()}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      className={`relative cursor-pointer overflow-hidden rounded-xl border text-left transition ${selected ? "border-accent ring-2 ring-accent/40" : "border-line hover:border-accent"}`}
    >
      {style ? (
        <LivePreview style={style} playing={hover || selected} backdrop={backdrop} />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={image} alt="" className="aspect-video w-full object-cover" />
      )}
      {selected && <span className="badge badge-info absolute left-2 top-2 bg-white/90 dark:bg-black/70">✓ escolhido</span>}
      {onDelete && (
        <button
          type="button"
          title="Apagar este estilo"
          className="absolute right-2 top-2 rounded-full bg-black/60 px-2 py-0.5 text-[10px] text-white hover:bg-red-600"
          onClick={(e) => {
            e.stopPropagation();
            onDelete();
          }}
        >
          ✕
        </button>
      )}
      <div className="p-2.5">
        <p className="text-sm font-semibold">{label}</p>
        <p className="mt-0.5 line-clamp-2 text-xs text-muted">{hint}</p>
      </div>
    </div>
  );
}

function Segmented<T extends string>({ value, options, onChange }: { value: T; options: readonly { id: T; label: string }[]; onChange: (v: T) => void }) {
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

function Color({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="flex items-center gap-2 text-xs">
      <input type="color" value={value} onChange={(e) => onChange(e.target.value)} className="h-7 w-9 cursor-pointer rounded border border-line bg-transparent" />
      {label}
    </label>
  );
}

/** Reduz o print (máx. 1600 px, JPG) antes de mandar ao servidor. */
async function shrinkImage(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    await new Promise<void>((res, rej) => {
      img.onload = () => res();
      img.onerror = () => rej(new Error("Não consegui abrir a imagem."));
      img.src = url;
    });
    const k = Math.min(1, 1600 / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = Math.round(img.width * k);
    c.height = Math.round(img.height * k);
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", 0.88);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function CaptionSection({ t, setT }: { t: TemplateInput; setT: (fn: (p: TemplateInput) => TemplateInput) => void }) {
  const cs = t.captionStyle;
  const [saved, setSaved] = useState<Saved[]>([]);
  const [vertical, setVertical] = useState(false);
  const [desc, setDesc] = useState("");
  const [print, setPrint] = useState<{ name: string; data: string } | null>(null);
  const [auto, setAuto] = useState<{ loading: boolean; error?: string; notes?: string; name?: string }>({ loading: false });
  const [saveName, setSaveName] = useState("");
  const [saveMsg, setSaveMsg] = useState<string | null>(null);

  const loadSaved = () =>
    fetch("/api/caption-styles", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setSaved(d.styles ?? []))
      .catch(() => {});
  useEffect(() => {
    loadSaved();
  }, []);

  const setStyle = (s: CaptionStyle) => setT((p) => ({ ...p, captionStyle: s }));
  const patch = (x: Partial<CaptionStyle>) => setT((p) => ({ ...p, captionStyle: { ...p.captionStyle, ...x } }));
  const isOwnLook = cs.preset === "estilo";

  const create = async () => {
    setAuto({ loading: true });
    try {
      const r = await fetch("/api/caption-styles/auto", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ description: desc, image: print?.data ?? null }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error ?? "Falhou.");
      setStyle(d.style);
      setSaveName(d.name);
      setAuto({ loading: false, notes: d.notes, name: d.name });
    } catch (e) {
      setAuto({ loading: false, error: e instanceof Error ? e.message : String(e) });
    }
  };

  const saveCurrent = async () => {
    setSaveMsg(null);
    const r = await fetch("/api/caption-styles", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: saveName || "Meu estilo", description: desc || null, style: cs }),
    });
    const d = await r.json();
    if (!r.ok) return setSaveMsg(d.error ?? "Não salvou.");
    setStyle(d.style.style);
    setSaveMsg(`Salvo na galeria como “${d.style.name}”.`);
    loadSaved();
  };

  const remove = async (id: number) => {
    if (!confirm("Apagar este estilo da galeria? Moldes que já usam continuam com as opções atuais.")) return;
    await fetch(`/api/caption-styles?id=${id}`, { method: "DELETE" });
    loadSaved();
  };

  return (
    <Section title="Legendas">
      <div className="mb-4 grid gap-3 sm:grid-cols-2">
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-1" checked={t.burnSubtitles} onChange={(e) => setT((p) => ({ ...p, burnSubtitles: e.target.checked }))} />
          <span>
            Queimar a legenda no vídeo
            <span className="block text-xs text-muted">Fica desenhada na imagem, no estilo escolhido abaixo. Nos Shorts a legenda sempre aparece.</span>
          </span>
        </label>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-1" checked={t.uploadSrt} onChange={(e) => setT((p) => ({ ...p, uploadSrt: e.target.checked }))} />
          <span>
            Enviar a legenda (.srt) ao YouTube
            <span className="block text-xs text-muted">
              Vira legenda “CC” que o espectador liga/desliga (e ajuda o YouTube a entender o vídeo). Dá para usar no lugar de queimar ou junto.
            </span>
          </span>
        </label>
      </div>

      <p className="mb-2 text-sm text-muted">Estilo da legenda queimada (passe o mouse para ver animando):</p>
      <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {CAPTION_PRESETS.map((p, i) => (
          <StyleCard
            key={p.id}
            label={p.label}
            hint={p.hint}
            style={p.id === "estilo" ? null : presetStyle(p.id)}
            image={stylePreviewImage(t)}
            selected={cs.preset === p.id}
            onPick={() => setStyle(presetStyle(p.id))}
            backdrop={BACKDROPS[i % BACKDROPS.length]}
          />
        ))}
        {saved.map((s, i) => (
          <StyleCard
            key={`meu-${s.id}`}
            label={`⭐ ${s.name}`}
            hint={s.description ?? "Criado por você"}
            style={s.style}
            selected={cs.preset === `meu:${s.id}`}
            onPick={() => setStyle(s.style)}
            onDelete={() => remove(s.id)}
            backdrop={BACKDROPS[(i + 1) % BACKDROPS.length]}
          />
        ))}
      </div>

      {isOwnLook ? (
        <p className="mt-4 rounded-lg bg-accent-soft px-3 py-2 text-sm text-accent-ink">
          Usando a legenda que já vem com o estilo visual. Escolha outro cartão para mudar fonte, cores, posição, palavras por vez e animação.
        </p>
      ) : (
        <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
          <div>
            <div className="mb-2 flex items-center justify-between">
              <p className="text-sm font-medium">Prévia</p>
              <Segmented
                value={vertical ? "short" : "long"}
                options={[
                  { id: "long", label: "Vídeo 16:9" },
                  { id: "short", label: "Short" },
                ]}
                onChange={(v) => setVertical(v === "short")}
              />
            </div>
            <div className={vertical ? "mx-auto max-w-[220px]" : ""}>
              <LivePreview style={cs} playing vertical={vertical} backdrop={BACKDROPS[1]} />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Fonte">
              <select className={input} value={cs.font} onChange={(e) => patch({ font: e.target.value as CaptionStyle["font"] })}>
                {CAPTION_FONTS.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={`Tamanho: ${cs.size}px`}>
              <input type="range" min={28} max={140} step={2} value={cs.size} onChange={(e) => patch({ size: Number(e.target.value) })} className="w-full" />
            </Field>
            <Field label={`Palavras por vez: ${cs.wordsPerLine}`}>
              <input type="range" min={1} max={12} value={cs.wordsPerLine} onChange={(e) => patch({ wordsPerLine: Number(e.target.value) })} className="w-full" />
            </Field>
            <Field label="Posição">
              <Segmented value={cs.position} options={CAPTION_POSITIONS} onChange={(v) => patch({ position: v })} />
            </Field>
            <Field label="Animação">
              <select className={input} value={cs.animation} onChange={(e) => patch({ animation: e.target.value as CaptionStyle["animation"] })}>
                {CAPTION_ANIMATIONS.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Destaque">
              <select className={input} value={cs.highlight} onChange={(e) => patch({ highlight: e.target.value as CaptionStyle["highlight"] })}>
                {CAPTION_HIGHLIGHTS.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.label}
                  </option>
                ))}
              </select>
            </Field>
            <div className="flex flex-wrap gap-3 sm:col-span-2">
              <Color label="Texto" value={cs.textColor} onChange={(v) => patch({ textColor: v })} />
              <Color label="Destaque" value={cs.highlightColor} onChange={(v) => patch({ highlightColor: v })} />
              <Color label="Contorno" value={cs.outlineColor} onChange={(v) => patch({ outlineColor: v })} />
              <Color label="Fundo" value={cs.backgroundColor} onChange={(v) => patch({ backgroundColor: v })} />
            </div>
            <Field label={`Contorno: ${cs.outlineWidth}px`}>
              <input type="range" min={0} max={16} value={cs.outlineWidth} onChange={(e) => patch({ outlineWidth: Number(e.target.value) })} className="w-full" />
            </Field>
            <Field label={`Fundo (${Math.round(cs.backgroundOpacity * 100)}%)`}>
              <Segmented value={cs.background} options={CAPTION_BACKGROUNDS} onChange={(v) => patch({ background: v })} />
              {cs.background !== "nenhum" && (
                <input type="range" min={0} max={1} step={0.05} value={cs.backgroundOpacity} onChange={(e) => patch({ backgroundOpacity: Number(e.target.value) })} className="mt-2 w-full" />
              )}
            </Field>
            <div className="flex flex-wrap gap-4 text-sm sm:col-span-2">
              {(
                [
                  ["uppercase", "MAIÚSCULAS"],
                  ["italic", "Itálico"],
                  ["shadow", "Sombra"],
                  ["glow", "Brilho neon"],
                ] as const
              ).map(([k, label]) => (
                <label key={k} className="flex items-center gap-1.5">
                  <input type="checkbox" checked={cs[k]} onChange={(e) => patch({ [k]: e.target.checked })} />
                  {label}
                </label>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
              <input className={`${input} max-w-[220px]`} placeholder="Nome do estilo" value={saveName} onChange={(e) => setSaveName(e.target.value)} maxLength={60} />
              <button type="button" className={btnGhost} onClick={saveCurrent}>
                ⭐ Salvar na galeria
              </button>
              {saveMsg && <span className="text-xs text-muted">{saveMsg}</span>}
            </div>
          </div>
        </div>
      )}

      <details className="mt-5 rounded-lg border border-line p-3">
        <summary className="cursor-pointer text-sm font-medium">✨ Criar estilo de legenda (descrição ou print)</summary>
        <div className="mt-3 grid gap-3 lg:grid-cols-2">
          <Field label="Como você quer a legenda?" hint="Ex.: “amarela, grossa, com contorno preto, 2 palavras por vez no meio da tela, a palavra falada fica verde”.">
            <textarea className={input} rows={3} value={desc} onChange={(e) => setDesc(e.target.value)} maxLength={2000} />
          </Field>
          <Field label="Ou envie um print de um vídeo com a legenda que você gosta" hint="O Claude olha o print e copia o jeito da legenda (1 chamada do seu limite).">
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="text-sm"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return setPrint(null);
                try {
                  setPrint({ name: f.name, data: await shrinkImage(f) });
                } catch (err) {
                  setAuto({ loading: false, error: err instanceof Error ? err.message : String(err) });
                }
              }}
            />
            {print && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={print.data} alt="print" className="mt-2 max-h-32 rounded border border-line" />
            )}
          </Field>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <button type="button" className={btn} disabled={auto.loading || (desc.trim().length < 3 && !print)} onClick={create}>
            {auto.loading ? "Criando…" : "Criar estilo"}
          </button>
          {auto.error && <span className="text-sm text-red-600">{auto.error}</span>}
          {auto.name && !auto.error && (
            <span className="text-sm text-muted">
              Pronto: “{auto.name}” aplicado na prévia acima.{auto.notes ? ` ${auto.notes}` : ""} Ajuste se quiser e clique em ⭐ Salvar na galeria para reaproveitar em outros moldes.
            </span>
          )}
        </div>
      </details>
    </Section>
  );
}
