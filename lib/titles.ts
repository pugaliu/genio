// Fase 30 — títulos inteligentes. Tudo aqui roda SEM o Claude:
//  1) contexto para a única chamada de metadados: títulos dos outliers do nicho (caçadas + referências da thumbnail),
//     os títulos com mais CTR/views dos meus canais (video_stats) e os últimos 10 títulos do canal;
//  2) depois da resposta: aplica o estilo do molde (tamanho, maiúsculas, emojis) e BLOQUEIA repetição
//     (mesma abertura, mesmo "prefixo:" ou quase o mesmo título de um dos últimos 10) — mostra os 3 primeiros que sobram;
//  3) aprendizado: CTR médio por ângulo de título → regra "📊 Títulos: …" nas regras aprendidas do molde.
import fs from "node:fs";
import path from "node:path";
import { getDb } from "./db";
import { cleanTitle } from "./metadata";
import { getTemplate, updateTemplate } from "./templates";
import { TITLE_ANGLES, type TitleAngle, type TitleStyle } from "./templateSchema";
import { referencesFromDb, type RefsFile } from "./thumbReferences";
import { normTitle, TITLE_RULE_PREFIX } from "./titleAngle";

export { angleForTitle, normTitle, TITLE_RULE_PREFIX } from "./titleAngle";

export const RECENT_COUNT = 10;
const ANGLE_IDS = TITLE_ANGLES.map((a) => a.id) as string[];
export const angleLabel = (id: string) => TITLE_ANGLES.find((a) => a.id === id)?.label ?? id;

// ───────────────────────── normalização e comparação ─────────────────────────

const STOP = new Set(["a", "o", "as", "os", "um", "uma", "de", "da", "do", "das", "dos", "e", "the", "an", "of", "and", "in", "on", "no", "na", "em"]);


const words = (s: string) => normTitle(s).split(" ").filter(Boolean);

/** As 3 primeiras palavras que importam (sem artigos/preposições): "História de Suspense na Fazenda" → "historia suspense fazenda". */
export function openingOf(s: string, n = 3): string {
  return words(s)
    .filter((w) => !STOP.has(w))
    .slice(0, n)
    .join(" ");
}

/** Estrutura "Prefixo: resto" / "Prefixo — resto" / "Prefixo | resto": o prefixo normalizado (ou "" se não houver). */
export function prefixOf(s: string): string {
  const m = /^(.{3,60}?)\s*[:|—–]\s+\S/.exec(s.trim()) ?? /^(.{3,60}?)\s+-\s+\S/.exec(s.trim());
  return m ? normTitle(m[1]) : "";
}

/** Semelhança de palavras (Jaccard, sem artigos). */
export function similarity(a: string, b: string): number {
  const A = new Set(words(a).filter((w) => !STOP.has(w)));
  const B = new Set(words(b).filter((w) => !STOP.has(w)));
  if (!A.size || !B.size) return 0;
  let inter = 0;
  for (const w of A) if (B.has(w)) inter++;
  return inter / (A.size + B.size - inter);
}

/** Por que `title` repete algum dos `recent` (ou null se está livre). */
export function repetitionReason(title: string, recent: string[]): string | null {
  const op = openingOf(title);
  const pre = prefixOf(title);
  for (const r of recent) {
    if (op && op === openingOf(r)) return `mesma abertura de “${r}”`;
    const rp = prefixOf(r);
    // mesma fórmula "Prefixo: …" trocando uma palavra ("História de Terror na Fazenda:" × "História de Suspense na Fazenda:")
    if (pre && rp && (pre === rp || similarity(pre, rp) >= 0.5)) return `mesma estrutura (“${rp}: …”) de “${r}”`;
    if (similarity(title, r) >= 0.55) return `quase igual a “${r}”`;
  }
  return null;
}

// ───────────────────────── estilo do molde ─────────────────────────

const EMOJI = /\p{Extended_Pictographic}(️|‍\p{Extended_Pictographic})*/gu;

