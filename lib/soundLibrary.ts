// Biblioteca de sons que cresce (V2 Fase 25). O roteiro marca os efeitos de cada cena (catálogo pronto em
// lib/soundCatalog.ts); quando precisa de um som que não existe (rugido de dragão, sirene, moeda caindo…), descreve
// o som uma vez e o Claude cria a RECEITA do sintetizador (lib/synth.ts — nunca código). O zod/sanitizeRecipe
// conserta os números, o Gênio sintetiza e confere (não pode sair mudo) e guarda na tabela `sounds` para reutilizar.
// Cada job guarda a sua cópia (sounds.json): mexer na biblioteca não muda vídeos feitos.
// Sem limite do Pro (ou se falhar), a cena usa o som do catálogo mais parecido.
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { ClaudeLimitError, runClaude, type RunClaudeOptions } from "./claude";
import { getDb } from "./db";
import { DATA_DIR } from "./paths";
import { CATALOG_IDS, closestCatalogSound, SOUND_CATALOG, SOUND_MOOD_IDS, SOUND_MOODS, type SoundMood } from "./soundCatalog";
import { encodeWav, MAX_SOUND_SEC, RecipeOutSchema, rms, sanitizeRecipe, synthesize, WAVES, type SoundRecipe } from "./synth";
import { paceProfile } from "../remotion/pace";
import type { ScenesFile, SoundRequest } from "../remotion/types";

export const SOUND_LIBRARY_DIR = path.join(DATA_DIR, "sound-library");
export const MAX_NEW_SOUNDS = 3; // por vídeo (1 chamada para todos; correção = +1)
export const MAX_SFX_PER_SCENE = 2;
export const SOUND_ID_RE = /^[a-z0-9][a-z0-9-]{1,39}$/;

export const slugifySound = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);

const asMood = (v: unknown): SoundMood => ((SOUND_MOOD_IDS as readonly string[]).includes(String(v)) ? (v as SoundMood) : "suspense");

// ───────────────────────── banco ─────────────────────────

export type LibrarySound = { id: string; name: string; mood: SoundMood; description: string; recipe: SoundRecipe; uses: number; sourceJob: number | null; createdAt: string };
type Row = { id: string; name: string; mood: string; description: string; spec: string; uses: number; source_job: number | null; created_at: string };

const fromRow = (r: Row): LibrarySound | null => {
  try {
    const { recipe } = sanitizeRecipe(JSON.parse(r.spec));
    return recipe ? { id: r.id, name: r.name, mood: asMood(r.mood), description: r.description, recipe, uses: r.uses, sourceJob: r.source_job, createdAt: r.created_at } : null;
  } catch {
    return null;
  }
};

export function listSounds(): LibrarySound[] {
  return (getDb().prepare("SELECT * FROM sounds ORDER BY mood, created_at DESC").all() as Row[]).map(fromRow).filter((x): x is LibrarySound => !!x);
}

export function getSound(id: string): LibrarySound | null {
  const r = getDb().prepare("SELECT * FROM sounds WHERE id = ?").get(id) as Row | undefined;
  return r ? fromRow(r) : null;
}

export function saveSound(s: { id: string; name: string; mood: SoundMood; description: string; recipe: SoundRecipe }, sourceJob: number | null) {
  getDb()
    .prepare(
      `INSERT INTO sounds (id, name, mood, description, spec, source_job) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET name = excluded.name, mood = excluded.mood, description = excluded.description, spec = excluded.spec`,
    )
    .run(s.id, s.name, s.mood, s.description, JSON.stringify(s.recipe), sourceJob);
  fs.rmSync(path.join(SOUND_LIBRARY_DIR, `${s.id}.wav`), { force: true }); // o WAV é refeito na próxima vez
}

export function deleteSound(id: string): boolean {
  const r = getDb().prepare("DELETE FROM sounds WHERE id = ?").run(id);
  fs.rmSync(path.join(SOUND_LIBRARY_DIR, `${id}.wav`), { force: true });
  return r.changes > 0;
}

