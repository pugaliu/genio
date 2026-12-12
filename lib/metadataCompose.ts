// Monta a descrição a partir dos arquivos do job (capítulos pelos tempos das cenas, créditos, produto do molde).
// Usado pela etapa metadata e pelo botão "Remontar descrição" da aba Upload (sem gastar o Claude).
import fs from "node:fs";
import path from "node:path";
import type { ScenesFile } from "../remotion/types";
import { buildChapters, buildDescription, type Chapter, type CreditItem } from "./metadata";
import { getChannel } from "./channels";
import { productLink } from "./productLinks";
import type { Template } from "./templateSchema";

type TimelineLite = { fps: number; durationSec: number; scenes: { id: string; startFrame: number }[] };

const read = <T>(file: string): T => JSON.parse(fs.readFileSync(file, "utf8")) as T;

export function chaptersOf(dir: string): Chapter[] {
  const scenes = read<ScenesFile>(path.join(dir, "scenes.json"));
  const tl = read<TimelineLite>(path.join(dir, "timeline.json"));
  const starts = new Map(tl.scenes.map((s) => [s.id, s.startFrame / tl.fps]));
  return buildChapters(scenes.scenes, starts, tl.durationSec);
}

export function composeDescription(dir: string, t: Template, intro: string, hashtags: string[]): { description: string; chapters: Chapter[] } {
  const chapters = chaptersOf(dir);
  const creditsFile = path.join(dir, "credits.json");
  const credits = fs.existsSync(creditsFile) ? read<CreditItem[]>(creditsFile) : [];
  const description = buildDescription({
    language: t.language,
    intro,
    chapters,
    // link com utm do canal do molde (Fase 13); no upload ele é trocado pelo do canal de destino, se for outro
    product: t.productName && t.productUrl ? { name: t.productName, url: productLinkFor(t, dir), pitch: t.productPitch } : null,
    credits,
    hashtags,
  });
  return { description, chapters };
}

/** Link do produto para a descrição deste job: utm_campaign = canal do molde, utm_content = id do job. */
export function productLinkFor(t: Template, dir: string, medium: "descricao" | "comentario" = "descricao", channelSlug?: string | null): string {
  let campaign = channelSlug ?? null;
  if (campaign == null && t.channelId) {
    try {
      campaign = getChannel(t.channelId)?.slug ?? null;
    } catch {
      campaign = null;
    }
  }
  const job = path.basename(dir);
  return productLink(t, { campaign: campaign ?? t.name, medium, content: /^\d+$/.test(job) ? `job${job}` : null });
}
