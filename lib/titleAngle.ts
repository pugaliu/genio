// Peças leves da Fase 30 (sem banco): normalização de título e ângulo do título em uso (lido do metadata.json).
import fs from "node:fs";
import path from "node:path";

export function normTitle(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\p{Extended_Pictographic}/gu, " ")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

type MetaAngles = { titles?: string[]; titleAngles?: string[] };

/** Ângulo do título escolhido (procura nas opções do metadata.json; título escrito à mão = "manual"). */
export function angleForTitle(jobDirPath: string, title: string): string {
  try {
    const m = JSON.parse(fs.readFileSync(path.join(jobDirPath, "metadata.json"), "utf8")) as MetaAngles;
    const i = (m.titles ?? []).findIndex((x) => normTitle(x) === normTitle(title));
    if (i >= 0 && m.titleAngles?.[i]) return m.titleAngles[i];
  } catch {}
  return "manual";
}

/** Prefixo da regra aprendida que vem da MEDIÇÃO de CTR por ângulo (o aprendizado pelo Claude preserva esta linha). */
export const TITLE_RULE_PREFIX = "📊 Títulos:";