function bumpUses(ids: string[]) {
  const st = getDb().prepare("UPDATE sounds SET uses = uses + 1 WHERE id = ?");
  for (const id of ids) st.run(id);
}

/** Sintetiza (uma vez) e devolve o WAV de uma receita. */
export function writeRecipeWav(recipe: SoundRecipe, file: string, seed = 1): string {
  if (fs.existsSync(file) && fs.statSync(file).size > 100) return file;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file.replace(/\.wav$/, ".tmp.wav");
  fs.writeFileSync(tmp, encodeWav(synthesize(recipe, seed).audio));
  fs.renameSync(tmp, file);
  return file;
}

export const libraryWav = (s: LibrarySound) => writeRecipeWav(s.recipe, path.join(SOUND_LIBRARY_DIR, `${s.id}.wav`));

// ───────────────────────── prompt do roteiro ─────────────────────────

/** Linhas para o prompt do roteiro: catálogo por clima, sons já criados e como pedir um novo. */
export function soundPromptLines(pace: number, short: boolean): string[] {
  const p = paceProfile(pace);
  const perMin = short ? Math.max(4, p.sfxPerMinute + 2) : Math.max(1, p.sfxPerMinute + 1);
  const lib = listSounds().slice(0, 60);
  return [
    "",
    "## Efeitos sonoros (campo sfx da cena, opcional)",
    `- Marque efeitos onde eles reforçam a história (revelação, susto, piada, número, mudança de lugar). No máximo ~${perMin} por minuto e ${MAX_SFX_PER_SCENE} por cena; a maioria das cenas fica SEM efeito.`,
    "- Cada item: { id, word }. word = a palavra EXATA da narração da cena em que o som deve tocar (sem word = no começo da cena).",
    "- Sons prontos (id: quando usar) por clima:",
    ...SOUND_MOODS.map((m) => {
      const items = SOUND_CATALOG.filter((s) => s.moods[0] === m.id);
      return items.length ? `  ${m.label}: ${items.map((s) => `${s.id} (${s.use})`).join("; ")}` : "";
    }).filter(Boolean),
    ...(lib.length ? ["- Sons já criados em vídeos anteriores (use pelo id):", ...lib.map((s) => `  ${s.id} (${s.description})`)] : []),
    `- Se a história PRECISAR de um som que não existe (rugido, sirene, moeda caindo…), use um id novo curto em minúsculas com hífen e descreva-o UMA vez em newSounds (id, mood: ${SOUND_MOOD_IDS.join("/")}, description: como soa). No máximo ${MAX_NEW_SOUNDS} sons novos no vídeo; prefira os prontos.`,
  ];
}

/**
 * Clima da trilha (Fases 21/25): o do vídeo (musicMood) e, nos vídeos longos, o de cada capítulo (chapters[].musicMood),
 * para o render trocar de música com transição quando a história muda de clima. Molde com clima fixo ou sem música: nada.
 */
export function musicMoodPromptLines(edit: { musicSource?: string; musicMood?: string }, short: boolean): string[] {
  if (edit.musicSource === "nenhuma" || (edit.musicMood && edit.musicMood !== "auto")) return [];
  return [
    "",
    "## Música de fundo (clima)",
    `- Climas: ${SOUND_MOODS.map((m) => `${m.id} (${m.label})`).join(", ")}.`,
    `- musicMood: o clima principal da trilha do vídeo.`,
    short
      ? "- SHORT: um clima só (não marque clima nos capítulos)."
      : "- Em cada capítulo, musicMood = o clima da trilha naquele trecho. Troque de clima SÓ quando a história muda de verdade (ex.: calmo → suspense na virada, épico no clímax, inspirador no final); capítulos vizinhos com o mesmo clima são o normal. No máximo 3 ou 4 climas diferentes no vídeo.",
  ];
}

// ───────────────────────── criação pelo Claude ─────────────────────────

const SoundOut = z.object({ id: z.string().max(60), name: z.string().max(80), mood: z.string().max(30), description: z.string().max(300), recipe: RecipeOutSchema });
export const SoundsAnswerSchema = z.object({ sounds: z.array(SoundOut).max(6) });
type SoundsAnswer = z.infer<typeof SoundsAnswerSchema>;

