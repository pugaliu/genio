// Músicas por clima (V2 Fase 21): a pasta de músicas organizada em subpastas com o nome do clima
// (assets/music/terror/, assets/music/calmo/…). Importar e classificar faixas baixadas (Biblioteca de Áudio do YouTube):
// procura numa pasta (ex.: Downloads), na entrada "_entrada" e nas faixas soltas; sugere o clima pelo nome/etiquetas
// (gênero e clima da Biblioteca de Áudio) e, se não der, pelo som (andamento, pulso, volume, brilho, medidos pelo
// FFmpeg); opcionalmente o Claude decide as duvidosas numa chamada só (só lê nomes e medidas, não ouve). O dono
// confere e o Gênio copia (de fora) ou move (de dentro da pasta) para a subpasta do clima.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { z } from "zod";
import { musicDir } from "./music";
import { DATA_DIR } from "./paths";
import { ffmpeg, mediaDuration, runProc } from "./proc";
import { runClaude, type RunClaudeOptions } from "./claude";
import { SOUND_MOOD_IDS, SOUND_MOODS, type SoundMood } from "./soundCatalog";

export const MUSIC_EXT = /\.(mp3|wav|m4a|aac|ogg|flac)$/i;
/** Subpasta de entrada: o dono (ou o botão "Enviar arquivos") joga faixas aqui; elas só entram nos vídeos depois de classificadas. */
export const INBOX_NAME = "_entrada";
const MAX_SCAN = 200;
const ANALYSIS_CACHE = () => path.join(DATA_DIR, "cache", "music-analysis.json");

const isMood = (v: unknown): v is SoundMood => typeof v === "string" && (SOUND_MOOD_IDS as readonly string[]).includes(v);

// ───────────────────────── pastas ─────────────────────────

const LEIA_ME = `Músicas de fundo do Gênio, separadas por clima.

Cada subpasta é um clima: ${SOUND_MOOD_IDS.join(", ")}.
O vídeo usa a subpasta do clima de cada capítulo (o roteiro escolhe) e troca de música com uma transição suave.
Faixas soltas aqui na raiz entram quando o clima não tem subpasta com faixas.

Para importar faixas baixadas: Config → Músicas por clima → "Procurar músicas" (ou jogue os arquivos em ${INBOX_NAME}).
Boa fonte grátis: YouTube Studio → Biblioteca de áudio → "Sem atribuição necessária".
`;

/** Cria as 12 subpastas dos climas, a entrada e o LEIA-ME (não mexe em nada que já existe). */
export function ensureMoodFolders(dir = musicDir()): string[] {
  const created: string[] = [];
  for (const m of [...SOUND_MOOD_IDS, INBOX_NAME]) {
    const p = path.join(dir, m);
    if (!fs.existsSync(p)) {
      fs.mkdirSync(p, { recursive: true });
      created.push(m);
    }
  }
  const readme = path.join(dir, "LEIA-ME.txt");
  if (!fs.existsSync(readme)) fs.writeFileSync(readme, LEIA_ME, "utf8");
  return created;
}

const audioFiles = (dir: string): string[] => {
  try {
    return fs
      .readdirSync(dir, { withFileTypes: true })
      .filter((e) => e.isFile() && MUSIC_EXT.test(e.name))
      .map((e) => path.join(dir, e.name))
      .sort();
  } catch {
    return [];
  }
};

export type LibraryTrack = { file: string; name: string; size: number };
export type MusicLibrary = {
  dir: string;
  foldersReady: boolean;
  moods: { id: SoundMood; label: string; emoji: string; tracks: LibraryTrack[] }[];
  loose: LibraryTrack[];
  inbox: LibraryTrack[];
};

const toTrack = (file: string): LibraryTrack => ({ file, name: path.basename(file), size: safeSize(file) });
const safeSize = (f: string) => {
  try {
    return fs.statSync(f).size;
  } catch {
    return 0;
  }
};

/** Como está a pasta: faixas por clima, soltas e na entrada. */
export function musicLibrary(dir = musicDir()): MusicLibrary {
  return {
    dir,
    foldersReady: SOUND_MOOD_IDS.every((m) => fs.existsSync(path.join(dir, m))),
    moods: SOUND_MOODS.map((m) => ({ id: m.id, label: m.label, emoji: m.emoji, tracks: audioFiles(path.join(dir, m.id)).map(toTrack) })),
    loose: audioFiles(dir).map(toTrack),
    inbox: audioFiles(path.join(dir, INBOX_NAME)).map(toTrack),
  };
}

