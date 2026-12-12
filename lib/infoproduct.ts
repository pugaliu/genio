// Criador de infoproduto (Fase 13), aba Produtos.
// Fluxo: para um molde, o Claude sugere ideias (e-book, guia, checklist, planner, minicurso em vídeo — 1 chamada) →
// o dono escolhe → o Claude faz o SUMÁRIO (1 chamada) → o dono edita/aprova → o worker escreve CAPÍTULO POR CAPÍTULO
// (1 chamada cada, progresso salvo no banco depois de cada um; no limite do Pro o worker pausa e continua sozinho) →
// texto de vendas (1 chamada) → PDF diagramado + capa PNG + mockup pelo Chrome (scripts/render-infoproduct.ts).
// Depois: "Usar no molde" (nome, chamada falada e link da Kiwify vão para o produto do molde) e, no minicurso,
// "Mandar aulas para a Produção".
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { getChannel } from "./channels";
import { ClaudeLimitError, runClaude } from "./claude";
import { getDb } from "./db";
import { validColor } from "./infoproductHtml";
import {
  ClaudeIdeasSchema,
  ClaudeOutlineSchema,
  INFO_FILES,
  infoKind,
  InfoChapterSchema,
  InfoDesignSchema,
  InfoIdeaSchema,
  InfoOutlineSchema,
  InfoSalesSchema,
  textToBlocks,
  type Block,
  type InfoChapter,
  type InfoDesign,
  type InfoFileKey,
  type InfoIdea,
  type Infoproduct,
  type InfoKind,
  type InfoOutline,
  type InfoSales,
  type InfoStatus,
} from "./infoproductSchema";
import { createJob } from "./jobs";
import { DATA_DIR, ROOT_DIR } from "./paths";
import { runProc } from "./proc";
import { getSetting, setSetting } from "./settings";
import { getTemplate, LANGUAGES, updateTemplate, type Template } from "./templates";

export * from "./infoproductSchema";

export const INFO_DIR = path.join(DATA_DIR, "infoproducts");
export const infoDir = (id: number) => path.join(INFO_DIR, String(id));

/** Chamada ao Claude (trocável nos testes). */
export type InfoAsk = <T>(o: { prompt: string; schema: z.ZodType<T>; purpose: string }) => Promise<T>;
export const realAsk: InfoAsk = async (o) => (await runClaude({ prompt: o.prompt, schema: o.schema, purpose: o.purpose, timeoutMs: 8 * 60_000 })).data;

// ───────────────────────── banco ─────────────────────────

type Row = {
  id: number;
  template_id: number | null;
  template_name: string | null;
  kind: string;
  title: string;
  language: string;
  idea: string;
  outline: string | null;
  chapters: string | null;
  sales: string | null;
  design: string | null;
  status: InfoStatus;
  message: string | null;
  files_at: string | null;
  created_at: string;
  updated_at: string;
};

function parse<T>(s: string | null, schema: z.ZodType<T>, fallback: T): T {
  if (!s) return fallback;
  try {
    const r = schema.safeParse(JSON.parse(s));
    return r.success ? r.data : fallback;
  } catch {
    return fallback;
  }
}

export function defaultDesign(kind: InfoKind, author = ""): InfoDesign {
  const by: Record<InfoKind, [string, string, InfoDesign["layout"]]> = {
    ebook: ["#1d1b2e", "#f5b301", "classico"],
    guia: ["#0f3d3e", "#4fd1c5", "faixa"],
    checklist: ["#16324f", "#7ee081", "moderno"],
    planner: ["#3b1f4a", "#ff9fb2", "moderno"],
    minicurso: ["#111827", "#ff5a5f", "faixa"],
  };
  const [bg, accent, layout] = by[kind];
  return { layout, bg, accent, author };
}

function filesOf(id: number): Partial<Record<InfoFileKey, boolean>> {
  const dir = infoDir(id);
  const out: Partial<Record<InfoFileKey, boolean>> = {};
  for (const [k, f] of Object.entries(INFO_FILES)) out[k as InfoFileKey] = fs.existsSync(path.join(dir, f));
  return out;
}

