// Fase 11 — o Claude OLHA as imagens antes do render.
//
// 1) Todas as imagens do vídeo vão em grades numeradas (lib/vision.ts, 12 por grade, até 4 grades por chamada).
//    Para cada uma o Claude diz se combina com a narração da cena, se tem problema (marca d'água, texto grande,
//    baixa qualidade, impróprio) e dá uma nota de 0 a 3 como fundo de thumbnail.
// 2) Reprovadas: o Gênio busca até 3 alternativas (mesmos sites/termos da etapa Imagens, com cache) e mostra numa
//    grade; o Claude escolhe a melhor ou nenhuma. Nenhuma → a cena repete a imagem aprovada vizinha.
// 3) Resultado em image-review.json (lido pela thumbnail para escolher a imagem de fundo vendo as fotos).
//
// Gasta pouco: um vídeo de 10 min (~60 imagens) = 2 chamadas de revisão + 1 de troca, se houver reprovadas.
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { runClaude } from "./claude";
import { download, isGoodShape, normalizeImage, relevance, searchImages, type ImageCandidate } from "./images";
import { ffmpeg, mediaSize } from "./proc";
import { makeSheets, type SheetItem } from "./vision";
import type { ScenesFile, Scene } from "../remotion/types";

type Credit = {
  scenes: string[];
  file: string;
  title: string;
  author: string;
  license: string;
  licenseUrl: string;
  sourceUrl: string;
  provider: string;
};
type VisualsFile = Record<string, { image: string; blur: string } | null>;

export const PROBLEMS = ["nenhum", "nao_combina", "marca_dagua", "texto", "baixa_qualidade", "improprio", "outro"] as const;
export type Problem = (typeof PROBLEMS)[number];
export const PROBLEM_LABELS: Record<Problem, string> = {
  nenhum: "ok",
  nao_combina: "não combina com a cena",
  marca_dagua: "marca d'água/logo",
  texto: "texto grande na imagem",
  baixa_qualidade: "baixa qualidade",
  improprio: "imprópria",
  outro: "outro problema",
};

export type ReviewItem = {
  scenes: string[]; // cenas que mostram esta imagem
  ok: boolean;
  problem: Problem;
  note: string;
  thumb: number; // 0..3: serve de fundo de thumbnail?
  action?: "replaced" | "neighbor" | "kept" | "removed"; // o que foi feito com a reprovada
  replacedWith?: string; // título da nova imagem
};

export type ImageReviewFile = {
  status: "done" | "pending";
  reason?: string; // por que ficou pendente
  at: string;
  items: Record<string, ReviewItem>; // chave = arquivo (images/s012.jpg)
  approved: number;
  rejected: number;
  replaced: number;
  neighbor: number;
  kept?: number; // reprovadas mantidas (sem substituta nem vizinha aprovada; só imprópria é tirada)
  removed?: number;
  calls: number;
};

export const reviewFile = (dir: string) => path.join(dir, "image-review.json");

export function readReview(dir: string): ImageReviewFile | null {
  try {
    return JSON.parse(fs.readFileSync(reviewFile(dir), "utf8")) as ImageReviewFile;
  } catch {
    return null;
  }
}

function readJsonOr<T>(file: string, fallback: T): T {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8")) as T;
  } catch {
    return fallback;
  }
}

function writeJson(file: string, data: unknown) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(`${file}.tmp`, JSON.stringify(data, null, 2), "utf8");
  fs.renameSync(`${file}.tmp`, file);
}

export function markReviewPending(dir: string, reason: string) {
  const prev = readReview(dir);
  writeJson(reviewFile(dir), {
    status: "pending",
    reason,
    at: new Date().toISOString(),
    items: prev?.items ?? {},
    approved: 0,
    rejected: 0,
    replaced: 0,
    neighbor: 0,
    calls: prev?.calls ?? 0,
  } satisfies ImageReviewFile);
}

/** A revisão ainda precisa rodar? (vídeo com fotos e sem revisão concluída) */
export function reviewNeeded(dir: string): boolean {
  const visuals = readJsonOr<VisualsFile>(path.join(dir, "visuals.json"), {});
  if (!Object.values(visuals).some(Boolean)) return false;
  return readReview(dir)?.status !== "done";
}

