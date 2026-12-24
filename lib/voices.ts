// Vozes: edge-tts (online, grátis) + vozes LOCAIS Kokoro/Piper (lib/localVoices.ts). Lista (com cache em disco)
// e amostra de áudio para o dono ouvir na aba Moldes.
import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { availableLocalVoices, localVoiceReady, MODELS_DIR, parseVoiceId } from "./localVoices";
import { DATA_DIR, ROOT_DIR } from "./paths";
import { ffmpeg } from "./proc";
import { masterFilter } from "./voiceMaster";
import { speechText, speechTokens } from "./speechText";
import { STUDIO_PYTHON, studioCatalog, studioSample, studioTask } from "./studioVoices";
import { getToolEnv } from "./toolEnv";

export type Voice = { id: string; locale: string; gender: string; personalities: string; name?: string };

const CACHE_FILE = path.join(DATA_DIR, "cache", "edge-tts-voices.json");
const CACHE_MAX_AGE_MS = 7 * 24 * 3600_000;
export const VOICE_PREVIEW_DIR = path.join(DATA_DIR, "voice-previews");

// Usada se o edge-tts não estiver instalado ou sem internet (para o formulário nunca ficar vazio).
const FALLBACK: Voice[] = [
  { id: "pt-BR-AntonioNeural", locale: "pt-BR", gender: "Male", personalities: "Friendly, Positive" },
  { id: "pt-BR-FranciscaNeural", locale: "pt-BR", gender: "Female", personalities: "Friendly, Positive" },
  { id: "pt-BR-ThalitaMultilingualNeural", locale: "pt-BR", gender: "Female", personalities: "Friendly, Positive" },
  { id: "pt-PT-DuarteNeural", locale: "pt-PT", gender: "Male", personalities: "Friendly, Positive" },
  { id: "pt-PT-RaquelNeural", locale: "pt-PT", gender: "Female", personalities: "Friendly, Positive" },
  { id: "en-US-AndrewNeural", locale: "en-US", gender: "Male", personalities: "Warm, Confident, Authentic, Honest" },
  { id: "en-US-AvaNeural", locale: "en-US", gender: "Female", personalities: "Expressive, Caring, Pleasant, Friendly" },
  { id: "en-US-BrianNeural", locale: "en-US", gender: "Male", personalities: "Approachable, Casual, Sincere" },
  { id: "en-US-ChristopherNeural", locale: "en-US", gender: "Male", personalities: "Reliable, Authority" },
  { id: "en-US-GuyNeural", locale: "en-US", gender: "Male", personalities: "Passion" },
  { id: "en-US-JennyNeural", locale: "en-US", gender: "Female", personalities: "Friendly, Considerate, Comfort" },
  { id: "en-GB-RyanNeural", locale: "en-GB", gender: "Male", personalities: "Friendly, Positive" },
  { id: "en-GB-SoniaNeural", locale: "en-GB", gender: "Female", personalities: "Friendly, Positive" },
  { id: "es-ES-AlvaroNeural", locale: "es-ES", gender: "Male", personalities: "Friendly, Positive" },
  { id: "es-ES-ElviraNeural", locale: "es-ES", gender: "Female", personalities: "Friendly, Positive" },
  { id: "es-MX-JorgeNeural", locale: "es-MX", gender: "Male", personalities: "Friendly, Positive" },
  { id: "es-MX-DaliaNeural", locale: "es-MX", gender: "Female", personalities: "Friendly, Positive" },
  { id: "fr-FR-HenriNeural", locale: "fr-FR", gender: "Male", personalities: "Friendly, Positive" },
  { id: "fr-FR-DeniseNeural", locale: "fr-FR", gender: "Female", personalities: "Friendly, Positive" },
  { id: "de-DE-ConradNeural", locale: "de-DE", gender: "Male", personalities: "Friendly, Positive" },
  { id: "de-DE-KatjaNeural", locale: "de-DE", gender: "Female", personalities: "Friendly, Positive" },
  { id: "it-IT-DiegoNeural", locale: "it-IT", gender: "Male", personalities: "Friendly, Positive" },
  { id: "it-IT-ElsaNeural", locale: "it-IT", gender: "Female", personalities: "Friendly, Positive" },
];

type ExecResult = { code: number | null; stdout: string; stderr: string; error?: string };

// edge-tts é instalado pelo pip como edge-tts.exe; sem shell (o texto da amostra é livre).
// Se o .exe não estiver no PATH, tenta `python -m edge_tts`.
function execEdgeTts(args: string[], timeoutMs: number): Promise<ExecResult> {
  const run = (cmd: string, a: string[]) =>
    new Promise<ExecResult>((resolve) => {
      const child = spawn(cmd, a, { env: getToolEnv(), windowsHide: true });
      let stdout = "";
      let stderr = "";
      const timer = setTimeout(() => child.kill(), timeoutMs);
      child.stdout.setEncoding("utf8").on("data", (d: string) => (stdout += d));
      child.stderr.setEncoding("utf8").on("data", (d: string) => (stderr += d));
      child.on("error", (e) => {
        clearTimeout(timer);
        resolve({ code: null, stdout, stderr, error: e.message });
      });
      child.on("close", (code) => {
        clearTimeout(timer);
        resolve({ code, stdout, stderr });
      });
    });
  return run("edge-tts", args).then((r) => (r.error ? run("python", ["-m", "edge_tts", ...args]) : r));
}