export type Ask = <T>(opts: Pick<RunClaudeOptions<T>, "prompt" | "schema" | "purpose" | "jobId">) => Promise<T>;
const defaultAsk: Ask = async (o) => (await runClaude({ ...o, timeoutMs: 6 * 60_000 })).data;

export function soundGuide(): string {
  return [
    "## Como montar um som (receita do sintetizador, sem código)",
    `recipe = { duration (s, até ${MAX_SOUND_SEC}), layers: [...até 12], echo?: { delay s, feedback 0–0.85, mix 0–1 }, reverb?: 0–1 }`,
    `Cada layer: wave (${WAVES.join(", ")}; noise/pink/brown são ruídos: branco = chiado, pink = vento/chuva, brown = trovão/estrondo),`,
    "  freq (Hz, tons), freqEnd (desliza até aqui: subir/descer), start (s), dur (s), attack (s), decay (s para cair a 37%; 0 = constante), release (s de saída),",
    "  gain 0–1, pan -1..1, filter { type lowpass|highpass|bandpass, freq, freqEnd?, q 0.3–20 }, tremolo { rate Hz, depth 0–1 }, vibrato { rate Hz, depth semitons },",
    "  repeat { count, every s, fade (volume multiplicado a cada repetição) }, drive 0–1 (saturação: rosnado, rádio).",
    "Dicas: batida/pancada = sine 100→40 Hz com decay 0.05–0.2; estalo/clique = noise bandpass 2–5 kHz com decay 0.005–0.02; whoosh = pink com filtro bandpass subindo;",
    "  rugido = saw grave (60–120 Hz) com drive, tremolo e vibrato + brown; sirene = sine com vibrato largo; sino = sine + parcial 2.76x com decay longo e reverb.",
    'Exemplo (moeda caindo): {"duration":1.2,"layers":[{"wave":"sine","freq":2600,"dur":0.5,"decay":0.12,"gain":0.6,"repeat":{"count":4,"every":0.18,"fade":0.7}},{"wave":"sine","freq":3900,"dur":0.4,"decay":0.08,"gain":0.3,"repeat":{"count":4,"every":0.18,"fade":0.7}}],"reverb":0.2}',
  ].join("\n");
}

export function soundsPrompt(reqs: SoundRequest[], context: string, fix?: { id: string; problems: string[] }[]): string {
  return [
    "Você é designer de som de vídeos do YouTube. Os sons são sintetizados em código a partir de uma receita.",
    context ? `Contexto do vídeo: ${context}` : "",
    `Sons que já existem (não recrie): ${SOUND_CATALOG.map((s) => s.id).join(", ")}.`,
    "",
    soundGuide(),
    "",
    "## Crie estes sons (um para cada, com o MESMO id)",
    ...reqs.map((r) => `- id "${r.id}" (clima ${r.mood}): ${r.description}`),
    fix?.length ? ["", "## ATENÇÃO: a tentativa anterior falhou; refaça corrigindo", ...fix.map((f) => `- ${f.id}: ${f.problems.slice(0, 5).join("; ")}`)].join("\n") : "",
    "",
    "Devolva { sounds: [...] } com id, name (nome curto em português), mood, description (quando usar, 1 frase) e recipe.",
  ]
    .filter((l) => l !== "")
    .join("\n");
}

/** Confere a receita: precisa soar (nada mudo) e caber no tamanho. Devolve o motivo ou null. */
export function checkRecipe(recipe: SoundRecipe): string | null {
  const { audio, rawPeak } = synthesize(recipe);
  if (rawPeak < 0.01) return "o som saiu mudo (volumes/frequências muito baixos)";
  if (rms(audio) < 0.004) return "o som é quase todo silêncio";
  if (!Number.isFinite(rawPeak)) return "o som saiu com números inválidos";
  return null;
}

export type CreatedSound = { id: string; name: string; mood: SoundMood; description: string; recipe: SoundRecipe };

