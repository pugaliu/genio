// Motor de IA do Gênio: o próprio Claude Code em modo headless (`claude -p`), usando a assinatura Pro do dono.
// Nada de chave da API da Anthropic — removemos ANTHROPIC_API_KEY do ambiente antes de chamar.
//
// Uso:
//   const { data } = await runClaude({ prompt, schema: z.object({...}), purpose: "script" });
//
// - A resposta é JSON validado com zod (o schema também vai para o CLI via --json-schema).
// - JSON inválido → 1 nova tentativa pedindo correção; depois lança ClaudeError.
// - Limite do Pro atingido → grava a pausa em worker_state (paused_until) e lança ClaudeLimitError.
//   Enquanto a pausa valer, runClaude nem chama o CLI (nunca gasta o limite em loop).
// - Cada chamada vira uma linha em claude_calls + um arquivo em data/logs/claude/.
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { aiLabel, CODEX_MODEL_KEY, getAiProvider } from "./aiProvider";
import { CodexMissingError, runCodexAttempt, stripNulls } from "./codex";
import { getDb } from "./db";
import { CLAUDE_LOGS_DIR, DATA_DIR } from "./paths";
import { getSetting } from "./settings";
import { getToolEnv } from "./toolEnv";

export const DEFAULT_MODEL = "sonnet"; // tarefas fora de um vídeo (ideias, moldes, sons…)

/**
 * Versão do Claude de um vídeo: a escolhida só para ele na Produção ou, se não houver, a do molde (padrão Opus 5.6).
 * SQL direto para não criar import circular com jobs/templates.
 */
export function modelForJob(jobId: number): string | null {
  try {
    const r = getDb()
      .prepare("SELECT COALESCE(j.ai_model, t.ai_model) AS m FROM jobs j LEFT JOIN templates t ON t.id = j.template_id WHERE j.id = ?")
      .get(jobId) as { m: string | null } | undefined;
    return r?.m?.trim() || null;
  } catch {
    return null;
  }
}

/** Opus e Fable pensam mais devagar: o tempo-limite de cada chamada cresce 50%. */
const slowModel = (m: string) => /opus|fable/i.test(m);
const DEFAULT_TIMEOUT_MS = 10 * 60_000;
export const LIMIT_RETRY_MS = 30 * 60_000; // tenta de novo a cada 30 min
const WEB_TOOLS = "WebSearch,WebFetch";

const SYSTEM_PROMPT = [
  "Você é o motor de IA do Gênio, um app pessoal que produz vídeos para o YouTube.",
  "Responda SOMENTE com os dados pedidos, no formato JSON do schema. Sem comentários, sem markdown.",
  "Nunca peça confirmação: decida sozinho com bom senso.",
].join(" ");

export type RunClaudeOptions<T> = {
  prompt: string;
  schema: z.ZodType<T>;
  allowWeb?: boolean;
  model?: string;
  purpose?: string; // ex.: "config-test", "research", "script" (aparece no log)
  jobId?: number | null;
  timeoutMs?: number;
  /**
   * Imagens (JPG/PNG) que o Claude deve ver junto com o prompt. Vão dentro da própria mensagem
   * (--input-format stream-json), numa chamada só, sem ferramentas. Prefira grades (lib/vision.ts) a muitas fotos soltas.
   */
  images?: string[];
};

export type RunClaudeResult<T> = {
  data: T;
  callId: number;
  durationMs: number;
  attempts: number;
  model: string;
  logPath: string;
};

export class ClaudeError extends Error {
  constructor(
    message: string,
    public readonly logPath?: string,
  ) {
    super(message);
    this.name = "ClaudeError";
  }
}

export class ClaudeLimitError extends ClaudeError {
  constructor(
    message: string,
    public readonly pausedUntil: Date,
    logPath?: string,
  ) {
    super(message, logPath);
    this.name = "ClaudeLimitError";
  }
}

// ───────────────────────── pausa por limite do Pro ─────────────────────────

const toSqlTime = (d: Date) => d.toISOString().replace("T", " ").slice(0, 19); // mesmo formato de datetime('now') (UTC)
const fromSqlTime = (s: string) => new Date(s.replace(" ", "T") + "Z");

export type ClaudePause = { until: Date; reason: string | null };

export function getClaudePause(): ClaudePause | null {
  const row = getDb().prepare("SELECT paused_until, pause_reason FROM worker_state WHERE id = 1").get() as
    | { paused_until: string | null; pause_reason: string | null }
    | undefined;
  if (!row?.paused_until) return null;
  const until = fromSqlTime(row.paused_until);
  if (until.getTime() <= Date.now()) return null;
  return { until, reason: row.pause_reason };
}