export function parseVoiceList(out: string): Voice[] {
  const voices: Voice[] = [];
  for (const line of out.split(/\r?\n/)) {
    const m = line.match(/^([a-z]{2,3}-[A-Za-z0-9-]+Neural)\s+(Male|Female)\s+\S.*?\s{2,}(.*)$/);
    if (!m) continue;
    const id = m[1];
    const locale = id.split("-").slice(0, 2).join("-");
    voices.push({ id, locale, gender: m[2], personalities: m[3].trim() });
  }
  return voices;
}

let memo: { voices: Voice[]; source: "edge-tts" | "cache" | "fallback" } | null = null;

/** Vozes locais primeiro (as que têm modelo baixado), depois as do edge-tts. */
export async function listVoices(): Promise<{ voices: Voice[]; source: "edge-tts" | "cache" | "fallback" }> {
  const r = await listEdgeVoices();
  return { ...r, voices: [...availableLocalVoices().map((v) => ({ ...v })), ...r.voices] };
}

async function listEdgeVoices(): Promise<{ voices: Voice[]; source: "edge-tts" | "cache" | "fallback" }> {
  if (memo) return memo;
  try {
    const st = fs.statSync(CACHE_FILE);
    if (Date.now() - st.mtimeMs < CACHE_MAX_AGE_MS) {
      const voices = JSON.parse(fs.readFileSync(CACHE_FILE, "utf8")) as Voice[];
      if (voices.length) return (memo = { voices, source: "cache" });
    }
  } catch {
    /* sem cache */
  }
  const r = await execEdgeTts(["--list-voices"], 30_000);
  const voices = r.code === 0 ? parseVoiceList(r.stdout) : [];
  if (voices.length) {
    fs.mkdirSync(path.dirname(CACHE_FILE), { recursive: true });
    fs.writeFileSync(CACHE_FILE, JSON.stringify(voices), "utf8");
    return (memo = { voices, source: "edge-tts" });
  }
  return { voices: FALLBACK, source: "fallback" }; // não memoriza: tenta de novo na próxima
}

export function defaultVoiceFor(language: string, voices: Voice[], preferGender?: string): string {
  const studio = voices.filter((v) => v.id.startsWith("studio:"));
  if (studio.length && language.startsWith("pt")) return (studio.find((v) => !preferGender || v.gender.toLowerCase() === preferGender.toLowerCase()) ?? studio[0]).id;
  const same = voices.filter((v) => v.locale === language);
  const sameLang = same.length ? same : voices.filter((v) => v.locale.startsWith(language.slice(0, 2) + "-"));
  const pick = sameLang.find((v) => !preferGender || v.gender.toLowerCase() === preferGender.toLowerCase()) ?? sameLang[0];
  return pick?.id ?? "pt-BR-AntonioNeural";
}

export const SAMPLE_TEXTS: Record<string, string> = {
  pt: "Olá! Esta é a voz do seu canal. Fique até o final, porque o melhor vem agora.",
  en: "Hi there! This is your channel's voice. Stay until the end, because the best part is coming.",
  es: "¡Hola! Esta es la voz de tu canal. Quédate hasta el final, porque lo mejor está por venir.",
  fr: "Bonjour ! Voici la voix de votre chaîne. Restez jusqu'à la fin, le meilleur arrive.",
  de: "Hallo! Das ist die Stimme deines Kanals. Bleib bis zum Ende, das Beste kommt noch.",
  it: "Ciao! Questa è la voce del tuo canale. Resta fino alla fine, il meglio deve ancora venire.",
};

// Gera (ou reaproveita) um MP3 curto com a voz e a velocidade escolhidas. Devolve o nome do arquivo.
export async function makeVoicePreview(voiceId: string, rate: string, text?: string, language = "pt-BR"): Promise<string> {
  if (parseVoiceId(voiceId).engine !== "edge") return makeLocalPreview(voiceId, rate, text, language);
  if (!/^[a-z]{2,3}-[A-Za-z0-9-]+Neural$/.test(voiceId)) throw new Error("Voz inválida.");
  if (!/^[+-]\d{1,2}%$/.test(rate)) throw new Error("Velocidade inválida.");
  const sample = (text?.trim() || SAMPLE_TEXTS[voiceId.slice(0, 2)] || SAMPLE_TEXTS.en).slice(0, 300);
  const hash = crypto.createHash("sha1").update(`${voiceId}|${rate}|${sample}`).digest("hex").slice(0, 16);
  const file = `${hash}.mp3`;
  const full = path.join(VOICE_PREVIEW_DIR, file);
  if (fs.existsSync(full) && fs.statSync(full).size > 0) return file;
  fs.mkdirSync(VOICE_PREVIEW_DIR, { recursive: true });
  // "--rate=+10%" junto: com espaço, o argparse leria "-10%" como outra opção.
  const r = await execEdgeTts(["--voice", voiceId, `--rate=${rate}`, "--text", sample, "--write-media", full], 60_000);
  if (r.code !== 0 || !fs.existsSync(full) || fs.statSync(full).size === 0) {
    try {
      fs.rmSync(full, { force: true });
    } catch {
      /* ignora */
    }
    throw new Error(
      r.error
        ? "edge-tts não encontrado. No PowerShell: pip install edge-tts"
        : `edge-tts falhou: ${(r.stderr || r.stdout).trim().slice(-300) || `código ${r.code}`}`,
    );
  }
  return file;
}

