// Leitura diária do Painel/Analytics do YouTube Studio pelo Chrome de cada canal (mesmo perfil do upload).
// Lê: inscritos atuais + resumo dos últimos 28 dias (visualizações, horas assistidas, receita estimada se houver).
// Se a leitura falhar, grava a tentativa como falha (ok = 0) e o Painel continua mostrando o último valor bom.
import type { Page } from "playwright-core";
import { parseDashboard, saveSnapshot, extractMetric, LABELS, type ParsedStats } from "../analytics";
import { listChannels, type Channel } from "../channels";
import { log, makeShooter, openProfile, pause } from "./browser";
import { CHANNEL_ID_IN_URL, LOGIN_URL, STUDIO_URL } from "./selectors";

async function bodyText(p: Page): Promise<string> {
  return p.locator("body").innerText({ timeout: 15_000 }).catch(() => "");
}

/** Espera os números aparecerem (o Studio carrega os cartões depois da página). */
async function waitForStats(p: Page, timeoutMs = 30_000): Promise<string> {
  const end = Date.now() + timeoutMs;
  let text = "";
  while (Date.now() < end) {
    text = await bodyText(p);
    if (/^\s*(Inscritos atuais|Current subscribers)/im.test(text) && LABELS.period.test(text)) {
      await pause(2000); // deixa os números terminarem de carregar
      return bodyText(p);
    }
    await pause(1500);
  }
  return text;
}

async function readOne(ch: Channel, shooter: ReturnType<typeof makeShooter>): Promise<void> {
  log(`  Painel: lendo “${ch.ytChannelName ?? ch.name}” (${ch.ytChannelId})`);
  const { context, page: p } = await openProfile(ch.slug);
  try {
    await p.goto(`${STUDIO_URL}/channel/${ch.ytChannelId}`, { waitUntil: "domcontentloaded", timeout: 60_000 });
    const end = Date.now() + 45_000;
    while (Date.now() < end && !CHANNEL_ID_IN_URL.test(p.url()) && !LOGIN_URL.test(p.url())) await pause(1000);
    if (LOGIN_URL.test(p.url())) throw new Error("perfil não está logado (clique em “Conectar canal” de novo)");
    const active = CHANNEL_ID_IN_URL.exec(p.url())?.[1];
    if (active !== ch.ytChannelId) throw new Error(`o Studio abriu outro canal (${active ?? "?"})`);

    const lang = await p.evaluate(() => document.documentElement.lang || navigator.language).catch(() => "pt-BR");
    const text = await waitForStats(p);
    const stats: ParsedStats = parseDashboard(text, lang);
    await shooter.shot(p, `${ch.slug}-painel`);

    // receita: se o Painel não mostrar, tenta a Visão geral do Analytics (canais monetizados)
    if (stats.revenue == null) {
      try {
        await p.goto(`${STUDIO_URL}/channel/${ch.ytChannelId}/analytics/tab-overview/period-default`, { waitUntil: "domcontentloaded", timeout: 60_000 });
        await pause(8000);
        const t2 = await bodyText(p);
        if (/\/analytics/.test(p.url())) {
          const rev = extractMetric(t2, LABELS.revenue, lang);
          if (rev.value != null) {
            stats.revenue = rev.value;
            stats.revenueRaw = rev.raw;
          }
          await shooter.shot(p, `${ch.slug}-analytics`);
        }
      } catch {}
    }

    if (stats.subscribers == null && stats.views == null && stats.watchHours == null) {
      await shooter.aria(p, `${ch.slug}-sem-numeros`);
      throw new Error("não achei os números na tela (o Studio pode ter mudado)");
    }
    saveSnapshot(ch.id, { ...stats, ok: true, raw: { lang } });
    log(
      `    inscritos ${stats.subscribers ?? "?"} · views 28d ${stats.views ?? "?"} · horas 28d ${stats.watchHours ?? "?"} · receita ${stats.revenueRaw ?? "—"}`,
    );
  } finally {
    await context.close().catch(() => {});
  }
}

export async function refreshAnalytics(): Promise<void> {
  const channels = listChannels().filter((c) => c.ytChannelId);
  const shooter = makeShooter(`painel-${new Date().toLocaleDateString("en-CA")}`);
  log(`Painel: atualizando ${channels.length} canal(is)`);
  for (const ch of channels) {
    try {
      await readOne(ch, shooter);
    } catch (e) {
      const msg = e instanceof Error ? e.message.split("\n")[0] : String(e);
      log(`    falhou: ${msg} (screenshots em ${shooter.dir})`);
      saveSnapshot(ch.id, { subscribers: null, views: null, watchHours: null, revenue: null, revenueRaw: null, ok: false, raw: { error: msg } });
    }
    await pause(2000);
  }
  log("Painel: fim");
}