/** Cria os sons pedidos (1 chamada para todos; os que falharem ganham UMA correção) e guarda na biblioteca. */
export async function createSounds(
  reqs: SoundRequest[],
  opts: { context?: string; jobId?: number | null; log?: (m: string, level?: "info" | "warn") => void; ask?: Ask; checkCancelled?: () => void } = {},
): Promise<{ created: CreatedSound[]; failed: { id: string; reason: string }[] }> {
  const log = opts.log ?? (() => {});
  const ask = opts.ask ?? defaultAsk;
  const created: CreatedSound[] = [];
  let pending = reqs.slice(0, MAX_NEW_SOUNDS);
  let fix: { id: string; problems: string[] }[] | undefined;
  const last = new Map<string, string>();
  for (let round = 0; round < 2 && pending.length; round++) {
    opts.checkCancelled?.();
    const answer = await ask<SoundsAnswer>({ prompt: soundsPrompt(pending, opts.context ?? "", fix), schema: SoundsAnswerSchema, purpose: "sounds", jobId: opts.jobId ?? null });
    const next: SoundRequest[] = [];
    fix = [];
    for (const req of pending) {
      const raw = answer.sounds.find((s) => slugifySound(s.id) === req.id) ?? (pending.length === 1 ? answer.sounds[0] : undefined);
      const { recipe, problems } = raw ? sanitizeRecipe(raw.recipe) : { recipe: null, problems: ["o Claude não devolveu este som"] };
      const reason = recipe ? checkRecipe(recipe) : problems.join("; ");
      if (recipe && !reason) {
        const s: CreatedSound = {
          id: req.id,
          name: (raw?.name || req.id).replace(/\s+/g, " ").trim().slice(0, 60),
          mood: asMood(raw?.mood || req.mood),
          description: (raw?.description || req.description).replace(/\s+/g, " ").trim().slice(0, 300),
          recipe,
        };
        saveSound(s, opts.jobId ?? null);
        created.push(s);
        log(`Som novo na biblioteca: "${s.name}" (${s.id}, ${recipe.duration} s)${problems.length ? ` — consertei: ${problems.slice(0, 2).join("; ")}` : ""}.`);
        continue;
      }
      last.set(req.id, reason!);
      next.push(req);
      fix.push({ id: req.id, problems: [reason!, ...problems].slice(0, 5) });
      log(`Som "${req.id}" não passou na conferência (${reason})${round === 0 ? "; pedindo uma correção…" : "."}`, "warn");
    }
    pending = next;
  }
  return { created, failed: pending.map((r) => ({ id: r.id, reason: last.get(r.id) ?? "falhou" })) };
}

// ───────────────────────── sons do job ─────────────────────────

export type JobSoundsFile = {
  status: "done" | "pending";
  /** sons fora do catálogo que o vídeo usa (cópia das receitas) */
  custom: CreatedSound[];
  /** id pedido → som do catálogo usado no lugar (quando não deu para criar) */
  fallback: Record<string, string>;
  failed: { id: string; reason: string }[];
  note?: string;
};

const jobSoundsPath = (dir: string) => path.join(dir, "sounds.json");

export function readJobSounds(dir: string): JobSoundsFile | null {
  try {
    return JSON.parse(fs.readFileSync(jobSoundsPath(dir), "utf8")) as JobSoundsFile;
  } catch {
    return null;
  }
}

/** Ids de som que as cenas usam (fora do catálogo), os da biblioteca e os pedidos de som novo. */
export function jobSoundNeeds(file: ScenesFile): { used: string[]; existing: CreatedSound[]; toCreate: SoundRequest[]; unknown: string[] } {
  const used = [...new Set(file.scenes.flatMap((s) => (s.sfx ?? []).map((x) => x.id)).filter((id) => !CATALOG_IDS.has(id)))];
  const reqs = new Map((file.soundRequests ?? []).map((r) => [r.id, r]));
  const existing: CreatedSound[] = [];
  const toCreate: SoundRequest[] = [];
  const unknown: string[] = [];
  for (const id of used) {
    const lib = getSound(id);
    if (lib) existing.push({ id: lib.id, name: lib.name, mood: lib.mood, description: lib.description, recipe: lib.recipe });
    else if (reqs.has(id)) toCreate.push(reqs.get(id)!);
    else unknown.push(id);
  }
  return { used, existing, toCreate: toCreate.slice(0, MAX_NEW_SOUNDS), unknown };
}

