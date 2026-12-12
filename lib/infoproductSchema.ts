// Infoproduto (Fase 13): tipos, esquemas (zod) e o formato de texto editável dos capítulos.
// Sem imports de Node: usado também pela tela (app/produtos).
import { z } from "zod";

export const INFO_KINDS = [
  { id: "ebook", label: "E-book", emoji: "📘", chapters: [6, 10], words: [1100, 1600], blurb: "livro digital completo, com capítulos, exemplos e exercícios" },
  { id: "guia", label: "Guia prático", emoji: "🧭", chapters: [5, 8], words: [700, 1100], blurb: "passo a passo direto ao ponto, com dicas e erros comuns" },
  { id: "checklist", label: "Checklist", emoji: "✅", chapters: [3, 6], words: [250, 450], blurb: "listas de verificação curtas para usar na hora" },
  { id: "planner", label: "Planner", emoji: "🗓️", chapters: [4, 8], words: [250, 500], blurb: "páginas para preencher: metas, rotinas, tabelas e acompanhamento" },
  { id: "minicurso", label: "Minicurso em vídeo", emoji: "🎬", chapters: [4, 7], words: [700, 1000], blurb: "aulas curtas em vídeo (roteiro de cada aula) + apostila com exercícios" },
] as const;
export type InfoKind = (typeof INFO_KINDS)[number]["id"];
export const INFO_KIND_IDS = INFO_KINDS.map((k) => k.id) as [InfoKind, ...InfoKind[]];
export const infoKind = (id: string) => INFO_KINDS.find((k) => k.id === id) ?? INFO_KINDS[0];

const str = (max: number) => z.string().trim().max(max);

// ───────────────────────── ideias ─────────────────────────

export const InfoIdeaSchema = z.object({
  kind: z.enum(INFO_KIND_IDS),
  title: z.string().trim().min(3).max(120),
  subtitle: str(200),
  promise: z.string().trim().min(10).max(400), // a transformação que o comprador ganha
  audience: str(300),
  price: str(40), // faixa de preço (ex.: "R$ 27–37")
  why: str(400), // por que combina com o canal (pt-BR)
});
export type InfoIdea = z.infer<typeof InfoIdeaSchema>;
export const ClaudeIdeasSchema = z.object({ ideas: z.array(InfoIdeaSchema).min(3).max(6) });

// ───────────────────────── sumário ─────────────────────────

export const COVER_LAYOUTS = [
  { id: "classico", label: "Clássico (fundo escuro, título com serifa)" },
  { id: "moderno", label: "Moderno (gradiente e formas)" },
  { id: "faixa", label: "Faixa diagonal" },
] as const;
export type CoverLayout = (typeof COVER_LAYOUTS)[number]["id"];

export const InfoDesignSchema = z.object({
  layout: z.enum(["classico", "moderno", "faixa"]),
  bg: str(20), // cor de fundo da capa (#rrggbb)
  accent: str(20), // cor de destaque (capa, títulos, caixas)
  author: str(80), // nome que aparece na capa (canal)
});
export type InfoDesign = z.infer<typeof InfoDesignSchema>;

export const OutlineChapterSchema = z.object({
  title: z.string().trim().min(2).max(120),
  summary: z.string().trim().min(5).max(500),
  points: z.array(z.string().trim().min(1).max(200)).min(1).max(8),
});
export const InfoOutlineSchema = z.object({
  title: z.string().trim().min(3).max(120),
  subtitle: str(200),
  promise: str(500),
  audience: str(300),
  chapters: z.array(OutlineChapterSchema).min(2).max(12),
  bonus: str(300), // material extra (ex.: "planilha de controle") ou ""
});
export type InfoOutline = z.infer<typeof InfoOutlineSchema>;
/** O que o Claude devolve: mais solto (o código corta os capítulos a mais e conserta a capa). */
export const ClaudeOutlineSchema = InfoOutlineSchema.extend({
  chapters: z.array(OutlineChapterSchema).min(2).max(16),
  design: z.object({ layout: z.string(), bg: z.string(), accent: z.string() }),
});

// ───────────────────────── capítulos ─────────────────────────

export const BLOCK_TYPES = ["p", "h", "list", "steps", "check", "tip", "quote", "exercise", "grid"] as const;
export type BlockType = (typeof BLOCK_TYPES)[number];
/** Bloco de conteúdo: p (parágrafo), h (subtítulo), list (tópicos), steps (passo a passo), check (caixinhas),
 *  tip (dica em destaque), quote (citação/frase forte), exercise (exercício com linhas para escrever),
 *  grid (tabela para preencher: text = título, items = colunas). */
export const BlockSchema = z.object({
  type: z.enum(BLOCK_TYPES),
  text: str(3000),
  items: z.array(z.string().trim().max(400)).max(30),
});
export type Block = z.infer<typeof BlockSchema>;

export const InfoChapterSchema = z.object({
  title: z.string().trim().min(2).max(120),
  blocks: z.array(BlockSchema).min(2).max(60),
  takeaway: str(600), // resumo do capítulo em 1–3 frases
});
export type InfoChapter = z.infer<typeof InfoChapterSchema>;

// ───────────────────────── texto de vendas ─────────────────────────