/** Amostra que vem com o app, na velocidade pedida. */
async function studioReadySample(voice: string, rate: string): Promise<string> {
  if (!/^[+-]\d{1,2}%$/.test(rate)) throw new Error("Velocidade inválida.");
  const src = studioSample(voice);
  const file = `${crypto.createHash("sha1").update(`${voice}|${rate}|${fs.statSync(src).mtimeMs}`).digest("hex").slice(0, 16)}.wav`;
  const full = path.join(VOICE_PREVIEW_DIR, file);
  if (fs.existsSync(full) && fs.statSync(full).size > 0) return file;
  fs.mkdirSync(VOICE_PREVIEW_DIR, { recursive: true });
  const speed = 1 + parseInt(rate, 10) / 100;
  await ffmpeg(["-i", src, "-af", `${speed === 1 ? "" : `atempo=${speed.toFixed(3)},`}${await masterFilter(src)}`, "-c:a", "pcm_s16le", full]);
  return file;
}

/** Amostra com voz local (Estúdio/Kokoro/Piper): WAV gerado pelo worker/tts_local.py. */
async function makeLocalPreview(voiceId: string, rate: string, text?: string, language = "pt-BR"): Promise<string> {
  const { engine, voice } = parseVoiceId(voiceId);
  // Estúdio em português, sem texto próprio: a amostra já vem pronta com o app
  const ready = engine === "studio" && !text?.trim() && language.startsWith("pt") && studioCatalog().some((v) => v.id === voice);
  if (ready) return studioReadySample(voice, rate);
  if (!localVoiceReady(voiceId)) throw new Error("Os arquivos dessa voz local não foram baixados (veja docs/PENDENTE.md).");
  if (!/^[+-]\d{1,2}%$/.test(rate)) throw new Error("Velocidade inválida.");
  const lang = engine === "studio" ? language.slice(0, 2) : engine === "kokoro" ? ({ p: "pt", a: "en", b: "en", e: "es", f: "fr", i: "it" } as Record<string, string>)[voice[0]] ?? "en" : voice.slice(0, 2);
  const sample = (text?.trim() || SAMPLE_TEXTS[lang] || SAMPLE_TEXTS.en).slice(0, 300);
  const hash = crypto.createHash("sha1").update(`${voiceId}|${rate}|${sample}`).digest("hex").slice(0, 16);
  const file = `${hash}.wav`;
  const full = path.join(VOICE_PREVIEW_DIR, file);
  if (fs.existsSync(full) && fs.statSync(full).size > 0) return file;
  fs.mkdirSync(VOICE_PREVIEW_DIR, { recursive: true });
  const task = path.join(VOICE_PREVIEW_DIR, `${hash}.task.json`);
  const item = { id: "preview", text: sample, audio: full, words: full + ".words.json" };
  const studio = engine === "studio";
  if (studio) fs.writeFileSync(task, JSON.stringify({ ...studioTask(voice, rate, language), items: [{ ...item, text: speechText(sample, language), tokens: speechTokens(sample, language) }] }), "utf8");
  else fs.writeFileSync(task, JSON.stringify({ engine, voice, rate, models: MODELS_DIR, items: [item] }), "utf8");
  const r = await new Promise<ExecResult>((resolve) => {
    const child = spawn(studio ? STUDIO_PYTHON : "python", [path.join(ROOT_DIR, "worker", studio ? "tts_studio.py" : "tts_local.py"), task], { env: getToolEnv(), windowsHide: true });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => child.kill(), 180_000);
    child.stdout.setEncoding("utf8").on("data", (d: string) => (stdout += d));
    child.stderr.setEncoding("utf8").on("data", (d: string) => (stderr += d));
    child.on("error", (e) => {
      clearTimeout(timer);
      resolve({ code: null, stdout, stderr, error: e.message });
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ code, stdout, stderr });
    });
  });
  fs.rmSync(task, { force: true });
  fs.rmSync(full + ".words.json", { force: true });
  if (r.code !== 0 || !fs.existsSync(full)) {
    if (/No module named/.test(r.stderr)) throw new Error("Voz local não instalada. No PowerShell: pip install kokoro-onnx soundfile piper-tts");
    throw new Error(`Voz local falhou: ${(r.stdout + r.stderr).trim().slice(-300) || `código ${r.code}`}`);
  }
  return file;
}