/** O arquivo está dentro da pasta de músicas (raiz, entrada ou subpasta de clima)? */
export function insideMusicDir(file: string, dir = musicDir()): boolean {
  const rel = path.relative(path.resolve(dir), path.resolve(file));
  return !!rel && !rel.startsWith("..") && !path.isAbsolute(rel);
}

// ───────────────────────── medidas do som ─────────────────────────

export type TrackFeatures = {
  durationSec: number;
  /** andamento estimado (batidas por minuto); null = sem pulso claro (ambiente, drone) */
  bpm: number | null;
  /** 0–1: quanto o som pulsa (batida marcada ≈ 0.4+) */
  pulse: number;
  /** volume médio (dB, 0 = máximo) */
  loudnessDb: number;
  /** variação de volume (dB): calmo/ambiente ≈ baixo; épico/cinemático ≈ alto */
  dynamicsDb: number;
  /** 0–1: quanto de agudo (brilho); escuro < 0.08, brilhante > 0.2 */
  brightness: number;
};

const SR = 11025;
const HOP = 128; // ≈ 86 quadros por segundo

/** Mede um trecho de até 90 s (a partir de 20% da faixa) decodificado em mono pelo FFmpeg. */
export async function analyzeTrack(file: string): Promise<TrackFeatures> {
  const durationSec = await mediaDuration(file);
  const tmp = path.join(os.tmpdir(), `genio-music-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}.f32`);
  const from = durationSec > 40 ? Math.min(durationSec * 0.2, 45) : 0;
  try {
    await ffmpeg(["-ss", from.toFixed(2), "-t", "90", "-i", file, "-ac", "1", "-ar", String(SR), "-f", "f32le", tmp], { timeoutMs: 120_000 });
    const buf = fs.readFileSync(tmp);
    const x = new Float32Array(buf.buffer, buf.byteOffset, Math.floor(buf.length / 4));
    return { durationSec, ...measure(x) };
  } finally {
    fs.rmSync(tmp, { force: true });
  }
}

/** As medidas a partir das amostras (mono, 11025 Hz). Separado para dar para testar. */
export function measure(x: Float32Array): Omit<TrackFeatures, "durationSec"> {
  const frames = Math.floor(x.length / HOP);
  if (frames < 10) return { bpm: null, pulse: 0, loudnessDb: -90, dynamicsDb: 0, brightness: 0 };
  const energy = new Float64Array(frames);
  let total = 0;
  let diffTotal = 0;
  for (let f = 0; f < frames; f++) {
    let e = 0;
    for (let i = f * HOP; i < (f + 1) * HOP; i++) {
      e += x[i] * x[i];
      if (i > 0) {
        const d = x[i] - x[i - 1];
        diffTotal += d * d;
      }
    }
    energy[f] = e / HOP;
    total += e;
  }
  const rms = Math.sqrt(total / (frames * HOP));
  const loudnessDb = 20 * Math.log10(rms + 1e-9);
  // variação de volume: desvio dos níveis em janelas de ~0,5 s (ignorando silêncio)
  const win = 43;
  const levels: number[] = [];
  for (let f = 0; f + win <= frames; f += win) {
    let e = 0;
    for (let k = f; k < f + win; k++) e += energy[k];
    const db = 10 * Math.log10(e / win + 1e-12);
    if (db > -60) levels.push(db);
  }
  const mean = levels.reduce((a, b) => a + b, 0) / Math.max(1, levels.length);
  const dynamicsDb = Math.sqrt(levels.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, levels.length));
  // brilho: energia da derivada ÷ energia do sinal (≈ proporção de agudos), normalizado para 0–1
  const brightness = Math.min(1, diffTotal / (total + 1e-12) / 4);
  // andamento: autocorrelação do "ataque" (subida de energia entre quadros), de 60 a 180 bpm
  const fps = SR / HOP;
  const onset = new Float64Array(frames);
  for (let f = 1; f < frames; f++) {
    const a = Math.log(energy[f] + 1e-10) - Math.log(energy[f - 1] + 1e-10);
    onset[f] = a > 0 ? a : 0;
  }
  const om = onset.reduce((a, b) => a + b, 0) / frames;
  // contraste dos ataques: som contínuo (pad, drone) só tem ondulação mínima; batida marcada sobe vários dB de uma vez
  let peak = 0;
  for (let f = 0; f < frames; f++) peak += onset[f] > 0.5 ? 1 : 0;
  const contrast = Math.min(1, peak / frames / 0.02);
  for (let f = 0; f < frames; f++) onset[f] -= om;
  let r0 = 0;
  for (let f = 0; f < frames; f++) r0 += onset[f] * onset[f];
  let best = 0;
  let bestLag = 0;
  const minLag = Math.floor((60 * fps) / 180);
  const maxLag = Math.ceil((60 * fps) / 60);
  for (let lag = minLag; lag <= maxLag && lag < frames / 2; lag++) {
    let r = 0;
    for (let f = lag; f < frames; f++) r += onset[f] * onset[f - lag];
    r /= r0 + 1e-12;
    // leve preferência pelos andamentos comuns (90–140) para não cair na metade/dobro
    const bpm = (60 * fps) / lag;
    const w = 1 - 0.15 * Math.min(1, Math.abs(Math.log2(bpm / 115)));
    if (r * w > best) {
      best = r * w;
      bestLag = lag;
    }
  }
  const pulse = Math.max(0, Math.min(1, best * contrast));
  const bpm = bestLag && pulse >= 0.12 ? Math.round((60 * fps) / bestLag) : null;
  return { bpm, pulse: round(pulse), loudnessDb: round(loudnessDb, 1), dynamicsDb: round(dynamicsDb, 1), brightness: round(brightness) };
}

