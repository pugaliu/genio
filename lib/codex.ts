// Motor alternativo: Codex CLI (OpenAI) em modo headless (`codex exec`), com o login da assinatura ChatGPT de quem usa.
// Usado por runClaude (lib/claude.ts) quando a Config escolhe "ChatGPT". Nada de chave de API: OPENAI_API_KEY sai do ambiente.
//
// - Prompt pelo stdin (`codex exec -`), pasta vazia como cwd, sandbox só leitura, sem pedir aprovação.
// - Saída: a última mensagem vai para um arquivo (--output-last-message); os eventos (--json) dão os tokens e os erros.
// - Formato: o JSON Schema vai em --output-schema, convertido para o modo "strict" da OpenAI (todas as chaves obrigatórias,
//   opcionais viram "ou null", sem limites de tamanho). O zod do Gênio continua validando de verdade.
// - Os flags mudam entre versões: o Gênio lê `codex exec --help` uma vez e só usa os que existirem.
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { getToolEnv } from "./toolEnv";

export class CodexMissingError extends Error {}

let cachedCmd: { file: string; pre: string[] } | null = null;

/** Como chamar o Codex sem shell: o binário de verdade, ou node + o script do pacote npm. */
export function resolveCodex(): { file: string; pre: string[] } {
  if (cachedCmd && fs.existsSync(/*turbopackIgnore: true*/ cachedCmd.pre[0] ?? cachedCmd.file)) return cachedCmd;
  const env = getToolEnv();
  const pathVar = Object.entries(env).find(([k]) => k.toLowerCase() === "path")?.[1] ?? "";
  const dirs = pathVar.split(path.delimiter).filter(Boolean);
  if (process.env.APPDATA) dirs.push(path.join(process.env.APPDATA, "npm"));
  for (const d of dirs) {
    const js = path.join(d, "node_modules", "@openai", "codex", "bin", "codex.js");
    if (fs.existsSync(js)) return (cachedCmd = { file: process.execPath, pre: [js] });
    for (const name of process.platform === "win32" ? ["codex.exe"] : ["codex"]) {
      const exe = path.join(/*turbopackIgnore: true*/ d, name);
      if (fs.existsSync(/*turbopackIgnore: true*/ exe)) return (cachedCmd = { file: exe, pre: [] });
    }
  }
  throw new CodexMissingError("Codex CLI não encontrado. Instale pela tela de boas-vindas (ou no PowerShell: npm install -g @openai/codex).");
}

function cleanEnv(): NodeJS.ProcessEnv {
  const env = { ...getToolEnv() };
  for (const k of ["OPENAI_API_KEY", "CODEX_API_KEY", "OPENAI_BASE_URL"]) delete env[k];
  return env;
}

export type RunOut = { code: number | null; stdout: string; stderr: string; timedOut: boolean; spawnError?: string };

export function runCodexRaw(args: string[], stdin: string | null, timeoutMs: number, cwd?: string): Promise<RunOut> {
  const cmd = resolveCodex();
  return new Promise((resolve) => {
    const child = spawn(/*turbopackIgnore: true*/ cmd.file, [...cmd.pre, ...args], { cwd, env: cleanEnv(), windowsHide: true, stdio: ["pipe", "pipe", "pipe"] });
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
    child.stdin.on("error", () => {});
    child.stdin.end(stdin ?? "", "utf8");
  });
}

// ───────────────────────── flags da versão instalada ─────────────────────────

export type CodexCaps = {
  outputSchema: boolean;
  json: boolean;
  lastMessage: boolean;
  image: boolean;
  search: boolean;
  skipGit: boolean;
  sandbox: boolean;
  ephemeral: boolean;
};

let cachedCaps: CodexCaps | null = null;

export function capsFromHelp(help: string): CodexCaps {
  const has = (f: string) => help.includes(f);
  return {
    outputSchema: has("--output-schema"),
    json: has("--json"),
    lastMessage: has("--output-last-message"),
    image: has("--image"),
    search: has("--search"),
    skipGit: has("--skip-git-repo-check"),
    sandbox: has("--sandbox"),
    ephemeral: has("--ephemeral"),
  };
}

