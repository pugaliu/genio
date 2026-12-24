import fs from "node:fs";
import path from "node:path";
import { getAiProvider } from "./aiProvider";
import { codexLoginStatus } from "./codex";
import { kokoroReady, piperVoiceReady } from "./localVoices";
import { studioCatalog, studioReady } from "./studioVoices";
import { findChromeExe } from "./studio/chrome";
import { runCommand } from "./toolEnv";

export type CheckResult = {
  id: string;
  label: string;
  ok: boolean;
  version?: string;
  detail?: string;
  hint?: string; // o que fazer se estiver vermelho (pt-BR)
};

type ToolSpec = {
  id: string;
  label: string;
  command: string;
  versionRegex: RegExp;
  hint: string;
};

const TOOLS: ToolSpec[] = [
  {
    id: "node",
    label: "Node.js",
    command: "node --version",
    versionRegex: /v(\d+\.\d+\.\d+)/,
    hint: "No PowerShell: winget install OpenJS.NodeJS.LTS — depois feche e abra o VS Code.",
  },
  {
    id: "ffmpeg",
    label: "FFmpeg",
    command: "ffmpeg -version",
    versionRegex: /ffmpeg version (\S+)/,
    hint: "No PowerShell: winget install Gyan.FFmpeg — depois feche e abra o VS Code.",
  },
  {
    id: "python",
    label: "Python",
    command: "python --version",
    versionRegex: /Python (\d+\.\d+\.\d+)/,
    hint: "No PowerShell: winget install Python.Python.3.12. Se abrir a Microsoft Store, desative o atalho em Configurações > Aplicativos > Aliases de execução do aplicativo.",
  },
  {
    id: "edge-tts",
    label: "edge-tts (voz)",
    command: "edge-tts --version",
    versionRegex: /edge-tts (\d+\.\d+\.\d+)/,
    hint: "No PowerShell: pip install edge-tts",
  },
];

async function checkTool(spec: ToolSpec): Promise<CheckResult> {
  const r = await runCommand(spec.command);
  const out = `${r.stdout}\n${r.stderr}`;
  const m = out.match(spec.versionRegex);
  if (r.code === 0 && m) {
    return { id: spec.id, label: spec.label, ok: true, version: m[1] };
  }
  return {
    id: spec.id,
    label: spec.label,
    ok: false,
    detail: r.timedOut ? "Não respondeu a tempo." : "Não encontrado.",
    hint: spec.hint,
  };
}

const CLAUDE_CLI: ToolSpec = {
  id: "claude",
  label: "Claude Code CLI",
  command: "claude --version",
  versionRegex: /(\d+\.\d+\.\d+)/,
  hint: "Abra o Guia (🧭 no menu) → Conectar a IA → Instalar. Ou no PowerShell: npm install -g @anthropic-ai/claude-code",
};

// Codex CLI (ChatGPT): instalado e logado com a conta do ChatGPT (não com chave de API, que é paga à parte).
async function checkCodex(): Promise<CheckResult[]> {
  const s = await codexLoginStatus();
  const cli: CheckResult = s.installed
    ? { id: "codex", label: "Codex CLI (ChatGPT)", ok: true, version: s.version ?? "instalado" }
    : { id: "codex", label: "Codex CLI (ChatGPT)", ok: false, detail: "Não encontrado.", hint: "Abra o Guia (🧭 no menu) → Conectar a IA → Instalar. Ou no PowerShell: npm install -g @openai/codex" };
  const base = { id: "codex-login", label: "ChatGPT logado (assinatura)" };
  const login: CheckResult = !s.installed
    ? { ...base, ok: false, detail: "Instale o Codex primeiro." }
    : s.method === "chatgpt"
      ? { ...base, ok: true, version: "conta do ChatGPT" }
      : s.method === "apikey"
        ? { ...base, ok: false, detail: "Logado com chave de API (cobrada à parte).", hint: "No PowerShell: codex logout e depois codex login — escolha “Sign in with ChatGPT”." }
        : { ...base, ok: false, detail: "Não está logado.", hint: "Abra o Guia (🧭) → Conectar a IA → Fazer login, e entre com a sua conta do ChatGPT." };
  return [cli, login];
}