const round = (v: number, d = 2) => Math.round(v * 10 ** d) / 10 ** d;

type Cache = Record<string, { sig: string; features: TrackFeatures; tags: TrackTags }>;
const readCache = (): Cache => {
  try {
    return JSON.parse(fs.readFileSync(ANALYSIS_CACHE(), "utf8")) as Cache;
  } catch {
    return {};
  }
};
const writeCache = (c: Cache) => {
  fs.mkdirSync(path.dirname(ANALYSIS_CACHE()), { recursive: true });
  fs.writeFileSync(ANALYSIS_CACHE(), JSON.stringify(c));
};
const sigOf = (file: string) => {
  const st = fs.statSync(file);
  return `${st.size}:${Math.round(st.mtimeMs)}`;
};

export type TrackTags = { title?: string; artist?: string; genre?: string; comment?: string };

/** Etiquetas do arquivo (título, artista, gênero, comentário), pelo ffprobe. */
export async function readTags(file: string): Promise<TrackTags> {
  const r = await runProc("ffprobe", ["-v", "error", "-show_entries", "format_tags", "-of", "json", file], { timeoutMs: 30_000 });
  try {
    const tags = (JSON.parse(r.stdout) as { format?: { tags?: Record<string, string> } }).format?.tags ?? {};
    const get = (k: string) => Object.entries(tags).find(([key]) => key.toLowerCase() === k)?.[1]?.trim().slice(0, 200) || undefined;
    return { title: get("title"), artist: get("artist"), genre: get("genre"), comment: get("comment") };
  } catch {
    return {};
  }
}

// ───────────────────────── sugestão de clima ─────────────────────────

/** Palavras (inglês e português) no nome do arquivo e nas etiquetas, incluindo os gêneros e climas da Biblioteca de Áudio. */
const MOOD_KEYWORDS: [SoundMood, RegExp][] = [
  ["terror", /horror|scary|creepy|haunt|ghost|terror|nightmare|evil|demon|zombie|macabr|sinister|assombr|fantasma|medo/],
  ["suspense", /suspense|tension|tense|thriller|chase|danger|ominous|dread|stalk|dark|perig|tens[aã]o|perseg/],
  ["misterio", /myster|enigma|secret|investigat|noir|detective|riddle|curious|mist[eé]ri|segredo|enigm/],
  ["epico", /epic|heroic|battle|\bwar\b|legend|trailer|orchestra|dramatic|glory|triumph|[eé]pic|batalha|guerra|her[oó]i|cinematic/],
  ["acao", /action|\brock\b|metal|energ|drive|\brace\b|fight|sport|hype|angry|intense|dubstep|\btrap\b|a[cç][aã]o|luta|corrida/],
  ["comedia", /funny|comedy|quirky|silly|comic|cartoon|goofy|clown|whimsical|playful|engra[cç]|com[eé]dia|palha[cç]/],
  ["triste", /\bsad\b|melanchol|sorrow|tears|lonely|grief|heartbreak|trist|saudade|l[aá]grima|melancol/],
  ["tecnologia", /\btech|electronic|synth|digital|cyber|futur|robot|techno|glitch|\bdata\b|space|tecnolog|eletr[oô]n|espa[cç]o/],
  ["natureza", /nature|forest|ocean|birds|wind|country|folk|earth|river|garden|mountain|natureza|floresta|oceano|p[aá]ssaro|campo/],
  ["inspirador", /inspir|motivat|uplift|hope|\brise|success|achiev|positive|corporate|motiva|esperan[cç]a|sucesso|supera/],
  ["alegre", /happy|bright|upbeat|sunny|\bjoy|cheer|summer|\bpop\b|ukulele|\bfun\b|funky|dance|party|alegr|feliz|ver[aã]o|festa/],
  ["calmo", /calm|chill|relax|lo-?fi|ambient|peace|\bsoft|sleep|meditat|acoustic|jazz|gentle|dream|romantic|love|tranquil|relax|medita|sono|suave/],
];

