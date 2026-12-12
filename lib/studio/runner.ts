// Tarefas do navegador (conectar canal, enviar vídeo) rodam num processo Node separado (scripts/studio.ts),
// em segundo plano, UMA POR VEZ. A trava fica em settings.studio_task ({ pid, kind, targetId, startedAt }).
// Este arquivo NÃO importa o Playwright: é seguro usar nas rotas do Next.
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { ROOT_DIR, UPLOAD_LOGS_DIR } from "../paths";
import { getSetting, setSetting } from "../settings";

export const STUDIO_TASK_KEY = "studio_task";
export const STUDIO_LOG = path.join(UPLOAD_LOGS_DIR, "studio.log");

export type StudioTaskKind = "connect" | "upload" | "analytics" | "kit" | "comment";
export type StudioTask = { pid: number; kind: StudioTaskKind; targetId: number; startedAt: string };

export function pidAlive(pid: number): boolean {
  if (!pid) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === "EPERM";
  }
}

/** Tarefa em andamento (null se nenhuma ou se o processo morreu). */
export function getStudioTask(): StudioTask | null {
  try {
    const t = JSON.parse(getSetting(STUDIO_TASK_KEY) ?? "null") as StudioTask | null;
    if (t && pidAlive(t.pid)) return t;
  } catch {}
  return null;
}

export function setStudioTask(t: StudioTask | null) {
  setSetting(STUDIO_TASK_KEY, t ? JSON.stringify(t) : null);
}

export function busyMessage(t: StudioTask): string {
  if (t.kind === "connect") return "Já tem uma janela do Chrome aberta para conectar um canal. Termine (feche a janela) e tente de novo.";
  if (t.kind === "kit") return "O Gênio está aplicando o kit de um canal no YouTube Studio. Espere terminar e tente de novo.";
  if (t.kind === "comment") return "O Gênio está comentando e fixando o link de um vídeo no YouTube (leva ~1 min). Tente de novo em seguida.";
  if (t.kind === "analytics") return "O Gênio está lendo o Painel dos canais no YouTube Studio (leva ~1 min por canal). Tente de novo em seguida.";
  return "Já tem um upload em andamento. O Gênio faz um upload por vez.";
}

/** Inicia `tsx scripts/studio.ts <kind> <id>` sem janela. */
export function startStudioTask(kind: StudioTaskKind, targetId: number): { ok: true; pid: number } | { ok: false; error: string } {
  const running = getStudioTask();
  if (running) return { ok: false, error: busyMessage(running) };
  const tsxCli = path.join(ROOT_DIR, "node_modules", "tsx", "dist", "cli.mjs");
  const entry = path.join(ROOT_DIR, "scripts", "studio.ts");
  if (!fs.existsSync(tsxCli) || !fs.existsSync(entry)) return { ok: false, error: "Não achei o tsx/scripts/studio.ts. Rode npm install." };
  const env: Record<string, string | undefined> = {};
  for (const [k, v] of Object.entries(process.env)) if (k !== "NODE_ENV" && !k.startsWith("__NEXT") && !k.startsWith("NEXT_")) env[k] = v;
  try {
    fs.mkdirSync(UPLOAD_LOGS_DIR, { recursive: true });
    const child = spawn(process.execPath, [tsxCli, entry, kind, String(targetId)], {
      cwd: ROOT_DIR,
      detached: true,
      stdio: "ignore",
      windowsHide: true,
      env: env as NodeJS.ProcessEnv,
    });
    child.unref();
    const pid = child.pid ?? 0;
    setStudioTask({ pid, kind, targetId, startedAt: new Date().toISOString() });
    return { ok: true, pid };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}
