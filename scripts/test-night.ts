// Teste do modo noturno (Fase 9) num banco TEMPORÁRIO (não mexe em data/genio.db).
// Rode: npm run test:night
// Cobre: horário-limite, explicação dos erros, início/fim da noite, pausas, segunda chance, resumo e o bloqueio de suspensão.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

// banco temporário: lib/paths usa process.cwd()
const home = process.cwd();
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "genio-night-"));
process.chdir(tmp);

async function main() {
  const { getDb } = await import("../lib/db");
  const night = await import("../lib/night");
  const { getSetting, setSetting, SETTING_KEYS } = await import("../lib/settings");
  const { keepAwake, allowSleep, isKeepingAwake } = await import("../worker/keepAwake");
  const db = getDb();

  // 1) horário-limite
  const now = new Date(2026, 11, 1, 23, 0, 0);
  const d1 = night.nextLocalTime("07:00", now);
  assert.equal(d1.getDate(), 2);
  assert.equal(d1.getHours(), 7);
  const d2 = night.nextLocalTime("23:30", now);
  assert.equal(d2.getDate(), 1);
  assert.throws(() => night.nextLocalTime("25:00", now));
  console.log("ok  horário-limite (próxima ocorrência de HH:MM)");

  // 2) por quê falhou
  assert.match(night.explainError("fetch failed", "visuals"), /internet/);
  assert.match(night.explainError("edge-tts saiu com código 1", "voice"), /voz/);
  // erro real do edge-tts (fala em "rate limiting" e "network"): tem que culpar a voz, não o limite do Claude
  const edgeErr =
    "edge-tts falhou em 13 cena(s): s004 ConnectionClosedBeforeAudio: The service closed the connection before sending any audio (close code 1007, received: turn.start). This is usually a temporary problem with the voice on the service side, or rate limiting or blocking of your IP address; try again later, or use a different voice or network.";
  assert.match(night.explainError(edgeErr, "voice"), /serviço de voz/);
  assert.doesNotMatch(night.explainError(edgeErr, "voice"), /Claude Pro/);
  assert.match(night.explainError("Limite do Claude Pro atingido.", "script"), /limite do Claude Pro/);
  assert.match(night.explainError("O molde deste job foi apagado.", null), /molde/);
  assert.match(night.explainError("Resposta JSON inválida do Claude", "script"), /formato/);
  assert.match(night.explainError("ffmpeg exited with code 1", "render"), /FFmpeg/);
  assert.match(night.explainError("algo estranho", "render"), /render/i);
  assert.match(night.explainError("ENOSPC: no space left on device", "render"), /disco/);
  console.log("ok  explicação dos erros em português");

  // 3) fila vazia não liga
  assert.throws(() => night.startNight(), /vazia/);

  const tpl = Number(db.prepare("INSERT INTO templates (name) VALUES ('Teste noite')").run().lastInsertRowid);
  const addJob = (status: string, extra: Record<string, unknown> = {}) =>
    Number(
      db
        .prepare("INSERT INTO jobs (template_id, topic, status, steps_done, error, current_step) VALUES (?, ?, ?, ?, ?, ?)")
        .run(tpl, extra.topic ?? `tema ${status}`, status, extra.steps ?? "[]", extra.error ?? null, extra.step ?? null).lastInsertRowid,
    );
  const a = addJob("queued", { topic: "A" });
  const b = addJob("queued", { topic: "B" });
  const c = addJob("queued", { topic: "C" });
  setSetting(SETTING_KEYS.queueRunning, "0");

  // 4) liga a noite
  const run = night.startNight({ endsBy: "07:00" });
  assert.equal(run.status, "running");
  assert.deepEqual(run.jobIds, [a, b, c]);
  assert.ok(run.endsBy);
  assert.equal(getSetting(SETTING_KEYS.queueRunning), "1");
  assert.equal((db.prepare("SELECT night_mode FROM worker_state").get() as { night_mode: number }).night_mode, 1);
  assert.throws(() => night.startNight(), /já está ligado/);
  assert.equal(night.deadlinePassed(run, new Date(Date.now() + 1000)), false);
  assert.equal(night.deadlinePassed(run, new Date(new Date(run.endsBy!).getTime() + 1000)), true);
  console.log("ok  liga a noite (fila ligada, horário-limite, não liga duas vezes)");

  // 5) eventos: pausa de 2 min simulada, jobs terminando, segunda chance
  const t0 = Date.now();
  const iso = (ms: number) => new Date(t0 + ms).toISOString();
  db.prepare("UPDATE night_runs SET events = ? WHERE id = ?").run(
    JSON.stringify([
      ...run.events,
      { at: iso(0), type: "pause", until: iso(120_000), reason: "limite" },
      { at: iso(120_000), type: "resume" },
    ]),
    run.id,
  );
  db.prepare("UPDATE jobs SET status = 'ready', steps_done = ?, duration_sec = 130, title = 'Vídeo A' WHERE id = ?").run(
    JSON.stringify(["research", "script", "voice", "visuals", "render", "thumbnail", "metadata"]),
    a,
  );
  db.prepare("INSERT INTO videos (job_id, title) VALUES (?, 'Vídeo A')").run(a);
  db.prepare("UPDATE jobs SET status = 'error', current_step = 'voice', steps_done = ?, error = 'edge-tts falhou: 403' WHERE id = ?").run(
    JSON.stringify(["research", "script"]),
    b,
  );
  const late = addJob("queued", { topic: "D (entrou depois)" });
  night.addNightJob(run.id, late);
  night.addNightJob(run.id, late); // não duplica
  let r2 = night.getNightRun(run.id)!;
  assert.deepEqual(r2.jobIds, [a, b, c, late]);

  assert.equal(night.pickSecondChance(r2), b);
  night.addNightEvent(run.id, { type: "retry", jobId: b });
  r2 = night.getNightRun(run.id)!;
  assert.equal(night.pickSecondChance(r2), null, "só uma segunda chance por job");
  const dead = addJob("error", { error: "O molde deste job foi apagado." });
  night.addNightJob(run.id, dead);
  assert.equal(night.pickSecondChance(night.getNightRun(run.id)!), null, "molde apagado não ganha segunda chance");
  console.log("ok  pausas, jobs que entram depois e segunda chance (uma só)");

  // 6) resumo ao vivo e no fim
  const live = night.buildNightSummary(night.getNightRun(run.id)!);
  assert.equal(live.ready.length, 1);
  assert.equal(live.ready[0].videoId, 1);
  assert.equal(live.failed.length, 2);
  assert.equal(live.failed[0].stepLabel, "Voz");
  assert.match(live.failed[0].reason!, /voz/);
  assert.equal(live.failed[0].retried, true);
  assert.equal(live.pending.length, 2);
  assert.equal(live.pauses.count, 1);
  assert.equal(live.pauses.totalMin, 2);
  assert.match(live.headline, /1 pronto, 2 com erro, 2 não terminados, 1 pausa/);

  // horário-limite: fila para, resumo gravado, arquivo .md
  const sum = night.finishNight(run.id, "deadline")!;
  assert.equal(sum.status, "deadline");
  assert.match(sum.pending[0].reason!, /horário-limite/);
  assert.equal(getSetting(SETTING_KEYS.queueRunning), "0");
  assert.equal((db.prepare("SELECT night_mode FROM worker_state").get() as { night_mode: number }).night_mode, 0);
  assert.equal(night.getActiveNight(), null);
  const last = night.getLastFinishedNight()!;
  assert.equal(last.id, run.id);
  assert.equal(last.summary?.headline, sum.headline);
  assert.equal(last.seenAt, null);
  const files = fs.readdirSync(night.NIGHT_LOGS_DIR);
  assert.equal(files.length, 1);
  const md = fs.readFileSync(path.join(night.NIGHT_LOGS_DIR, files[0]), "utf8");
  assert.match(md, /Resumo da noite/);
  assert.match(md, /Por quê|parou em Voz/);
  night.markNightSeen(run.id);
  assert.ok(night.getLastFinishedNight()!.seenAt);
  console.log("ok  resumo da manhã (banco + data/logs/noite/*.md), fila parada no horário-limite");

  // 7) fila terminada: volta a fila como estava; parar pelo dono
  setSetting(SETTING_KEYS.queueRunning, "1");
  const run2 = night.startNight();
  night.finishNight(run2.id, "done");
  assert.equal(getSetting(SETTING_KEYS.queueRunning), "1", "fila estava ligada antes → continua ligada");
  night.startNight();
  const stopped = night.stopNight()!;
  assert.equal(stopped.status, "stopped");
  assert.equal(getSetting(SETTING_KEYS.queueRunning), "0");
  assert.ok(night.getNightRun(run2.id + 1)!.events.some((e) => e.type === "stop"));
  console.log("ok  fim normal (fila volta como estava) e parada pelo dono");

  // 8) bloqueio de suspensão do Windows
  if (process.platform === "win32") {
    const msgs: string[] = [];
    keepAwake((m) => msgs.push(m));
    keepAwake(); // idempotente
    for (let i = 0; i < 40 && !msgs.length; i++) await new Promise((r) => setTimeout(r, 250));
    assert.ok(isKeepingAwake(), "PowerShell do bloqueio deveria estar rodando");
    assert.ok(msgs.some((m) => m.includes("não vai entrar em suspensão")), `sem confirmação do SetThreadExecutionState: ${msgs.join(" | ")}`);
    try {
      const req = execFileSync("powercfg", ["/requests"], { encoding: "latin1" });
      console.log(/powershell/i.test(req) ? "ok  powercfg /requests mostra o pedido do PowerShell" : "    (powercfg /requests não listou o pedido)");
    } catch {
      console.log("    (powercfg /requests precisa de administrador; conferido pelo retorno da API do Windows)");
    }
    allowSleep();
    assert.equal(isKeepingAwake(), false);
    console.log("ok  impede a suspensão do PC e libera depois");
  }

  db.close();
  process.chdir(os.tmpdir());
  fs.rmSync(tmp, { recursive: true, force: true });
  process.chdir(home);
  console.log("\nTudo certo.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
