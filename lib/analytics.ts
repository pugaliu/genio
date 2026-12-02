// Painel: leituras diárias do YouTube Studio (analytics_snapshots), vendas manuais (sales) e totais.
// Sem Playwright aqui (seguro para as rotas do Next). A leitura da tela fica em lib/studio/analytics.ts.
import { listChannels } from "./channels";
import { getDb } from "./db";
import { getSetting, setSetting } from "./settings";
import { getStudioTask, startStudioTask } from "./studio/runner";

export const ANALYTICS_LAST_RUN = "analytics_last_run"; // ISO do último início da leitura diária
export const DAILY_EVERY_MS = 20 * 3600_000; // "1x por dia" (com folga para o horário variar)

// ───────────────────────── leitura de números da tela ─────────────────────────

const MULT: Record<string, number> = { mil: 1e3, k: 1e3, mi: 1e6, m: 1e6, bi: 1e9, b: 1e9 };

/**
 * Número como o Studio mostra: "1.234", "1,2 mil", "3,4 mi", "0,0", "R$ 12,34" (pt) ou "1,234", "1.2K", "$12.34" (en).
 * `lang` decide o separador decimal (pt: vírgula; en: ponto). Devolve null se não houver número.
 */
export function parseStudioNumber(raw: string, lang = "pt"): number | null {
  const s = raw.replace(/[  ]/g, " ").trim();
  const m = /([+\-−]?)\s*(?:R\$|US\$|\$|€|£)?\s*(\d[\d.,]*)\s*(mil|mi|bi|k|m|b)?(?![a-zà-ú])/i.exec(s);
  if (!m) return null;
  let num = m[2].replace(/[.,]$/, "");
  const pt = !/^en/i.test(lang);
  const hasDot = num.includes(".");
  const hasComma = num.includes(",");
  if (hasDot && hasComma) {
    // o último separador é o decimal
    const dec = num.lastIndexOf(".") > num.lastIndexOf(",") ? "." : ",";
    num = num.replace(dec === "." ? /,/g : /\./g, "").replace(dec, ".");
  } else if (hasComma) {
    num = pt ? num.replace(/,/g, ".") : num.replace(/,/g, "");
  } else if (hasDot) {
    num = pt && !m[3] && /^\d{1,3}(\.\d{3})+$/.test(num) ? num.replace(/\./g, "") : num;
  }
  let v = Number(num);
  if (!Number.isFinite(v)) return null;
  if (m[3]) v *= MULT[m[3].toLowerCase()] ?? 1;
  if (m[1] === "-" || m[1] === "−") v = -v;
  return Math.round(v * 100) / 100;
}

/** Valor de um rótulo no texto da página: na mesma linha (depois de tab) ou numa das 2 linhas seguintes. */
export function extractMetric(text: string, label: RegExp, lang = "pt"): { value: number | null; raw: string | null } {
  const lines = text.split(/\r?\n/).map((l) => l.trim());
  for (let i = 0; i < lines.length; i++) {
    const m = label.exec(lines[i]);
    if (!m || m.index !== 0) continue;
    const candidates = [lines[i].slice(m[0].length), lines[i + 1] ?? "", lines[i + 2] ?? ""];
    for (const c of candidates) {
      const part = c.split("\t").map((x) => x.trim()).find((x) => /\d/.test(x));
      if (part) return { value: parseStudioNumber(part, lang), raw: part };
    }
  }
  return { value: null, raw: null };
}

export const LABELS = {
  subscribers: /^(Inscritos atuais|Current subscribers)/i,
  period: /(Últimos 28 dias|Last 28 days)/i,
  views: /^(Visualizações|Views)/i,
  watchHours: /^(Tempo de exibição \(horas\)|Watch time \(hours\))/i,
  revenue: /^(Receita estimada|Estimated revenue)/i,
};

export type ParsedStats = { subscribers: number | null; views: number | null; watchHours: number | null; revenue: number | null; revenueRaw: string | null };