/**
 * Junta os sons que o roteiro marcou (biblioteca) e cria os que faltam (1 chamada). Grava sounds.json.
 * paused = Claude no limite: fica "pending" com o plano B do catálogo (o render tenta de novo, se o limite já tiver passado).
 */
export async function resolveJobSounds(
  dir: string,
  opts: { jobId: number; context?: string; log: (m: string, level?: "info" | "warn") => void; paused?: boolean; ask?: Ask; checkCancelled?: () => void },
): Promise<JobSoundsFile | null> {
  const prev = readJobSounds(dir);
  if (prev?.status === "done") return prev;
  const scenesFile = JSON.parse(fs.readFileSync(path.join(dir, "scenes.json"), "utf8")) as ScenesFile;
  const { used, existing, toCreate, unknown } = jobSoundNeeds(scenesFile);
  if (!used.length) return null;
  const have = new Map((prev?.custom ?? []).map((s) => [s.id, s]));
  for (const s of existing) if (!have.has(s.id)) have.set(s.id, s);
  const missing = toCreate.filter((r) => !have.has(r.id));
  const failed: JobSoundsFile["failed"] = unknown.map((id) => ({ id, reason: "o roteiro usou um som que não existe e não o descreveu" }));
  let status: JobSoundsFile["status"] = "done";
  let note: string | undefined;
  if (missing.length) {
    if (opts.paused) {
      status = "pending";
      note = "Claude no limite do Pro";
      opts.log(`Sons novos (${missing.map((m) => m.id).join(", ")}) ficam para depois (limite do Pro); por enquanto entram os prontos mais parecidos.`, "warn");
    } else {
      opts.log(`Criando ${missing.length} som(ns) novo(s): ${missing.map((m) => m.id).join(", ")}…`);
      try {
        const r = await createSounds(missing, { context: opts.context, jobId: opts.jobId, log: opts.log, ask: opts.ask, checkCancelled: opts.checkCancelled });
        for (const s of r.created) have.set(s.id, s);
        failed.push(...r.failed);
      } catch (e) {
        opts.checkCancelled?.();
        const msg = e instanceof Error ? e.message : String(e);
        if (e instanceof ClaudeLimitError) {
          status = "pending";
          note = msg.slice(0, 200);
        } else failed.push(...missing.map((m) => ({ id: m.id, reason: msg.slice(0, 200) })));
        opts.log(`Não consegui criar os sons novos (${msg.slice(0, 200)}); entram os prontos mais parecidos.`, "warn");
      }
    }
  }
  const custom = used.map((id) => have.get(id)).filter((s): s is CreatedSound => !!s);
  const fallback: Record<string, string> = {};
  const reqs = new Map((scenesFile.soundRequests ?? []).map((r) => [r.id, r]));
  for (const id of used)
    if (!have.has(id)) {
      const r = reqs.get(id);
      fallback[id] = closestCatalogSound(r?.mood, `${id.replace(/-/g, " ")} ${r?.description ?? ""}`).id;
    }
  const file: JobSoundsFile = { status, custom, fallback, failed, ...(note ? { note } : {}) };
  fs.writeFileSync(jobSoundsPath(dir), JSON.stringify(file, null, 2), "utf8");
  if (status === "done") bumpUses(custom.map((s) => s.id));
  if (custom.length) opts.log(`Sons extras no vídeo: ${custom.map((s) => s.id).join(", ")}.`);
  if (Object.keys(fallback).length) opts.log(`No lugar de ${Object.entries(fallback).map(([a, b]) => `${a} → ${b}`).join(", ")}.`, "warn");
  return file;
}