export type MoodGuess = { mood: SoundMood; confidence: number; reason: string; by: "nome" | "som" | "claude" };

/** Sugestão pelo nome/etiquetas; senão pelas medidas do som. confidence: 0.85+ nome claro, ~0.4 só pelo som. */
export function guessTrackMood(name: string, tags: TrackTags, f: TrackFeatures | null): MoodGuess {
  const text = `${name.replace(MUSIC_EXT, "")} ${tags.title ?? ""} ${tags.genre ?? ""} ${tags.comment ?? ""}`.toLowerCase().replace(/[_\-.]+/g, " ");
  const hits = MOOD_KEYWORDS.filter(([, re]) => re.test(text)).map(([m]) => m);
  if (hits.length) {
    const word = text.match(MOOD_KEYWORDS.find(([m]) => m === hits[0])![1])?.[0] ?? "";
    return { mood: hits[0], confidence: hits.length === 1 ? 0.9 : 0.75, reason: `o nome/etiqueta fala em "${word.trim()}"`, by: "nome" };
  }
  if (!f) return { mood: "calmo", confidence: 0.2, reason: "sem pistas (não consegui medir o som)", by: "som" };
  const fast = (f.bpm ?? 0) >= 118 && f.pulse >= 0.25;
  const slow = !f.bpm || f.bpm < 92 || f.pulse < 0.18;
  const loud = f.loudnessDb > -17;
  const quiet = f.loudnessDb < -24;
  const dark = f.brightness < 0.08;
  const bright = f.brightness > 0.18;
  const desc = `${f.bpm ? `${f.bpm} bpm` : "sem batida marcada"}, ${loud ? "forte" : quiet ? "baixinha" : "volume médio"}, ${dark ? "escura" : bright ? "brilhante" : "timbre médio"}`;
  const pick = (mood: SoundMood, confidence = 0.4): MoodGuess => ({ mood, confidence, reason: `pelo som: ${desc}`, by: "som" });
  if (fast && loud) return pick("acao", 0.45);
  if (f.dynamicsDb > 6 && !quiet && !fast) return pick("epico");
  if (fast && bright) return pick("alegre");
  if (fast) return pick("tecnologia", 0.3);
  if (slow && dark && quiet) return pick("suspense");
  if (slow && dark) return pick("misterio");
  if (slow && bright) return pick("calmo");
  if (slow) return pick("calmo", 0.35);
  return pick(bright ? "inspirador" : "misterio", 0.3);
}

// ───────────────────────── procurar ─────────────────────────

export type ImportCandidate = {
  file: string;
  name: string;
  size: number;
  /** de onde veio: solta na pasta de músicas, na entrada (_entrada) ou numa pasta de fora (copiada ao importar) */
  origin: "solta" | "entrada" | "fora";
  /** já existe uma faixa igual (mesmo nome e tamanho) numa subpasta de clima */
  already: SoundMood | null;
  tags: TrackTags;
  features: TrackFeatures | null;
  guess: MoodGuess;
};

/** Pasta de Downloads do Windows (padrão do botão "Procurar músicas"). */
export const downloadsDir = () => path.join(os.homedir(), "Downloads");