/** Lê os números do texto do Painel do canal (inscritos atuais + resumo dos últimos 28 dias). */
export function parseDashboard(text: string, lang = "pt"): ParsedStats {
  const subs = extractMetric(text, LABELS.subscribers, lang);
  // views/horas/receita: só depois de "Últimos 28 dias" (o resto da página tem outros "Visualizações")
  const p = LABELS.period.exec(text);
  const summary = p ? text.slice(p.index) : text;
  const rev = extractMetric(summary, LABELS.revenue, lang);
  return {
    subscribers: subs.value,
    views: extractMetric(summary, LABELS.views, lang).value,
    watchHours: extractMetric(summary, LABELS.watchHours, lang).value,
    revenue: rev.value,
    revenueRaw: rev.raw,
  };
}

// ───────────────────────── banco ─────────────────────────

const today = () => new Date().toLocaleDateString("en-CA"); // AAAA-MM-DD no fuso do PC

export function saveSnapshot(channelId: number, s: ParsedStats & { ok: boolean; raw?: unknown }) {
  getDb()
    .prepare(
      `INSERT INTO analytics_snapshots (channel_id, date, views, subscribers, watch_hours, revenue, period, raw_json, ok)
       VALUES (@channelId, @date, @views, @subscribers, @watchHours, @revenue, '28 dias', @raw, @ok)
       ON CONFLICT(channel_id, date) DO UPDATE SET
         views = CASE WHEN excluded.ok = 1 THEN excluded.views ELSE analytics_snapshots.views END,
         subscribers = CASE WHEN excluded.ok = 1 THEN excluded.subscribers ELSE analytics_snapshots.subscribers END,
         watch_hours = CASE WHEN excluded.ok = 1 THEN excluded.watch_hours ELSE analytics_snapshots.watch_hours END,
         revenue = CASE WHEN excluded.ok = 1 THEN excluded.revenue ELSE analytics_snapshots.revenue END,
         raw_json = excluded.raw_json,
         ok = MAX(analytics_snapshots.ok, excluded.ok),
         created_at = datetime('now')`,
    )
    .run({
      channelId,
      date: today(),
      views: s.views,
      subscribers: s.subscribers,
      watchHours: s.watchHours,
      revenue: s.revenue,
      raw: JSON.stringify({ revenueRaw: s.revenueRaw, ...(typeof s.raw === "object" && s.raw ? s.raw : { note: s.raw ?? null }) }),
      ok: s.ok ? 1 : 0,
    });
}

export type Sale = { id: number; channelId: number | null; date: string; quantity: number; amount: number; note: string | null };

export function addSale(p: { channelId: number | null; date: string; quantity: number; amount: number; note?: string | null }): Sale {
  const r = getDb()
    .prepare("INSERT INTO sales (channel_id, date, quantity, amount, note) VALUES (?, ?, ?, ?, ?)")
    .run(p.channelId, p.date, p.quantity, p.amount, p.note?.trim() || null);
  return getDb().prepare("SELECT id, channel_id AS channelId, date, quantity, amount, note FROM sales WHERE id = ?").get(Number(r.lastInsertRowid)) as Sale;
}

export function deleteSale(id: number): boolean {
  return getDb().prepare("DELETE FROM sales WHERE id = ?").run(id).changes > 0;
}

export function listSales(limit = 50): Sale[] {
  return getDb().prepare("SELECT id, channel_id AS channelId, date, quantity, amount, note FROM sales ORDER BY date DESC, id DESC LIMIT ?").all(limit) as Sale[];
}

