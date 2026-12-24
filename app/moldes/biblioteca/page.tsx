"use client";

// Biblioteca do palitinho (Fase 24): o que já existe pronto (cenários, ações, objetos, personagens) e as peças novas
// que o Claude criou quando um roteiro pediu algo que não existia. Dá para criar uma peça à mão (1 chamada) e apagar.
import { useCallback, useEffect, useState } from "react";
import { PageHeader } from "@/components/EmptyTab";
import { PIECE_KIND_LABEL, PIECE_KINDS, type PieceKind, type StickPiece } from "@/remotion/stick/pieces";
import { btn, btnGhost, Field, input, Section } from "../_components/ui";

type CatalogItem = { id: string; label: string; file: string };
type Drawing = { id: string; body: string; box: number };
type LibraryPiece = { piece: StickPiece; preview: string | null; uses: number; sourceJob: number | null; createdAt: string };

const KIND_HINT: Record<PieceKind, string> = {
  cenario: "Ex.: cemitério com lápides tortas e um portão de ferro, neblina.",
  objeto: "Ex.: guarda-chuva vermelho aberto, na mão do boneco.",
  personagem: "Ex.: dragão verde pequeno que voa batendo as asas (ameaça).",
  acao: "Ex.: dançar balançando os braços para os lados.",
};

function detail(p: StickPiece): string {
  if (p.kind === "cenario") return `${p.base === "fechado" ? "lugar fechado" : "ao ar livre"} · ${p.far.length + p.near.length} formas`;
  if (p.kind === "objeto") return `${{ mao: "na mão", chao: "no chão", fundo: "ao fundo", ceu: "no céu" }[p.place]} · ${p.shapes.length} formas`;
  if (p.kind === "personagem") return `${p.role === "ameaca" ? "ameaça" : "companheiro"} · ${p.motion} · ${p.shapes.length} formas`;
  return `${p.frames.length} poses · ${p.move} · ${p.period}s`;
}

