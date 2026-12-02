// Teste da Fase 7 sem abrir o YouTube. Rode: npm run test:studio
// (o upload de verdade é testado pela aba Upload com um canal de teste, como Privado)
import assert from "node:assert/strict";
import fs from "node:fs";
import { createChannel, deleteChannel, getChannel, isDailyBlocked, profileDir, setConnected, setDailyBlock, updateChannel } from "../lib/channels";
import { getDb } from "../lib/db";
import { findChromeExe } from "../lib/studio/chrome";
import { getStudioTask, pidAlive, setStudioTask } from "../lib/studio/runner";
import { CHANNEL_ID_IN_URL, LOGIN_URL } from "../lib/studio/selectors";
import { reconcileStudio } from "../lib/studio/state";
import { studioDateTime } from "../lib/studio/upload";
import { createUpload, getUpload } from "../lib/studio/uploads";
import { nextFreeSlot } from "../lib/studio/queue";

async function main() {
  // 1) data/hora no formato do Studio (horário do PC)
  const iso = new Date(2026, 11, 2, 10, 0).toISOString();
  const pt = studioDateTime(iso, "pt-BR");
  const en = studioDateTime(iso, "en");
  console.log("  pt-BR:", pt, " en:", en);
  assert.equal(pt.time, "10:00");
  assert.match(pt.date, /^2 de dez\.? de 2026$/);
  assert.equal(en.date, "Dec 2, 2026");
  assert.equal(en.time, "10:00 AM");
  console.log("✓ data/hora do Studio (pt e en)");

  // 1b) próximo horário livre da fila (horário do PC)
  const at = (d: Date) => `${d.toLocaleDateString("en-CA")} ${d.toTimeString().slice(0, 5)}`;
  const night = new Date(2026, 11, 1, 21, 0);
  const daily = { uploadTime: "10:00", uploadEveryDays: 1 };
  assert.equal(at(nextFreeSlot(daily, [], night)), "2026-12-02 10:00");
  assert.equal(at(nextFreeSlot(daily, ["2026-12-02"], night)), "2026-12-03 10:00");
  assert.equal(at(nextFreeSlot(daily, ["2026-12-02", "2026-12-03"], night)), "2026-12-04 10:00");
  assert.equal(at(nextFreeSlot({ uploadTime: "10:00", uploadEveryDays: 2 }, ["2026-12-02"], night)), "2026-12-04 10:00");
  assert.equal(at(nextFreeSlot(daily, [], new Date(2026, 11, 1, 8, 0))), "2026-12-01 10:00", "ainda dá hoje (2 h antes)");
  assert.equal(at(nextFreeSlot(daily, [], new Date(2026, 11, 1, 9, 30))), "2026-12-02 10:00", "menos de 1 h: vai para amanhã");
  assert.equal(at(nextFreeSlot({ uploadTime: "18:30", uploadEveryDays: 1 }, ["2026-12-01"], new Date(2026, 11, 1, 8, 0))), "2026-12-02 18:30");
  console.log("✓ próximo horário livre (agenda e frequência do canal)");

  // 2) URLs do Studio
  assert.equal(CHANNEL_ID_IN_URL.exec("https://studio.youtube.com/channel/UCBR8-60-B28hp2BmDPdntcQ/videos")?.[1], "UCBR8-60-B28hp2BmDPdntcQ");
  assert.ok(LOGIN_URL.test("https://accounts.google.com/v3/signin/identifier?continue=x"));
  assert.ok(!LOGIN_URL.test("https://studio.youtube.com/channel/UCBR8-60-B28hp2BmDPdntcQ"));
  console.log("✓ leitura do canal pela URL / detecção de login");

  // 3) canais: slug, perfil, revisão, limite diário
  const c = createChannel("Canal Teste Fase 7 Ção");
  assert.match(c.slug, /^canal-teste-fase-7-cao/);
  assert.ok(profileDir(c.slug).endsWith(c.slug));
  assert.equal(c.reviewBeforeSchedule, true, "revisão deve vir ligada por padrão");
  updateChannel(c.id, { reviewBeforeSchedule: false });
  assert.equal(getChannel(c.id)!.reviewBeforeSchedule, false);
  setDailyBlock(c.id, new Date(Date.now() + 3600_000));
  assert.ok(isDailyBlocked(getChannel(c.id)!));
  setDailyBlock(c.id, null);
  setConnected(c.id, "UCBR8-60-B28hp2BmDPdntcQ", "YouTube");
  assert.equal(getChannel(c.id)!.connectStatus, "connected");
  console.log("✓ canais (slug, perfil, revisão, limite diário, conectado)");

  // 4) trava e limpeza de upload que ficou "rodando" sem processo
  assert.ok(pidAlive(process.pid));
  assert.ok(!pidAlive(999_999));
  const prevTask = getStudioTask();
  if (!prevTask) {
    setStudioTask({ pid: 999_999, kind: "upload", targetId: 1, startedAt: new Date().toISOString() });
    assert.equal(getStudioTask(), null, "processo morto não pode travar");
    const v = getDb().prepare("SELECT id FROM videos ORDER BY id DESC LIMIT 1").get() as { id: number } | undefined;
    if (v) {
      const before = getDb().prepare("SELECT status, channel_id, visibility, scheduled_at, error FROM videos WHERE id = ?").get(v.id) as Record<string, unknown>;
      const up = createUpload({ videoId: v.id, channelId: c.id, review: true, visibility: "private", scheduledAt: null });
      reconcileStudio();
      assert.equal(getUpload(up.id)!.status, "error");
      // devolve o vídeo como estava
      getDb().prepare("DELETE FROM uploads WHERE id = ?").run(up.id);
      getDb()
        .prepare("UPDATE videos SET status = ?, channel_id = ?, visibility = ?, scheduled_at = ?, error = ? WHERE id = ?")
        .run(before.status, before.channel_id, before.visibility, before.scheduled_at, before.error, v.id);
    }
    setStudioTask(null);
    console.log("✓ trava de uma tarefa por vez e limpeza de upload órfão");
  } else console.log("(pulei o teste da trava: tem uma tarefa do navegador rodando)");

  deleteChannel(c.id);
  assert.equal(getChannel(c.id), null);
  assert.ok(!fs.existsSync(profileDir(c.slug)));

  // 5) Chrome instalado
  assert.ok(findChromeExe(), "Google Chrome não encontrado");
  console.log("✓ Google Chrome:", findChromeExe());
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
