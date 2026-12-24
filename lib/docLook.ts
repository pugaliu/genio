// Identidade de cada canal de documentário (cor, letra e linha-assinatura): escolhida sozinha pelo nicho do molde, sem repetir a
// dos outros moldes do dono, e guardada no vídeo (doc-look.json) quando o roteiro é escrito. Vídeo sem esse arquivo é de antes e
// não muda de cara. Desenho em remotion/doc/. Sem Claude.
import fs from "node:fs";
import path from "node:path";
import { DOC_FONTS, DOC_LINES, DOC_PALETTES, type DocLook, type DocPaletteId } from "../remotion/doc/look";
import type { SceneVisual } from "../remotion/types";
import { DocLookSchema, type TemplateInput } from "./templateSchema";

export const DOC_LOOK_FILE = "doc-look.json";
type Subject = Pick<TemplateInput, "name" | "niche" | "goal" | "visualStyle"> & { editStyle: Pick<TemplateInput["editStyle"], "docLook"> };

/** Assunto → cores que combinam (a 1ª livre ganha). */
const SUBJECTS: [RegExp, DocPaletteId[]][] = [
  [/guerra|batalha|militar|soldad|ex[ée]rcito|\bwar\b|battle|military/, ["campanha", "pergaminho", "dossie"]],
  [/crime|assassin|investiga|mist[ée]rio|desaparec|m[áa]fia|crime|murder|mystery/, ["dossie", "cosmos", "gelo"]],
  [/espa[çc]o|astronom|universo|planeta|gal[áa]xia|\bspace\b|universe/, ["cosmos", "gelo", "abismo"]],
  [/oceano|\bmar\b|mares|geografia|pa[íi]ses|mapas|ocean|geograph|countries/, ["abismo", "sinal", "gelo"]],
  [/vulc|desastre|terremoto|acidente|inc[êe]ndio|disaster|volcano/, ["brasa", "dossie", "sinal"]],
  [/animais|natureza|floresta|dinossauro|wildlife|nature|animal/, ["floresta", "abismo", "brasa"]],
  [/tecnolog|avia[çc]|avi[ãa]o|engenharia|m[áa]quina|carros|technology|aviation|engineering/, ["gelo", "sinal", "abismo"]],
  [/\barte|pintur|m[úu]sica|cinema|biograf|celebridade|\bart\b|paint|music/, ["atelie", "pergaminho", "cosmos"]],
  [/hist[óo]ria|antig|imp[ée]rio|egito|roma|medieval|b[íi]bli|religi|history|ancient|empire/, ["pergaminho", "campanha", "atelie"]],
  [/econom|dinheiro|neg[óo]cio|empresa|curiosidad|money|business|facts/, ["sinal", "gelo", "floresta"]],
];

const hash = (s: string) => [...s].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7);

/** Escolhe a identidade: cor pelo assunto, letra e linha pelo nome; foge do que os outros moldes já usam. */
export function autoDocLook(t: Pick<Subject, "name" | "niche" | "goal">, used: DocLook[] = []): DocLook {
  // o nicho decide; o objetivo só desempata quando o nicho não diz nada
  const find = (s: string) => SUBJECTS.find(([re]) => re.test(s.toLowerCase()))?.[1];
  const wanted = find(t.niche) ?? find(`${t.name} ${t.goal}`) ?? [];
  const seed = hash(t.name + "|" + t.niche);
  const turn = <T,>(list: readonly T[], k: number) => list.map((_, i) => list[(i + k) % list.length]);
  const pick = <T extends string>(list: T[], taken: string[]): T => list.find((x) => !taken.includes(x)) ?? list[0];
  return {
    palette: pick([...wanted, ...turn(DOC_PALETTES.map((p) => p.id), seed)], used.map((u) => u.palette)),
    font: pick(turn(DOC_FONTS.map((f) => f.id), seed >>> 3), used.map((u) => u.font)),
    line: pick(turn(DOC_LINES.map((l) => l.id), seed >>> 6), used.map((u) => u.line)),
  };
}

/** A identidade do molde: a escolhida ou a automática. */
export const docLookOf = (t: Subject, used: DocLook[] = []): DocLook => t.editStyle.docLook ?? autoDocLook(t, used);

/** Ao salvar um molde de documentário sem identidade, fixa uma (assim ela não muda se outro molde for apagado). */
export function withDocLook<T extends TemplateInput>(t: T, others: Subject[]): T {
  if (t.visualStyle !== "documentario" || t.editStyle.docLook) return t;
  const used = others.filter((o) => o.visualStyle === "documentario").map((o) => docLookOf(o));
  return { ...t, editStyle: { ...t.editStyle, docLook: autoDocLook(t, used) } };
}

/** A identidade guardada no vídeo. null = vídeo de antes (visual antigo). */
export function readDocLook(dir: string): DocLook | null {
  try {
    const r = DocLookSchema.safeParse(JSON.parse(fs.readFileSync(path.join(dir, DOC_LOOK_FILE), "utf8")));
    return r.success ? r.data : null;
  } catch {
    return null;
  }
}
export const saveDocLook = (dir: string, look: DocLook) => fs.writeFileSync(path.join(dir, DOC_LOOK_FILE), JSON.stringify(look, null, 2), "utf8");

/** Cena que só o documentário novo sabe desenhar, contada com o que todo estilo tem (lista, título, foto). */
export function plainVisual(v: SceneVisual): SceneVisual {
  if (v.type === "compare") return { ...v, type: "list", items: (v.compare ?? []).map((c) => [c.name, c.value].filter(Boolean).join(": ")) };
  if (v.type === "section" && !v.layers?.length && v.route) return { ...v, type: "list", items: [v.route.from.name, v.route.to.name] };
  if (v.type === "section") return { ...v, type: "list", items: (v.layers ?? []).map((l) => [l.name, l.depth].filter(Boolean).join(": ")) };
  return v;
}
