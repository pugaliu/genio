// Teste do Painel (Fase 8). Rode: npm run test:painel
// --live abre o Chrome de cada canal conectado e lê o Studio de verdade (~1 min por canal).
import assert from "node:assert/strict";
import { addSale, deleteSale, getDashboard, parseDashboard, parseStudioNumber } from "../lib/analytics";
import { refreshAnalytics } from "../lib/studio/analytics";

const live = process.argv.includes("--live");

// texto real do Painel do canal (Studio em português), copiado de um canal novo
const REAL_PT = `Painel do canal
Estatísticas do canal
Inscritos atuais
0
Ver contagem de inscritos em tempo real
Resumo
Últimos 28 dias
Visualizações\t0\t
—

Tempo de exibição (horas)\t0,0\t
—
Acessar os insights do canal
Conteúdo principal
Últimas 48 horas · Visualizações`;

const BIG_PT = `Inscritos atuais
12.345
Resumo
Últimos 28 dias
Visualizações\t1,2 mi\t
23%
Tempo de exibição (horas)\t45,6 mil\t
Receita estimada\tR$ 1.234,56\t`;

const BIG_EN = `Current subscribers
12,345
Summary
Last 28 days
Views\t1.2M\t
Watch time (hours)\t45.6K\t
Estimated revenue\t$1,234.56\t`;

async function main() {
  // 1) números
  const cases: [string, string, number | null][] = [
    ["0", "pt", 0],
    ["0,0", "pt", 0],
    ["12.345", "pt", 12345],
    ["1,2 mil", "pt", 1200],
    ["45,6 mil", "pt", 45600],
    ["1,2 mi", "pt", 1_200_000],
    ["R$ 1.234,56", "pt", 1234.56],
    ["+15", "pt", 15],
    ["−3", "pt", -3],
    ["12,345", "en", 12345],
    ["1.2K", "en", 1200],
    ["3.4M", "en", 3_400_000],
    ["$1,234.56", "en", 1234.56],
    ["—", "pt", null],
  ];
  for (const [raw, lang, want] of cases) assert.equal(parseStudioNumber(raw, lang), want, `${raw} (${lang})`);
  console.log(`✓ ${cases.length} formatos de número (pt e en)`);

  // 2) Painel do canal
  assert.deepEqual(parseDashboard(REAL_PT, "pt-BR"), { subscribers: 0, views: 0, watchHours: 0, revenue: null, revenueRaw: null });
  assert.deepEqual(parseDashboard(BIG_PT, "pt-BR"), { subscribers: 12345, views: 1_200_000, watchHours: 45600, revenue: 1234.56, revenueRaw: "R$ 1.234,56" });
  assert.deepEqual(parseDashboard(BIG_EN, "en"), { subscribers: 12345, views: 1_200_000, watchHours: 45600, revenue: 1234.56, revenueRaw: "$1,234.56" });
  console.log("✓ leitura do Painel do canal (texto real + canais grandes, pt e en)");

  // 3) vendas entram no painel
  const ch = getDashboard().channels[0];
  if (ch) {
    const before = ch.salesTotal.amount;
    const s = addSale({ channelId: ch.channelId, date: new Date().toLocaleDateString("en-CA"), quantity: 2, amount: 194, note: "teste" });
    const after = getDashboard().channels.find((c) => c.channelId === ch.channelId)!;
    assert.equal(after.salesTotal.amount, before + 194);
    assert.equal(after.sales28.quantity >= 2, true);
    deleteSale(s.id);
    console.log("✓ vendas somam no canal (28 dias e total)");
  }

  if (!live) return console.log("\n(Use --live para ler o Studio de verdade.)");
  await refreshAnalytics();
  for (const c of getDashboard().channels)
    console.log(`  ${c.name}: inscritos ${c.subscribers} · views 28d ${c.views28} · horas ${c.watchHours28} · receita ${c.revenueRaw ?? "—"} · ok=${c.lastAttemptOk}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
