// Biblioteca do palitinho que cresce (Fase 24). Quando um roteiro pede algo que não existe (um cemitério, um dragão,
// um guarda-chuva, "dançar"…), o Claude cria a peça como RECEITA de formas (remotion/stick/pieces.ts — nunca código),
// o zod valida campo a campo, o Gênio desenha com renderStill e confere se a peça aparece (comparando com a cena
// sem ela) e, se passar, guarda na biblioteca (tabela stick_pieces + data/stick-library/<id>.png) para reutilizar.
// Cada job guarda a sua cópia das peças (stick-pieces.json): mexer na biblioteca não muda vídeos já feitos.
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { ClaudeLimitError, runClaude, type RunClaudeOptions } from "./claude";
import { getDb } from "./db";
import { DATA_DIR } from "./paths";
import { ffmpeg } from "./proc";
import { builtinSummary } from "../remotion/stick/catalog";
import {
  PIECE_KIND_LABEL,
  PIECE_KINDS,
  SHAPE_ANIMS,
  SHAPE_TYPES,
  extraIds,
  type PieceKind,
  type PieceShape,
  type PoseKey,
  type StickPiece,
} from "../remotion/stick/pieces";
import type { RenderScene, ScenesFile, StickRequest, StickScene, VideoProps } from "../remotion/types";

export const LIBRARY_DIR = path.join(DATA_DIR, "stick-library");
export const MAX_NEW_PIECES = 4; // por vídeo (cada lote = 1 chamada; correção = +1)
const MAX_SHAPES = 60;

// ───────────────────────── ids ─────────────────────────

export const PIECE_ID_RE = /^[a-z0-9][a-z0-9-]{1,39}$/;

