// HTML do infoproduto (Fase 13): o PDF diagramado (A4), a capa (1600x2400) e o mockup (1600x1200).
// Puro (só monta texto): o Chrome transforma em PDF/PNG em lib/infoproductRender.ts. Fontes do Windows (Georgia,
// Segoe UI) — nada baixado.
import { infoKind, type Block, type InfoChapter, type InfoDesign, type InfoKind, type InfoOutline, type InfoSales } from "./infoproductSchema";

export const COVER_SIZE = { width: 1600, height: 2400 };
export const MOCKUP_SIZE = { width: 1600, height: 1200 };

export function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** **negrito** e *itálico* simples dentro do texto (o resto é escapado). */
export function inline(s: string): string {
  return esc(s)
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s).,;:!?]|$)/g, "$1<em>$2</em>");
}

export function validColor(c: string | undefined, fallback: string): string {
  return c && /^#[0-9a-f]{6}$/i.test(c.trim()) ? c.trim().toLowerCase() : fallback;
}

function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}
export const inkOn = (hex: string) => (luminance(hex) > 0.4 ? "#16131f" : "#ffffff");
/** Cor de destaque escurecida até ter contraste com o papel branco (títulos e caixas do PDF). */
export function readableOnWhite(hex: string): string {
  let c = hex;
  for (let i = 0; i < 12 && (1.05 / (luminance(c) + 0.05)) < 3.2; i++) {
    const n = parseInt(c.slice(1), 16);
    const f = (v: number) => Math.max(0, Math.round(v * 0.85));
    c = `#${[(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => f(v).toString(16).padStart(2, "0")).join("")}`;
  }
  return c;
}

/** Palavra do tipo na capa, no idioma. */
export function kindWord(kind: InfoKind, language: string): string {
  const en = language.startsWith("en");
  const es = language.startsWith("es");
  const map: Record<InfoKind, [string, string, string]> = {
    ebook: ["E-BOOK", "E-BOOK", "E-BOOK"],
    guia: ["GUIA PRÁTICO", "PRACTICAL GUIDE", "GUÍA PRÁCTICA"],
    checklist: ["CHECKLIST", "CHECKLIST", "CHECKLIST"],
    planner: ["PLANNER", "PLANNER", "PLANIFICADOR"],
    minicurso: ["MINICURSO", "MINI COURSE", "MINICURSO"],
  };
  return map[kind][en ? 1 : es ? 2 : 0];
}

function labels(language: string) {
  const en = language.startsWith("en");
  const es = language.startsWith("es");
  return {
    contents: en ? "Contents" : es ? "Contenido" : "Sumário",
    chapter: en ? "Chapter" : es ? "Capítulo" : "Capítulo",
    lesson: en ? "Lesson" : es ? "Clase" : "Aula",
    takeaway: en ? "In short" : es ? "En resumen" : "Resumindo",
    tip: en ? "Tip" : es ? "Consejo" : "Dica",
    exercise: en ? "Exercise" : es ? "Ejercicio" : "Exercício",
    forWho: en ? "Who this is for" : es ? "Para quién es" : "Para quem é",
    welcome: en ? "Before you start" : es ? "Antes de empezar" : "Antes de começar",
    bonus: en ? "Bonus" : es ? "Bono" : "Bônus",
    end: en ? "Next steps" : es ? "Próximos pasos" : "Próximos passos",
    endText: en
      ? "Pick one idea from this material and put it into practice today. Small steps, repeated, beat big plans that never start."
      : es
        ? "Elige una idea de este material y ponla en práctica hoy. Pequeños pasos repetidos valen más que grandes planes que nunca empiezan."
        : "Escolha uma ideia deste material e coloque em prática hoje. Pequenos passos repetidos valem mais do que grandes planos que nunca começam.",
  };
}

// ───────────────────────── capa ─────────────────────────

export type CoverInput = { kind: InfoKind; language: string; title: string; subtitle: string; design: InfoDesign };