/** Procura faixas para importar: soltas, na entrada e (opcional) numa pasta de fora, até 1 nível de subpastas. */
export async function scanForImport(extraDir?: string | null, opts: { analyze?: boolean } = {}): Promise<ImportCandidate[]> {
  const dir = musicDir();
  const lib = musicLibrary(dir);
  const known = new Map<string, SoundMood>();
  for (const m of lib.moods) for (const t of m.tracks) known.set(`${t.name.toLowerCase()}:${t.size}`, m.id);
  const list: { file: string; origin: ImportCandidate["origin"] }[] = [
    ...lib.loose.map((t) => ({ file: t.file, origin: "solta" as const })),
    ...lib.inbox.map((t) => ({ file: t.file, origin: "entrada" as const })),
  ];
  if (extraDir && fs.existsSync(extraDir) && path.resolve(extraDir) !== path.resolve(dir)) {
    const outside = [...audioFiles(extraDir)];
    try {
      for (const e of fs.readdirSync(extraDir, { withFileTypes: true }))
        if (e.isDirectory() && !e.name.startsWith(".")) outside.push(...audioFiles(path.join(extraDir, e.name)));
    } catch {
      /* sem permissão */
    }
    for (const f of outside) if (!insideMusicDir(f, dir)) list.push({ file: f, origin: "fora" });
  }
  const cache = readCache();
  const out: ImportCandidate[] = [];
  const analyze = opts.analyze !== false;
  const items = list.slice(0, MAX_SCAN);
  // até 3 ao mesmo tempo (FFmpeg)
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const { file, origin } = items[next++];
      const name = path.basename(file);
      const size = safeSize(file);
      let tags: TrackTags = {};
      let features: TrackFeatures | null = null;
      try {
        const sig = sigOf(file);
        const hit = cache[file];
        if (hit && hit.sig === sig) ({ tags, features } = hit);
        else if (analyze) {
          tags = await readTags(file);
          features = await analyzeTrack(file);
          cache[file] = { sig, features, tags };
        }
      } catch {
        /* arquivo estragado: fica sem medidas */
      }
      out.push({ file, name, size, origin, already: known.get(`${name.toLowerCase()}:${size}`) ?? null, tags, features, guess: guessTrackMood(name, tags, features) });
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  writeCache(cache);
  const order = { solta: 0, entrada: 1, fora: 2 };
  return out.sort((a, b) => order[a.origin] - order[b.origin] || a.name.localeCompare(b.name));
}

// ───────────────────────── Claude (opcional) ─────────────────────────

export const ClassifySchema = z.object({
  tracks: z.array(z.object({ i: z.number().int(), mood: z.enum(SOUND_MOOD_IDS), reason: z.string().max(200) })),
});
export type ClassifyAsk = <T>(opts: Pick<RunClaudeOptions<T>, "prompt" | "schema" | "purpose">) => Promise<T>;
const defaultAsk: ClassifyAsk = async (o) => (await runClaude({ ...o, timeoutMs: 4 * 60_000 })).data;

export const MAX_CLASSIFY = 60;

/** Uma chamada só: o Claude escolhe o clima de cada faixa pelo nome, etiquetas e medidas (não ouve o áudio). */
export async function classifyWithClaude(
  items: { name: string; tags?: TrackTags; features?: TrackFeatures | null }[],
  ask: ClassifyAsk = defaultAsk,
): Promise<MoodGuess[]> {
  const list = items.slice(0, MAX_CLASSIFY);
  if (!list.length) return [];
  const prompt = [
    "Classifique músicas de fundo para vídeos do YouTube pelo CLIMA. Você não ouve o áudio: use o nome do arquivo",
    "(faixas da Biblioteca de Áudio do YouTube costumam ter nomes evocativos: 'Dark Alley', 'Sunny Picnic'), as etiquetas e as medidas.",
    "",
    `Climas: ${SOUND_MOODS.map((m) => `${m.id} (${m.label})`).join(", ")}.`,
    "Medidas: bpm (andamento; null = sem batida marcada), pulse 0–1 (batida marcada ≥ 0.4), loudnessDb (volume médio; -14 forte, -28 baixinho),",
    "dynamicsDb (variação; > 6 = cresce/explode, típico de épico/cinemático), brightness 0–1 (< 0.08 escuro, > 0.2 brilhante).",
    "",
    ...list.map((t, i) => {
      const f = t.features;
      const tags = [t.tags?.title && `título "${t.tags.title}"`, t.tags?.artist && `artista "${t.tags.artist}"`, t.tags?.genre && `gênero "${t.tags.genre}"`].filter(Boolean).join(", ");
      const meas = f ? `bpm ${f.bpm ?? "null"}, pulse ${f.pulse}, loudnessDb ${f.loudnessDb}, dynamicsDb ${f.dynamicsDb}, brightness ${f.brightness}, ${Math.round(f.durationSec)} s` : "sem medidas";
      return `${i}. ${t.name}${tags ? ` (${tags})` : ""} — ${meas}`;
    }),
    "",
    `Devolva tracks: um item por faixa (i = o número da lista, de 0 a ${list.length - 1}), com mood e reason (curto, em português).`,
  ].join("\n");
  const r = await ask({ prompt, schema: ClassifySchema, purpose: "music-classify" });
  return list.map((t, i) => {
    const a = r.tracks.find((x) => x.i === i);
    return a ? { mood: a.mood, confidence: 0.8, reason: a.reason || "Claude", by: "claude" as const } : guessTrackMood(t.name, t.tags ?? {}, t.features ?? null);
  });
}