export async function codexCaps(): Promise<CodexCaps> {
  if (cachedCaps) return cachedCaps;
  const r = await runCodexRaw(["exec", "--help"], null, 30_000);
  const help = `${r.stdout}\n${r.stderr}`;
  // ajuda vazia (versão muito diferente): supõe a versão atual
  cachedCaps = help.includes("--") ? capsFromHelp(help) : capsFromHelp("--output-schema --json --output-last-message --image --skip-git-repo-check --sandbox");
  return cachedCaps;
}

// ───────────────────────── schema "strict" da OpenAI ─────────────────────────

const DROP_KEYS = new Set([
  "minLength", "maxLength", "minItems", "maxItems", "minimum", "maximum", "exclusiveMinimum", "exclusiveMaximum",
  "pattern", "format", "default", "multipleOf", "uniqueItems", "minProperties", "maxProperties", "$schema", "examples", "title",
]);

function nullable(s: Record<string, unknown>): Record<string, unknown> {
  if (Array.isArray(s.anyOf)) return (s.anyOf as Record<string, unknown>[]).some((x) => x.type === "null") ? s : { ...s, anyOf: [...(s.anyOf as unknown[]), { type: "null" }] };
  if (typeof s.type === "string") return s.type === "null" ? s : { ...s, type: [s.type, "null"], ...(Array.isArray(s.enum) ? { enum: [...(s.enum as unknown[]), null] } : {}) };
  if (Array.isArray(s.type)) return (s.type as string[]).includes("null") ? s : { ...s, type: [...(s.type as string[]), "null"] };
  return { anyOf: [s, { type: "null" }] };
}

/** JSON Schema do zod → formato aceito pelo modo strict (todas as chaves em required, additionalProperties false). */
export function toStrictSchema(input: unknown): unknown {
  if (Array.isArray(input)) return input.map(toStrictSchema);
  if (!input || typeof input !== "object") return input;
  const s: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
    if (DROP_KEYS.has(k)) continue;
    if (k === "oneOf") s.anyOf = toStrictSchema(v);
    else if (k === "properties" || k === "$defs" || k === "definitions") {
      s[k] = Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([pk, pv]) => [pk, toStrictSchema(pv)]));
    } else s[k] = toStrictSchema(v);
  }
  if (s.type === "object" || s.properties) {
    // dicionário livre (z.record): o modo strict não aceita — quem chama manda sem schema
    if (!s.properties && s.additionalProperties && typeof s.additionalProperties === "object") throw new Error("schema com dicionário livre");
    const props = (s.properties ?? {}) as Record<string, Record<string, unknown>>;
    const required = new Set((s.required as string[] | undefined) ?? []);
    for (const k of Object.keys(props)) if (!required.has(k)) props[k] = nullable(props[k]);
    s.properties = props;
    s.required = Object.keys(props);
    s.additionalProperties = false;
    s.type = "object";
  }
  return s;
}

/** Tira os null que o modo strict obriga a mandar no lugar de campos opcionais (o zod espera o campo ausente). */
export function stripNulls(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(stripNulls);
  if (!v || typeof v !== "object") return v;
  const out: Record<string, unknown> = {};
  for (const [k, x] of Object.entries(v as Record<string, unknown>)) if (x !== null) out[k] = stripNulls(x);
  return out;
}

// ───────────────────────── uma chamada ─────────────────────────

export type CodexAttempt = {
  code: number | null;
  timedOut: boolean;
  spawnError?: string;
  isError: boolean;
  text: string; // a última mensagem do Codex (deve ser o JSON)
  errorText: string; // erros lidos dos eventos/stderr
  inputTokens: number;
  outputTokens: number;
  stdout: string;
  stderr: string;
  usedSchema: boolean;
};