/** "Cemitério Velho" → "cemiterio-velho". */
export function slugify(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

// ───────────────────────── conserto/validação da receita ─────────────────────────

const COLOR_RE = /^(#[0-9a-fA-F]{3}|#[0-9a-fA-F]{6}|#[0-9a-fA-F]{8}|none|ink|rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*(,\s*(0|1|0?\.\d+)\s*)?\))$/;
const PATH_RE = /^[MmLlHhVvCcSsQqTtAaZz0-9eE.,\s-]+$/;
const num = (v: unknown, min: number, max: number, d?: number): number | undefined => {
  if (typeof v !== "number" || !Number.isFinite(v)) return d;
  return Math.max(min, Math.min(max, Math.round(v * 100) / 100));
};
const color = (v: unknown, d?: string): string | undefined => (typeof v === "string" && COLOR_RE.test(v.trim()) ? v.trim() : d);
const oneOf = <T extends string>(v: unknown, list: readonly T[], d: T): T => (typeof v === "string" && (list as readonly string[]).includes(v) ? (v as T) : d);
const text = (v: unknown, max: number, d = "") => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : d);

/** Uma forma válida (ou null + motivo). Números fora da faixa são presos na faixa; caminho SVG só com comandos. */
export function sanitizeShape(raw: unknown): { shape: PieceShape | null; problem?: string } {
  if (!raw || typeof raw !== "object") return { shape: null, problem: "forma vazia" };
  const r = raw as Record<string, unknown>;
  const t = oneOf(r.t, SHAPE_TYPES, "rect");
  if (r.t !== t) return { shape: null, problem: `tipo de forma desconhecido "${String(r.t)}"` };
  const C = (k: string) => num(r[k], -3000, 3000);
  const P = (k: string) => num(r[k], 0, 3000);
  const s: PieceShape = { t };
  if (t === "rect") Object.assign(s, { x: C("x") ?? 0, y: C("y") ?? 0, w: P("w"), h: P("h"), rx: num(r.rx, 0, 500) });
  else if (t === "circle") Object.assign(s, { cx: C("cx") ?? 0, cy: C("cy") ?? 0, r: P("r") });
  else if (t === "ellipse") Object.assign(s, { cx: C("cx") ?? 0, cy: C("cy") ?? 0, rx: P("rx"), ry: P("ry") });
  else if (t === "line") Object.assign(s, { x1: C("x1"), y1: C("y1"), x2: C("x2"), y2: C("y2") });
  else if (t === "poly") {
    const pts = Array.isArray(r.pts) ? r.pts.map((v) => num(v, -3000, 3000)).filter((v): v is number => v !== undefined) : [];
    if (pts.length < 6 || pts.length > 120) return { shape: null, problem: "polígono precisa de 3 a 60 pontos" };
    Object.assign(s, { pts: pts.length % 2 ? pts.slice(0, -1) : pts, x: C("x"), y: C("y") });
  } else {
    const d = typeof r.d === "string" ? r.d.trim() : "";
    if (!d || d.length > 3000 || !PATH_RE.test(d) || !/^[Mm]/.test(d)) return { shape: null, problem: "caminho SVG inválido (só comandos M L H V C S Q T A Z e números, começando com M)" };
    Object.assign(s, { d, x: C("x"), y: C("y") });
  }
  if (t === "rect" && (!s.w || !s.h)) return { shape: null, problem: "retângulo sem largura/altura" };
  if ((t === "circle" && !s.r) || (t === "ellipse" && (!s.rx || !s.ry))) return { shape: null, problem: "círculo/elipse sem raio" };
  if (t === "line" && [s.x1, s.y1, s.x2, s.y2].some((v) => v === undefined)) return { shape: null, problem: "linha sem as pontas" };
  s.fill = color(r.fill);
  s.stroke = color(r.stroke);
  s.sw = num(r.sw, 0, 40);
  s.op = num(r.op, 0, 1);
  const anim = oneOf(r.anim, SHAPE_ANIMS, "nenhuma");
  if (anim !== "nenhuma") {
    s.anim = anim;
    s.speed = num(r.speed, 0.05, 4);
    s.amount = num(r.amount, -400, 400);
    s.ox = C("ox");
    s.oy = C("oy");
  }
  const night = oneOf(r.night, ["sempre", "dia", "noite"] as const, "sempre");
  if (night !== "sempre") s.night = night;
  // tira os campos vazios (JSON mais limpo e hash estável)
  for (const k of Object.keys(s) as (keyof PieceShape)[]) if (s[k] === undefined) delete s[k];
  return { shape: s };
}

function shapes(raw: unknown, where: string, problems: string[]): PieceShape[] {
  const list = Array.isArray(raw) ? raw.slice(0, MAX_SHAPES) : [];
  const out: PieceShape[] = [];
  list.forEach((r, i) => {
    const { shape, problem } = sanitizeShape(r);
    if (shape) out.push(shape);
    else problems.push(`${where}[${i}]: ${problem}`);
  });
  if (Array.isArray(raw) && raw.length > MAX_SHAPES) problems.push(`${where}: mais de ${MAX_SHAPES} formas (usei as primeiras)`);
  return out;
}

const ang = (v: unknown, d: number) => num(v, -200, 200, d)!;
const pair = (v: unknown, d: [number, number]): [number, number] => (Array.isArray(v) && v.length >= 2 ? [ang(v[0], d[0]), ang(v[1], d[1])] : d);

function pose(raw: unknown): PoseKey {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const p: PoseKey = { lean: ang(r.lean, 0), head: ang(r.head, 0), la: pair(r.la, [-12, -8]), ra: pair(r.ra, [12, 8]), ll: pair(r.ll, [-7, 4]), rl: pair(r.rl, [7, 4]) };
  const lift = num(r.lift, 0, 300);
  if (lift) p.lift = lift;
  return p;
}

/**
 * Receita do Claude → peça válida (ou null). Campos inválidos voltam ao padrão um a um; formas inválidas saem.
 * `want` = o pedido (o id e o tipo pedidos valem mais que os da resposta).
 */
export function sanitizePiece(raw: unknown, want?: { id: string; kind: PieceKind }): { piece: StickPiece | null; problems: string[] } {
  const problems: string[] = [];
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const id = want?.id ?? slugify(text(r.id, 60));
  const kind = want?.kind ?? oneOf(r.kind, PIECE_KINDS, "objeto");
  if (!PIECE_ID_RE.test(id)) return { piece: null, problems: [`id inválido "${id}"`] };
  const base = { id, name: text(r.name, 60) || id, description: text(r.description, 300) };
  let piece: StickPiece;
  if (kind === "cenario") {
    const far = shapes(r.far, "far", problems);
    const near = shapes(r.near, "near", problems);
    if (!far.length && !near.length) return { piece: null, problems: [...problems, "cenário sem nenhuma forma"] };
    const fechado = r.base === "fechado";
    piece = {
      ...base,
      kind,
      base: fechado ? "fechado" : "aberto",
      ground: color(r.ground, fechado ? "#a8743f" : "#6f9a3f")!,
      ...(fechado ? { wall: color(r.wall, "#e9dcc4"), window: r.window !== false } : {}),
      far,
      near,
      ...(r.parallax === false ? { parallax: false } : {}),
      ...(color(r.tint) ? { tint: color(r.tint) } : {}),
    };
  } else if (kind === "objeto" || kind === "personagem") {
    const list = shapes(r.shapes, "shapes", problems);
    if (!list.length) return { piece: null, problems: [...problems, "sem nenhuma forma"] };
    piece =
      kind === "objeto"
        ? { ...base, kind, place: oneOf(r.place, ["mao", "chao", "fundo", "ceu"] as const, "chao"), shapes: list }
        : {
            ...base,
            kind,
            role: oneOf(r.role, ["ameaca", "companheiro"] as const, "ameaca"),
            motion: oneOf(r.motion, ["andar", "flutuar", "voar", "parado", "pular"] as const, "andar"),
            shapes: list,
          };
  } else {
    const frames = (Array.isArray(r.frames) ? r.frames.slice(0, 8) : []).map(pose);
    if (frames.length < 2) return { piece: null, problems: [...problems, "ação precisa de 2 a 8 poses-chave"] };
    piece = {
      ...base,
      kind,
      period: num(r.period, 0.3, 4, 1.2)!,
      loop: r.loop !== false,
      frames,
      move: oneOf(r.move, ["parado", "andar", "correr"] as const, "parado"),
      face: oneOf(r.face, ["feliz", "neutro", "medo", "bravo", "dormindo"] as const, "neutro"),
      effect: oneOf(r.effect, ["nenhum", "estrelas", "suor", "coracoes", "notas", "fumaca", "brilho"] as const, "nenhum"),
    };
  }
  return { piece, problems };
}

// ───────────────────────── banco ─────────────────────────

export type LibraryPiece = { piece: StickPiece; preview: string | null; uses: number; sourceJob: number | null; createdAt: string };
type Row = { id: string; kind: string; spec: string; preview: string | null; uses: number; source_job: number | null; created_at: string };

const fromRow = (r: Row): LibraryPiece | null => {
  try {
    const { piece } = sanitizePiece(JSON.parse(r.spec), { id: r.id, kind: r.kind as PieceKind });
    return piece ? { piece, preview: r.preview, uses: r.uses, sourceJob: r.source_job, createdAt: r.created_at } : null;
  } catch {
    return null;
  }
};

export function listPieces(): LibraryPiece[] {
  const rows = getDb().prepare("SELECT * FROM stick_pieces ORDER BY kind, created_at DESC").all() as Row[];
  return rows.map(fromRow).filter((x): x is LibraryPiece => !!x);
}

export function getPiece(id: string): LibraryPiece | null {
  const r = getDb().prepare("SELECT * FROM stick_pieces WHERE id = ?").get(id) as Row | undefined;
  return r ? fromRow(r) : null;
}

export function savePiece(piece: StickPiece, preview: string | null, sourceJob: number | null) {
  getDb()
    .prepare(
      `INSERT INTO stick_pieces (id, kind, name, description, spec, preview, source_job) VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET kind = excluded.kind, name = excluded.name, description = excluded.description,
         spec = excluded.spec, preview = excluded.preview`,
    )
    .run(piece.id, piece.kind, piece.name, piece.description, JSON.stringify(piece), preview, sourceJob);
}

export function deletePiece(id: string): boolean {
  const r = getDb().prepare("DELETE FROM stick_pieces WHERE id = ?").run(id);
  fs.rmSync(path.join(LIBRARY_DIR, `${id}.png`), { force: true });
  return r.changes > 0;
}

function bumpUses(ids: string[]) {
  const st = getDb().prepare("UPDATE stick_pieces SET uses = uses + 1 WHERE id = ?");
  for (const id of ids) st.run(id);
}

/** Linhas para o prompt do roteiro: as peças já criadas (para reaproveitar pelo id) e como pedir uma nova. */
export function libraryPromptLines(): string[] {
  const all = listPieces().slice(0, 80);
  const lines = [
    "- BIBLIOTECA (peças extras): se a história precisar de algo que NÃO existe nas listas acima (um cemitério, um dragão, um guarda-chuva, uma dança…),",
    "  use o campo extra da cena: extra.setting (cenário), extra.action (ação), extra.threat (personagem no lugar dos zumbis, quantidade = zombies),",
    "  extra.companion (personagem ao lado do boneco) e extra.props (até 3 objetos). Os valores são ids curtos em minúsculas com hífen (ex.: 'cemiterio').",
    "  Continue preenchendo setting/action/threat/props com o pronto MAIS PARECIDO: ele é usado se a peça não puder ser desenhada.",
    `  Para um id que ainda não existe, descreva a peça UMA vez em newPieces (id, kind: ${PIECE_KINDS.join("/")}, description: aparência e, na ação, o movimento). No máximo ${MAX_NEW_PIECES} peças novas no vídeo; reaproveite as que já existem.`,
  ];
  if (all.length)
    lines.push(
      "  Peças que já existem na biblioteca (use pelo id, sem newPieces):",
      ...all.map((p) => `  · ${p.piece.id} (${PIECE_KIND_LABEL[p.piece.kind].toLowerCase()}${p.piece.kind === "personagem" ? `, ${p.piece.role}` : p.piece.kind === "objeto" ? `, ${p.piece.place}` : ""}): ${p.piece.description || p.piece.name}`),
    );
  return lines;
}

// ───────────────────────── peças do job ─────────────────────────

export type JobPiecesFile = {
  status: "done" | "pending";
  pieces: StickPiece[];
  failed: { id: string; reason: string }[];
  note?: string;
};

const jobPiecesPath = (dir: string) => path.join(dir, "stick-pieces.json");

export function readJobPieces(dir: string): StickPiece[] {
  try {
    const f = JSON.parse(fs.readFileSync(jobPiecesPath(dir), "utf8")) as JobPiecesFile;
    return Array.isArray(f.pieces) ? f.pieces : [];
  } catch {
    return [];
  }
}

/** Peças usadas por uma cena (na ordem em que a cena cita). Ids sem peça (não criada) ficam de fora = plano B. */
export function stickPiecesFor(stick: StickScene, pieces: StickPiece[]): StickPiece[] {
  const ids = extraIds(stick.extra);
  if (!ids.length || !pieces.length) return [];
  const byId = new Map(pieces.map((p) => [p.id, p]));
  const out: StickPiece[] = [];
  for (const id of ids) {
    const p = byId.get(id);
    if (p && !out.includes(p)) out.push(p);
  }
  return out;
}

// ───────────────────────── criar com o Claude ─────────────────────────

const ShapeOut = z.object({
  t: z.enum(SHAPE_TYPES),
  x: z.number().optional(),
  y: z.number().optional(),
  w: z.number().optional(),
  h: z.number().optional(),
  r: z.number().optional(),
  cx: z.number().optional(),
  cy: z.number().optional(),
  rx: z.number().optional(),
  ry: z.number().optional(),
  x1: z.number().optional(),
  y1: z.number().optional(),
  x2: z.number().optional(),
  y2: z.number().optional(),
  pts: z.array(z.number()).max(120).optional(),
  d: z.string().max(3000).optional(),
  fill: z.string().max(40).optional(),
  stroke: z.string().max(40).optional(),
  sw: z.number().optional(),
  op: z.number().optional(),
  anim: z.enum(SHAPE_ANIMS).optional(),
  speed: z.number().optional(),
  amount: z.number().optional(),
  ox: z.number().optional(),
  oy: z.number().optional(),
  night: z.enum(["sempre", "dia", "noite"]).optional(),
});
const PoseOut = z.object({
  lean: z.number(),
  head: z.number(),
  la: z.array(z.number()).min(2).max(2),
  ra: z.array(z.number()).min(2).max(2),
  ll: z.array(z.number()).min(2).max(2),
  rl: z.array(z.number()).min(2).max(2),
  lift: z.number().optional(),
});
const PieceOut = z.object({
  id: z.string().max(60),
  kind: z.enum(PIECE_KINDS),
  name: z.string().max(80),
  description: z.string().max(400),
  base: z.enum(["aberto", "fechado"]).optional(),
  ground: z.string().max(40).optional(),
  wall: z.string().max(40).optional(),
  window: z.boolean().optional(),
  far: z.array(ShapeOut).max(80).optional(),
  near: z.array(ShapeOut).max(80).optional(),
  parallax: z.boolean().optional(),
  tint: z.string().max(40).optional(),
  place: z.enum(["mao", "chao", "fundo", "ceu"]).optional(),
  role: z.enum(["ameaca", "companheiro"]).optional(),
  motion: z.enum(["andar", "flutuar", "voar", "parado", "pular"]).optional(),
  shapes: z.array(ShapeOut).max(80).optional(),
  period: z.number().optional(),
  loop: z.boolean().optional(),
  frames: z.array(PoseOut).max(8).optional(),
  move: z.enum(["parado", "andar", "correr"]).optional(),
  face: z.enum(["feliz", "neutro", "medo", "bravo", "dormindo"]).optional(),
  effect: z.enum(["nenhum", "estrelas", "suor", "coracoes", "notas", "fumaca", "brilho"]).optional(),
});
export const PiecesAnswerSchema = z.object({ pieces: z.array(PieceOut).max(8) });
type PiecesAnswer = z.infer<typeof PiecesAnswerSchema>;

export type Ask = <T>(opts: Pick<RunClaudeOptions<T>, "prompt" | "schema" | "purpose" | "jobId">) => Promise<T>;
const defaultAsk: Ask = async (o) => (await runClaude({ ...o, timeoutMs: 8 * 60_000 })).data;

/** Como desenhar (vai no prompt): sistema de coordenadas, formas, animações e o traço do palitinho. */
export function pieceGuide(): string {
  return [
    "## Como montar uma peça (receita de formas, sem código)",
    "Traço do palitinho: contorno escuro \"ink\" (#1c1b22) com sw 5–6, cores chapadas e alegres, formas simples de desenho animado. Nada de texto/letras.",
    `Formas (campo t): rect (x, y, w, h, rx), circle (cx, cy, r), ellipse (cx, cy, rx, ry), line (x1, y1, x2, y2), poly (pts: [x1,y1,x2,y2,…] fechado), path (d: só M L H V C S Q T A Z e números).`,
    "Em todas: fill (#rrggbb, \"none\", \"ink\" ou rgba(r,g,b,a)), stroke, sw (espessura), op (opacidade 0–1), night (\"dia\"/\"noite\" = só aparece nessa hora, ex.: janela acesa à noite).",
    `Animação opcional por forma: anim (${SHAPE_ANIMS.join(", ")}), speed (ciclos/s, 0.1–4), amount (graus no balançar; px no flutuar/tremer; escala 0.05–0.3 no pulsar; px/s no deslizar), ox/oy (centro do giro/balanço).`,
    "As formas são desenhadas na ordem da lista (as primeiras ficam atrás). Máximo 60 formas por lista; 15–40 costuma bastar.",
    "",
    "cenario — o mundo tem 1920x1080; o chão (pés do boneco) fica em y=880. base \"aberto\" = céu do horário (sol/lua/estrelas automáticos) + chão na cor ground a partir de y=820;",
    "  far = coisas ao longe, desenhadas ANTES do chão (montanhas, prédios, horizonte, entre y≈350 e 830); near = coisas no chão, atrás dos personagens (árvores, lápides, móveis), com a base em y≈820–880.",
    "  Deixe o meio (x 600–1300) relativamente livre: é onde o boneco fica. base \"fechado\" = parede (wall) + piso (ground) a partir de y=880 + janela com o céu em x 1240–1700, y 170–510 (window:false tira).",
    "  As camadas deslizam quando o boneco corre (parallax:false desliga). tint = véu de cor por cima (ex.: neblina rgba(220,225,235,0.25)).",
    "objeto — shapes com (0,0) no ponto de apoio e y negativo para cima. place: \"chao\" (no chão ao lado do boneco; altura 60–250 px), \"mao\" (na mão do boneco; (0,0) = onde a mão segura;",
    "  tamanho 30–150 px), \"fundo\" (ao fundo, fica menor; até 400 px) ou \"ceu\" (no céu; ex.: balão, disco voador; até 300 px).",
    "personagem — shapes com (0,0) no pé, olhando para a DIREITA, y negativo para cima; altura 150–420 px (o boneco tem ~330). role \"ameaca\" (no lugar dos zumbis) ou \"companheiro\" (ao lado do boneco).",
    "  motion: andar (balança no passo), flutuar, voar (fica no alto), pular ou parado. Use anim nas partes (asas girar/balançar, olhos piscar, cauda balançar).",
    "acao — poses-chave do boneco (2 a 8) que passam suavemente: lean (tronco, graus, + para frente), head (cabeça), la/ra = braço de trás/da frente [ombro→cotovelo, cotovelo],",
    "  ll/rl = perna de trás/da frente [quadril→joelho, joelho]; ângulos em graus a partir de \"para baixo\", + = para frente; lift = pulo em px. Parado: lean 0, la [-12,-8], ra [12,8], ll [-7,4], rl [7,4].",
    "  Braço para cima ≈ 160–170; para frente ≈ 90; joelho dobrado ≈ 40–90. period = segundos do ciclo; loop = repete; move (parado/andar/correr); face; effect (estrelas, suor, coracoes, notas, fumaca, brilho ou nenhum).",
    "",
    "Exemplo de objeto (guarda-chuva na mão): {\"id\":\"guarda-chuva\",\"kind\":\"objeto\",\"name\":\"Guarda-chuva\",\"description\":\"guarda-chuva vermelho aberto\",\"place\":\"mao\",\"shapes\":[",
    "  {\"t\":\"line\",\"x1\":0,\"y1\":20,\"x2\":0,\"y2\":-150,\"stroke\":\"ink\",\"sw\":6},{\"t\":\"path\",\"d\":\"M-110 -140 Q 0 -260 110 -140 Q 55 -165 0 -140 Q -55 -165 -110 -140 Z\",\"fill\":\"#e5484d\",\"stroke\":\"ink\",\"sw\":5}]}",
  ].join("\n");
}

/** Prompt que pede as peças (uma chamada para todas). `fix` = problemas da tentativa anterior. */
export function piecesPrompt(reqs: StickRequest[], context: string, fix?: { id: string; problems: string[] }[]): string {
  return [
    "Você desenha peças para a biblioteca de uma animação de boneco de palito (estilo cartoon simples) que é renderizada em código.",
    context ? `Contexto da história: ${context}` : "",
    "",
    "Já existe pronto (NÃO recrie):",
    builtinSummary(),
    "",
    pieceGuide(),
    "",
    "## Crie estas peças (uma para cada, com o MESMO id e kind)",
    ...reqs.map((r) => `- id "${r.id}", kind ${r.kind}: ${r.description}`),
    fix?.length
      ? ["", "## ATENÇÃO: a tentativa anterior destas peças falhou; refaça corrigindo", ...fix.map((f) => `- ${f.id}: ${f.problems.slice(0, 6).join("; ")}`)].join("\n")
      : "",
    "",
    "Devolva { pieces: [...] } com name (nome curto em português) e description (aparência em 1 frase) em cada peça.",
  ]
    .filter((l) => l !== "")
    .join("\n");
}

// ───────────────────────── validação com renderStill ─────────────────────────

/** Uma cena de teste com a peça (with=true) ou sem ela (o "antes"), no palitinho, 1920x1080. */
export function pieceTestProps(piece: StickPiece, opts: { with: boolean; seconds?: number; preview?: boolean } = { with: true }): VideoProps {
  const fps = 30;
  const frames = fps * 4;
  const stick: StickScene = { setting: "rua", action: "parado", time: "tarde", zombies: 0, props: [], mood: "calmo" };
  if (piece.kind === "cenario") {
    stick.setting = piece.base === "fechado" ? "casa" : "rua";
    // sem a peça = o mesmo cenário novo sem nenhuma forma (só céu/parede e chão)
    const used: StickPiece = opts.with ? piece : { ...piece, far: [], near: [] };
    stick.extra = { setting: piece.id };
    stick.pieces = [used];
  } else if (opts.with) {
    if (piece.kind === "objeto") stick.extra = { props: [piece.id] };
    else if (piece.kind === "personagem") {
      if (piece.role === "ameaca") {
        stick.extra = { threat: piece.id };
        stick.zombies = 2;
      } else stick.extra = { companion: piece.id };
    } else stick.extra = { action: piece.id };
    stick.pieces = [piece];
  }
  if (opts.preview && piece.kind === "personagem" && piece.role === "ameaca") stick.time = "entardecer";
  const scene: RenderScene = {
    index: 0,
    id: "s001",
    chapterIndex: 0,
    chapterTitle: piece.name,
    isChapterStart: true,
    startFrame: 0,
    durationInFrames: frames,
    speechFrames: frames,
    narration: piece.description,
    visual: { type: "stick", searchTerms: [], stick },
    imageUrl: null,
    blurUrl: null,
  };
  return { style: "palitinho", fps, width: 1920, height: 1080, totalFrames: frames, title: piece.name, burnSubtitles: false, scenes: [scene], captions: [] };
}

/** Fração de pixels diferentes entre duas imagens (reduzidas a 240x135, cinza). */
export async function imageDiff(a: string, b: string): Promise<number> {
  const raw = async (f: string) => {
    const out = `${f}.gray`;
    await ffmpeg(["-i", f, "-vf", "scale=240:135,format=gray", "-f", "rawvideo", out]);
    const buf = fs.readFileSync(out);
    fs.rmSync(out, { force: true });
    return buf;
  };
  const [x, y] = await Promise.all([raw(a), raw(b)]);
  const n = Math.min(x.length, y.length);
  let diff = 0;
  for (let i = 0; i < n; i++) if (Math.abs(x[i] - y[i]) > 10) diff++;
  return n ? diff / n : 0;
}

export type StillRenderer = (props: VideoProps, frame: number, output: string, scale: number) => Promise<void>;

/** renderStill do Remotion (bundle em cache). */
export async function remotionStill(): Promise<StillRenderer> {
  const { renderStill, selectComposition } = await import("@remotion/renderer");
  const { getBundle } = await import("./remotion");
  const serveUrl = await getBundle(() => {});
  return async (props, frame, output, scale) => {
    const composition = await selectComposition({ serveUrl, id: "Main", inputProps: props, logLevel: "error" });
    await renderStill({ composition, serveUrl, inputProps: props, frame, output, imageFormat: "png", scale, logLevel: "error", chromiumOptions: { gl: "angle" } });
  };
}

/**
 * Desenha a peça (renderStill) e confere se ela aparece: compara com a mesma cena sem a peça. Sem diferença = a
 * peça não aparece (fora da tela, transparente…); diferença enorme num objeto/personagem = cobre a tela toda.
 * Devolve o motivo da reprovação (ou null) e grava a prévia em `preview`.
 */
export async function checkPiece(piece: StickPiece, still: StillRenderer, workDir: string, preview: string): Promise<string | null> {
  fs.mkdirSync(workDir, { recursive: true });
  const a = path.join(workDir, `${piece.id}-com.png`);
  const b = path.join(workDir, `${piece.id}-sem.png`);
  const frame = 45;
  try {
    await still(pieceTestProps(piece, { with: true }), frame, a, 0.25);
    await still(pieceTestProps(piece, { with: false }), frame, b, 0.25);
  } catch (e) {
    return `não consegui desenhar (${e instanceof Error ? e.message.slice(0, 200) : String(e)})`;
  }
  const d = await imageDiff(a, b);
  const min = piece.kind === "cenario" ? 0.02 : piece.kind === "personagem" ? 0.003 : 0.0006;
  if (d < min) return `a peça quase não aparece na tela (${(d * 100).toFixed(2)}% da imagem mudou); confira posição (coordenadas) e tamanho`;
  if (piece.kind !== "cenario" && d > 0.6) return `a peça cobre a tela quase inteira (${Math.round(d * 100)}%); diminua o tamanho`;
  if (piece.kind === "acao") {
    // a ação precisa mexer: duas poses em tempos diferentes
    const c = path.join(workDir, `${piece.id}-t2.png`);
    try {
      await still(pieceTestProps(piece, { with: true }), frame + Math.max(6, Math.round((piece.period * 30) / 2)), c, 0.25);
      if ((await imageDiff(a, c)) < 0.0008 && piece.loop) return "as poses-chave são quase iguais (o boneco não se mexe)";
    } catch {
      /* a primeira pose já desenhou; segue */
    }
  }
  try {
    await still(pieceTestProps(piece, { with: true, preview: true }), frame, preview, 0.5);
  } catch {
    fs.copyFileSync(a, preview);
  }
  for (const f of [a, b]) fs.rmSync(f, { force: true });
  return null;
}

export type CreateResult = { created: StickPiece[]; failed: { id: string; reason: string }[] };

/**
 * Cria as peças pedidas: 1 chamada ao Claude para todas; cada uma é consertada (zod), desenhada e conferida
 * (renderStill); as que falharem ganham UMA nova chamada com os problemas; o que passar vai para a biblioteca.
 */
export async function createPieces(
  reqs: StickRequest[],
  opts: { context?: string; jobId?: number | null; log?: (m: string, level?: "info" | "warn") => void; ask?: Ask; still?: StillRenderer; checkCancelled?: () => void },
): Promise<CreateResult> {
  const log = opts.log ?? (() => {});
  const ask = opts.ask ?? defaultAsk;
  const created: StickPiece[] = [];
  let pending = reqs.slice(0, MAX_NEW_PIECES);
  let fix: { id: string; problems: string[] }[] | undefined;
  const lastProblem = new Map<string, string>();
  let still = opts.still ?? null;
  fs.mkdirSync(LIBRARY_DIR, { recursive: true });
  const work = path.join(LIBRARY_DIR, "tmp");
  for (let round = 0; round < 2 && pending.length; round++) {
    opts.checkCancelled?.();
    const answer = await ask<PiecesAnswer>({ prompt: piecesPrompt(pending, opts.context ?? "", fix), schema: PiecesAnswerSchema, purpose: "stick-pieces", jobId: opts.jobId ?? null });
    const next: StickRequest[] = [];
    fix = [];
    for (const req of pending) {
      opts.checkCancelled?.();
      const raw = answer.pieces.find((p) => slugify(p.id) === req.id) ?? answer.pieces.find((p) => p.kind === req.kind && !reqs.some((r) => r.id === slugify(p.id)));
      const { piece, problems } = raw ? sanitizePiece(raw, req) : { piece: null, problems: ["o Claude não devolveu esta peça"] };
      let reason = piece ? null : problems.join("; ");
      if (piece) {
        if (!piece.description) piece.description = req.description.slice(0, 300);
        still ??= await remotionStill();
        reason = await checkPiece(piece, still, work, path.join(LIBRARY_DIR, `${piece.id}.png`));
        if (!reason) {
          savePiece(piece, `${piece.id}.png`, opts.jobId ?? null);
          created.push(piece);
          log(`Peça nova na biblioteca: ${PIECE_KIND_LABEL[piece.kind].toLowerCase()} "${piece.name}" (${piece.id})${problems.length ? ` — consertei: ${problems.slice(0, 2).join("; ")}` : ""}.`);
          continue;
        }
      }
      lastProblem.set(req.id, reason!);
      next.push(req);
      fix.push({ id: req.id, problems: [reason!, ...problems].slice(0, 6) });
      log(`Peça "${req.id}" não passou na conferência (${reason})${round === 0 ? "; pedindo uma correção…" : "."}`, "warn");
    }
    pending = next;
  }
  fs.rmSync(work, { recursive: true, force: true });
  return { created, failed: pending.map((r) => ({ id: r.id, reason: lastProblem.get(r.id) ?? "falhou" })) };
}

/** Tudo o que as cenas pedem da biblioteca: ids usados, os que já existem e os pedidos de peça nova. */
export function jobNeeds(file: ScenesFile): { used: string[]; existing: StickPiece[]; toCreate: StickRequest[]; unknown: string[] } {
  const used = [...new Set(file.scenes.flatMap((s) => (s.visual.stick ? extraIds(s.visual.stick.extra) : [])))];
  const existing: StickPiece[] = [];
  const toCreate: StickRequest[] = [];
  const unknown: string[] = [];
  const reqs = new Map((file.stickRequests ?? []).map((r) => [r.id, r]));
  for (const id of used) {
    const lib = getPiece(id);
    if (lib) existing.push(lib.piece);
    else if (reqs.has(id)) toCreate.push(reqs.get(id)!);
    else unknown.push(id);
  }
  return { used, existing, toCreate: toCreate.slice(0, MAX_NEW_PIECES), unknown };
}

/**
 * Etapa Imagens do palitinho: junta as peças que o roteiro usa (biblioteca) e cria as que faltam. Grava a cópia do
 * job em stick-pieces.json. Se o Claude estiver no limite, fica "pending" (a etapa Thumbnail tenta de novo) e as
 * cenas usam o plano B (as peças prontas). Devolve true se alguma peça entrou agora.
 */
export async function resolveJobPieces(
  dir: string,
  opts: { jobId: number; context?: string; log: (m: string, level?: "info" | "warn") => void; paused?: boolean; ask?: Ask; still?: StillRenderer; checkCancelled?: () => void },
): Promise<{ changed: boolean; file: JobPiecesFile | null }> {
  const scenesFile = JSON.parse(fs.readFileSync(path.join(dir, "scenes.json"), "utf8")) as ScenesFile;
  const prevFile = (() => {
    try {
      return JSON.parse(fs.readFileSync(jobPiecesPath(dir), "utf8")) as JobPiecesFile;
    } catch {
      return null;
    }
  })();
  if (prevFile?.status === "done") return { changed: false, file: prevFile };
  const { used, existing, toCreate, unknown } = jobNeeds(scenesFile);
  if (!used.length) return { changed: false, file: null };
  const have = new Map((prevFile?.pieces ?? []).map((p) => [p.id, p]));
  for (const p of existing) if (!have.has(p.id)) have.set(p.id, p);
  const missing = toCreate.filter((r) => !have.has(r.id));
  const failed: JobPiecesFile["failed"] = unknown.map((id) => ({ id, reason: "o roteiro usou um id que não existe e não descreveu a peça" }));
  let status: JobPiecesFile["status"] = "done";
  let note: string | undefined;
  if (missing.length) {
    if (opts.paused) {
      status = "pending";
      note = "Claude no limite do Pro durante a etapa Imagens";
      opts.log(`Biblioteca do palitinho: ${missing.length} peça(s) nova(s) ficam para depois (limite do Pro); as cenas usam as peças prontas por enquanto.`, "warn");
    } else {
      opts.log(`Biblioteca do palitinho: criando ${missing.length} peça(s) nova(s) (${missing.map((m) => m.id).join(", ")})…`);
      try {
        const r = await createPieces(missing, { context: opts.context, jobId: opts.jobId, log: opts.log, ask: opts.ask, still: opts.still, checkCancelled: opts.checkCancelled });
        for (const p of r.created) have.set(p.id, p);
        failed.push(...r.failed);
      } catch (e) {
        opts.checkCancelled?.();
        const msg = e instanceof Error ? e.message : String(e);
        if (e instanceof ClaudeLimitError) {
          status = "pending";
          note = msg;
        } else failed.push(...missing.map((m) => ({ id: m.id, reason: msg.slice(0, 200) })));
        opts.log(`Biblioteca do palitinho: não consegui criar as peças novas (${msg.slice(0, 200)}); as cenas usam as peças prontas.`, "warn");
      }
    }
  }
  const pieces = used.map((id) => have.get(id)).filter((p): p is StickPiece => !!p);
  const file: JobPiecesFile = { status, pieces, failed, ...(note ? { note } : {}) };
  fs.writeFileSync(jobPiecesPath(dir), JSON.stringify(file, null, 2), "utf8");
  if (status === "done") bumpUses(pieces.map((p) => p.id));
  if (pieces.length) opts.log(`Biblioteca do palitinho: ${pieces.length} peça(s) extra(s) no vídeo (${pieces.map((p) => p.id).join(", ")}).`);
  if (failed.length) opts.log(`Sem peça para: ${failed.map((f) => f.id).join(", ")} — essas cenas usam o cenário/ação/personagem pronto mais parecido.`, "warn");
  const changed = pieces.some((p) => !prevFile?.pieces.some((q) => q.id === p.id));
  return { changed, file };
}