function fromRow(r: Row): Infoproduct {
  const kind = infoKind(r.kind).id;
  return {
    id: r.id,
    templateId: r.template_id,
    templateName: r.template_name,
    kind,
    title: r.title,
    language: r.language,
    idea: parse(r.idea, InfoIdeaSchema, { kind, title: r.title, subtitle: "", promise: "-", audience: "", price: "", why: "" }),
    outline: parse<InfoOutline | null>(r.outline, InfoOutlineSchema, null),
    chapters: parse<InfoChapter[]>(r.chapters, z.array(InfoChapterSchema), []),
    sales: parse<InfoSales | null>(r.sales, InfoSalesSchema, null),
    design: parse(r.design, InfoDesignSchema, defaultDesign(kind)),
    status: r.status,
    message: r.message,
    filesAt: r.files_at,
    files: filesOf(r.id),
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

const SELECT = "SELECT p.*, t.name AS template_name FROM infoproducts p LEFT JOIN templates t ON t.id = p.template_id";

export function listInfoproducts(): Infoproduct[] {
  return (getDb().prepare(`${SELECT} ORDER BY p.id DESC`).all() as Row[]).map(fromRow);
}

export function getInfoproduct(id: number): Infoproduct | null {
  const r = getDb().prepare(`${SELECT} WHERE p.id = ?`).get(id) as Row | undefined;
  return r ? fromRow(r) : null;
}

type Patch = Partial<{ title: string; outline: InfoOutline | null; chapters: InfoChapter[]; sales: InfoSales | null; design: InfoDesign; status: InfoStatus; message: string | null; filesAt: string | null }>;

function patch(id: number, p: Patch) {
  const map: Record<string, [string, (v: unknown) => unknown]> = {
    title: ["title", (v) => v],
    outline: ["outline", (v) => (v ? JSON.stringify(v) : null)],
    chapters: ["chapters", (v) => JSON.stringify(v)],
    sales: ["sales", (v) => (v ? JSON.stringify(v) : null)],
    design: ["design", (v) => JSON.stringify(v)],
    status: ["status", (v) => v],
    message: ["message", (v) => v],
    filesAt: ["files_at", (v) => v],
  };
  const sets: string[] = [];
  const vals: unknown[] = [];
  for (const [k, v] of Object.entries(p)) {
    if (v === undefined || !map[k]) continue;
    sets.push(`${map[k][0]} = ?`);
    vals.push(map[k][1](v));
  }
  if (!sets.length) return;
  sets.push("updated_at = datetime('now')");
  getDb()
    .prepare(`UPDATE infoproducts SET ${sets.join(", ")} WHERE id = ?`)
    .run(...vals, id);
}

export function deleteInfoproduct(id: number): boolean {
  const r = getDb().prepare("DELETE FROM infoproducts WHERE id = ?").run(id);
  fs.rmSync(infoDir(id), { recursive: true, force: true });
  // o molde que apontava para ele deixa de apontar
  for (const t of getDb().prepare("SELECT id FROM templates WHERE product_promo LIKE ?").all(`%"infoproductId":${id}%`) as { id: number }[]) {
    const tpl = getTemplate(t.id);
    if (tpl && tpl.productPromo.infoproductId === id) updateTemplate(t.id, { ...tpl, productPromo: { ...tpl.productPromo, infoproductId: null } });
  }
  return r.changes > 0;
}

// ───────────────────────── contexto do molde ─────────────────────────

const langLabel = (code: string) => LANGUAGES.find((l) => l.code === code)?.label ?? code;

function channelLines(t: Template): string[] {
  return [
    `Canal: ${t.name} · nicho: ${t.niche || "(não informado)"} · idioma: ${langLabel(t.language)} (${t.language})`,
    `Público: ${t.audience || "(não informado)"}`,
    `Objetivo do canal: ${t.goal || "-"}`,
  ];
}

function authorOf(t: Template | null): string {
  if (!t) return "";
  const ch = t.channelId ? getChannel(t.channelId) : null;
  return (ch?.ytChannelName || t.name).slice(0, 80);
}

// ───────────────────────── 1) ideias ─────────────────────────

const ideasKey = (templateId: number) => `infoproduct_ideas:${templateId}`;

/** Últimas ideias sugeridas para o molde (guardadas para não gastar o Claude de novo ao recarregar a tela). */
export function savedIdeas(templateId: number): InfoIdea[] {
  return parse(getSetting(ideasKey(templateId)), z.array(InfoIdeaSchema), []);
}

export function ideasPrompt(t: Template, hint?: string): string {
  return [
    "Sugira 5 ideias de INFOPRODUTO que o dono deste canal do YouTube possa criar e vender (o Gênio vai escrever o produto com você depois).",
    ...channelLines(t),
    t.productName ? `Produto que o canal já divulga: ${t.productName}${t.productPitch ? ` — ${t.productPitch}` : ""}` : "",
    hint ? `Pedido do dono: ${hint}` : "",
    "",
    "Tipos possíveis (kind):",
    ...[
      "ebook = e-book completo",
      "guia = guia prático passo a passo",
      "checklist = checklists para usar na hora",
      "planner = planner/caderno para preencher (metas, rotinas, tabelas)",
      "minicurso = minicurso em vídeo (aulas curtas narradas + apostila)",
    ].map((x) => `- ${x}`),
    "",
    "Regras:",
    "- Varie os tipos (no máximo 2 do mesmo). Pelo menos um de entrada barato (checklist/planner) e um mais completo (ebook/minicurso).",
    "- Resolva um problema concreto de quem assiste ao canal; título que vende uma transformação clara, sem promessa milagrosa nem números inventados.",
    `- title, subtitle, promise e audience no idioma do canal (${t.language}); why em português (por que combina com este público e com os vídeos).`,
    "- price: faixa de preço realista na moeda do público (ex.: 'R$ 19–27' para o Brasil, 'US$ 9–17' para inglês).",
    "- Nada que exija diploma/registro para vender (saúde, finanças com promessa de ganho, direito): se o nicho for assim, foque em organização, rotina, aprendizado.",
  ]
    .filter((x) => x !== "")
    .join("\n");
}

export async function suggestIdeas(templateId: number, hint?: string, ask: InfoAsk = realAsk): Promise<InfoIdea[]> {
  const t = getTemplate(templateId);
  if (!t) throw new Error("Molde não encontrado.");
  const r = await ask({ prompt: ideasPrompt(t, hint), schema: ClaudeIdeasSchema, purpose: "infoproduct-ideas" });
  setSetting(ideasKey(templateId), JSON.stringify(r.ideas));
  return r.ideas;
}

/** O dono escolheu uma ideia: cria o produto (o sumário vem em seguida). */
export function createInfoproduct(templateId: number | null, ideaIn: InfoIdea): Infoproduct {
  const idea = InfoIdeaSchema.parse(ideaIn);
  const t = templateId ? getTemplate(templateId) : null;
  if (templateId && !t) throw new Error("Molde não encontrado.");
  const language = t?.language ?? "pt-BR";
  const r = getDb()
    .prepare("INSERT INTO infoproducts (template_id, kind, title, language, idea, design, status, message) VALUES (?, ?, ?, ?, ?, ?, 'idea', ?)")
    .run(templateId, idea.kind, idea.title, language, JSON.stringify(idea), JSON.stringify(defaultDesign(idea.kind, authorOf(t))), "Ideia escolhida. Falta o sumário.");
  return getInfoproduct(Number(r.lastInsertRowid))!;
}

// ───────────────────────── 2) sumário ─────────────────────────

export function outlinePrompt(p: Infoproduct, t: Template | null, hint?: string): string {
  const k = infoKind(p.kind);
  return [
    `Monte o SUMÁRIO de um infoproduto do tipo ${k.label} (${k.blurb}), em ${langLabel(p.language)} (${p.language}).`,
    ...(t ? channelLines(t) : []),
    `Ideia escolhida: “${p.idea.title}” — ${p.idea.subtitle}`,
    `Promessa: ${p.idea.promise}`,
    `Para quem: ${p.idea.audience}`,
    p.outline ? `Sumário atual (refaça a partir dele, seguindo o pedido): ${JSON.stringify({ title: p.outline.title, chapters: p.outline.chapters.map((c) => c.title) })}` : "",
    hint ? `Pedido do dono: ${hint}` : "",
    "",
    "Regras:",
    `- ${k.chapters[0]} a ${k.chapters[1]} ${p.kind === "minicurso" ? "aulas" : "capítulos"}, numa ordem que leva do começo ao resultado; cada um com summary (1–2 frases) e 3–6 points (o que entra).`,
    p.kind === "checklist" ? "- Cada capítulo é uma checklist de um momento/área (ex.: antes, durante, depois)." : "",
    p.kind === "planner" ? "- Cada capítulo é uma seção do planner (ex.: metas do mês, rotina semanal, controle, revisão)." : "",
    p.kind === "minicurso" ? "- Cada capítulo é uma aula em vídeo de 5–10 min; a última fecha com um plano de ação." : "",
    "- title (pode melhorar o da ideia), subtitle, promise (a transformação, 1–2 frases) e audience no idioma do produto; bonus = um material extra simples que dá para fazer com texto (ou \"\").",
    "- design: layout da capa (classico = fundo escuro e título com serifa; moderno = gradiente e formas; faixa = faixa diagonal), bg (cor de fundo #rrggbb) e accent (cor de destaque #rrggbb) que combinem com o tema e tenham contraste.",
  ]
    .filter((x) => x !== "")
    .join("\n");
}

export function repairDesign(d: { layout?: string; bg?: string; accent?: string; author?: string }, base: InfoDesign): InfoDesign {
  const layout = (["classico", "moderno", "faixa"] as const).find((l) => l === d.layout) ?? base.layout;
  const bg = validColor(d.bg, base.bg);
  let accent = validColor(d.accent, base.accent);
  if (accent === bg) accent = base.accent === bg ? "#f5b301" : base.accent;
  return { layout, bg, accent, author: (d.author ?? base.author).trim().slice(0, 80) };
}

export async function makeOutline(id: number, hint?: string, ask: InfoAsk = realAsk): Promise<Infoproduct> {
  const p = getInfoproduct(id);
  if (!p) throw new Error("Produto não encontrado.");
  if (p.chapters.length) throw new Error("Este produto já tem capítulos escritos. Para mudar a estrutura, crie outro produto a partir da ideia.");
  const t = p.templateId ? getTemplate(p.templateId) : null;
  const r = await ask({ prompt: outlinePrompt(p, t, hint), schema: ClaudeOutlineSchema, purpose: "infoproduct-outline" });
  const { design, ...outline } = r;
  const k = infoKind(p.kind);
  outline.chapters = outline.chapters.slice(0, Math.max(k.chapters[1], 2));
  patch(id, {
    title: outline.title,
    outline,
    design: repairDesign({ ...design, author: p.design.author || authorOf(t) }, p.design),
    status: "outline",
    message: "Sumário pronto. Confira, ajuste e aprove para o Claude escrever.",
  });
  return getInfoproduct(id)!;
}

/** O dono editou o sumário e/ou a capa (grátis). Com capítulos já escritos, só textos e design mudam. */
export function saveOutline(id: number, outline: InfoOutline, design?: InfoDesign): Infoproduct {
  const p = getInfoproduct(id);
  if (!p) throw new Error("Produto não encontrado.");
  const o = InfoOutlineSchema.parse(outline);
  if (p.chapters.length && o.chapters.length < p.chapters.length) throw new Error("Não dá para tirar capítulos que já foram escritos.");
  patch(id, { title: o.title, outline: o, ...(design ? { design: repairDesign(design, p.design) } : {}) });
  return getInfoproduct(id)!;
}

export function approveOutline(id: number): Infoproduct {
  const p = getInfoproduct(id);
  if (!p?.outline) throw new Error("Faça o sumário primeiro.");
  if (p.status === "writing") return p;
  patch(id, { status: "writing", message: progressText(p.outline, p.chapters.length) });
  return getInfoproduct(id)!;
}

const progressText = (o: InfoOutline, done: number) =>
  done < o.chapters.length ? `Na fila do worker: escrevendo ${done + 1} de ${o.chapters.length}…` : "Escrevendo o texto de vendas…";

// ───────────────────────── 3) capítulos ─────────────────────────

const KIND_RULES: Record<InfoKind, string[]> = {
  ebook: [
    "Texto didático e envolvente: parágrafos curtos (p), subtítulos (h) a cada 3–5 parágrafos, exemplos concretos, 1–2 dicas (tip), uma frase forte (quote) opcional.",
    "Termine com um exercício prático (exercise).",
  ],
  guia: [
    "Direto ao ponto: passo a passo (steps) com verbos de ação, dicas (tip), erros comuns (list) e uma checklist curta (check) no fim.",
    "Parágrafos curtos (p) só para explicar o porquê.",
  ],
  checklist: [
    "Quase tudo em checklists (check): 2–4 blocos, cada um com 6–15 itens curtos e acionáveis (começam com verbo). Cada bloco pode ter um título curto em text.",
    "Um parágrafo (p) curto de instrução no começo e 1 dica (tip).",
  ],
  planner: [
    "Páginas para PREENCHER: tabelas (grid: text = título, items = 3–5 colunas), perguntas de reflexão (exercise), hábitos para marcar (check).",
    "Um parágrafo (p) curto de como usar a seção. Pouco texto corrido.",
  ],
  minicurso: [
    "É uma AULA em vídeo. Comece com um bloco h “Roteiro da aula” (no idioma) e escreva a fala do professor em parágrafos (p), natural, falada, com exemplos.",
    "Depois um bloco h “Resumo para a apostila” (no idioma) com os pontos principais (list) e um exercício prático (exercise).",
  ],
};

export function chapterPrompt(p: Infoproduct, index: number, t: Template | null, hint?: string): string {
  const o = p.outline!;
  const c = o.chapters[index];
  const k = infoKind(p.kind);
  const unit = p.kind === "minicurso" ? "AULA" : "CAPÍTULO";
  const words = Math.round((k.words[0] + k.words[1]) / 2);
  return [
    `Escreva o ${unit} ${index + 1} de ${o.chapters.length} do infoproduto “${o.title}” (${k.label}: ${k.blurb}), em ${langLabel(p.language)} (${p.language}).`,
    ...(t ? channelLines(t) : []),
    `Promessa do produto: ${o.promise}`,
    `Para quem: ${o.audience}`,
    "",
    "## Sumário completo",
    ...o.chapters.map((x, i) => `${i + 1}. ${x.title}${i === index ? "  ← ESCREVER AGORA" : ""}`),
    "",
    `## ${unit} ${index + 1}: ${c.title}`,
    `Resumo: ${c.summary}`,
    "Deve cobrir:",
    ...c.points.map((x) => `- ${x}`),
    p.chapters.length ? "" : "",
    p.chapters.length ? "## Já escrito (não repita; pode referenciar)" : "",
    ...p.chapters.slice(0, index).map((x, i) => `${i + 1}. ${x.title}: ${x.takeaway}`),
    hint ? `\nPedido do dono para este ${unit.toLowerCase()}: ${hint}` : "",
    "",
    "## Como escrever",
    `- Cerca de ${words} palavras (${k.words[0]}–${k.words[1]}).`,
    ...KIND_RULES[p.kind].map((x) => `- ${x}`),
    "- Blocos (blocks): type = p | h | list | steps | check | tip | quote | exercise | grid; text = o texto (em list/steps/check/grid: o título curto do bloco ou \"\"); items = os itens (vazio nos outros tipos).",
    "- Conteúdo original, prático e verdadeiro; sem prometer resultado garantido; sem inventar estatísticas, estudos ou citações de pessoas reais.",
    "- Sem markdown: nada de #, tabelas em texto ou links. Pode usar **negrito** em poucas palavras.",
    "- title = o título do capítulo (pode refinar); takeaway = resumo em 1–2 frases.",
  ]
    .filter((x) => x !== "")
    .join("\n");
}

/** Conserta o que o Claude devolveu: tira blocos vazios, converte listas sem itens em parágrafo. */
export function repairChapter(c: InfoChapter, fallbackTitle: string): InfoChapter {
  const blocks: Block[] = [];
  for (const b of c.blocks) {
    const text = b.text.trim().replace(/^#+\s*/, "");
    const items = b.items.map((x) => x.trim().replace(/^([-*•]|\d+[.)]|\[\s?[xX ]?\s?\])\s+/, "")).filter(Boolean);
    if (["list", "steps", "check", "grid"].includes(b.type)) {
      if (items.length) blocks.push({ type: b.type, text, items });
      else if (text) blocks.push({ type: "p", text, items: [] });
    } else if (text) blocks.push({ type: b.type, text, items: [] });
  }
  if (!blocks.length) blocks.push({ type: "p", text: c.takeaway || fallbackTitle, items: [] });
  return { title: c.title.trim() || fallbackTitle, blocks, takeaway: c.takeaway.trim() };
}

async function writeChapter(p: Infoproduct, index: number, ask: InfoAsk, hint?: string): Promise<InfoChapter> {
  const t = p.templateId ? getTemplate(p.templateId) : null;
  const raw = await ask({ prompt: chapterPrompt(p, index, t, hint), schema: InfoChapterSchema, purpose: "infoproduct-chapter" });
  return repairChapter(raw, p.outline!.chapters[index].title);
}

// ───────────────────────── 4) vendas ─────────────────────────

export function salesPrompt(p: Infoproduct, t: Template | null): string {
  const o = p.outline!;
  const k = infoKind(p.kind);
  return [
    `Escreva o TEXTO DE VENDAS do infoproduto “${o.title}” (${k.label}), em ${langLabel(p.language)} (${p.language}), para a página de vendas e o cadastro na Kiwify.`,
    ...(t ? channelLines(t) : []),
    `Subtítulo: ${o.subtitle}`,
    `Promessa: ${o.promise}`,
    `Para quem: ${o.audience}`,
    o.bonus ? `Bônus: ${o.bonus}` : "",
    `Faixa de preço pensada: ${p.idea.price || "(sem)"}`,
    "",
    "Conteúdo:",
    ...p.chapters.map((c, i) => `${i + 1}. ${c.title} — ${c.takeaway}`),
    "",
    "Regras:",
    "- Honesto e específico: benefícios que o conteúdo realmente entrega; nada de “fique rico”, “resultado garantido”, depoimentos ou números inventados.",
    "- headline forte (até ~12 palavras), subheadline, opening (2–3 parágrafos curtos: dor → promessa), benefits, forWho, notForWho (pode ser vazio), whatYouGet (o que tem dentro, citando capítulos/aulas e bônus), bonus (pode ser vazio), guarantee (garantia de 7 dias da Kiwify, em 1–2 frases), faq (3–6), cta (texto do botão), price e priceAnchor (\"\" se não fizer sentido).",
    "- shortDescription: 1–2 frases para a descrição curta do produto.",
    "- videoPitch: a chamada falada nos vídeos do canal, natural, 1–2 frases, dizendo que o link está na descrição.",
  ]
    .filter((x) => x !== "")
    .join("\n");
}

// ───────────────────────── 5) arquivos (Chrome) ─────────────────────────

/** Gera PDF/capa/mockup/vendas num processo separado (o Next não carrega o Playwright). */
export async function buildInfoFiles(id: number): Promise<Infoproduct> {
  const p = getInfoproduct(id);
  if (!p?.outline || !p.chapters.length) throw new Error("O produto ainda não tem capítulos escritos.");
  const prev = p.status;
  patch(id, { status: "building", message: "Gerando o PDF, a capa e o mockup pelo Chrome…" });
  const tsx = path.join(ROOT_DIR, "node_modules", "tsx", "dist", "cli.mjs");
  const r = await runProc(process.execPath, [tsx, path.join("scripts", "render-infoproduct.ts"), String(id)], { cwd: ROOT_DIR, timeoutMs: 5 * 60_000 });
  if (r.code !== 0) {
    const msg = `Falha ao gerar os arquivos: ${(r.stderr || r.stdout || r.error || "").trim().split("\n").slice(-3).join(" ").slice(-400)}`;
    patch(id, { status: prev === "building" ? "error" : prev === "ready" ? "ready" : "error", message: msg });
    throw new Error(msg);
  }
  const pages = /(\d+) páginas/.exec(r.stdout)?.[1];
  const done = p.chapters.length >= p.outline.chapters.length && !!p.sales;
  patch(id, {
    status: done ? "ready" : prev === "building" ? "error" : prev,
    message: done ? `Pronto: PDF${pages ? ` (${pages} páginas)` : ""}, capa, mockup e texto de vendas.` : "Arquivos gerados com o que já foi escrito.",
    filesAt: new Date().toISOString(),
  });
  return getInfoproduct(id)!;
}

// ───────────────────────── worker: um passo por vez ─────────────────────────

/** Próximo produto que o worker deve adiantar (status writing). */
export function nextWritingProduct(): Infoproduct | null {
  const r = getDb().prepare("SELECT id FROM infoproducts WHERE status = 'writing' ORDER BY updated_at, id LIMIT 1").get() as { id: number } | undefined;
  return r ? getInfoproduct(r.id) : null;
}

/** Worker reiniciado no meio da geração dos arquivos: volta para "escrevendo" (refaz o passo que faltou). */
export function resetStuckBuilding() {
  getDb().prepare("UPDATE infoproducts SET status = 'writing' WHERE status = 'building'").run();
}

/**
 * Um passo do produto: próximo capítulo → texto de vendas → arquivos. Grava depois de cada passo (retomável).
 * Limite do Pro: o status continua "writing" com o aviso; o worker para de chamar o Claude até a pausa acabar.
 * Devolve o que fez (para o log do worker) ou null se não havia nada.
 */
export async function workOnInfoproducts(log: (m: string) => void = () => {}, ask: InfoAsk = realAsk, build: (id: number) => Promise<unknown> = buildInfoFiles): Promise<string | null> {
  const p = nextWritingProduct();
  if (!p) return null;
  if (!p.outline) {
    patch(p.id, { status: "error", message: "Sem sumário. Faça o sumário de novo." });
    return `Produto ${p.id}: sem sumário`;
  }
  const o = p.outline;
  try {
    if (p.chapters.length < o.chapters.length) {
      const i = p.chapters.length;
      patch(p.id, { message: `Escrevendo ${p.kind === "minicurso" ? "a aula" : "o capítulo"} ${i + 1} de ${o.chapters.length}: “${o.chapters[i].title}”…` });
      log(`📘 Produto ${p.id} “${o.title}”: escrevendo ${i + 1}/${o.chapters.length}…`);
      const ch = await writeChapter(p, i, ask);
      // lê de novo: o dono pode ter mexido enquanto o Claude escrevia
      const fresh = getInfoproduct(p.id);
      if (!fresh || fresh.status !== "writing" || fresh.chapters.length !== i) return `Produto ${p.id}: mudou durante a escrita (descartado)`;
      const chapters = [...fresh.chapters, ch];
      patch(p.id, { chapters, message: progressText(o, chapters.length) });
      return `Produto ${p.id}: ${i + 1}/${o.chapters.length} escrito`;
    }
    if (!p.sales) {
      patch(p.id, { message: "Escrevendo o texto de vendas…" });
      log(`📘 Produto ${p.id} “${o.title}”: texto de vendas…`);
      const t = p.templateId ? getTemplate(p.templateId) : null;
      const sales = await ask({ prompt: salesPrompt(p, t), schema: InfoSalesSchema, purpose: "infoproduct-sales" });
      patch(p.id, { sales, message: "Gerando o PDF, a capa e o mockup…" });
      return `Produto ${p.id}: texto de vendas escrito`;
    }
    log(`📘 Produto ${p.id} “${o.title}”: gerando PDF, capa e mockup…`);
    await build(p.id);
    const after = getInfoproduct(p.id);
    if (after?.status === "writing") patch(p.id, { status: "ready" });
    return `Produto ${p.id}: pronto`;
  } catch (e) {
    if (e instanceof ClaudeLimitError) {
      patch(p.id, { message: `Limite do Claude Pro: o progresso está salvo e continua sozinho depois de ${e.pausedUntil.toLocaleString("pt-BR")}.` });
      return `Produto ${p.id}: pausado (limite do Pro)`;
    }
    const msg = e instanceof Error ? e.message : String(e);
    const cur = getInfoproduct(p.id);
    if (cur?.status !== "error") patch(p.id, { status: "error", message: `Parou: ${msg.slice(0, 400)} (o que já foi escrito está salvo; clique em “Continuar”).` });
    return `Produto ${p.id}: erro (${msg.slice(0, 120)})`;
  }
}

/** "Continuar" depois de um erro: volta para a fila do worker. */
export function resumeInfoproduct(id: number): Infoproduct {
  const p = getInfoproduct(id);
  if (!p?.outline) throw new Error("Faça o sumário primeiro.");
  patch(id, { status: "writing", message: progressText(p.outline, p.chapters.length) });
  return getInfoproduct(id)!;
}

// ───────────────────────── edições do dono ─────────────────────────

/** Edita um capítulo pelo texto simples (grátis). */
export function saveChapterText(id: number, index: number, title: string, text: string, takeaway: string): Infoproduct {
  const p = getInfoproduct(id);
  if (!p || !p.chapters[index]) throw new Error("Capítulo não encontrado.");
  const blocks = textToBlocks(text);
  if (!blocks.length) throw new Error("O capítulo ficou vazio.");
  const chapter = InfoChapterSchema.parse({ title: title.trim() || p.chapters[index].title, blocks, takeaway: takeaway.trim() });
  const chapters = p.chapters.map((c, i) => (i === index ? chapter : c));
  patch(id, { chapters });
  return getInfoproduct(id)!;
}

/** Reescreve um capítulo com o Claude (1 chamada), com um pedido opcional. */
export async function rewriteChapter(id: number, index: number, hint: string | undefined, ask: InfoAsk = realAsk): Promise<Infoproduct> {
  const p = getInfoproduct(id);
  if (!p?.outline || !p.chapters[index]) throw new Error("Capítulo não encontrado.");
  if (p.status === "writing" || p.status === "building") throw new Error("Espere o Gênio terminar de escrever.");
  const ch = await writeChapter({ ...p, chapters: p.chapters }, index, ask, hint || undefined);
  const fresh = getInfoproduct(id)!;
  patch(id, { chapters: fresh.chapters.map((c, i) => (i === index ? ch : c)) });
  return getInfoproduct(id)!;
}

export function saveSales(id: number, sales: InfoSales): Infoproduct {
  const p = getInfoproduct(id);
  if (!p) throw new Error("Produto não encontrado.");
  patch(id, { sales: InfoSalesSchema.parse(sales) }); // o vendas.txt é refeito no próximo "Gerar arquivos"
  return getInfoproduct(id)!;
}

/** Os arquivos estão mais velhos que o texto? (mostra "gere de novo") */
export function filesStale(p: Infoproduct): boolean {
  if (!p.filesAt) return false;
  return new Date(p.updatedAt.replace(" ", "T") + "Z").getTime() > new Date(p.filesAt).getTime() + 2000;
}

// ───────────────────────── ligar ao molde e à produção ─────────────────────────

/** Leva o produto para o molde: nome, chamada falada, link (da Kiwify) e o vínculo. */
export function linkToTemplate(id: number, o: { templateId?: number | null; url?: string }): Template {
  const p = getInfoproduct(id);
  if (!p) throw new Error("Produto não encontrado.");
  const tid = o.templateId ?? p.templateId;
  const t = tid ? getTemplate(tid) : null;
  if (!t) throw new Error("Escolha o molde.");
  const url = o.url?.trim() ?? "";
  if (url && !/^https:\/\/\S+$/i.test(url)) throw new Error("Link inválido (comece com https://).");
  const title = p.outline?.title ?? p.title;
  const updated = updateTemplate(t.id, {
    ...t,
    productName: title.slice(0, 200),
    productPitch: (p.sales?.videoPitch ?? p.idea.promise).slice(0, 1000),
    productUrl: url || t.productUrl,
    productPromo: { ...t.productPromo, infoproductId: p.id },
  });
  if (!updated) throw new Error("Não consegui salvar o molde.");
  return updated;
}

/** Minicurso: cada aula vira um job na Produção (tema = título + resumo da aula), no molde do produto. */
export function lessonsToProduction(id: number): number[] {
  const p = getInfoproduct(id);
  if (!p?.outline) throw new Error("Produto não encontrado.");
  if (p.kind !== "minicurso") throw new Error("Só o minicurso tem aulas em vídeo.");
  if (!p.templateId) throw new Error("O produto não tem molde.");
  const ids: number[] = [];
  p.outline.chapters.forEach((c, i) => {
    const written = p.chapters[i];
    const topic = `Aula ${i + 1} do minicurso “${p.outline!.title}”: ${c.title}. ${c.summary} Pontos: ${c.points.join("; ")}.${written ? ` Resumo: ${written.takeaway}` : ""}`;
    ids.push(createJob({ templateId: p.templateId, topic: topic.slice(0, 1900) }).id);
  });
  return ids;
}