export type ChannelStats = {
  channelId: number;
  name: string;
  ytChannelId: string | null;
  connected: boolean;
  // última leitura que deu certo
  date: string | null;
  readAt: string | null;
  subscribers: number | null;
  views28: number | null;
  watchHours28: number | null;
  revenue28: number | null;
  revenueRaw: string | null;
  subscribersDelta7: number | null; // diferença de inscritos para ~7 dias antes (quando houver histórico)
  lastAttemptOk: boolean | null; // a leitura de hoje (ou a última) deu certo?
  sales28: { quantity: number; amount: number };
  salesTotal: { quantity: number; amount: number };
  history: { date: string; subscribers: number | null; views28: number | null }[];
};

type SnapRow = { date: string; subscribers: number | null; views: number | null; watch_hours: number | null; revenue: number | null; raw_json: string | null; ok: number; created_at: string };

export function getDashboard(): { channels: ChannelStats[]; lastRun: string | null } {
  const db = getDb();
  const since28 = new Date(Date.now() - 28 * 86400_000).toLocaleDateString("en-CA");
  const salesSum = db.prepare("SELECT COALESCE(SUM(quantity),0) AS quantity, COALESCE(SUM(amount),0) AS amount FROM sales WHERE channel_id IS ? AND date >= ?");
  const channels = listChannels().map((c): ChannelStats => {
    const snaps = db.prepare("SELECT * FROM analytics_snapshots WHERE channel_id = ? ORDER BY date DESC LIMIT 60").all(c.id) as SnapRow[];
    const okSnaps = snaps.filter((s) => s.ok);
    const last = okSnaps[0];
    const weekAgo = okSnaps.find((s) => s.date <= new Date(Date.now() - 7 * 86400_000).toLocaleDateString("en-CA"));
    let revenueRaw: string | null = null;
    try {
      revenueRaw = last?.raw_json ? ((JSON.parse(last.raw_json) as { revenueRaw?: string }).revenueRaw ?? null) : null;
    } catch {}
    return {
      channelId: c.id,
      name: c.ytChannelName ?? c.name,
      ytChannelId: c.ytChannelId,
      connected: !!c.ytChannelId,
      date: last?.date ?? null,
      readAt: last ? `${last.created_at.replace(" ", "T")}Z` : null,
      subscribers: last?.subscribers ?? null,
      views28: last?.views ?? null,
      watchHours28: last?.watch_hours ?? null,
      revenue28: last?.revenue ?? null,
      revenueRaw,
      subscribersDelta7: last?.subscribers != null && weekAgo?.subscribers != null && weekAgo !== last ? last.subscribers - weekAgo.subscribers : null,
      lastAttemptOk: snaps[0] ? !!snaps[0].ok : null,
      sales28: salesSum.get(c.id, since28) as { quantity: number; amount: number },
      salesTotal: salesSum.get(c.id, "0000-00-00") as { quantity: number; amount: number },
      history: okSnaps.slice(0, 30).reverse().map((s) => ({ date: s.date, subscribers: s.subscribers, views28: s.views })),
    };
  });
  return { channels, lastRun: getSetting(ANALYTICS_LAST_RUN) };
}

// ───────────────────────── atualização diária ─────────────────────────

export function analyticsDue(now = Date.now()): boolean {
  if (!listChannels().some((c) => c.ytChannelId)) return false;
  const last = getSetting(ANALYTICS_LAST_RUN);
  return !last || now - new Date(last).getTime() >= DAILY_EVERY_MS;
}

/** Começa a leitura do Studio (todos os canais conectados), se nada do navegador estiver rodando. */
export function startAnalyticsRefresh(): { ok: true } | { ok: false; error: string } {
  if (getStudioTask()) return { ok: false, error: "O navegador está ocupado (um upload ou um “Conectar canal”). O Painel atualiza logo depois." };
  const r = startStudioTask("analytics", 0);
  if (!r.ok) return r;
  setSetting(ANALYTICS_LAST_RUN, new Date().toISOString());
  return { ok: true };
}

/** Chamado pelo worker e ao abrir o Painel: atualiza 1x por dia. */
export function maybeStartDailyAnalytics(): boolean {
  if (!analyticsDue()) return false;
  return startAnalyticsRefresh().ok;
}
