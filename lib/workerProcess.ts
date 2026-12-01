// Liga o worker (npm run worker) em segundo plano, sem janela, quando o dono aperta "Produzir durante a noite"
// e ele ainda não está rodando. O worker grava o log em data/logs/worker.log e se recusa a abrir duas vezes.
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { ROOT_DIR } from "./paths";

export function startWorkerDetached(): { ok: true; pid: number } | { ok: false; error: string } {
  const tsxCli = path.join(ROOT_DIR, "node_modules", "tsx", "dist", "cli.mjs");
  const entry = path.join(ROOT_DIR, "worker", "index.ts");
  if (!fs.existsSync(tsxCli) || !fs.existsSync(entry)) return { ok: false, error: "Não achei o tsx/worker. Rode npm install." };
  // mesmo ambiente do "npm run worker" no terminal (sem as variáveis que o Next injeta)
  const env: Record<string, string | undefined> = {};
  for (const [k, v] of Object.entries(process.env)) if (k !== "NODE_ENV" && !k.startsWith("__NEXT") && !k.startsWith("NEXT_")) env[k] = v;
  try {
    const child = spawn(process.execPath, [tsxCli, entry], {
      cwd: ROOT_DIR,
      detached: true,
      stdio: "ignore",
      windowsHide: true,
      env: env as NodeJS.ProcessEnv,
    });
    child.unref();
    return { ok: true, pid: child.pid ?? 0 };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}
