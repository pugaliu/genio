// Teste do motor Claude (Fase 2). Rode: npm run test:claude
// Faz chamadas de verdade ao `claude -p` (gasta um pouquinho do limite do Pro).
import assert from "node:assert/strict";
import { z } from "zod";
import {
  runClaude,
  parseLimitReset,
  looksLikeLimit,
  getClaudePause,
  setClaudePause,
  clearClaudePause,
  ClaudeLimitError,
  getClaudeUsage,
} from "../lib/claude";

const withWeb = process.argv.includes("--web");

async function main() {
  // 1) Funções puras: detecção de limite e horário de retorno
  const now = new Date("2026-12-01T10:00:00");
  assert.ok(looksLikeLimit("Claude AI usage limit reached|1764600000"));
  assert.ok(looksLikeLimit("You've hit your limit · resets 3pm (America/Sao_Paulo)"));
  assert.ok(!looksLikeLimit("Aqui estão 3 títulos sobre gatos"));
  const r1 = parseLimitReset("You've hit your limit · resets 3pm", now);
  assert.equal(r1.getHours(), 15);
  assert.equal(r1.getDate(), 1);
  const r2 = parseLimitReset("resets 3am", now);
  assert.equal(r2.getDate(), 2); // 3h da manhã já passou → amanhã
  const r3 = parseLimitReset("limit reached", now);
  assert.equal(r3.getTime() - now.getTime(), 30 * 60_000);
  const epoch = Math.floor(now.getTime() / 1000) + 3600;
  assert.equal(parseLimitReset(`usage limit reached|${epoch}`, now).getTime(), epoch * 1000 + 60_000);
  console.log("ok  detecção de limite e horário de retorno");

  // 2) Pausa bloqueia chamadas sem gastar o limite
  clearClaudePause();
  setClaudePause(new Date(Date.now() + 60_000), "teste");
  assert.ok(getClaudePause());
  await assert.rejects(
    runClaude({ prompt: "oi", schema: z.object({ a: z.string() }), purpose: "teste-pausa" }),
    (e) => e instanceof ClaudeLimitError,
  );
  clearClaudePause();
  assert.equal(getClaudePause(), null);
  console.log("ok  pausa bloqueia chamadas");

  // 3) Chamada real: 3 títulos
  const titles = z.object({ titles: z.array(z.string().min(3)).length(3) });
  const a = await runClaude({
    prompt: "Crie 3 títulos de vídeo para YouTube, em português, sobre o tema: aquarismo para iniciantes.",
    schema: titles,
    purpose: "teste-titulos",
  });
  console.log(`ok  3 títulos em ${a.durationMs} ms (${a.attempts} tentativa):`, a.data.titles);

  // 4) Regra que o JSON Schema não expressa (refine) → força a nova tentativa com correção
  let calls = 0;
  const tricky = z.object({
    word: z.string().refine((w) => {
      calls++;
      return calls > 1; // 1ª resposta sempre "inválida"
    }, "precisa ser outra palavra"),
  });
  const b = await runClaude({ prompt: 'Responda {"word": "<uma palavra qualquer>"}.', schema: tricky, purpose: "teste-retry" });
  assert.equal(b.attempts, 2);
  console.log(`ok  nova tentativa após JSON inválido (${b.attempts} tentativas): ${b.data.word}`);

  if (withWeb) {
    const c = await runClaude({
      prompt: "Pesquise na web e diga qual é a versão estável mais recente do Node.js LTS.",
      schema: z.object({ version: z.string(), source: z.string() }),
      allowWeb: true,
      purpose: "teste-web",
    });
    console.log(`ok  com web em ${c.durationMs} ms:`, c.data);
  }

  const u = getClaudeUsage();
  console.log(`Consumo de hoje: ${u.today.calls} chamadas, ${u.today.ok} ok, ${u.today.failed} falhas, ${u.today.limited} por limite.`);
  console.log("TUDO OK");
}

main().catch((e) => {
  console.error("FALHOU:", e);
  process.exit(1);
});