// ───────────────────────── importar / mover ─────────────────────────

export type ImportResult = { file: string; mood: string; ok: boolean; dest?: string; action?: "copiada" | "movida"; error?: string };

const uniqueDest = (folder: string, name: string): string => {
  let dest = path.join(folder, name);
  const ext = path.extname(name);
  const base = name.slice(0, name.length - ext.length);
  for (let n = 2; fs.existsSync(/*turbopackIgnore: true*/ dest); n++) dest = path.join(folder, `${base} (${n})${ext}`);
  return dest;
};

/** Põe cada faixa na subpasta do clima: copia se vier de fora, move se já estiver na pasta de músicas. */
export function importTracks(items: { file: string; mood: string }[], dir = musicDir()): ImportResult[] {
  ensureMoodFolders(dir);
  return items.map(({ file, mood }) => {
    if (!isMood(mood)) return { file, mood, ok: false, error: "clima inválido" };
    if (!MUSIC_EXT.test(file)) return { file, mood, ok: false, error: "não é um arquivo de áudio" };
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) return { file, mood, ok: false, error: "arquivo não encontrado" };
    const folder = path.join(dir, mood);
    const name = path.basename(file);
    if (path.resolve(path.dirname(file)) === path.resolve(folder)) return { file, mood, ok: true, dest: file, action: "movida" };
    const same = path.join(folder, name);
    if (fs.existsSync(same) && safeSize(same) === safeSize(file)) {
      if (insideMusicDir(file, dir)) fs.rmSync(file); // cópia repetida dentro da pasta
      return { file, mood, ok: true, dest: same, action: insideMusicDir(file, dir) ? "movida" : "copiada" };
    }
    const dest = uniqueDest(folder, name);
    try {
      if (insideMusicDir(file, dir)) {
        try {
          fs.renameSync(file, dest);
        } catch {
          fs.copyFileSync(file, dest);
          fs.rmSync(file);
        }
        return { file, mood, ok: true, dest, action: "movida" };
      }
      fs.copyFileSync(file, dest);
      return { file, mood, ok: true, dest, action: "copiada" };
    } catch (e) {
      return { file, mood, ok: false, error: e instanceof Error ? e.message : String(e) };
    }
  });
}

/** Grava arquivos enviados pela tela na entrada (_entrada), para classificar depois. */
export function saveToInbox(name: string, data: Uint8Array, dir = musicDir()): string {
  const clean = path.basename(name).replace(/[<>:"/\\|?*\x00-\x1f]/g, "_").slice(0, 150);
  if (!MUSIC_EXT.test(clean)) throw new Error(`"${clean}" não é um arquivo de áudio (mp3, wav, m4a, aac, ogg, flac).`);
  const inbox = path.join(dir, INBOX_NAME);
  fs.mkdirSync(inbox, { recursive: true });
  const dest = uniqueDest(inbox, clean);
  fs.writeFileSync(dest, data);
  return dest;
}

/** Pode tocar na tela? Áudio que existe e está na pasta de músicas ou já foi visto em "Procurar músicas". */
export function canPreview(file: string): boolean {
  if (!file || !MUSIC_EXT.test(file) || !path.isAbsolute(file)) return false;
  try {
    if (!fs.statSync(file).isFile()) return false;
  } catch {
    return false;
  }
  return insideMusicDir(file) || !!readCache()[file];
}