// ───────────────────────── prompts e respostas ─────────────────────────

const Verdicts = z.object({
  items: z.array(
    z.object({
      n: z.number().int(),
      ok: z.boolean(),
      problem: z.enum(PROBLEMS),
      note: z.string().max(200),
      thumb: z.number().int().min(0).max(3),
    }),
  ),
});

const Picks = z.object({
  picks: z.array(
    z.object({
      scene: z.string(),
      n: z.number().int(), // 0 = nenhuma serve
      thumb: z.number().int().min(0).max(3),
    }),
  ),
});

export type ReviewContext = {
  dir: string;
  topic: string; // título/tema do vídeo
  language: string;
  jobId?: number | null;
  log: (m: string, level?: "info" | "warn" | "error") => void;
  signal?: AbortSignal;
  checkCancelled?: () => void;
  progress?: (f: number) => void;
  /** Para testes: troca a chamada ao Claude. */
  ask?: <T>(opts: { prompt: string; images: string[]; schema: z.ZodType<T>; purpose: string }) => Promise<T>;
  /** Para testes: troca a busca de alternativas. */
  search?: (query: string) => Promise<ImageCandidate[]>;
  fetchImage?: (url: string, dest: string) => Promise<void>;
};

const clip = (s: string, n: number) => {
  const t = s.replace(/\s+/g, " ").trim();
  return t.length > n ? `${t.slice(0, n)}…` : t;
};

function sceneLine(s: Scene): string {
  const terms = s.visual.searchTerms?.length ? ` [busca: ${s.visual.searchTerms.slice(0, 3).join(" / ")}]` : "";
  return `“${clip(s.narration, 150)}”${terms}`;
}

const CALL_SHEETS = 4; // grades por chamada

async function ask<T>(ctx: ReviewContext, opts: { prompt: string; images: string[]; schema: z.ZodType<T>; purpose: string }): Promise<T> {
  if (ctx.ask) return ctx.ask(opts);
  const r = await runClaude({ ...opts, jobId: ctx.jobId ?? null, timeoutMs: 6 * 60_000 });
  return r.data;
}

// ───────────────────────── revisão principal ─────────────────────────