export function coverHtml(c: CoverInput): string {
  const bg = validColor(c.design.bg, "#1d1b2e");
  const accent = validColor(c.design.accent, "#f5b301");
  const ink = inkOn(bg);
  const accentInk = inkOn(accent);
  const len = c.title.length;
  const size = len > 70 ? 112 : len > 45 ? 136 : len > 25 ? 164 : 196;
  const W = COVER_SIZE.width;
  const H = COVER_SIZE.height;
  const badge = `<div class="badge">${esc(kindWord(c.kind, c.language))}</div>`;
  const author = c.design.author ? `<div class="author">${esc(c.design.author)}</div>` : "";
  const shapes =
    c.design.layout === "moderno"
      ? `<div class="circle" style="width:1300px;height:1300px;right:-520px;top:-380px;background:${accent};opacity:.9"></div>
         <div class="circle" style="width:700px;height:700px;left:-260px;bottom:260px;border:46px solid ${accent};opacity:.35"></div>
         <div class="circle" style="width:220px;height:220px;right:190px;bottom:520px;background:${ink};opacity:.12"></div>`
      : c.design.layout === "faixa"
        ? `<div style="position:absolute;left:-200px;right:-200px;top:1000px;height:520px;background:${accent};transform:rotate(-12deg)"></div>
           <div style="position:absolute;left:-200px;right:-200px;top:1560px;height:40px;background:${accent};opacity:.5;transform:rotate(-12deg)"></div>`
        : `<div style="position:absolute;inset:70px;border:6px solid ${accent};opacity:.85"></div>
           <div style="position:absolute;inset:100px;border:2px solid ${accent};opacity:.45"></div>`;
  const titleFont = c.design.layout === "classico" ? `Georgia, "Times New Roman", serif` : `"Segoe UI Black", "Segoe UI", Arial, sans-serif`;
  const titleWeight = c.design.layout === "classico" ? 700 : 900;
  const titleTop = c.design.layout === "faixa" ? 360 : c.design.layout === "moderno" ? 820 : 640;
  return `<!doctype html><html><head><meta charset="utf-8"><style>
  *{box-sizing:border-box;margin:0;padding:0}
  html,body{width:${W}px;height:${H}px;overflow:hidden}
  body{position:relative;background:${c.design.layout === "moderno" ? `linear-gradient(160deg, ${bg}, ${shade(bg, 0.55)})` : bg};color:${ink};font-family:"Segoe UI",Arial,sans-serif}
  .circle{position:absolute;border-radius:50%}
  .badge{position:absolute;left:150px;top:${c.design.layout === "classico" ? 250 : 170}px;padding:18px 40px;border-radius:999px;background:${accent};color:${accentInk};font-weight:800;font-size:54px;letter-spacing:6px}
  .title{position:absolute;left:150px;right:150px;top:${titleTop}px;font-family:${titleFont};font-weight:${titleWeight};font-size:${size}px;line-height:1.04;letter-spacing:-1px}
  .title .hl{color:${c.design.layout === "faixa" ? ink : accent}}
  .bar{width:240px;height:18px;background:${accent};margin:70px 0 60px;border-radius:9px}
  .subtitle{font-family:"Segoe UI",Arial,sans-serif;font-weight:500;font-size:62px;line-height:1.25;opacity:.9;letter-spacing:0}
  .author{position:absolute;left:150px;right:150px;bottom:170px;font-size:58px;font-weight:700;letter-spacing:2px;opacity:.92}
  </style></head><body>${shapes}${badge}
  <div class="title">${highlightLast(esc(c.title))}<div class="bar"></div>${c.subtitle ? `<div class="subtitle">${esc(c.subtitle)}</div>` : ""}</div>
  ${author}</body></html>`;
}

/** Pinta a última palavra longa do título com a cor de destaque. */
function highlightLast(t: string): string {
  const words = t.split(" ");
  for (let i = words.length - 1; i >= 0; i--) if (words[i].replace(/[^\p{L}\p{N}]/gu, "").length >= 4) {
    words[i] = `<span class="hl">${words[i]}</span>`;
    break;
  }
  return words.join(" ");
}

