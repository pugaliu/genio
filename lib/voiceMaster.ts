// Acabamento de estúdio da narração, igual para todas as vozes: tira grave de fundo, controla o "sss", comprime de leve,
// dá presença e deixa todas as cenas no mesmo volume. Valores da pesquisa em docs/PESQUISA-VOZ.md.
import { runProc } from "./proc";

export const VOICE_LUFS = -16; // a mixagem soma música e efeitos: o vídeo fecha perto dos −14 LUFS do YouTube

/** Cadeia de filtros (ordem importa: "sss" antes do compressor). */
export const VOICE_CHAIN = [
  "highpass=f=80",
  "equalizer=f=250:t=q:w=1:g=-1.5", // menos "caixa"
  "deesser=i=0.35:m=0.5:f=0.5",
  "acompressor=threshold=-20dB:ratio=3:attack=12:release=120:makeup=1.6",
  "equalizer=f=3200:t=q:w=0.9:g=2", // presença
  "treble=g=1:f=9000",
].join(",");

/** Volume percebido (LUFS) do áudio já com a cadeia. null = mudo ou curto demais para medir. */
export async function measureLufs(file: string, chain = VOICE_CHAIN, signal?: AbortSignal): Promise<number | null> {
  // trechos curtos: repete até dar o tempo mínimo da medição
  const r = await runProc("ffmpeg", ["-hide_banner", "-nostats", "-stream_loop", "2", "-i", file, "-af", `${chain},ebur128=framelog=quiet`, "-f", "null", "-"], { timeoutMs: 120_000, signal });
  const m = [...r.stderr.matchAll(/I:\s+(-?[\d.]+) LUFS/g)].pop();
  const v = m ? Number(m[1]) : NaN;
  return Number.isFinite(v) && v > -60 ? v : null;
}

/** Filtro completo de uma cena: cadeia + ganho até o volume alvo + limitador. `offsetDb` = ênfase do ritmo. */
export async function masterFilter(file: string, offsetDb = 0, signal?: AbortSignal): Promise<string> {
  const lufs = await measureLufs(file, VOICE_CHAIN, signal);
  const gain = lufs === null ? 0 : Math.max(-20, Math.min(24, VOICE_LUFS + offsetDb - lufs));
  return `${VOICE_CHAIN},volume=${gain.toFixed(2)}dB,alimiter=limit=0.84:level=false`;
}