/** Palavra em CAIXA ALTA = 2+ letras e todas maiúsculas (siglas curtas como "EUA" contam também). */
const isCapsWord = (w: string) => /\p{L}{2,}/u.test(w) && w === w.toUpperCase() && w !== w.toLowerCase();
const titleCase = (w: string) => w.charAt(0) + w.slice(1).toLowerCase();

/** Aplica maiúsculas/emojis do molde. Não corta: título maior que o máximo é descartado pelo filtro. */
export function applyTitleStyle(raw: string, st: TitleStyle): string {
  let s = cleanTitle(raw);
  // emojis: tira todos, ou deixa só o primeiro
  const emojis = s.match(EMOJI) ?? [];
  if (st.emojis === "nao" || emojis.length > 1) {
    let kept = 0;
    s = s.replace(EMOJI, (e) => (st.emojis === "um" && kept++ === 0 ? e : ""));
  }
  // maiúsculas: "nenhuma" → nenhuma palavra toda em CAIXA ALTA (siglas de até 3 letras ficam); "uma-palavra" → só a primeira
  if (st.caps !== "livre") {
    let caps = 0;
    s = s
      .split(" ")
      .map((w) => {
        if (!isCapsWord(w) || w.replace(/[^\p{L}]/gu, "").length <= 3) return w;
        caps++;
        return st.caps === "uma-palavra" && caps === 1 ? w : titleCase(w);
      })
      .join(" ");
  }
  return s.replace(/\s{2,}/g, " ").trim();
}

// ───────────────────────── filtro final (sem Claude) ─────────────────────────

export type TitleCandidate = { title: string; angle: string; promise?: string };
export type TitleChoice = { title: string; angle: string; promise?: string; relaxed?: boolean };
export type TitleRejection = { title: string; angle: string; reason: string };

/**
 * Escolhe até `n` títulos: aplica o estilo, descarta os que passam do tamanho, repetem um dos últimos títulos do canal
 * ou repetem a abertura/estrutura de outro já escolhido. Se sobrarem menos de `n`, completa com os descartados por
 * repetição de estrutura (nunca com os longos demais), marcados como `relaxed`.
 */
export function pickTitles(cands: TitleCandidate[], recent: string[], st: TitleStyle, n = 3): { chosen: TitleChoice[]; rejected: TitleRejection[] } {
  const chosen: TitleChoice[] = [];
  const rejected: TitleRejection[] = [];
  const seen = new Set<string>();
  for (const c of cands) {
    const title = applyTitleStyle(c.title, st);
    const angle = ANGLE_IDS.includes(c.angle) ? c.angle : "curiosidade";
    const key = normTitle(title);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    if (title.length > st.maxLength) {
      rejected.push({ title, angle, reason: `longo demais (${title.length} > ${st.maxLength})` });
      continue;
    }
    if (title.length < 15) {
      rejected.push({ title, angle, reason: "curto demais" });
      continue;
    }
    const rep = repetitionReason(title, recent) ?? repetitionReason(title, chosen.map((x) => x.title));
    if (rep) {
      rejected.push({ title, angle, reason: rep });
      continue;
    }
    if (chosen.length < n) chosen.push({ title, angle, promise: c.promise });
  }
  // plano B: completa com os que só repetiam estrutura/abertura (melhor 3 opções que 1)
  for (const r of rejected) {
    if (chosen.length >= n) break;
    if (/longo|curto/.test(r.reason)) continue;
    if (chosen.some((x) => normTitle(x.title) === normTitle(r.title))) continue;
    chosen.push({ title: r.title, angle: r.angle, relaxed: true });
  }
  return { chosen, rejected };
}

// ───────────────────────── contexto (sem Claude) ─────────────────────────