function shade(hex: string, f: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `#${[(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(v * f).toString(16).padStart(2, "0")).join("")}`;
}

// ───────────────────────── mockup ─────────────────────────

/** Livro em 3D (capa girada, lombada e páginas) + folhas atrás; `coverSrc` = data URL da capa. */
export function mockupHtml(coverSrc: string, design: InfoDesign, kind: InfoKind): string {
  const bg = validColor(design.bg, "#1d1b2e");
  const accent = validColor(design.accent, "#f5b301");
  const { width: W, height: H } = MOCKUP_SIZE;
  const bw = 560;
  const bh = 840;
  const sheets = kind === "checklist" || kind === "planner" || kind === "guia";
  return `<!doctype html><html><head><meta charset="utf-8"><style>
  *{box-sizing:border-box;margin:0;padding:0}
  html,body{width:${W}px;height:${H}px;overflow:hidden}
  body{background:radial-gradient(ellipse at 50% 40%, #ffffff 0%, #eceaf3 55%, #d9d6e4 100%);position:relative}
  .glow{position:absolute;left:50%;top:50%;width:1100px;height:1100px;transform:translate(-50%,-50%);border-radius:50%;background:${accent};opacity:.16;filter:blur(60px)}
  .floor{position:absolute;left:50%;top:${H / 2 + bh / 2 - 10}px;width:900px;height:90px;transform:translateX(-50%);background:radial-gradient(ellipse at center, rgba(0,0,0,.35), transparent 70%)}
  .scene{position:absolute;left:50%;top:50%;width:${bw}px;height:${bh}px;transform:translate(-50%,-50%);perspective:2200px}
  .book{position:absolute;inset:0;transform-style:preserve-3d;transform:rotateY(-28deg) rotateX(4deg)}
  .cover{position:absolute;inset:0;transform:translateZ(30px);border-radius:4px 12px 12px 4px;overflow:hidden;box-shadow:inset 6px 0 12px rgba(0,0,0,.25)}
  .cover img{width:100%;height:100%;display:block}
  .cover:after{content:"";position:absolute;inset:0;background:linear-gradient(100deg, rgba(255,255,255,.0) 40%, rgba(255,255,255,.18) 55%, rgba(255,255,255,0) 70%)}
  .spine{position:absolute;left:0;top:0;width:60px;height:100%;background:linear-gradient(90deg, ${shade(bg, 0.6)}, ${bg});transform:rotateY(-90deg) translateZ(0px) translateX(-30px);transform-origin:left}
  .pages{position:absolute;right:0;top:8px;width:56px;height:${bh - 16}px;background:repeating-linear-gradient(90deg,#fff 0 3px,#e8e6ee 3px 4px);transform:rotateY(90deg) translateZ(${bw - 30}px) translateX(-28px);transform-origin:right}
  .back{position:absolute;inset:0;transform:translateZ(-30px);background:${shade(bg, 0.7)};border-radius:4px 12px 12px 4px}
  .sheet{position:absolute;width:${bw * 0.86}px;height:${bh * 0.86}px;background:#fff;border-radius:10px;box-shadow:0 30px 60px rgba(0,0,0,.18);padding:50px 44px}
  .sheet .l{height:16px;border-radius:8px;background:#e7e5ef;margin:22px 0}
  .sheet .l.a{background:${accent};opacity:.75;width:60%;height:26px;margin-bottom:40px}
  .sheet .c{display:flex;align-items:center;gap:16px;margin:24px 0}
  .sheet .c i{width:30px;height:30px;border:4px solid ${accent};border-radius:6px;flex:none}
  .sheet .c b{height:14px;border-radius:7px;background:#e7e5ef;flex:1}
  </style></head><body><div class="glow"></div><div class="floor"></div>
  ${
    sheets
      ? `<div class="sheet" style="left:${W / 2 + 40}px;top:${H / 2 - (bh * 0.86) / 2 + 30}px;transform:rotate(8deg)"><div class="l a"></div>${'<div class="c"><i></i><b></b></div>'.repeat(9)}</div>
         <div class="sheet" style="left:${W / 2 - 20}px;top:${H / 2 - (bh * 0.86) / 2 + 10}px;transform:rotate(3deg)"><div class="l a"></div>${'<div class="l"></div>'.repeat(12)}</div>`
      : ""
  }
  <div class="scene" style="${sheets ? "left:42%" : ""}"><div class="book"><div class="back"></div><div class="pages"></div><div class="spine"></div><div class="cover"><img src="${coverSrc}"></div></div></div>
  </body></html>`;
}

