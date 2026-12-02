// Etapa 6 — thumbnail: o Claude cria 3 opções (texto curto, preset, imagem do vídeo, cor) a partir do estilo
// de thumbnail do molde; o Remotion renderiza cada uma (renderStill, 1280x720 JPG < 2 MB) em thumbnails/.
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { runClaude } from "../../lib/claude";
import { THUMBNAIL_PRESETS } from "../../lib/templates";
import {
  ACCENTS,
  firstImageScene,
  readThumbs,
  renderThumbnails,
  writeThumbs,
  type ThumbnailsFile,
  type ThumbOption,
  type ThumbOptionInput,
} from "../../lib/thumbnails";
import { ensureVideoRow, updateVideo } from "../../lib/videos";
import { THUMB_PRESETS, type ScenesFile } from "../../remotion/types";
import { exists, readJson, type StepContext } from "../context";
import { languageLabel, type Research } from "./research";
import type { Credit, VisualsFile } from "./visuals";
import type { Timeline } from "./voice";
import { ffmpeg } from "../../lib/proc";
import { getBundle, serveDir } from "../../lib/remotion";
import type { VideoProps } from "../../remotion/types";

const OPTION_COUNT = 3;

const ClaudeOption = z.object({
  preset: z.enum(THUMB_PRESETS),
  text: z.string().trim().min(1).max(60),
  highlight: z.string().trim().max(40),
  subText: z.string().trim().max(30),
  bigNumber: z.string().trim().max(12),
  leftLabel: z.string().trim().max(24),
  rightLabel: z.string().trim().max(24),
  accent: z.string().trim(),
  imageScene: z.string().trim().max(10),
  image2Scene: z.string().trim().max(10),
});
const ClaudeThumbs = z.object({ options: z.array(ClaudeOption).min(1).max(5) });

type Candidate = { id: string; desc: string };

/** Até 40 cenas com imagem, espalhadas pelo vídeo, com uma descrição curta (título da imagem + trecho da narração). */
const ACTION_RANK = ["lutar", "fugir", "assustado", "comemorar", "correr", "esconder", "barricar", "espiar", "pular", "dirigir"];

/**
 * Vídeos sem fotos (ex.: animação de palitinho): tira quadros do próprio vídeo renderizado das cenas mais
 * movimentadas e salva como images/<cena>.jpg, para servirem de fundo da thumbnail.
 */
