// Gera os arquivos de um infoproduto (Fase 13): capa.png, mockup.png, produto.pdf e vendas.txt em data/infoproducts/<id>/.
// Uso: npx tsx scripts/render-infoproduct.ts <produtoId>
// Fica num processo separado para o Next não precisar carregar o Playwright.
import { getInfoproduct, infoDir } from "../lib/infoproduct";
import { renderInfoFiles } from "../lib/infoproductRender";

async function main() {
  const id = Number(process.argv[2]);
  const p = getInfoproduct(id);
  if (!p) throw new Error(`O produto ${id} não existe.`);
  if (!p.outline || !p.chapters.length) throw new Error("O produto ainda não tem capítulos escritos.");
  const { pages } = await renderInfoFiles(
    infoDir(id),
    { kind: p.kind, language: p.language, outline: p.outline, chapters: p.chapters, design: p.design, sales: p.sales },
    (m) => console.log(m),
  );
  console.log(`OK ${pages} páginas`);
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e instanceof Error ? e.message : String(e));
    process.exit(1);
  },
);