// ───────────────────────── PDF ─────────────────────────

function blockHtml(b: Block, kind: InfoKind, L: ReturnType<typeof labels>): string {
  const items = (cls: string, tag = "ul") => `<${tag} class="${cls}">${b.items.map((it) => `<li>${inline(it)}</li>`).join("")}</${tag}>`;
  const head = b.text ? `<p class="lead">${inline(b.text)}</p>` : "";
  switch (b.type) {
    case "h":
      return `<h3>${inline(b.text)}</h3>`;
    case "list":
      return `${head}${items("bullets")}`;
    case "steps":
      return `${head}${items("steps", "ol")}`;
    case "check":
      return `${head}${items("checks")}`;
    case "tip":
      return `<div class="tip"><div class="tag">${L.tip}</div><p>${inline(b.text)}</p></div>`;
    case "quote":
      return `<blockquote>${inline(b.text)}</blockquote>`;
    case "exercise":
      return `<div class="exercise"><div class="tag">✎ ${L.exercise}</div><p>${inline(b.text)}</p>${'<div class="line"></div>'.repeat(kind === "planner" ? 4 : 3)}</div>`;
    case "grid": {
      const cols = b.items.length ? b.items.slice(0, 6) : [""];
      const rows = kind === "planner" ? 10 : 6;
      return `<div class="grid-wrap">${b.text ? `<h4>${inline(b.text)}</h4>` : ""}<table class="grid"><thead><tr>${cols.map((c) => `<th>${inline(c)}</th>`).join("")}</tr></thead><tbody>${`<tr>${cols.map(() => "<td></td>").join("")}</tr>`.repeat(rows)}</tbody></table></div>`;
    }
    default:
      return b.text
        .split(/\n+/)
        .filter((x) => x.trim())
        .map((x) => `<p>${inline(x)}</p>`)
        .join("");
  }
}

export type PdfInput = {
  kind: InfoKind;
  language: string;
  outline: InfoOutline;
  chapters: InfoChapter[];
  design: InfoDesign;
  /** data URL da capa (1ª página). Sem capa = página de título simples. */
  coverSrc: string | null;
  sales?: InfoSales | null;
};

