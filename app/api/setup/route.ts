// Tela de boas-vindas (primeira vez): qual IA usar, instalar o CLI dela, abrir a janela de login, testar e concluir.
// Só comandos fixos do próprio código (nada vindo do navegador vai para o shell).
import { spawn } from "node:child_process";
import { connection } from "next/server";
import { z } from "zod";
import { AI_PROVIDERS, getAiProvider, setAiProvider, type AiProvider } from "@/lib/aiProvider";
import { ClaudeError, ClaudeLimitError, runClaude } from "@/lib/claude";
import { codexLoginStatus } from "@/lib/codex";
import { getDb } from "@/lib/db";
import { getSetting, setSetting } from "@/lib/settings";
import { getToolEnv, runCommand } from "@/lib/toolEnv";

const ONBOARDING_KEY = "onboarding_done";

type AiState = { installed: boolean; loggedIn: boolean; detail: string; version?: string };

async function claudeState(): Promise<AiState> {
  const v = await runCommand("claude --version", 20_000);
  const version = /(\d+\.\d+\.\d+)/.exec(v.stdout + v.stderr)?.[1];
  if (v.code !== 0 || !version) return { installed: false, loggedIn: false, detail: "Claude Code não instalado." };
  const r = await runCommand("claude auth status", 30_000);
  try {
    const s = JSON.parse(r.stdout) as { loggedIn?: boolean; authMethod?: string; email?: string };
    if (!s.loggedIn) return { installed: true, loggedIn: false, version, detail: "Instalado, falta fazer login." };
    if (s.authMethod !== "claude.ai") return { installed: true, loggedIn: false, version, detail: `Logado por "${s.authMethod}" (pago à parte). Faça login com a assinatura.` };
    return { installed: true, loggedIn: true, version, detail: "Logado com a assinatura do Claude." };
  } catch {
    return { installed: true, loggedIn: false, version, detail: "Instalado, falta fazer login." };
  }
}

async function codexState(): Promise<AiState> {
  const s = await codexLoginStatus();
  if (!s.installed) return { installed: false, loggedIn: false, detail: "Codex CLI não instalado." };
  if (s.method === "chatgpt") return { installed: true, loggedIn: true, version: s.version, detail: "Logado com a conta do ChatGPT." };
  if (s.method === "apikey") return { installed: true, loggedIn: false, version: s.version, detail: "Logado com chave de API (pago à parte). Faça login com a conta do ChatGPT." };
  return { installed: true, loggedIn: false, version: s.version, detail: "Instalado, falta fazer login." };
}

const stateOf = (p: AiProvider) => (p === "codex" ? codexState() : claudeState());

function counts() {
  const db = getDb();
  const n = (sql: string) => (db.prepare(sql).get() as { n: number }).n;
  return {
    templates: n("SELECT COUNT(*) AS n FROM templates"),
    channels: n("SELECT COUNT(*) AS n FROM channels WHERE yt_channel_id IS NOT NULL"),
    jobs: n("SELECT COUNT(*) AS n FROM jobs"),
  };
}

export async function GET(request: Request) {
  await connection();
  const provider = getAiProvider();
  const only = new URL(request.url).searchParams.get("ai");
  const ai = only === "none" ? null : await stateOf(provider);
  return Response.json({
    provider,
    chosen: getSetting("ai_provider") != null,
    done: getSetting(ONBOARDING_KEY) === "1",
    ai,
    youtubeKey: !!getSetting("youtube_api_key"),
    ...counts(),
  });
}

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("provider"), provider: z.enum(["claude", "codex"]) }),
  z.object({ action: z.literal("install") }),
  z.object({ action: z.literal("login") }),
  z.object({ action: z.literal("test") }),
  z.object({ action: z.literal("finish") }),
  z.object({ action: z.literal("reopen") }),
]);

/** Abre uma janela do PowerShell visível rodando o login da IA (o navegador abre para entrar na conta). */
function openLoginWindow(p: AiProvider) {
  const cmd =
    p === "codex"
      ? "Write-Host 'Entre com a sua conta do ChatGPT no navegador que vai abrir (Sign in with ChatGPT).' -ForegroundColor Cyan; codex login; Write-Host ''; Write-Host 'Pronto! Pode fechar esta janela e voltar ao Gênio.' -ForegroundColor Green"
      : "Write-Host 'Entre com a sua conta do Claude (Pro ou Max) no navegador que vai abrir.' -ForegroundColor Cyan; claude auth login; Write-Host ''; Write-Host 'Pronto! Pode fechar esta janela e voltar ao Gênio.' -ForegroundColor Green";
  const child = spawn("cmd.exe", ["/c", "start", "Gênio - login da IA", "powershell.exe", "-NoExit", "-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", cmd], {
    env: getToolEnv(),
    detached: true,
    stdio: "ignore",
    windowsHide: false,
  });
  child.unref();
}

export async function POST(request: Request) {
  const body = Body.safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ error: "Pedido inválido." }, { status: 400 });
  const a = body.data;
  const provider = getAiProvider();

  if (a.action === "provider") {
    setAiProvider(a.provider);
    return Response.json({ provider: a.provider, ai: await stateOf(a.provider) });
  }
  if (a.action === "install") {
    const pkg = AI_PROVIDERS[provider].npmPackage;
    const r = await runCommand(`npm install -g ${pkg}`, 10 * 60_000);
    const ai = await stateOf(provider);
    if (!ai.installed)
      return Response.json({ error: `Não consegui instalar (${(r.stderr || r.stdout).trim().split(/\r?\n/).slice(-3).join(" ") || `código ${r.code}`}).`, ai }, { status: 500 });
    return Response.json({ ai });
  }
  if (a.action === "login") {
    openLoginWindow(provider);
    return Response.json({ ok: true });
  }
  if (a.action === "test") {
    try {
      const r = await runClaude({
        prompt: "Crie exatamente 3 títulos curtos de vídeo para YouTube sobre: curiosidades do fundo do mar. Em português do Brasil, até 60 caracteres cada.",
        schema: z.object({ titles: z.array(z.string().trim().min(3)).length(3) }),
        purpose: "setup-test",
        timeoutMs: 4 * 60_000,
      });
      return Response.json({ titles: r.data.titles, durationMs: r.durationMs, model: r.model });
    } catch (e) {
      const status = e instanceof ClaudeLimitError ? 429 : e instanceof ClaudeError ? 502 : 500;
      return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status });
    }
  }
  if (a.action === "finish") {
    setSetting(ONBOARDING_KEY, "1");
    return Response.json({ ok: true });
  }
  setSetting(ONBOARDING_KEY, null);
  return Response.json({ ok: true });
}