async function framesFromVideo(ctx: StepContext) {
  const video = path.join(ctx.dir, "video.mp4");
  const tl = path.join(ctx.dir, "timeline.json");
  if (!exists(video) || !exists(tl)) return;
  const { scenes } = readJson<ScenesFile>(path.join(ctx.dir, "scenes.json"));
  const visuals = exists(path.join(ctx.dir, "visuals.json")) ? readJson<VisualsFile>(path.join(ctx.dir, "visuals.json")) : {};
  if (scenes.some((s) => visuals[s.id])) return; // já tem fotos
  const timeline = readJson<Timeline>(tl);
  const byId = new Map(timeline.scenes.map((t) => [t.id, t]));
  const rank = (s: (typeof scenes)[number]) => {
    const a = s.visual.stick?.action ?? "";
    const r = ACTION_RANK.indexOf(a);
    return (r < 0 ? 50 : r) - (s.visual.stick?.zombies ?? 0) * 2;
  };
  const picked = [...scenes].sort((a, b) => rank(a) - rank(b)).slice(0, 10);
  fs.mkdirSync(path.join(ctx.dir, "images"), { recursive: true });
  const frameOf = (id: string) => {
    const t = byId.get(id);
    return t ? t.startFrame + Math.min(t.durationInFrames - 1, Math.round(t.durationInFrames * 0.45)) : null;
  };
  const propsFile = path.join(ctx.dir, "props.json");
  const marker = path.join(ctx.dir, "images", "frames.json");
  const clean = exists(marker) && (readJson<{ source: string }>(marker).source === "remotion");
  if (exists(propsFile) && !clean) {
    // quadro limpo, direto do Remotion: sem legenda queimada (fica melhor como fundo da thumbnail)
    const { renderStill, selectComposition } = await import("@remotion/renderer");
    const server = await serveDir(ctx.dir);
    try {
      const raw = fs.readFileSync(propsFile, "utf8").replace(/"\.\//g, `"${server.url}/`);
      const props = { ...(JSON.parse(raw) as VideoProps), burnSubtitles: false };
      const serveUrl = await getBundle((m) => ctx.log(m));
      const composition = await selectComposition({ serveUrl, id: "Main", inputProps: props, logLevel: "error" });
      for (const s of picked) {
        const f = frameOf(s.id);
        const out = path.join(ctx.dir, "images", `${s.id}.jpg`);
        if (f == null) continue;
        ctx.checkCancelled();
        await renderStill({ composition, serveUrl, inputProps: props, frame: f, output: out, imageFormat: "jpeg", jpegQuality: 90, logLevel: "error", chromiumOptions: { gl: "angle" } });
      }
      fs.writeFileSync(marker, JSON.stringify({ source: "remotion", at: new Date().toISOString() }));
    } finally {
      server.close();
    }
  } else if (!clean) {
    for (const s of picked) {
      const f = frameOf(s.id);
      const out = path.join(ctx.dir, "images", `${s.id}.jpg`);
      if (f != null && !exists(out)) await ffmpeg(["-ss", (f / timeline.fps).toFixed(2), "-i", video, "-frames:v", "1", "-q:v", "3", out], { signal: ctx.signal });
    }
  }
  ctx.log(`Sem fotos neste vídeo: usei ${picked.length} quadros da própria animação (sem legenda) como opções de fundo.`);
}

function candidates(ctx: StepContext): Candidate[] {
  const { scenes } = readJson<ScenesFile>(path.join(ctx.dir, "scenes.json"));
  const visuals = exists(path.join(ctx.dir, "visuals.json")) ? readJson<VisualsFile>(path.join(ctx.dir, "visuals.json")) : {};
  const credits = exists(path.join(ctx.dir, "credits.json")) ? readJson<Credit[]>(path.join(ctx.dir, "credits.json")) : [];
  const titleOf = new Map<string, string>();
  for (const c of credits) for (const s of c.scenes) titleOf.set(s, c.title);
  for (const s of scenes)
    if (!titleOf.has(s.id) && s.visual.stick)
      titleOf.set(s.id, `quadro da animação: ${s.visual.stick.action} em ${s.visual.stick.setting}${s.visual.stick.zombies ? `, ${s.visual.stick.zombies} zumbi(s)` : ""}`);
  const withImg = scenes.filter((s) => visuals[s.id] || exists(path.join(ctx.dir, "images", `${s.id}.jpg`)));
  const step = Math.max(1, withImg.length / 40);
  const out: Candidate[] = [];
  for (let i = 0; i < withImg.length && out.length < 40; i += step) {
    const s = withImg[Math.floor(i)];
    const t = titleOf.get(s.id) ?? s.visual.searchTerms.join(", ");
    out.push({ id: s.id, desc: `imagem “${t.slice(0, 90)}” — narração: ${s.narration.slice(0, 110).replace(/\s+/g, " ")}…` });
  }
  return out;
}

/** Corrige o que o Claude devolveu para algo que o template sabe desenhar. */
export function normalizeOption(o: z.infer<typeof ClaudeOption>, valid: Set<string>, fallbackScene: string | null): ThumbOptionInput {
  const words = new Set(o.text.toUpperCase().split(/\s+/));
  const highlight = o.highlight
    .split(/\s+/)
    .filter((w) => words.has(w.toUpperCase()))
    .join(" ");
  let preset = o.preset;
  if (preset === "numero" && !o.bigNumber.trim()) preset = "impacto";
  if (preset === "comparacao" && !(o.leftLabel.trim() && o.rightLabel.trim())) preset = "impacto";
  const accent = (ACCENTS as readonly string[]).includes(o.accent.toLowerCase()) ? o.accent.toLowerCase() : ACCENTS[0];
  const img = valid.has(o.imageScene) ? o.imageScene : fallbackScene;
  const img2 = valid.has(o.image2Scene) && o.image2Scene !== img ? o.image2Scene : null;
  return {
    preset,
    text: o.text.replace(/\s+/g, " "),
    highlight,
    subText: o.subText,
    bigNumber: preset === "numero" ? o.bigNumber : "",
    leftLabel: preset === "comparacao" ? o.leftLabel : "",
    rightLabel: preset === "comparacao" ? o.rightLabel : "",
    accent,
    imageScene: img,
    image2Scene: preset === "comparacao" ? img2 : null,
  };
}

/** Grava a thumbnail escolhida (a 1ª) e as opções no registro do vídeo (aba Upload). */
export function applyThumbsToVideo(ctx: StepContext, data: ThumbnailsFile) {
  const vid = ensureVideoRow(ctx.job.id, ctx.template.channelId);
  const files = data.options.map((o) => path.join(ctx.dir, o.file));
  updateVideo(vid, { thumbnailPath: files[0] ?? null, thumbnailOptions: files });
}

export async function thumbnail(ctx: StepContext) {
  if (ctx.format === "short") {
    ctx.log("Shorts não usam thumbnail personalizada (o YouTube escolhe um quadro do vídeo). Etapa pulada.");
    return;
  }
  const prev = readThumbs(ctx.dir);
  if (prev && prev.options.length && prev.options.every((o) => exists(path.join(ctx.dir, o.file)))) {
    ctx.log("Thumbnails já prontas (retomando).");
    applyThumbsToVideo(ctx, prev);
    return;
  }
  const t = ctx.template;
  const scenesFile = readJson<ScenesFile>(path.join(ctx.dir, "scenes.json"));
  let angle = "";
  try {
    angle = readJson<Research>(path.join(ctx.dir, "research.json")).angle;
  } catch {}
  await framesFromVideo(ctx);
  const cands = candidates(ctx);
  const valid = new Set(cands.map((c) => c.id));
  const fallback = cands[0]?.id ?? firstImageScene(ctx.dir);
  const presetInfo = THUMBNAIL_PRESETS.map((p) => `- ${p.id}: ${p.hint}`).join("\n");
  const molde = THUMBNAIL_PRESETS.find((p) => p.id === t.thumbnailStyle.preset);

  const prompt = [
    `Crie ${OPTION_COUNT} opções de THUMBNAIL para um vídeo do YouTube. Elas serão desenhadas por um template automático.`,
    "",
    "## Vídeo",
    `Título provisório: ${scenesFile.title}`,
    angle ? `Ângulo: ${angle}` : "",
    `Capítulos: ${scenesFile.chapters.map((c) => c.title).join(" | ")}`,
    `Idioma: ${languageLabel(t.language)} (${t.language}) — todos os textos da thumbnail neste idioma.`,
    `Nicho: ${t.niche || "(não informado)"} · Público: ${t.audience || "(não informado)"}`,
    "",
    "## Estilo do canal (molde)",
    `Preset preferido: ${molde?.id ?? "impacto"} — ${molde?.hint ?? ""}`,
    t.thumbnailStyle.notes ? `Observações do dono: ${t.thumbnailStyle.notes}` : "",
    "",
    "## Presets que o template sabe desenhar",
    presetInfo,
    "",
    "## Imagens disponíveis (escolha pelo id da cena)",
    ...cands.map((c) => `- ${c.id}: ${c.desc}`),
    "",
    "## Regras",
    `- A opção 1 usa o preset preferido do molde. As outras podem usar o mesmo preset ou outro que combine (variedade é bom).`,
    "- text: 2 a 5 palavras FORTES que despertem curiosidade; complementa o título, não repete o título inteiro. Sem emojis, sem aspas.",
    "- highlight: 1 ou 2 palavras de `text` (exatamente como aparecem) para pintar com a cor de destaque; pode ser vazio.",
    "- subText: etiqueta curta opcional (até 3 palavras) ou vazio.",
    "- bigNumber: só no preset 'numero' (ex.: '97%', '1.200', '$10M'); vazio nos outros.",
    "- leftLabel/rightLabel: só no preset 'comparacao' (ex.: 'ANTES' / 'DEPOIS'); vazio nos outros.",
    `- accent: uma destas cores: ${ACCENTS.join(", ")}.`,
    "- imageScene: id da imagem de fundo mais chamativa e legível em tamanho pequeno (rosto, objeto único, cor forte). Use imagens diferentes em cada opção.",
    "- image2Scene: só no preset 'comparacao' (imagem do lado direito); vazio nos outros.",
  ]
    .filter((l) => l !== "")
    .join("\n");

  ctx.log(`Pedindo ${OPTION_COUNT} ideias de thumbnail ao Claude…`);
  const r = await runClaude({ prompt, schema: ClaudeThumbs, purpose: "thumbnail", jobId: ctx.job.id, timeoutMs: 5 * 60_000 });
  const inputs = r.data.options.slice(0, OPTION_COUNT).map((o) => normalizeOption(o, valid, fallback));
  ctx.checkCancelled();

  const options: ThumbOption[] = inputs.map((o, i) => ({ ...o, file: `thumbnails/thumb-${i + 1}.jpg` }));
  ctx.log(`Renderizando ${options.length} thumbnails: ${options.map((o) => `“${o.text}” (${o.preset})`).join(", ")}…`);
  let done = 0;
  for (const o of options) {
    ctx.checkCancelled();
    await renderThumbnails(ctx.dir, [{ option: o, file: o.file }], { log: (m) => ctx.log(m), signal: ctx.signal });
    o.renderedAt = new Date().toISOString();
    ctx.progress(++done / options.length);
  }
  const data: ThumbnailsFile = { options };
  writeThumbs(ctx.dir, data);
  applyThumbsToVideo(ctx, data);
  ctx.log(`Thumbnails prontas em thumbnails/ (${Math.round(r.durationMs / 1000)} s de Claude).`);
}