export function setClaudePause(until: Date, reason: string) {
  getDb()
    .prepare("UPDATE worker_state SET paused_until = ?, pause_reason = ?, updated_at = datetime('now') WHERE id = 1")
    .run(toSqlTime(until), reason);
}

export function clearClaudePause() {
  getDb()
    .prepare("UPDATE worker_state SET paused_until = NULL, pause_reason = NULL, updated_at = datetime('now') WHERE id = 1")
    .run();
}

const LIMIT_RE =
  /usage limit|rate[ _-]?limit|limit reached|hit (your|the) (usage |session |weekly )?limit|out of (extra )?usage|(session|weekly|5-hour) limit|limit (will )?resets?|resets? (at )?\d{1,2}(:\d{2})?\s*(am|pm)|too many requests|\b429\b/i;

export function looksLikeLimit(text: string): boolean {
  return LIMIT_RE.test(text);
}

// Tenta descobrir quando o limite volta. Formatos conhecidos:
//   "Claude AI usage limit reached|1764561600"   (epoch em segundos)
//   "You've hit your limit · resets 3am (America/Sao_Paulo)"
// Sem horário reconhecível → agora + 30 min.
export function parseLimitReset(text: string, now = new Date()): Date {
  const fallback = new Date(now.getTime() + LIMIT_RETRY_MS);
  const maxAhead = now.getTime() + 8 * 24 * 3600_000;
  const ok = (d: Date) => d.getTime() > now.getTime() && d.getTime() < maxAhead;

  const epoch = text.match(/\|(\d{10})\b/);
  if (epoch) {
    const d = new Date(Number(epoch[1]) * 1000 + 60_000);
    if (ok(d)) return d;
  }
  // Codex/ChatGPT: "try again in 2 hours 13 minutes" / "try again in 3 days"
  const rel = text.match(/try again in\s+((?:\d+\s*(?:days?|hours?|hrs?|minutes?|mins?|seconds?|secs?)[\s,]*(?:and\s+)?)+)/i);
  if (rel) {
    let ms = 0;
    for (const m of rel[1].matchAll(/(\d+)\s*(day|hour|hr|minute|min|second|sec)/gi)) {
      const n = Number(m[1]);
      const u = m[2].toLowerCase();
      ms += n * (u === "day" ? 86_400_000 : u === "hour" || u === "hr" ? 3_600_000 : u.startsWith("min") ? 60_000 : 1000);
    }
    const d = new Date(now.getTime() + ms + 60_000);
    if (ms > 0 && ok(d)) return d;
  }
  const clock = text.match(/(?:resets?|try again at)\s+(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)/i);
  if (clock) {
    let h = Number(clock[1]) % 12;
    if (clock[3].toLowerCase() === "pm") h += 12;
    const d = new Date(now);
    d.setHours(h, Number(clock[2] ?? 0) + 1, 0, 0); // +1 min de folga (hora local do PC)
    if (d.getTime() <= now.getTime()) d.setDate(d.getDate() + 1);
    if (ok(d)) return d;
  }
  return fallback;
}

// ───────────────────────── localizar o executável ─────────────────────────

// No Windows o npm instala "claude.cmd", que só roda via cmd.exe — e passar JSON/texto livre pelo cmd.exe
// é frágil (aspas, %, &). Por isso achamos o claude.exe de verdade e chamamos direto, sem shell.
let cachedExe: string | null = null;

export function resolveClaudeExecutable(): string {
  if (cachedExe && fs.existsSync(/*turbopackIgnore: true*/ cachedExe)) return cachedExe;
  const env = getToolEnv();
  const pathVar = Object.entries(env).find(([k]) => k.toLowerCase() === "path")?.[1] ?? "";
  const dirs = pathVar.split(path.delimiter).filter(Boolean);
  if (process.platform !== "win32") {
    for (const d of dirs) if (fs.existsSync(path.join(d, "claude"))) return (cachedExe = path.join(d, "claude"));
    throw new ClaudeError("Claude Code CLI não encontrado no PATH.");
  }
  for (const d of dirs) {
    const exe = path.join(d, "claude.exe");
    if (fs.existsSync(exe)) return (cachedExe = exe);
    const cmd = path.join(d, "claude.cmd");
    if (fs.existsSync(cmd)) {
      const npmExe = path.join(d, "node_modules", "@anthropic-ai", "claude-code", "bin", "claude.exe");
      if (fs.existsSync(npmExe)) return (cachedExe = npmExe);
      // .cmd com outro formato: procura o caminho do .exe dentro dele
      const m = fs.readFileSync(cmd, "utf8").match(/"%dp0%\\?([^"]+\.exe)"/i);
      if (m && fs.existsSync(path.join(d, m[1]))) return (cachedExe = path.join(d, m[1]));
    }
  }
  throw new ClaudeError(
    "Claude Code CLI não encontrado. No PowerShell: npm install -g @anthropic-ai/claude-code (depois feche e abra o terminal).",
  );
}