/** Últimos títulos dos vídeos do mesmo canal (ou do mesmo molde, se ainda não houver canal), mais novos primeiro. */
export function recentChannelTitles(opts: { templateId: number | null; channelId: number | null; excludeJobId?: number | null }, n = RECENT_COUNT): string[] {
  const rows = getDb()
    .prepare(
      `SELECT v.title FROM videos v LEFT JOIN jobs j ON j.id = v.job_id
        WHERE v.title IS NOT NULL AND v.title != '' AND v.job_id IS NOT ?
          AND ((? IS NOT NULL AND v.channel_id = ?) OR (? IS NOT NULL AND j.template_id = ?))
        ORDER BY v.id DESC LIMIT ?`,
    )
    .all(opts.excludeJobId ?? null, opts.channelId, opts.channelId, opts.templateId, opts.templateId, n) as { title: string }[];
  return [...new Set(rows.map((r) => r.title))];
}

export type NicheTitle = { title: string; score: number | null; views: number | null };

/** Títulos dos outliers do nicho: referências que a thumbnail já juntou + ideias das caçadas (sem cota, sem Claude). */
export function nicheOutlierTitles(opts: { dir: string; ideaId: number | null; templateId: number | null }, n = 12): NicheTitle[] {
  const out: NicheTitle[] = [];
  const seen = new Set<string>();
  const add = (title: string, score: number | null, views: number | null) => {
    const k = normTitle(title);
    if (!k || seen.has(k)) return;
    seen.add(k);
    out.push({ title, score, views });
  };
  try {
    const refs = JSON.parse(fs.readFileSync(path.join(opts.dir, "thumbnails", "referencias.json"), "utf8")) as RefsFile;
    for (const r of refs.refs) add(r.title, r.score, r.views);
  } catch {
    /* vídeo sem thumbnail com referências */
  }
  for (const r of referencesFromDb({ ideaId: opts.ideaId, templateId: opts.templateId }, 30)) add(r.title, r.score, r.views);
  return out.sort((a, b) => (b.score ?? 0) - (a.score ?? 0) || (b.views ?? 0) - (a.views ?? 0)).slice(0, n);
}

export type OwnTitle = { title: string; angle: string | null; views: number | null; ctr: number | null; impressions: number | null };

/** Última leitura de cada vídeo meu (views/CTR) do canal/molde. */
export function ownVideoStats(opts: { templateId: number | null; channelId: number | null }): OwnTitle[] {
  return getDb()
    .prepare(
      `SELECT v.title, v.title_angle AS angle, s.views, s.ctr, s.impressions
         FROM videos v LEFT JOIN jobs j ON j.id = v.job_id
         JOIN video_stats s ON s.id = (SELECT id FROM video_stats WHERE video_id = v.id AND ok = 1 ORDER BY date DESC LIMIT 1)
        WHERE v.title IS NOT NULL AND ((? IS NOT NULL AND v.channel_id = ?) OR (? IS NOT NULL AND j.template_id = ?))`,
    )
    .all(opts.channelId, opts.channelId, opts.templateId, opts.templateId) as OwnTitle[];
}

/** Os meus títulos que mais funcionaram: por CTR quando há (com impressões suficientes), senão por views. */
export function ownTopTitles(opts: { templateId: number | null; channelId: number | null }, n = 6): OwnTitle[] {
  const all = ownVideoStats(opts);
  const withCtr = all.filter((x) => x.ctr != null && (x.impressions ?? 0) >= 100);
  if (withCtr.length >= 3) return withCtr.sort((a, b) => b.ctr! - a.ctr!).slice(0, n);
  return all.filter((x) => (x.views ?? 0) > 0).sort((a, b) => (b.views ?? 0) - (a.views ?? 0)).slice(0, n);
}

// ───────────────────────── aprendizado por ângulo ─────────────────────────

export type AngleStat = { angle: string; videos: number; avgCtr: number | null; avgViews: number | null };

