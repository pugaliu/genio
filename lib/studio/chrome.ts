// Localiza o Google Chrome instalado e abre uma janela NORMAL dele (sem automação) com o perfil do canal.
// Usado no "Conectar canal": o login do Google é feito pelo dono num Chrome comum (o Google costuma recusar
// login em navegador controlado por automação). O Gênio só lê os endereços das abas pela porta de depuração local.
import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";

export function findChromeExe(): string | null {
  const candidates = [
    process.env.PROGRAMFILES && path.join(process.env.PROGRAMFILES, "Google", "Chrome", "Application", "chrome.exe"),
    process.env["PROGRAMFILES(X86)"] && path.join(process.env["PROGRAMFILES(X86)"], "Google", "Chrome", "Application", "chrome.exe"),
    process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, "Google", "Chrome", "Application", "chrome.exe"),
  ].filter((x): x is string => !!x);
  return candidates.find((c) => fs.existsSync(c)) ?? null;
}

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.once("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const port = (srv.address() as net.AddressInfo).port;
      srv.close(() => resolve(port));
    });
  });
}

export type PlainChrome = {
  proc: ChildProcess;
  /** URLs das abas abertas (null se o Chrome não respondeu / já fechou). */
  tabUrls: () => Promise<string[] | null>;
  exited: () => boolean;
};

export async function openPlainChrome(profileDir: string, url: string): Promise<PlainChrome> {
  const exe = findChromeExe();
  if (!exe) throw new Error("Não achei o Google Chrome instalado. Instale o Chrome (google.com/chrome) e tente de novo.");
  fs.mkdirSync(profileDir, { recursive: true });
  const port = await freePort();
  const proc = spawn(/*turbopackIgnore: true*/ 
    exe,
    [`--user-data-dir=${profileDir}`, `--remote-debugging-port=${port}`, "--remote-allow-origins=http://127.0.0.1", "--no-first-run", "--no-default-browser-check", "--new-window", url],
    { stdio: "ignore", windowsHide: false },
  );
  let exited = false;
  proc.on("exit", () => (exited = true));
  proc.on("error", () => (exited = true));

  const tabUrls = async (): Promise<string[] | null> => {
    try {
      const r = await fetch(`http://127.0.0.1:${port}/json/list`, { signal: AbortSignal.timeout(3000) });
      const list = (await r.json()) as { type: string; url: string }[];
      return list.filter((t) => t.type === "page").map((t) => t.url);
    } catch {
      return null;
    }
  };
  return { proc, tabUrls, exited: () => exited };
}

/** Nome do canal pela página pública (og:title), sem login e sem gastar cota de API. */
export async function fetchChannelName(ytId: string): Promise<string | null> {
  try {
    const r = await fetch(`https://www.youtube.com/channel/${ytId}`, {
      signal: AbortSignal.timeout(20_000),
      headers: { "Accept-Language": "pt-BR,pt;q=0.9,en;q=0.8", "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Genio" },
    });
    const html = await r.text();
    const m = /<meta property="og:title" content="([^"]*)"/.exec(html);
    return m ? m[1].replace(/&amp;/g, "&").replace(/&#39;/g, "'").replace(/&quot;/g, '"').trim() || null : null;
  } catch {
    return null;
  }
}
