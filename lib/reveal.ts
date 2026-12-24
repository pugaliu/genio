// Silêncio antes da revelação: o roteiro marca a palavra que revela (scene.reveal); a voz ganha uma pausa DE VERDADE antes
// dela, a música e os efeitos somem nesse vão e voltam de uma vez na palavra.
import { findWord } from "./wordCues";

export const REVEAL_PAUSE = { long: 0.75, short: 0.45 } as const;
/** intervalo mínimo entre dois silêncios: repetido demais, perde o efeito */
export const REVEAL_EVERY = 45;

export type Reveal = { start: number; end: number; scene: string };
type W = { text: string; start: number; end: number };

/**
 * Onde cortar a fala da cena: na pontuação antes da palavra (o corte cai num respiro, nunca no meio de uma frase corrida).
 * 0 = a pausa vai antes da cena inteira; null = não dá (palavra não achada ou sem tempo de palavra).
 */
export function revealCut(words: W[], word: string): number | null {
  if (!words.length) return null;
  const hit = findWord(words.map((w) => ({ t: w.text, s: w.start, e: w.end })), word);
  if (!hit) return null;
  const at = words.findIndex((w) => w.start === hit.s);
  for (let i = at; i > 0; i--) if (/[.!?…:;,—–-]["”»)]?$/.test(words[i - 1].text)) return (words[i - 1].end + words[i].start) / 2;
  return 0;
}

/** Volume da trilha ao longo do tempo (expressão do FFmpeg): cai em 0,3 s, fica mudo no vão e volta de uma vez. */
export function duckExpression(reveals: Reveal[], fall = 0.3, rise = 0.06): string {
  if (!reveals.length) return "1";
  const t = (n: number) => n.toFixed(3);
  return reveals.map((r) => `clip(max((${t(r.start)}-t)/${fall},(t-${t(r.end)})/${rise}),0,1)`).join("*");
}