/** Média de CTR (ou views) por ângulo. `metric` = "ctr" se 4+ vídeos têm CTR, senão "views". */
export function angleStats(opts: { templateId: number | null; channelId: number | null }): { metric: "ctr" | "views" | null; stats: AngleStat[] } {
  const all = ownVideoStats(opts).filter((x) => x.angle && x.angle !== "manual" && ANGLE_IDS.includes(x.angle));
  const withCtr = all.filter((x) => x.ctr != null && (x.impressions ?? 0) >= 100);
  const metric: "ctr" | "views" | null = withCtr.length >= 4 ? "ctr" : all.filter((x) => (x.views ?? 0) > 0).length >= 4 ? "views" : null;
  const base = metric === "ctr" ? withCtr : all;
  const by = new Map<string, OwnTitle[]>();
  for (const x of base) by.set(x.angle!, [...(by.get(x.angle!) ?? []), x]);
  const avg = (xs: (number | null)[]) => {
    const v = xs.filter((x): x is number => x != null);
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
  };
  const stats = [...by.entries()].map(([angle, xs]) => ({ angle, videos: xs.length, avgCtr: avg(xs.map((x) => x.ctr)), avgViews: avg(xs.map((x) => x.views)) }));
  stats.sort((a, b) => (metric === "ctr" ? (b.avgCtr ?? 0) - (a.avgCtr ?? 0) : (b.avgViews ?? 0) - (a.avgViews ?? 0)));
  return { metric, stats };
}

/** Texto da regra aprendida (ou null se ainda não há dados suficientes: 4+ vídeos medidos e 2+ ângulos). */
export function titleRuleText(a: ReturnType<typeof angleStats>): string | null {
  if (!a.metric) return null;
  const good = a.stats.filter((s) => s.videos >= 1);
  if (good.length < 2) return null;
  const fmt = (s: AngleStat) =>
    a.metric === "ctr" ? `${angleLabel(s.angle).toLowerCase()} (${s.avgCtr!.toFixed(1).replace(".", ",")}% CTR, ${s.videos} vídeo${s.videos > 1 ? "s" : ""})` : `${angleLabel(s.angle).toLowerCase()} (${Math.round(s.avgViews ?? 0)} views em média, ${s.videos})`;
  const best = good.slice(0, 2).map(fmt).join(" e ");
  const worst = good.length >= 3 ? good[good.length - 1] : null;
  return `${TITLE_RULE_PREFIX} neste canal funcionam melhor os ângulos ${best}${worst ? `; evite ${angleLabel(worst.angle).toLowerCase()} (${a.metric === "ctr" ? `${worst.avgCtr!.toFixed(1).replace(".", ",")}% CTR` : "menos views"})` : ""}.`;
}

/** Atualiza (sem Claude) a regra "📊 Títulos: …" nas regras aprendidas do molde. Devolve a regra (ou null). */
export function updateTitleLearning(templateId: number): string | null {
  const t = getTemplate(templateId);
  if (!t) return null;
  const rule = titleRuleText(angleStats({ templateId, channelId: t.channelId }));
  if (!rule) return null;
  const others = t.editStyle.learned.filter((l) => !l.startsWith(TITLE_RULE_PREFIX));
  if (t.editStyle.learned.includes(rule)) return rule;
  const { id: _id, createdAt: _c, updatedAt: _u, ...input } = t;
  void _id;
  void _c;
  void _u;
  updateTemplate(templateId, { ...input, editStyle: { ...t.editStyle, learned: [...others, rule].slice(-20) } });
  return rule;
}


export function saveVideoStat(videoId: number, s: { views?: number | null; impressions?: number | null; ctr?: number | null; ok?: boolean }, date = new Date().toLocaleDateString("en-CA")) {
  getDb()
    .prepare(
      `INSERT INTO video_stats (video_id, date, views, impressions, ctr, ok) VALUES (@videoId, @date, @views, @impressions, @ctr, @ok)
       ON CONFLICT(video_id, date) DO UPDATE SET
         views = COALESCE(excluded.views, video_stats.views),
         impressions = COALESCE(excluded.impressions, video_stats.impressions),
         ctr = COALESCE(excluded.ctr, video_stats.ctr),
         ok = MAX(video_stats.ok, excluded.ok), created_at = datetime('now')`,
    )
    .run({ videoId, date, views: s.views ?? null, impressions: s.impressions ?? null, ctr: s.ctr ?? null, ok: s.ok === false ? 0 : 1 });
}

export type TitleAngleId = TitleAngle;
