// Estado do motor Claude: pausa por limite do Pro + consumo de hoje + últimas chamadas.
import { connection } from "next/server";
import { getClaudePause, clearClaudePause, getClaudeUsage } from "@/lib/claude";

function status() {
  const pause = getClaudePause();
  return {
    pause: pause ? { until: pause.until.toISOString(), reason: pause.reason } : null,
    usage: getClaudeUsage(),
  };
}

export async function GET() {
  await connection();
  return Response.json(status());
}

// "Retomar agora": o dono tira a pausa à mão (se o limite ainda estiver ativo, a próxima chamada pausa de novo).
export async function DELETE() {
  clearClaudePause();
  return Response.json(status());
}