export async function reviewImages(ctx: ReviewContext): Promise<ImageReviewFile> {
  const { dir } = ctx;
  const { scenes, title } = readJsonOr<ScenesFile>(path.join(dir, "scenes.json"), { scenes: [], title: "", chapters: [] } as unknown as ScenesFile);
  const visualsPath = path.join(dir, "visuals.json");
  const creditsPath = path.join(dir, "credits.json");
  const visuals = readJsonOr<VisualsFile>(visualsPath, {});
  let credits = readJsonOr<Credit[]>(creditsPath, []);
  const byId = new Map(scenes.map((s) => [s.id, s]));
  const reviewDir = path.join(dir, "images", "review");
  fs.rmSync(reviewDir, { recursive: true, force: true });
  fs.mkdirSync(reviewDir, { recursive: true });

  // imagens únicas, na ordem do vídeo
  const files = new Map<string, string[]>();
  for (const s of scenes) {
    const v = visuals[s.id];
    if (!v || !fs.existsSync(path.join(dir, v.image))) continue;
    if (!files.has(v.image)) files.set(v.image, []);
    files.get(v.image)!.push(s.id);
  }
  const result: ImageReviewFile = {
    status: "done",
    at: new Date().toISOString(),
    items: {},
    approved: 0,
    rejected: 0,
    replaced: 0,
    neighbor: 0,
    calls: 0,
  };
  if (!files.size) {
    writeJson(reviewFile(dir), result);
    return result;
  }

  // ── 1) aprovar/reprovar ──
  type Cell = SheetItem & { rel: string; scenes: string[] };
  const cells: Cell[] = [...files].map(([rel, sc], i) => ({ file: path.join(dir, rel), rel, scenes: sc, label: String(i + 1) }));
  const sheets = await makeSheets(cells, reviewDir, "revisao", ctx.signal);
  ctx.log(`Claude revisando ${cells.length} imagens em ${sheets.length} grade(s)…`);
  const topic = ctx.topic || title;
  for (let g = 0; g < sheets.length; g += CALL_SHEETS) {
    ctx.checkCancelled?.();
    const group = sheets.slice(g, g + CALL_SHEETS);
    const groupCells = group.flatMap((s) => s.items);
    const prompt = [
      `Você está revisando as imagens de um vídeo do YouTube sobre: ${topic}`,
      `Idioma do vídeo: ${ctx.language}.`,
      `As ${group.length} imagem(ns) anexada(s) são grades; cada foto tem um NÚMERO no canto superior esquerdo.`,
      "Para cada número, diga se a foto pode aparecer enquanto o narrador fala o trecho abaixo.",
      "",
      "## Fotos e o que o narrador diz enquanto elas aparecem",
      ...groupCells.map((c) => `${c.label}: ${sceneLine(byId.get(c.scenes[0])!)}${c.scenes.length > 1 ? ` (+${c.scenes.length - 1} cena(s) seguinte(s))` : ""}`),
      "",
      "## Regras",
      "- ok=true se a foto combina razoavelmente com o tema do trecho (não precisa ser literal; ilustração do assunto, lugar, época ou clima serve).",
      "- ok=false se: não tem nada a ver (ex.: o nome bate mas o assunto é outro), marca d'água de banco de imagens atravessando a foto, texto grande ou legenda dominando a foto, muito borrada/pequena/escura, diagrama ilegível, ou conteúdo impróprio (nudez, violência explícita, sangue). Assinatura pequena num canto não reprova.",
      `- problem: ${PROBLEMS.join(", ")} ("nenhum" quando ok).`,
      "- note: até 12 palavras em português dizendo o que a foto mostra (e o problema, se houver).",
      "- thumb: 0 a 3 — quão boa é como FUNDO DE THUMBNAIL (3 = rosto ou objeto único, forte, nítido, cores vivas, legível pequeno; 0 = confusa/sem graça).",
      `- Responda um item para CADA número: ${groupCells.map((c) => c.label).join(", ")}.`,
    ].join("\n");
    const data = await ask(ctx, { prompt, images: group.map((s) => s.file), schema: Verdicts, purpose: "image-review" });
    result.calls++;
    const byN = new Map(data.items.map((it) => [String(it.n), it]));
    for (const c of groupCells) {
      const v = byN.get(c.label);
      const ok = v ? v.ok : true; // sem resposta = aprovada
      result.items[c.rel] = {
        scenes: c.scenes,
        ok,
        problem: ok ? "nenhum" : v!.problem === "nenhum" ? "outro" : v!.problem,
        note: v?.note ?? "",
        thumb: v?.thumb ?? 1,
      };
    }
    ctx.progress?.(Math.min(0.6, ((g + group.length) / sheets.length) * 0.6));
  }
  const rejected = cells.filter((c) => !result.items[c.rel].ok);
  result.rejected = rejected.length;
  result.approved = cells.length - rejected.length;
  if (!rejected.length) {
    ctx.log(`Imagens: as ${cells.length} foram aprovadas pelo Claude.`);
    writeJson(reviewFile(dir), result);
    ctx.progress?.(1);
    return result;
  }
  ctx.log(
    `Claude reprovou ${rejected.length} de ${cells.length} imagens: ${rejected
      .slice(0, 8)
      .map((c) => `${c.scenes[0]} (${PROBLEM_LABELS[result.items[c.rel].problem]})`)
      .join(", ")}${rejected.length > 8 ? "…" : ""}. Buscando substitutas…`,
    "warn",
  );

  // ── 2) alternativas para as reprovadas ──
  const used = new Set(credits.map((c) => c.sourceUrl));
  const search = ctx.search ?? ((q: string) => searchImages(q, (m) => ctx.log(m, "warn")));
  const fetchImage = ctx.fetchImage ?? download;
  type Alt = SheetItem & { scene: string; rel: string; raw: string; cand: ImageCandidate };
  const alts: Alt[] = [];
  let n = 0;
  for (const c of rejected) {
    ctx.checkCancelled?.();
    const s = byId.get(c.scenes[0])!;
    const queries = [...(s.visual.searchTerms ?? []), ...(s.visual.place ? [s.visual.place] : [])];
    const picked: ImageCandidate[] = [];
    for (const q of queries) {
      if (picked.length >= 3) break;
      let cands: ImageCandidate[] = [];
      try {
        cands = await search(q);
      } catch (e) {
        ctx.log(`Busca de substituta falhou: ${e instanceof Error ? e.message : String(e)}`, "warn");
      }
      const fresh = cands
        .filter((x) => !used.has(x.sourceUrl) && !picked.some((p) => p.sourceUrl === x.sourceUrl))
        .map((x) => ({ x, rel: relevance(x, q), score: relevance(x, q) + (isGoodShape(x) ? 0.5 : 0) }))
        .filter((x) => x.rel >= 0.5)
        .sort((a, b) => b.score - a.score);
      for (const { x } of fresh) {
        if (picked.length >= 3) break;
        const raw = path.join(reviewDir, `alt-${s.id}-${picked.length + 1}.bin`);
        const small = path.join(reviewDir, `alt-${s.id}-${picked.length + 1}.jpg`);
        try {
          await fetchImage(x.url, raw);
          const size = await mediaSize(raw);
          if (!size || size.width < 800) throw new Error("imagem pequena");
          await ffmpeg(["-i", raw, "-frames:v", "1", "-vf", "scale=800:-2", "-q:v", "4", small], { signal: ctx.signal, timeoutMs: 60_000 });
          picked.push(x);
          used.add(x.sourceUrl); // não oferece a mesma foto para duas cenas
          alts.push({ file: small, label: String(++n), scene: s.id, rel: c.rel, raw, cand: x });
        } catch {
          fs.rmSync(raw, { force: true });
          fs.rmSync(small, { force: true });
        }
      }
    }
  }

  const chosen = new Map<string, { alt: Alt; thumb: number }>(); // rel reprovado → alternativa escolhida
  if (alts.length) {
    const altSheets = await makeSheets(alts, reviewDir, "opcoes", ctx.signal);
    for (let g = 0; g < altSheets.length; g += CALL_SHEETS) {
      ctx.checkCancelled?.();
      const group = altSheets.slice(g, g + CALL_SHEETS);
      const groupAlts = group.flatMap((s) => s.items);
      const sceneIds = [...new Set(groupAlts.map((a) => a.scene))];
      const prompt = [
        `Vídeo do YouTube sobre: ${topic}`,
        "Algumas fotos foram reprovadas. As grades anexadas trazem OPÇÕES numeradas para substituí-las.",
        "Para cada cena, escolha o número da melhor opção (precisa combinar com o trecho, sem marca d'água, sem texto grande, nítida, apropriada) ou 0 se nenhuma serve.",
        "",
        ...sceneIds.map((id) => {
          const nums = groupAlts.filter((a) => a.scene === id).map((a) => a.label);
          const it = result.items[groupAlts.find((a) => a.scene === id)!.rel];
          return `- cena ${id}: ${sceneLine(byId.get(id)!)} — reprovada por: ${PROBLEM_LABELS[it.problem]}. Opções: ${nums.join(", ")}`;
        }),
        "",
        "thumb: 0 a 3 — quão boa a opção escolhida é como fundo de thumbnail (0 se escolheu 0).",
        `Responda um item para cada cena: ${sceneIds.join(", ")}.`,
      ].join("\n");
      const data = await ask(ctx, { prompt, images: group.map((s) => s.file), schema: Picks, purpose: "image-replace" });
      result.calls++;
      for (const p of data.picks) {
        const alt = groupAlts.find((a) => a.scene === p.scene && a.label === String(p.n));
        if (alt) chosen.set(alt.rel, { alt, thumb: p.thumb });
      }
    }
  }
  ctx.progress?.(0.85);

  // ── 3) aplicar: troca no mesmo arquivo (todas as cenas que o usavam mudam juntas) ou repete a vizinha ──
  for (const c of rejected) {
    ctx.checkCancelled?.();
    const item = result.items[c.rel];
    const pick = chosen.get(c.rel);
    const v = visuals[c.scenes[0]]!;
    if (pick) {
      const tmpJpg = path.join(reviewDir, "new.jpg");
      const tmpBlur = path.join(reviewDir, "new-blur.jpg");
      try {
        await normalizeImage(pick.alt.raw, tmpJpg, tmpBlur, ctx.signal);
        fs.renameSync(tmpJpg, path.join(dir, v.image));
        fs.renameSync(tmpBlur, path.join(dir, v.blur));
        const k = pick.alt.cand;
        const credit = credits.find((cr) => cr.file === c.rel) ?? credits.find((cr) => cr.scenes.includes(c.scenes[0]));
        const fresh = { title: k.title, author: k.author, license: k.license, licenseUrl: k.licenseUrl, sourceUrl: k.sourceUrl, provider: k.provider };
        if (credit) Object.assign(credit, fresh, { file: c.rel });
        else credits.push({ ...fresh, scenes: [...c.scenes], file: c.rel });
        item.action = "replaced";
        item.replacedWith = k.title;
        item.thumb = pick.thumb;
        result.replaced++;
        continue;
      } catch (e) {
        ctx.log(`Não consegui usar a substituta da cena ${c.scenes[0]}: ${e instanceof Error ? e.message : String(e)}`, "warn");
      }
    }
    // sem substituta: repete a imagem aprovada mais próxima (antes; senão depois); sem nenhuma, a cena fica sem foto
    const idx = scenes.findIndex((s) => s.id === c.scenes[0]);
    const isGood = (s: Scene) => {
      const vv = visuals[s.id];
      return !!vv && vv.image !== c.rel && (result.items[vv.image]?.ok || result.items[vv.image]?.action === "replaced");
    };
    const neighbor = [...scenes.slice(0, idx)].reverse().find(isGood) ?? scenes.slice(idx + 1).find(isGood);
    if (!neighbor && item.problem !== "improprio") {
      // nenhuma vizinha aprovada: uma foto meio fraca é melhor que a cena vazia (imprópria nunca fica)
      item.action = "kept";
      result.kept = (result.kept ?? 0) + 1;
      continue;
    }
    const target = neighbor ? visuals[neighbor.id] : null;
    for (const sid of c.scenes) visuals[sid] = target;
    credits = credits
      .map((cr) => (cr.file === c.rel ? { ...cr, scenes: cr.scenes.filter((x) => !c.scenes.includes(x)) } : cr))
      .filter((cr) => cr.scenes.length);
    if (target) {
      const cr = credits.find((x) => x.file === target.image);
      if (cr) cr.scenes.push(...c.scenes.filter((x) => !cr.scenes.includes(x)));
    }
    fs.rmSync(path.join(dir, v.image), { force: true });
    fs.rmSync(path.join(dir, v.blur), { force: true });
    item.action = target ? "neighbor" : "removed";
    if (target) result.neighbor++;
    else result.removed = (result.removed ?? 0) + 1;
  }

  writeJson(creditsPath, credits);
  writeJson(visualsPath, visuals);
  for (const f of fs.readdirSync(reviewDir)) if (f.endsWith(".bin")) fs.rmSync(path.join(reviewDir, f), { force: true });
  writeJson(reviewFile(dir), result);
  ctx.progress?.(1);
  ctx.log(
    `Revisão das imagens: ${result.approved} aprovadas, ${result.replaced} trocadas por outra melhor, ${result.neighbor} repetem uma imagem vizinha` +
      (result.kept ? `, ${result.kept} mantidas por falta de opção melhor` : "") +
      (result.removed ? `, ${result.removed} tiradas (impróprias, a cena fica sem foto)` : "") +
      ` (${result.calls} chamada(s) ao Claude).`,
  );
  return result;
}

/** Nota de thumbnail de cada cena (pela revisão). Cenas sem nota ficam de fora. */
export function thumbScores(dir: string): Map<string, number> {
  const r = readReview(dir);
  const out = new Map<string, number>();
  if (!r || r.status !== "done") return out;
  for (const it of Object.values(r.items)) if (it.ok || it.action === "replaced") for (const s of it.scenes) out.set(s, it.thumb);
  return out;
}

