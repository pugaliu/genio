import { execFileSync, spawn } from "node:child_process";

// No Windows, programas instalados depois que o VS Code/terminal abriu não aparecem no PATH
// do processo. Por isso relemos o PATH do registro (Máquina + Usuário) antes de chamar ferramentas.
let cached: { env: NodeJS.ProcessEnv; at: number } | null = null;

function readRegistryPath(): string | null {
  try {
    const out = execFileSync(
      "powershell.exe",
      [
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        "[Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User')",
      ],
      { encoding: "utf8", timeout: 10_000, windowsHide: true },
    );
    return out.trim() || null;
  } catch {
    return null;
  }
}

export function getToolEnv(): NodeJS.ProcessEnv {
  if (process.platform !== "win32") return process.env;
  if (cached && Date.now() - cached.at < 60_000) return cached.env;

  const env: NodeJS.ProcessEnv = { ...process.env };
  const currentKey = Object.keys(env).find((k) => k.toLowerCase() === "path") ?? "Path";
  const current = env[currentKey] ?? "";
  for (const k of Object.keys(env)) if (k.toLowerCase() === "path") delete env[k];

  const fromRegistry = readRegistryPath();
  const parts = [...(fromRegistry ?? "").split(";"), ...current.split(";")].filter(Boolean);
  env.Path = [...new Set(parts)].join(";");
  env.PYTHONIOENCODING = "utf-8";

  cached = { env, at: Date.now() };
  return env;
}

export type RunResult = { code: number | null; stdout: string; stderr: string; timedOut: boolean; error?: string };

// Roda um comando pelo shell (necessário no Windows para .cmd como claude.cmd/npm.cmd).
// Use só com argumentos fixos do próprio código — nunca com texto vindo de fora.
export function runCommand(command: string, timeoutMs = 20_000): Promise<RunResult> {
  return new Promise((resolve) => {
    const child = spawn(command, { shell: true, env: getToolEnv(), windowsHide: true });
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill();
    }, timeoutMs);
    child.stdout.on("data", (d) => (stdout += d.toString()));
    child.stderr.on("data", (d) => (stderr += d.toString()));
    child.on("error", (e) => {
      clearTimeout(timer);
      resolve({ code: null, stdout, stderr, timedOut, error: e.message });
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ code, stdout, stderr, timedOut });
    });
  });
}
