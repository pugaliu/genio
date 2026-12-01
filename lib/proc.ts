// Rodar programas externos (ffmpeg, ffprobe, python) sem shell, com timeout e cancelamento.
import { spawn } from "node:child_process";
import { getToolEnv } from "./toolEnv";

export type ProcResult = { code: number | null; stdout: string; stderr: string; timedOut: boolean; error?: string };

export function runProc(
  cmd: string,
  args: string[],
  opts: { timeoutMs?: number; signal?: AbortSignal; onStdoutLine?: (line: string) => void; cwd?: string } = {},
): Promise<ProcResult> {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, { env: getToolEnv(), windowsHide: true, cwd: opts.cwd });
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    let buf = "";
    const timer = opts.timeoutMs
      ? setTimeout(() => {
          timedOut = true;
          child.kill();
        }, opts.timeoutMs)
      : null;
    const onAbort = () => child.kill();
    opts.signal?.addEventListener("abort", onAbort);
    child.stdout.setEncoding("utf8").on("data", (d: string) => {
      if (stdout.length < 2_000_000) stdout += d;
      if (opts.onStdoutLine) {
        buf += d;
        let i: number;
        while ((i = buf.indexOf("\n")) >= 0) {
          opts.onStdoutLine(buf.slice(0, i).trim());
          buf = buf.slice(i + 1);
        }
      }
    });
    child.stderr.setEncoding("utf8").on("data", (d: string) => {
      stderr += d;
      if (stderr.length > 200_000) stderr = stderr.slice(-100_000);
    });
    const done = (r: ProcResult) => {
      if (timer) clearTimeout(timer);
      opts.signal?.removeEventListener("abort", onAbort);
      resolve(r);
    };
    child.on("error", (e) => done({ code: null, stdout, stderr, timedOut, error: e.message }));
    child.on("close", (code) => done({ code, stdout, stderr, timedOut }));
  });
}

/** Roda o ffmpeg e lança erro legível se falhar. */
export async function ffmpeg(args: string[], opts: { timeoutMs?: number; signal?: AbortSignal } = {}) {
  const r = await runProc("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", ...args], {
    timeoutMs: opts.timeoutMs ?? 30 * 60_000,
    signal: opts.signal,
  });
  if (r.code !== 0) {
    if (r.error) throw new Error(`ffmpeg não encontrado (${r.error}). Instale o FFmpeg e coloque no PATH.`);
    throw new Error(`ffmpeg falhou: ${r.stderr.trim().slice(-600) || `código ${r.code}`}`);
  }
  return r;
}

/** Duração de um arquivo de mídia em segundos (ffprobe). */
export async function mediaDuration(file: string): Promise<number> {
  const r = await runProc(
    "ffprobe",
    ["-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", file],
    { timeoutMs: 60_000 },
  );
  const d = parseFloat(r.stdout.trim());
  if (r.code !== 0 || !Number.isFinite(d)) throw new Error(`ffprobe não leu a duração de ${file}: ${r.stderr.trim().slice(-300)}`);
  return d;
}

/** Largura e altura de uma imagem/vídeo (ffprobe). */
export async function mediaSize(file: string): Promise<{ width: number; height: number } | null> {
  const r = await runProc(
    "ffprobe",
    ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0:s=x", file],
    { timeoutMs: 60_000 },
  );
  const m = r.stdout.trim().match(/^(\d+)x(\d+)/);
  return m ? { width: +m[1], height: +m[2] } : null;
}