export const InfoSalesSchema = z.object({
  headline: z.string().trim().min(5).max(160),
  subheadline: str(300),
  opening: str(1500), // abertura da página de vendas (dor → promessa)
  benefits: z.array(z.string().trim().min(3).max(200)).min(3).max(10),
  forWho: z.array(z.string().trim().min(3).max(200)).min(2).max(6),
  notForWho: z.array(z.string().trim().min(3).max(200)).max(5),
  whatYouGet: z.array(z.string().trim().min(3).max(200)).min(2).max(12),
  bonus: z.array(z.string().trim().min(3).max(200)).max(5),
  guarantee: str(500),
  faq: z.array(z.object({ q: z.string().trim().min(3).max(200), a: z.string().trim().min(3).max(600) })).min(2).max(8),
  cta: z.string().trim().min(2).max(80), // texto do botão
  price: str(40), // preço sugerido (ex.: "R$ 37")
  priceAnchor: str(40), // "de R$ 97" ou ""
  shortDescription: str(300), // descrição curta (Kiwify)
  videoPitch: z.string().trim().min(10).max(400), // chamada falada no vídeo (vai para o molde)
});
export type InfoSales = z.infer<typeof InfoSalesSchema>;

// ───────────────────────── registro ─────────────────────────

export type InfoStatus = "idea" | "outline" | "writing" | "building" | "ready" | "error";
export const INFO_FILES = { pdf: "produto.pdf", cover: "capa.png", mockup: "mockup.png", sales: "vendas.txt" } as const;
export type InfoFileKey = keyof typeof INFO_FILES;

export type Infoproduct = {
  id: number;
  templateId: number | null;
  templateName: string | null;
  kind: InfoKind;
  title: string;
  language: string;
  idea: InfoIdea;
  outline: InfoOutline | null;
  chapters: InfoChapter[];
  sales: InfoSales | null;
  design: InfoDesign;
  status: InfoStatus;
  message: string | null;
  filesAt: string | null;
  files: Partial<Record<InfoFileKey, boolean>>;
  createdAt: string;
  updatedAt: string;
};

// ───────────────────────── capítulo ↔ texto editável ─────────────────────────
// O dono edita o capítulo como texto simples:
//   ## subtítulo · - tópico · 1. passo · [ ] caixinha · > citação · ! dica · ? exercício · # tabela: Col1 | Col2
// Blocos separados por linha em branco; parágrafo = qualquer outro texto.

const PREFIX: Record<Exclude<BlockType, "p">, string> = { h: "## ", list: "- ", steps: "1. ", check: "[ ] ", tip: "! ", quote: "> ", exercise: "? ", grid: "# " };

export function chapterToText(c: InfoChapter): string {
  const out: string[] = [];
  for (const b of c.blocks) {
    if (b.type === "p") out.push(b.text);
    else if (b.type === "h" || b.type === "tip" || b.type === "quote" || b.type === "exercise") out.push(PREFIX[b.type] + b.text.replace(/\n+/g, " "));
    else if (b.type === "grid") out.push(`# ${b.text}: ${b.items.join(" | ")}`);
    else {
      const lines = b.items.map((it, i) => (b.type === "steps" ? `${i + 1}. ` : PREFIX[b.type as "list" | "check"]) + it);
      out.push([b.text ? b.text : null, ...lines].filter((x) => x != null).join("\n"));
    }
  }
  return out.join("\n\n");
}

export function textToBlocks(text: string): Block[] {
  const blocks: Block[] = [];
  for (const chunk of text.replace(/\r/g, "").split(/\n\s*\n/)) {
    const lines = chunk.split("\n").map((l) => l.trimEnd()).filter((l) => l.trim());
    if (!lines.length) continue;
    const first = lines[0].trim();
    const one = (type: BlockType, t: string) => blocks.push({ type, text: t.trim(), items: [] });
    if (lines.length === 1 && first.startsWith("## ")) one("h", first.slice(3));
    else if (first.startsWith("! ")) one("tip", lines.join(" ").slice(2));
    else if (first.startsWith("> ")) one("quote", lines.map((l) => l.replace(/^>\s?/, "")).join(" "));
    else if (first.startsWith("? ")) one("exercise", lines.join(" ").slice(2));
    else if (first.startsWith("# ")) {
      const raw = first.slice(2);
      const cut = raw.indexOf(":");
      const [title, cols] = cut >= 0 ? [raw.slice(0, cut), raw.slice(cut + 1)] : [raw, ""];
      blocks.push({ type: "grid", text: title.trim(), items: cols.split("|").map((x) => x.trim()).filter(Boolean) });
    } else {
      // listas: a 1ª linha pode ser o título da lista
      const kinds: [BlockType, RegExp][] = [
        ["check", /^\s*\[\s?[xX ]?\s?\]\s+/],
        ["steps", /^\s*\d+[.)]\s+/],
        ["list", /^\s*[-*•]\s+/],
      ];
      const found = kinds.find(([, re]) => lines.some((l) => re.test(l)));
      if (found) {
        const [type, re] = found;
        const items = lines.filter((l) => re.test(l)).map((l) => l.replace(re, "").trim());
        const head = lines.filter((l) => !re.test(l)).join(" ").trim();
        blocks.push({ type, text: head, items });
      } else one("p", lines.join("\n"));
    }
  }
  return blocks;
}

/** Contagem de palavras de um capítulo (para mostrar o tamanho). */
export function chapterWords(c: InfoChapter): number {
  return [c.title, c.takeaway, ...c.blocks.flatMap((b) => [b.text, ...b.items])].join(" ").split(/\s+/).filter(Boolean).length;
}