export function pdfHtml(d: PdfInput): string {
  const L = labels(d.language);
  const accent = readableOnWhite(validColor(d.design.accent, "#7c3aed"));
  const raw = validColor(d.design.accent, "#7c3aed");
  const bg = validColor(d.design.bg, "#1d1b2e");
  const lessons = d.kind === "minicurso";
  const unit = lessons ? L.lesson : L.chapter;
  const cover = d.coverSrc
    ? `<section class="cover-page"><img src="${d.coverSrc}"></section>`
    : `<section class="title-page" style="background:${bg};color:${inkOn(bg)}"><div class="tp-kind">${esc(kindWord(d.kind, d.language))}</div><h1>${esc(d.outline.title)}</h1><p>${esc(d.outline.subtitle)}</p></section>`;
  const toc = `<section class="page toc"><h2 class="sec">${L.contents}</h2><ol>${d.outline.chapters
    .map((c, i) => `<li><span class="n">${String(i + 1).padStart(2, "0")}</span><span class="t">${esc(c.title)}</span></li>`)
    .join("")}</ol></section>`;
  const intro = `<section class="page intro"><h2 class="sec">${L.welcome}</h2>${d.outline.promise ? `<p class="big">${inline(d.outline.promise)}</p>` : ""}${
    d.outline.audience ? `<div class="tip"><div class="tag">${L.forWho}</div><p>${inline(d.outline.audience)}</p></div>` : ""
  }${d.outline.bonus ? `<div class="tip alt"><div class="tag">${L.bonus}</div><p>${inline(d.outline.bonus)}</p></div>` : ""}</section>`;
  const chapters = d.chapters
    .map(
      (c, i) => `<section class="page chapter">
      <div class="ch-head"><div class="ch-num">${unit} ${i + 1}</div><h2>${esc(c.title)}</h2></div>
      ${c.blocks.map((b) => blockHtml(b, d.kind, L)).join("\n")}
      ${c.takeaway ? `<div class="takeaway"><div class="tag">${L.takeaway}</div><p>${inline(c.takeaway)}</p></div>` : ""}
    </section>`,
    )
    .join("\n");
  const end = `<section class="page end"><h2 class="sec">${L.end}</h2><p class="big">${L.endText}</p></section>`;
  return `<!doctype html><html lang="${esc(d.language)}"><head><meta charset="utf-8"><title>${esc(d.outline.title)}</title><style>
  @page{size:A4;margin:22mm 20mm 24mm}
  @page :first{margin:0}
  *{box-sizing:border-box}
  html{-webkit-print-color-adjust:exact;print-color-adjust:exact}
  body{margin:0;font-family:Georgia,"Times New Roman",serif;font-size:11.5pt;line-height:1.62;color:#22202b}
  h1,h2,h3,h4,.tag,.ch-num,.sec,th,.toc{font-family:"Segoe UI",Arial,sans-serif}
  .cover-page{page-break-after:always;width:210mm;height:297mm;overflow:hidden;margin:0}
  .cover-page img{width:210mm;height:297mm;object-fit:cover;display:block}
  .title-page{page-break-after:always;width:210mm;height:297mm;padding:60mm 25mm}
  .title-page h1{font-size:34pt;line-height:1.1;margin:10mm 0}
  .tp-kind{font-weight:800;letter-spacing:3px;color:${raw}}
  .page{page-break-before:always}
  .sec{font-size:24pt;color:${accent};margin:0 0 8mm;border-bottom:3px solid ${raw};padding-bottom:3mm}
  .toc ol{list-style:none;padding:0;margin:0}
  .toc li{display:flex;gap:6mm;align-items:baseline;padding:3.2mm 0;border-bottom:1px solid #e6e3ee;font-size:13pt}
  .toc .n{font-weight:800;color:${accent};min-width:10mm}
  .big{font-size:14.5pt;line-height:1.55}
  .ch-head{margin:0 0 9mm;padding:0 0 5mm;border-bottom:1px solid #e6e3ee}
  .ch-num{display:inline-block;font-size:10pt;font-weight:800;letter-spacing:2px;text-transform:uppercase;color:#fff;background:${accent};padding:1.2mm 3.5mm;border-radius:2mm}
  .ch-head h2{font-size:25pt;line-height:1.15;margin:4mm 0 0;color:#1b1825}
  h3{font-size:15pt;color:${accent};margin:8mm 0 2mm;page-break-after:avoid}
  h4{font-size:12pt;margin:6mm 0 2mm;color:#1b1825}
  p{margin:0 0 3.4mm;text-align:justify;hyphens:auto}
  p.lead{font-weight:bold;margin-bottom:2mm;text-align:left}
  ul,ol{margin:0 0 4mm;padding-left:7mm}
  li{margin:1.4mm 0}
  ul.bullets li::marker{color:${raw}}
  ol.steps{list-style:none;counter-reset:s;padding-left:0}
  ol.steps li{counter-increment:s;position:relative;padding-left:11mm;margin:2.6mm 0;page-break-inside:avoid}
  ol.steps li::before{content:counter(s);position:absolute;left:0;top:-.2mm;width:7mm;height:7mm;border-radius:50%;background:${accent};color:#fff;font:bold 9.5pt "Segoe UI",Arial,sans-serif;display:flex;align-items:center;justify-content:center}
  ul.checks{list-style:none;padding-left:0}
  ul.checks li{position:relative;padding-left:10mm;margin:2.4mm 0;page-break-inside:avoid}
  ul.checks li::before{content:"";position:absolute;left:0;top:.6mm;width:5mm;height:5mm;border:.6mm solid ${raw};border-radius:1.2mm}
  .tip,.takeaway,.exercise{page-break-inside:avoid;border-radius:3mm;padding:4mm 5mm;margin:5mm 0}
  .tip{background:${raw}14;border-left:1.6mm solid ${raw}}
  .tip.alt{background:#f4f2f8;border-left-color:#8b85a3}
  .takeaway{background:#1b1825;color:#fff;margin-top:8mm}
  .takeaway p{margin:0;text-align:left}
  .tag{font-size:9pt;font-weight:800;letter-spacing:1.6px;text-transform:uppercase;margin-bottom:1.6mm;color:${accent}}
  .takeaway .tag{color:${raw}}
  .tip p,.exercise p{margin:0;text-align:left}
  blockquote{margin:6mm 0;padding:2mm 0 2mm 6mm;border-left:1.2mm solid ${raw};font-size:14pt;font-style:italic;color:#3a3550}
  .exercise{border:.5mm dashed ${raw}}
  .exercise .line{border-bottom:.3mm solid #c9c5d6;height:9mm}
  .grid-wrap{page-break-inside:avoid;margin:5mm 0}
  table.grid{width:100%;border-collapse:collapse;font-size:10pt}
  table.grid th{background:${accent};color:#fff;text-align:left;padding:2mm 2.5mm;font-weight:700}
  table.grid td{border:.3mm solid #d7d3e2;height:9mm}
  strong{color:#14111c}
  </style></head><body>${cover}${toc}${intro}${chapters}${end}</body></html>`;
}

