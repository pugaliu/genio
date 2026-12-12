// Gera os arquivos do infoproduto (Fase 13) pelo Chrome, sem janela: capa PNG (1600x2400), mockup PNG (1600x1200),
// PDF diagramado (A4, com a capa na 1ª página e número de página) e o texto de vendas (.txt).
// Usa o Google Chrome instalado (headless) ou, sem ele, o Chrome do Remotion (node_modules/.remotion).
// Só Node (Playwright): chamado por scripts/render-infoproduct.ts (processo separado) e pelos testes.
import fs from "node:fs";
import path from "node:path";
import { chromium, type Browser } from "playwright-core";
import { coverHtml, COVER_SIZE, mockupHtml, MOCKUP_SIZE, pdfFooter, pdfHtml, salesText } from "./infoproductHtml";
import { INFO_FILES, type InfoChapter, type InfoDesign, type InfoKind, type InfoOutline, type InfoSales } from "./infoproductSchema";
import { ROOT_DIR } from "./paths";

/** Chrome do Remotion (plano B quando o Google Chrome não está instalado). */
function remotionChrome(): string | null {
  const base = path.join(ROOT_DIR, "node_modules", ".remotion", "chrome-headless-shell");
  try {
    for (const v of fs.readdirSync(base)) {
      const exe = path.join(base, v, "win64", "chrome-headless-shell-win64", "chrome-headless-shell.exe");
      if (fs.existsSync(exe)) return exe;
    }
  } catch {
    /* sem Remotion baixado */
  }
  return null;
}

export async function launchHeadless(): Promise<Browser> {
  try {
    return await chromium.launch({ channel: "chrome", headless: true });
  } catch (e) {
    const exe = remotionChrome();
    if (!exe) throw e;
    return chromium.launch({ executablePath: exe, headless: true });
  }
}

export type RenderInput = {
  kind: InfoKind;
  language: string;
  outline: InfoOutline;
  chapters: InfoChapter[];
  design: InfoDesign;
  sales: InfoSales | null;
};

const dataUrl = (file: string) => `data:image/png;base64,${fs.readFileSync(file).toString("base64")}`;

/** Grava capa.png, mockup.png, produto.pdf e vendas.txt na pasta. Devolve o nº de páginas do PDF (aprox.). */
export async function renderInfoFiles(dir: string, d: RenderInput, log: (m: string) => void = () => {}): Promise<{ pages: number }> {
  fs.mkdirSync(dir, { recursive: true });
  const browser = await launchHeadless();
  try {
    const page = await browser.newPage({ viewport: COVER_SIZE, deviceScaleFactor: 1 });
    // 1) capa
    const coverFile = path.join(dir, INFO_FILES.cover);
    await page.setContent(coverHtml({ kind: d.kind, language: d.language, title: d.outline.title, subtitle: d.outline.subtitle, design: d.design }), { waitUntil: "load" });
    await page.screenshot({ path: tmpOf(coverFile), type: "png" });
    fs.renameSync(tmpOf(coverFile), coverFile);
    log(`  ${INFO_FILES.cover} ✓`);
    const cover = dataUrl(coverFile);
    // 2) mockup
    const mockFile = path.join(dir, INFO_FILES.mockup);
    await page.setViewportSize(MOCKUP_SIZE);
    await page.setContent(mockupHtml(cover, d.design, d.kind), { waitUntil: "load" });
    await page.screenshot({ path: tmpOf(mockFile), type: "png" });
    fs.renameSync(tmpOf(mockFile), mockFile);
    log(`  ${INFO_FILES.mockup} ✓`);
    // 3) PDF
    const pdfFile = path.join(dir, INFO_FILES.pdf);
    await page.setContent(pdfHtml({ ...d, coverSrc: cover }), { waitUntil: "load" });
    const buf = await page.pdf({
      path: tmpOf(pdfFile),
      format: "A4",
      printBackground: true,
      preferCSSPageSize: true,
      displayHeaderFooter: true,
      headerTemplate: "<div></div>",
      footerTemplate: pdfFooter(d.outline.title),
    });
    fs.renameSync(tmpOf(pdfFile), pdfFile);
    const pages = (buf.toString("latin1").match(/\/Type\s*\/Page[^s]/g) ?? []).length;
    log(`  ${INFO_FILES.pdf} ✓ (${pages} páginas)`);
    // 4) texto de vendas
    if (d.sales) fs.writeFileSync(path.join(dir, INFO_FILES.sales), salesText(d.sales, d.outline.title, d.kind), "utf8");
    return { pages };
  } finally {
    await browser.close().catch(() => {});
  }
}

const tmpOf = (f: string) => f.replace(/(\.\w+)$/, ".tmp$1");