// Vozes do Estúdio (opcionais): as mais naturais; pedem placa NVIDIA com 8 GB.
function checkStudioVoices(): CheckResult {
  const base = { id: "studio-voices", label: "Vozes do Estúdio (as mais naturais, opcional)" };
  if (studioReady()) return { ...base, ok: true, version: `${studioCatalog().length} vozes` };
  return { ...base, ok: false, detail: "Não instaladas. Pedem placa NVIDIA com 8 GB e uns 12 GB de disco.", hint: "Dê dois cliques em Instalar-Vozes.bat na pasta do Gênio." };
}

// Vozes locais (opcionais): modelos Kokoro/Piper em data/models (o instalador baixa).
function checkLocalVoices(): CheckResult {
  const base = { id: "local-voices", label: "Vozes locais (Kokoro/Piper, opcional)" };
  const k = kokoroReady();
  const p = piperVoiceReady("pt_BR-faber-medium");
  if (k || p) return { ...base, ok: true, version: [k && "Kokoro", p && "Piper"].filter(Boolean).join(" + ") };
  return { ...base, ok: false, detail: "Modelos não baixados (as vozes edge-tts funcionam sem eles).", hint: "Rode o instalador de novo: Instalar-Genio.bat" };
}

// Confere se o claude CLI está logado com a assinatura (claude.ai), não com chave de API.
async function checkClaudeLogin(): Promise<CheckResult> {
  const base = { id: "claude-login", label: "Claude logado (assinatura Pro)" };
  const r = await runCommand("claude auth status", 30_000);
  try {
    const status = JSON.parse(r.stdout) as { loggedIn?: boolean; authMethod?: string };
    if (!status.loggedIn) {
      return { ...base, ok: false, detail: "Não está logado.", hint: "No PowerShell rode: claude — e faça login com a conta Pro. Depois /exit." };
    }
    if (status.authMethod !== "claude.ai") {
      return {
        ...base,
        ok: false,
        detail: `Logado via "${status.authMethod}", não pela assinatura.`,
        hint: "O Gênio deve usar só a assinatura Pro. Rode: claude auth logout e depois claude auth login com a conta Pro.",
      };
    }
    return { ...base, ok: true, version: "assinatura claude.ai" };
  } catch {
    return { ...base, ok: false, detail: "Não foi possível ler o status.", hint: "Confira se o Claude Code CLI está instalado." };
  }
}

// Google Chrome instalado (o upload usa o Chrome do dono, não um navegador baixado).
function checkChrome(): CheckResult {
  const base = { id: "chrome", label: "Google Chrome" };
  const exe = findChromeExe();
  if (!exe) return { ...base, ok: false, detail: "Não encontrado.", hint: "Instale o Google Chrome em google.com/chrome." };
  const version = fs.readdirSync(path.dirname(exe)).find((d) => /^\d+\.\d+\.\d+\.\d+$/.test(d));
  return { ...base, ok: true, version: version ?? "instalado" };
}

// Playwright (só a biblioteca: usa o Chrome instalado, não baixa navegador).
function checkPlaywright(): CheckResult {
  const base = { id: "playwright", label: "Playwright (controla o Chrome)" };
  try {
    const pkg = path.join(process.cwd(), "node_modules", "playwright-core", "package.json");
    const v = (JSON.parse(fs.readFileSync(pkg, "utf8")) as { version: string }).version;
    return { ...base, ok: true, version: v };
  } catch {
    return { ...base, ok: false, detail: "Não instalado.", hint: "Na pasta do Gênio, no PowerShell: npm install" };
  }
}

export async function runDependencyChecks(): Promise<CheckResult[]> {
  const ai = getAiProvider() === "codex" ? checkCodex() : Promise.all([checkTool(CLAUDE_CLI), checkClaudeLogin()]);
  const [tools, aiChecks] = await Promise.all([Promise.all(TOOLS.map(checkTool)), ai]);
  return [...tools, ...aiChecks, checkChrome(), checkPlaywright(), checkStudioVoices(), checkLocalVoices()];
}