export default function StickLibraryPage() {
  const [builtin, setBuiltin] = useState<Record<PieceKind, CatalogItem[]> | null>(null);
  const [pieces, setPieces] = useState<LibraryPiece[]>([]);
  const [kind, setKind] = useState<PieceKind>("objeto");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [counts, setCounts] = useState({ drawings: 0, motions: 0 });
  const [query, setQuery] = useState("");
  const [drawings, setDrawings] = useState<Drawing[] | null>(null);
  const [stamp, setStamp] = useState(0);

  const load = useCallback(async () => {
    const r = await fetch("/api/stick-pieces", { cache: "no-store" });
    const j = (await r.json()) as { builtin: Record<PieceKind, CatalogItem[]>; pieces: LibraryPiece[]; drawingCount: number; motionCount: number };
    setBuiltin(j.builtin);
    setPieces(j.pieces);
    setCounts({ drawings: j.drawingCount, motions: j.motionCount });
    setStamp(Date.now());
  }, []);
  useEffect(() => {
    Promise.resolve()
      .then(load)
      .catch(() => {});
  }, [load]);

  async function searchDrawings() {
    if (query.trim().length < 2) return;
    const r = await fetch(`/api/stick-pieces?q=${encodeURIComponent(query.trim())}`, { cache: "no-store" });
    setDrawings(((await r.json()) as { drawings: Drawing[] }).drawings);
  }

  async function create() {
    setBusy(true);
    setMsg(null);
    try {
      const r = await fetch("/api/stick-pieces", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind, name, description }) });
      const j = (await r.json()) as { error?: string; logs?: string[] };
      if (!r.ok) setMsg({ ok: false, text: j.error ?? "Falhou." });
      else {
        setMsg({ ok: true, text: (j.logs ?? []).join(" ") || "Peça criada." });
        setName("");
        setDescription("");
        await load();
      }
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    if (!confirm(`Apagar a peça "${id}" da biblioteca? Vídeos já feitos não mudam.`)) return;
    await fetch(`/api/stick-pieces/${id}`, { method: "DELETE" });
    await load();
  }

  return (
    <div>
      <PageHeader
        title="🧩 Biblioteca do palitinho"
        description="Tudo que a animação de palitinho sabe desenhar. Quando um roteiro pede algo que não existe (um cemitério, um dragão, uma dança…), o Claude cria a peça, o Gênio confere desenhando uma imagem e guarda aqui para os próximos vídeos."
      />

      <Section title={`Desenhos prontos${counts.drawings ? ` (${counts.drawings.toLocaleString("pt-BR")})` : ""}`}>
        <p className="mb-3 text-sm text-muted">
          O roteiro pede objetos, bichos e construções pelo nome e o Gênio acha o desenho sozinho, sem gastar o limite da IA. Procure aqui para ver o que existe (em inglês acha mais).
          {counts.motions > 0 && ` O boneco também tem ${counts.motions} movimentos capturados de pessoas de verdade.`}
        </p>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void searchDrawings();
          }}
        >
          <input className={input} value={query} onChange={(e) => setQuery(e.target.value)} maxLength={60} placeholder="tractor, lantern, vaca…" aria-label="Procurar desenho" />
          <button type="submit" className={btn} disabled={query.trim().length < 2}>
            Procurar
          </button>
        </form>
        {drawings && drawings.length === 0 && <p className="mt-3 text-sm text-muted">Nada com esse nome. Tente em inglês, ou crie a peça abaixo.</p>}
        {drawings && drawings.length > 0 && (
          <div className="mt-4 grid grid-cols-4 gap-3 sm:grid-cols-6 lg:grid-cols-9">
            {drawings.map((d) => (
              <figure key={d.id} className="text-center">
                <svg viewBox={`0 0 ${d.box} ${d.box}`} className="mx-auto h-14 w-14" dangerouslySetInnerHTML={{ __html: d.body }} />
                <figcaption className="mt-1 break-words text-[11px] text-muted">{d.id.split(":")[1]}</figcaption>
              </figure>
            ))}
          </div>
        )}
        <p className="mt-3 text-xs text-muted">Fontes: Tabler Icons (MIT) e game-icons.net (CC BY 3.0; o crédito entra sozinho na descrição do vídeo). Movimentos: mocap.cs.cmu.edu.</p>
      </Section>

      <Section title="Peças criadas pelo Claude">
        {pieces.length === 0 ? (
          <p className="text-sm text-muted">Nenhuma ainda. Elas aparecem aqui sozinhas quando um vídeo de palitinho precisar de algo novo, ou crie uma abaixo.</p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {pieces.map((p) => (
              <div key={p.piece.id} className="overflow-hidden rounded-xl border border-line">
                {p.preview ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={`/api/stick-pieces/${p.piece.id}?t=${stamp}`} alt={p.piece.name} className="aspect-video w-full bg-black/5 object-cover" />
                ) : (
                  <div className="flex aspect-video items-center justify-center bg-black/5 text-xs text-muted">sem imagem</div>
                )}
                <div className="space-y-1 p-3 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium">{p.piece.name}</span>
                    <span className="rounded bg-accent-soft px-1.5 py-0.5 text-[11px] text-accent-ink">{PIECE_KIND_LABEL[p.piece.kind]}</span>
                  </div>
                  <p className="text-xs text-muted">{p.piece.description}</p>
                  <p className="text-[11px] text-muted">
                    id <code>{p.piece.id}</code> · {detail(p.piece)} · usada em {p.uses} vídeo(s){p.sourceJob ? ` · criada no job #${p.sourceJob}` : ""}
                  </p>
                  <button type="button" className={`${btnGhost} mt-1`} onClick={() => remove(p.piece.id)}>
                    🗑️ Apagar
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Section>

      <Section title="Criar uma peça agora (1 chamada ao Claude)">
        <div className="grid gap-4 lg:grid-cols-[200px_1fr]">
          <Field label="Tipo">
            <select className={input} value={kind} onChange={(e) => setKind(e.target.value as PieceKind)}>
              {PIECE_KINDS.map((k) => (
                <option key={k} value={k}>
                  {PIECE_KIND_LABEL[k]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Nome" hint="Vira o id que o roteiro usa (ex.: “Cemitério” → cemiterio).">
            <input className={input} value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="Cemitério" />
          </Field>
        </div>
        <Field label="Como é" hint={KIND_HINT[kind]}>
          <textarea className={input} rows={3} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={400} />
        </Field>
        <div className="mt-3 flex items-center gap-3">
          <button type="button" className={btn} disabled={busy || name.trim().length < 2 || description.trim().length < 5} onClick={create}>
            {busy ? "Criando e conferindo… (1–2 min)" : "✨ Criar peça"}
          </button>
          {msg && <span className={`text-sm ${msg.ok ? "text-green-600" : "text-red-600"}`}>{msg.text}</span>}
        </div>
      </Section>

      <Section title="Peças prontas (desenhadas em código)">
        {!builtin ? (
          <p className="text-sm text-muted">Carregando…</p>
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {PIECE_KINDS.map((k) => (
              <div key={k}>
                <p className="mb-1 text-sm font-medium">
                  {PIECE_KIND_LABEL[k]}s <span className="text-xs font-normal text-muted">({builtin[k].length})</span>
                </p>
                <ul className="space-y-0.5 text-xs text-muted">
                  {builtin[k].map((i) => (
                    <li key={i.id}>
                      <code className="text-foreground">{i.id}</code> — {i.label} <span className="opacity-60">({i.file})</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
        <p className="mt-3 text-xs text-muted">Os arquivos ficam em <code>remotion/stick/</code> (um por tipo de peça).</p>
      </Section>
    </div>
  );
}
