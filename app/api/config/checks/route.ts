import { connection } from "next/server";
import { getDb, listTables } from "@/lib/db";
import { DB_PATH } from "@/lib/paths";
import { runDependencyChecks, type CheckResult } from "@/lib/deps";

function checkDatabase(): CheckResult {
  try {
    const tables = listTables();
    return { id: "db", label: "Banco SQLite", ok: true, version: `${tables.length} tabelas`, detail: DB_PATH };
  } catch (e) {
    return { id: "db", label: "Banco SQLite", ok: false, detail: String(e) };
  }
}

function checkWorker(): CheckResult {
  const row = getDb()
    .prepare(
      "SELECT status, pid, (strftime('%s','now') - strftime('%s', heartbeat_at)) AS age FROM worker_state WHERE id = 1",
    )
    .get() as { status: string; pid: number | null; age: number | null };
  const alive = row.age !== null && row.age < 20 && row.status !== "stopped";
  return {
    id: "worker",
    label: "Worker da fila",
    ok: alive,
    version: alive ? `rodando (pid ${row.pid})` : undefined,
    detail: alive ? undefined : "Parado.",
    hint: alive ? undefined : "Abra outro terminal na pasta do Gênio e rode: npm run worker",
  };
}

export async function GET() {
  await connection(); // sempre roda na hora do pedido (nada de pré-renderizar)
  const tools = await runDependencyChecks();
  return Response.json({
    tools,
    app: [checkDatabase(), checkWorker()],
    checkedAt: new Date().toISOString(),
  });
}
