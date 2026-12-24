// Vozes LOCAIS (rodam no PC, sem internet): Estúdio (lib/studioVoices.ts), Kokoro e Piper.
// Ids no molde: "studio:heitor", "kokoro:pm_alex", "piper:pt_BR-faber-medium".
// Os modelos ficam em data/models/ (baixados uma vez; ver docs/PENDENTE.md). Sem eles, as vozes não aparecem na lista.
import fs from "node:fs";
import path from "node:path";
import { DATA_DIR } from "./paths";
import { studioCatalog, studioReady, studioVoiceReady } from "./studioVoices";

export const MODELS_DIR = path.join(DATA_DIR, "models");

export type TtsEngine = "edge" | "studio" | "kokoro" | "piper";

export const LOCAL_VOICES = [
  { id: "kokoro:pm_alex", locale: "pt-BR", gender: "Male", personalities: "Local · Kokoro (natural, sem internet)" },
  { id: "kokoro:pf_dora", locale: "pt-BR", gender: "Female", personalities: "Local · Kokoro (natural, sem internet)" },
  { id: "kokoro:pm_santa", locale: "pt-BR", gender: "Male", personalities: "Local · Kokoro (grave, sem internet)" },
  { id: "kokoro:am_michael", locale: "en-US", gender: "Male", personalities: "Local · Kokoro (sem internet)" },
  { id: "kokoro:af_heart", locale: "en-US", gender: "Female", personalities: "Local · Kokoro (sem internet)" },
  { id: "kokoro:bm_george", locale: "en-GB", gender: "Male", personalities: "Local · Kokoro (sem internet)" },
  { id: "kokoro:em_alex", locale: "es-ES", gender: "Male", personalities: "Local · Kokoro (sem internet)" },
  { id: "piper:pt_BR-faber-medium", locale: "pt-BR", gender: "Male", personalities: "Local · Piper (leve, sem internet)" },
  { id: "piper:pt_BR-cadu-medium", locale: "pt-BR", gender: "Male", personalities: "Local · Piper (leve, sem internet)" },
] as const;

export function parseVoiceId(id: string): { engine: TtsEngine; voice: string } {
  const m = /^(studio|kokoro|piper):([\w.-]+)$/.exec(id);
  return m ? { engine: m[1] as TtsEngine, voice: m[2] } : { engine: "edge", voice: id };
}

export function kokoroReady(): boolean {
  return ["kokoro-v1.0.onnx", "voices-v1.0.bin"].every((f) => fs.existsSync(path.join(MODELS_DIR, "kokoro", f)));
}

export function piperVoiceReady(voice: string): boolean {
  return fs.existsSync(path.join(MODELS_DIR, "piper", `${voice}.onnx`)) && fs.existsSync(path.join(MODELS_DIR, "piper", `${voice}.onnx.json`));
}

export function localVoiceReady(id: string): boolean {
  const { engine, voice } = parseVoiceId(id);
  if (engine === "studio") return studioVoiceReady(voice);
  if (engine === "kokoro") return kokoroReady();
  if (engine === "piper") return piperVoiceReady(voice);
  return true;
}

/** Vozes locais disponíveis (modelos baixados): as do Estúdio primeiro. */
export function availableLocalVoices(): { id: string; locale: string; gender: string; personalities: string; name?: string }[] {
  const studio = studioReady() ? studioCatalog().map((v) => ({ id: `studio:${v.id}`, locale: "pt-BR", gender: v.gender, name: v.name, personalities: `Estúdio · ${v.use}` })) : [];
  return [...studio, ...LOCAL_VOICES.filter((v) => localVoiceReady(v.id))];
}