export async function runCodexAttempt(opts: {
  prompt: string;
  jsonSchema: string | null;
  images: string[];
  allowWeb: boolean;
  model: string | null;
  timeoutMs: number;
  workDir: string;
  useSchema?: boolean;
}): Promise<CodexAttempt> {
  const caps = await codexCaps();
  fs.mkdirSync(opts.workDir, { recursive: true });
  const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const outFile = path.join(opts.workDir, `codex-out-${stamp}.txt`);
  const schemaFile = path.join(opts.workDir, `codex-schema-${stamp}.json`);

  let usedSchema = false;
  const args = ["exec"];
  if (caps.skipGit) args.push("--skip-git-repo-check");
  if (caps.sandbox) args.push("--sandbox", "read-only");
  if (caps.ephemeral) args.push("--ephemeral");
  if (caps.json) args.push("--json");
  if (caps.lastMessage) args.push("--output-last-message", outFile);
  if (opts.model) args.push("--model", opts.model);
  if (opts.allowWeb) {
    if (caps.search) args.push("--search");
    else args.push("-c", "tools.web_search=true");
  }
  if (opts.jsonSchema && caps.outputSchema && opts.useSchema !== false) {
    try {
      const js = JSON.parse(opts.jsonSchema) as Record<string, unknown>;
      if (js.type === "object") {
        fs.writeFileSync(schemaFile, JSON.stringify(toStrictSchema(js)), "utf8");
        args.push("--output-schema", schemaFile);
        usedSchema = true;
      }
    } catch {
      /* sem schema: o prompt já pede o JSON */
    }
  }
  if (caps.image) for (const img of opts.images) args.push(`--image=${img}`);
  args.push("-"); // prompt pelo stdin

  const r = await runCodexRaw(args, opts.prompt, opts.timeoutMs, opts.workDir);

  let text = "";
  try {
    if (fs.existsSync(outFile)) text = fs.readFileSync(outFile, "utf8");
  } catch {}
  let inputTokens = 0;
  let outputTokens = 0;
  const errors: string[] = [];
  let failed = false;
  for (const line of r.stdout.split(/\r?\n/)) {
    if (!line.trim().startsWith("{")) continue;
    try {
      const ev = JSON.parse(line) as { type?: string; usage?: Record<string, number>; message?: string; error?: { message?: string }; item?: { type?: string; text?: string } };
      if (ev.type === "turn.completed" && ev.usage) {
        inputTokens += (ev.usage.input_tokens ?? 0) + (ev.usage.cached_input_tokens ?? 0);
        outputTokens += ev.usage.output_tokens ?? 0;
      } else if (ev.type === "turn.failed") {
        failed = true;
        if (ev.error?.message) errors.push(ev.error.message);
      } else if (ev.type === "error") {
        failed = true;
        if (ev.message) errors.push(ev.message);
      } else if (ev.type === "item.completed" && ev.item?.type === "agent_message" && ev.item.text && !text) {
        text = ev.item.text;
      }
    } catch {}
  }
  if (!caps.json && !text) text = r.stdout;
  for (const f of [outFile, schemaFile]) fs.rmSync(f, { force: true });

  const errorText = [...errors, r.code !== 0 ? r.stderr.trim().split(/\r?\n/).slice(-6).join("\n") : ""].filter(Boolean).join("\n");
  return {
    code: r.code,
    timedOut: r.timedOut,
    spawnError: r.spawnError,
    isError: failed || (r.code !== 0 && !text.trim()),
    text,
    errorText,
    inputTokens,
    outputTokens,
    stdout: r.stdout,
    stderr: r.stderr,
    usedSchema,
  };
}

/** Login do Codex: "chatgpt" (assinatura), "apikey" (não queremos: é pago à parte) ou null (não logado). */
export async function codexLoginStatus(): Promise<{ installed: boolean; method: "chatgpt" | "apikey" | null; version?: string; raw: string }> {
  try {
    resolveCodex();
  } catch {
    return { installed: false, method: null, raw: "" };
  }
  const [st, ver] = await Promise.all([runCodexRaw(["login", "status"], null, 30_000), runCodexRaw(["--version"], null, 20_000)]);
  const raw = `${st.stdout}\n${st.stderr}`.trim();
  const version = /(\d+\.\d+\.\d+)/.exec(ver.stdout + ver.stderr)?.[1];
  if (/not logged in/i.test(raw) || st.code !== 0) return { installed: true, method: null, version, raw };
  if (/chatgpt/i.test(raw)) return { installed: true, method: "chatgpt", version, raw };
  if (/api key/i.test(raw)) return { installed: true, method: "apikey", version, raw };
  return { installed: true, method: /logged in/i.test(raw) ? "chatgpt" : null, version, raw };
}