// ───────────────────────── uma execução do CLI ─────────────────────────

type Envelope = {
  type?: string;
  subtype?: string;
  is_error?: boolean;
  result?: string;
  structured_output?: unknown;
  api_error_status?: number | null;
  usage?: { input_tokens?: number; output_tokens?: number; cache_read_input_tokens?: number; cache_creation_input_tokens?: number };
  duration_ms?: number;
  num_turns?: number;
  session_id?: string;
};

type AttemptLog = {
  attempt: number;
  prompt: string;
  exitCode: number | null;
  timedOut: boolean;
  durationMs: number;
  envelope?: Envelope;
  stdout?: string; // só quando não deu para ler o JSON
  stderr?: string;
  validationError?: string;
};

export function buildArgs(model: string, allowWeb: boolean, jsonSchema: string | null, withImages = false): string[] {
  const args = [
    "-p",
    // com imagens: a mensagem vai como JSON no stdin (texto + imagens) e a saída vem em linhas JSON (a última é o resultado)
    ...(withImages ? ["--input-format", "stream-json", "--output-format", "stream-json", "--verbose"] : ["--output-format", "json"]),
    "--model", model,
    "--no-session-persistence",
    "--permission-mode", "dontAsk", // nada de pedir permissão; o que não está liberado é negado
    "--tools", allowWeb ? WEB_TOOLS : "", // sem web: nenhuma ferramenta (só pensa e responde)
    "--append-system-prompt", SYSTEM_PROMPT,
  ];
  if (allowWeb) args.push("--allowedTools", WEB_TOOLS);
  if (jsonSchema) args.push("--json-schema", jsonSchema);
  return args;
}

function cleanEnv(): NodeJS.ProcessEnv {
  const env = { ...getToolEnv() };
  // Garante que o CLI use a assinatura Pro (login claude.ai), nunca uma chave de API.
  for (const k of ["ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN", "CLAUDECODE", "CLAUDE_CODE_ENTRYPOINT"]) delete env[k];
  return env;
}

function execOnce(
  exe: string,
  args: string[],
  prompt: string,
  timeoutMs: number,
): Promise<{ code: number | null; stdout: string; stderr: string; timedOut: boolean; spawnError?: string }> {
  // Pasta vazia como cwd: o Claude não carrega o CLAUDE.md do projeto (economiza limite).
  const cwd = path.join(DATA_DIR, "claude-workdir");
  fs.mkdirSync(cwd, { recursive: true });
  return new Promise((resolve) => {
    // O prompt vai pelo stdin (sem limite de tamanho da linha de comando do Windows).
    const child = spawn(exe, args, { cwd, env: cleanEnv(), windowsHide: true, stdio: ["pipe", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill();
    }, timeoutMs);
    child.stdout.setEncoding("utf8").on("data", (d: string) => (stdout += d));
    child.stderr.setEncoding("utf8").on("data", (d: string) => (stderr += d));
    child.on("error", (e) => {
      clearTimeout(timer);
      resolve({ code: null, stdout, stderr, timedOut, spawnError: e.message });
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ code, stdout, stderr, timedOut });
    });
    child.stdin.on("error", () => {}); // processo pode morrer antes de ler tudo
    child.stdin.end(prompt, "utf8");
  });
}

function parseEnvelope(stdout: string): Envelope | undefined {
  const trimmed = stdout.trim();
  const candidates = [trimmed, ...trimmed.split(/\r?\n/).reverse()];
  for (const c of candidates) {
    try {
      const v = JSON.parse(c);
      if (v && typeof v === "object" && !Array.isArray(v) && ("result" in v || "is_error" in v || v.type === "result")) return v;
    } catch {
      /* tenta a próxima */
    }
  }
  return undefined;
}

const IMAGE_TYPES: Record<string, string> = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".gif": "image/gif" };

