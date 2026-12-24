// Vozes do ESTÚDIO: naturais e com interpretação, geradas no PC pelo Qwen3-TTS (Apache-2.0) na placa de vídeo.
// Cada voz foi CRIADA a partir de uma descrição (assets/voices/catalog.json); nenhuma copia uma pessoa real.
// O ambiente (Python separado + modelos) fica em %LOCALAPPDATA%\Genio\voz e entra pelo instalador ou pela Config. Sem ele, elas não aparecem na lista.
import fs from "node:fs";
import path from "node:path";
import { ASSETS_DIR, DATA_DIR } from "./paths";

// Fora da pasta do projeto de propósito: são mais de 40 mil arquivos, e o build do Next varre o que estiver em data/ até travar.
export const STUDIO_DIR = path.join(/*turbopackIgnore: true*/ process.env.LOCALAPPDATA ?? DATA_DIR, "Genio", "voz");
export const STUDIO_MODELS = path.join(/*turbopackIgnore: true*/ STUDIO_DIR, "models");
export const STUDIO_PYTHON = path.join(/*turbopackIgnore: true*/ STUDIO_DIR, "venv", "Scripts", "python.exe");
export const STUDIO_VOICES_DIR = path.join(ASSETS_DIR, "voices");

export type StudioVoice = { id: string; name: string; gender: "Male" | "Female"; use: string; moods: string[]; design: string; refText: string };

let memo: { mtime: number; voices: StudioVoice[] } | null = null;
export function studioCatalog(): StudioVoice[] {
  const file = path.join(STUDIO_VOICES_DIR, "catalog.json");
  try {
    const mtime = fs.statSync(file).mtimeMs;
    if (memo?.mtime !== mtime) memo = { mtime, voices: JSON.parse(fs.readFileSync(file, "utf8")) as StudioVoice[] };
    return memo.voices.filter((v) => fs.existsSync(path.join(STUDIO_VOICES_DIR, `${v.id}.wav`)));
  } catch {
    return [];
  }
}

/** Python, narrador e reconhecedor de fala no lugar? */
export function studioReady(): boolean {
  return [STUDIO_PYTHON, path.join(/*turbopackIgnore: true*/ STUDIO_MODELS, "Qwen3-TTS-12Hz-1.7B-Base", "model.safetensors"), path.join(/*turbopackIgnore: true*/ STUDIO_MODELS, "Qwen3-TTS-12Hz-1.7B-Base", "speech_tokenizer", "model.safetensors"), path.join(/*turbopackIgnore: true*/ STUDIO_MODELS, "faster-whisper-large-v3-turbo", "model.bin")].every((f) => fs.existsSync(f));
}

export const studioVoiceReady = (id: string) => studioReady() && studioCatalog().some((v) => v.id === id);

/** Idiomas que o narrador fala: a mesma voz serve para todos. */
export const STUDIO_LANGS = ["pt", "en", "es", "fr", "de", "it", "ja", "ko", "ru", "zh"];

/** Parte comum do arquivo de tarefas do worker/tts_studio.py. */
export const studioTask = (voice: string, rate: string, language: string, seed = 7) => ({ voice, rate, language, seed, models: STUDIO_MODELS, voices: STUDIO_VOICES_DIR });

/** Amostra pronta (vem com o app): toca na hora, sem placa de vídeo. */
export const studioSample = (id: string) => path.join(STUDIO_VOICES_DIR, `${id}.wav`);
