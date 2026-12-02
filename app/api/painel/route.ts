// Painel: números por canal e total (última leitura boa do Studio), vendas, e "Atualizar agora".
// Ao abrir o Painel, se a última leitura tem mais de ~1 dia, o Gênio já começa a atualizar sozinho.
import { connection } from "next/server";
import { getDashboard, listSales, maybeStartDailyAnalytics, startAnalyticsRefresh } from "@/lib/analytics";
import { reconcileStudio } from "@/lib/studio/state";

function state() {
  const task = reconcileStudio();
  return { ...getDashboard(), sales: listSales(), task };
}

export async function GET() {
  await connection();
  const started = reconcileStudio() ? false : maybeStartDailyAnalytics();
  return Response.json({ ...state(), autoStarted: started });
}

export async function POST() {
  reconcileStudio();
  const r = startAnalyticsRefresh();
  if (!r.ok) return Response.json({ ...state(), error: r.error }, { status: 409 });
  return Response.json(state());
}