/** Rodapé do PDF (Chrome: pageNumber/totalPages). */
export function pdfFooter(title: string): string {
  return `<div style="width:100%;font:8px 'Segoe UI',Arial,sans-serif;color:#8b85a3;padding:0 20mm;display:flex;justify-content:space-between"><span>${esc(title.slice(0, 80))}</span><span><span class="pageNumber"></span></span></div>`;
}

/** Texto de vendas em texto simples (para copiar na Kiwify ou numa página de vendas). */
export function salesText(s: InfoSales, title: string, kind: InfoKind): string {
  const list = (xs: string[], mark = "✅") => xs.map((x) => `${mark} ${x}`).join("\n");
  return [
    `${infoKind(kind).label.toUpperCase()} — ${title}`,
    "",
    s.headline,
    s.subheadline,
    "",
    s.opening,
    "",
    "O QUE VOCÊ VAI CONSEGUIR",
    list(s.benefits),
    "",
    "PARA QUEM É",
    list(s.forWho, "👉"),
    ...(s.notForWho.length ? ["", "PARA QUEM NÃO É", list(s.notForWho, "✖")] : []),
    "",
    "O QUE VOCÊ RECEBE",
    list(s.whatYouGet, "📦"),
    ...(s.bonus.length ? ["", "BÔNUS", list(s.bonus, "🎁")] : []),
    "",
    `${s.priceAnchor ? `${s.priceAnchor} por ` : ""}${s.price}`,
    `[ ${s.cta} ]`,
    "",
    "GARANTIA",
    s.guarantee,
    "",
    "PERGUNTAS FREQUENTES",
    ...s.faq.flatMap((f) => [`• ${f.q}`, `  ${f.a}`]),
    "",
    "— Descrição curta (Kiwify) —",
    s.shortDescription,
    "",
    "— Chamada para os vídeos —",
    s.videoPitch,
  ].join("\n");
}