/** Mensagem do usuário com texto + imagens (formato do --input-format stream-json). */
export function imageMessage(prompt: string, images: string[]): string {
  const content: unknown[] = [{ type: "text", text: prompt }];
  for (const file of images) {
    const media = IMAGE_TYPES[path.extname(file).toLowerCase()];
    if (!media) throw new ClaudeError(`Formato de imagem não suportado: ${path.basename(file)}`);
    content.push({ type: "image", source: { type: "base64", media_type: media, data: fs.readFileSync(file).toString("base64") } });
  }
  return JSON.stringify({ type: "user", message: { role: "user", content } }) + "\n";
}

// Extrai JSON de um texto (aceita ```json ... ``` e texto antes/depois).
export function extractJson(text: string): unknown {
  const t = text.trim();
  try {
    return JSON.parse(t);
  } catch {
    /* continua */
  }
  const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) {
    try {
      return JSON.parse(fence[1].trim());
    } catch {
      /* continua */
    }
  }
  const start = t.search(/[[{]/);
  const end = Math.max(t.lastIndexOf("}"), t.lastIndexOf("]"));
  if (start >= 0 && end > start) {
    try {
      return JSON.parse(t.slice(start, end + 1));
    } catch {
      /* continua */
    }
  }
  return undefined;
}

function toJsonSchema(schema: z.ZodType): string | null {
  try {
    const js = z.toJSONSchema(schema) as Record<string, unknown>;
    delete js.$schema;
    return JSON.stringify(js);
  } catch {
    return null; // schema com transformações que não viram JSON Schema: valida só com zod
  }
}

const shortZodError = (e: z.ZodError) =>
  e.issues
    .slice(0, 8)
    .map((i) => `${i.path.join(".") || "(raiz)"}: ${i.message}`)
    .join("; ");

// ───────────────────────── logs ─────────────────────────

function writeLogFile(purpose: string, body: object): string {
  const day = new Date().toISOString().slice(0, 10);
  const dir = path.join(CLAUDE_LOGS_DIR, day);
  fs.mkdirSync(dir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const file = path.join(dir, `${stamp}_${purpose.replace(/[^a-z0-9_-]/gi, "_")}.json`);
  fs.writeFileSync(file, JSON.stringify(body, null, 2), "utf8");
  return file;
}

function recordCall(row: {
  jobId: number | null;
  purpose: string;
  model: string;
  promptChars: number;
  durationMs: number;
  success: boolean;
  rateLimited: boolean;
  error: string | null;
  logPath: string;
  inputTokens: number;
  outputTokens: number;
  attempts: number;
}): number {
  const r = getDb()
    .prepare(
      `INSERT INTO claude_calls
         (job_id, purpose, model, prompt_chars, duration_ms, success, rate_limited, error, log_path, input_tokens, output_tokens, attempts)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      row.jobId,
      row.purpose,
      row.model,
      row.promptChars,
      row.durationMs,
      row.success ? 1 : 0,
      row.rateLimited ? 1 : 0,
      row.error,
      row.logPath,
      row.inputTokens,
      row.outputTokens,
      row.attempts,
    );
  return Number(r.lastInsertRowid);
}

// ───────────────────────── função principal ─────────────────────────

export async function runClaude<T>(opts: RunClaudeOptions<T>): Promise<RunClaudeResult<T>> {
  const jobId = opts.jobId ?? null;
  const model = opts.model ?? (jobId ? modelForJob(jobId) : null) ?? DEFAULT_MODEL;
  const purpose = opts.purpose ?? "geral";
  const allowWeb = opts.allowWeb ?? false;
  const baseTimeout = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const timeoutMs = slowModel(model) ? Math.round(baseTimeout * 1.5) : baseTimeout;

  const provider = getAiProvider();
  const ai = aiLabel(provider);
  const pause = getClaudePause();
  if (pause) {
    throw new ClaudeLimitError(`Limite do ${ai} atingido. A fila está pausada até ${pause.until.toLocaleString("pt-BR")}.`, pause.until);
  }

  const jsonSchema = toJsonSchema(opts.schema);
  const images = opts.images ?? [];
  // Codex (ChatGPT): o modelo é o da Config (vazio = o padrão da conta); os nomes "sonnet"/"opus" são só do Claude.
  const codexModel = provider === "codex" ? getSetting(CODEX_MODEL_KEY)?.trim() || null : null;
  const exe = provider === "claude" ? resolveClaudeExecutable() : "";
  const args = provider === "claude" ? buildArgs(model, allowWeb, jsonSchema, images.length > 0) : [];
  const basePrompt =
    provider === "codex"
      ? [
          SYSTEM_PROMPT,
          "",
          opts.prompt,
          "",
          jsonSchema
            ? `Responda SOMENTE com um JSON válido (sem markdown) que siga este JSON Schema:\n${jsonSchema}`
            : "Responda apenas com um JSON válido, sem markdown.",
        ].join("\n")
      : jsonSchema
        ? opts.prompt
        : `${opts.prompt}\n\nResponda apenas com um JSON válido, sem markdown.`;
  const loggedModel = provider === "codex" ? `codex:${codexModel ?? "padrão"}` : model;
  let codexSchema = true;

  const startedAt = new Date();
  const t0 = Date.now();
  const attempts: AttemptLog[] = [];
  let inputTokens = 0;
  let outputTokens = 0;

  const finish = (outcome: { success: boolean; rateLimited?: boolean; error?: string; data?: unknown; pausedUntil?: Date }) => {
    const durationMs = Date.now() - t0;
    const logPath = writeLogFile(purpose, {
      purpose,
      model: loggedModel,
      allowWeb,
      jobId,
      startedAt: startedAt.toISOString(),
      durationMs,
      success: outcome.success,
      rateLimited: outcome.rateLimited ?? false,
      pausedUntil: outcome.pausedUntil?.toISOString(),
      error: outcome.error,
      jsonSchema: jsonSchema ? JSON.parse(jsonSchema) : null,
      images: images.length ? images : undefined,
      data: outcome.data,
      attempts,
    });
    const callId = recordCall({
      jobId,
      purpose,
      model: loggedModel,
      promptChars: opts.prompt.length,
      durationMs,
      success: outcome.success,
      rateLimited: outcome.rateLimited ?? false,
      error: outcome.error ?? null,
      logPath,
      inputTokens,
      outputTokens,
      attempts: attempts.length,
    });
    return { durationMs, logPath, callId };
  };

  let prompt = basePrompt;
  for (let attempt = 1; attempt <= 2; attempt++) {
    const a0 = Date.now();
    let r: { code: number | null; stdout: string; stderr: string; timedOut: boolean; spawnError?: string };
    let envelope: Envelope | undefined;
    if (provider === "codex") {
      const run = (useSchema: boolean) =>
        runCodexAttempt({ prompt, jsonSchema, images, allowWeb, model: codexModel, timeoutMs, workDir: path.join(DATA_DIR, "claude-workdir"), useSchema });
      let c;
      try {
        c = await run(codexSchema);
        // versão do Codex que recusa o schema: tenta sem (o prompt já descreve o formato e o zod valida)
        if (c.isError && c.usedSchema && /schema/i.test(c.errorText) && !looksLikeLimit(c.errorText)) {
          codexSchema = false;
          c = await run(false);
        }
      } catch (e) {
        if (e instanceof CodexMissingError) {
          const { logPath } = finish({ success: false, error: e.message });
          throw new ClaudeError(e.message, logPath);
        }
        throw e;
      }
      r = { code: c.code, stdout: c.stdout, stderr: c.errorText || c.stderr, timedOut: c.timedOut, spawnError: c.spawnError };
      envelope =
        c.spawnError || c.timedOut
          ? undefined
          : { is_error: c.isError, result: c.isError ? c.errorText || c.text : c.text, usage: { input_tokens: c.inputTokens, output_tokens: c.outputTokens } };
    } else {
      r = await execOnce(exe, args, images.length ? imageMessage(prompt, images) : prompt, timeoutMs);
      envelope = parseEnvelope(r.stdout);
    }
    const log: AttemptLog = {
      attempt,
      prompt,
      exitCode: r.code,
      timedOut: r.timedOut,
      durationMs: Date.now() - a0,
      envelope,
      stdout: envelope ? undefined : r.stdout.slice(0, 20_000),
      stderr: r.stderr ? r.stderr.slice(0, 20_000) : undefined,
    };
    attempts.push(log);
    const u = envelope?.usage;
    inputTokens += (u?.input_tokens ?? 0) + (u?.cache_read_input_tokens ?? 0) + (u?.cache_creation_input_tokens ?? 0);
    outputTokens += u?.output_tokens ?? 0;

    // 1) Falhas do processo/CLI (não é problema de JSON → não adianta repetir)
    const failed = r.spawnError || r.timedOut || !envelope || envelope.is_error;
    if (failed) {
      const text = [envelope?.result, r.stderr, envelope ? "" : r.stdout, r.spawnError].filter(Boolean).join("\n");
      if (envelope?.api_error_status === 429 || looksLikeLimit(text)) {
        const until = parseLimitReset(text);
        const reason = (envelope?.result || text).trim().slice(0, 300) || "Limite de uso atingido";
        setClaudePause(until, reason);
        const msg = `Limite do ${ai} atingido. A fila foi pausada até ${until.toLocaleString("pt-BR")}.`;
        const { logPath } = finish({ success: false, rateLimited: true, error: reason, pausedUntil: until });
        throw new ClaudeLimitError(msg, until, logPath);
      }
      let msg: string;
      if (r.spawnError) msg = `Não consegui iniciar o ${provider === "codex" ? "Codex" : "claude"}: ${r.spawnError}`;
      else if (r.timedOut) msg = `O ${ai} não respondeu em ${Math.round(timeoutMs / 1000)} s.`;
      else if (provider === "codex" && /not logged in|unauthori[sz]ed|401|login|auth/i.test(text))
        msg = "O Codex (ChatGPT) não está logado. Abra o Guia (🧭) → Conectar a IA → Fazer login, e entre com a sua conta do ChatGPT.";
      else if (/not logged in|please run \/login|invalid api key|authentication/i.test(text))
        msg = "O Claude Code não está logado. No PowerShell rode: claude — faça login com a conta Pro e depois /exit.";
      else msg = `O ${ai} devolveu erro: ${text.trim().slice(0, 500) || `código ${r.code}`}`;
      const { logPath } = finish({ success: false, error: msg });
      throw new ClaudeError(msg, logPath);
    }

    // 2) Validação do JSON
    const raw = envelope!.structured_output ?? extractJson(envelope!.result ?? "");
    let parsed = raw === undefined ? null : opts.schema.safeParse(raw);
    // modo strict do Codex manda null no lugar de campo opcional
    if (parsed && !parsed.success && provider === "codex") {
      const alt = opts.schema.safeParse(stripNulls(raw));
      if (alt.success) parsed = alt;
    }
    if (parsed?.success) {
      const done = finish({ success: true, data: parsed.data });
      return { data: parsed.data, callId: done.callId, durationMs: done.durationMs, attempts: attempt, model: loggedModel, logPath: done.logPath };
    }
    log.validationError = parsed ? shortZodError(parsed.error) : "A resposta não tem JSON.";

    // Nova tentativa pedindo correção
    const previous = raw === undefined ? (envelope!.result ?? "").slice(0, 8_000) : JSON.stringify(raw).slice(0, 8_000);
    prompt = [
      basePrompt,
      "",
      "---",
      "ATENÇÃO: sua resposta anterior foi inválida.",
      `Problemas: ${log.validationError}`,
      `Resposta anterior: ${previous}`,
      "Corrija e responda de novo seguindo exatamente o formato pedido.",
    ].join("\n");
  }

  const msg = `O ${ai} respondeu em formato inválido duas vezes (${attempts.at(-1)?.validationError}).`;
  const { logPath } = finish({ success: false, error: msg });
  throw new ClaudeError(msg, logPath);
}

// ───────────────────────── consumo (para a tela Config) ─────────────────────────

export type ClaudeUsageSummary = {
  today: { calls: number; ok: number; failed: number; limited: number; inputTokens: number; outputTokens: number; durationMs: number };
  recent: { id: number; purpose: string; model: string | null; success: number; rate_limited: number; duration_ms: number | null; error: string | null; created_at: string }[];
};

export function getClaudeUsage(): ClaudeUsageSummary {
  const db = getDb();
  const today = db
    .prepare(
      `SELECT COUNT(*) AS calls,
              COALESCE(SUM(success), 0) AS ok,
              COALESCE(SUM(CASE WHEN success = 0 THEN 1 ELSE 0 END), 0) AS failed,
              COALESCE(SUM(rate_limited), 0) AS limited,
              COALESCE(SUM(input_tokens), 0) AS inputTokens,
              COALESCE(SUM(output_tokens), 0) AS outputTokens,
              COALESCE(SUM(duration_ms), 0) AS durationMs
         FROM claude_calls
        WHERE date(created_at, 'localtime') = date('now', 'localtime')`,
    )
    .get() as ClaudeUsageSummary["today"];
  const recent = db
    .prepare(
      `SELECT id, purpose, model, success, rate_limited, duration_ms, error, created_at
         FROM claude_calls ORDER BY id DESC LIMIT 10`,
    )
    .all() as ClaudeUsageSummary["recent"];
  return { today, recent };
}
