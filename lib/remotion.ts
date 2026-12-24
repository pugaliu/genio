// Peças do Remotion usadas pelo worker e pelos scripts (só Node): bundle em cache no disco e servidor local de arquivos.
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import type { AddressInfo } from "node:net";
import { DATA_DIR, ROOT_DIR } from "./paths";

// ───────────────────────── servidor local de arquivos (imagens do job → Remotion) ─────────────────────────

const MIME: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".mp3": "audio/mpeg",
};

export function serveDir(root: string): Promise<{ url: string; close: () => void }> {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const rel = decodeURIComponent((req.url ?? "/").split("?")[0]).replace(/^\/+/, "");
      const full = path.resolve(root, rel);
      if (!full.startsWith(path.resolve(root) + path.sep) || !fs.existsSync(full) || !fs.statSync(full).isFile()) {
        res.writeHead(404).end();
        return;
      }
      res.writeHead(200, {
        "Content-Type": MIME[path.extname(full).toLowerCase()] ?? "application/octet-stream",
        "Access-Control-Allow-Origin": "*",
        "Cache-Control": "max-age=3600",
      });
      fs.createReadStream(full).pipe(res);
    });
    server.listen(0, "127.0.0.1", () => {
      const port = (server.address() as AddressInfo).port;
      resolve({ url: `http://127.0.0.1:${port}`, close: () => server.close() });
    });
  });
}

// ───────────────────────── bundle do Remotion ─────────────────────────
// Fica em data/cache/remotion-bundle/<carimbo>/ e é reaproveitado por outros processos (worker, refazer thumbnail
// pela aba Upload). Refeito automaticamente quando algum arquivo de remotion/ muda.

const BUNDLE_ROOT = path.join(DATA_DIR, "cache", "remotion-bundle");
let bundlePromise: Promise<string> | null = null;
let bundleStamp = 0;

/** Data da última alteração em remotion/. */
function remotionStamp(): number {
  let max = 0;
  const walk = (dir: string) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else max = Math.max(max, fs.statSync(p).mtimeMs);
    }
  };
  // public/scenery entra na cópia do bundle (peças dos cenários)
  for (const dir of [path.join(ROOT_DIR, "remotion"), path.join(ROOT_DIR, "public", "scenery")]) {
    try {
      walk(dir);
    } catch {}
  }
  return Math.round(max);
}

async function buildBundle(stamp: number, log: (m: string) => void): Promise<string> {
  const final = path.join(BUNDLE_ROOT, String(stamp));
  if (fs.existsSync(path.join(final, "index.html"))) return final;
  log("Preparando o Remotion (bundle, só quando os estilos mudam)…");
  const { bundle } = await import("@remotion/bundler");
  const tmp = `${final}.tmp-${process.pid}`;
  fs.rmSync(tmp, { recursive: true, force: true });
  await bundle({ entryPoint: path.join(ROOT_DIR, "remotion", "index.ts"), outDir: tmp });
  try {
    fs.renameSync(tmp, final);
  } catch {
    // outro processo terminou primeiro: usa o dele
    fs.rmSync(tmp, { recursive: true, force: true });
    if (!fs.existsSync(path.join(final, "index.html"))) throw new Error("Falha ao preparar o bundle do Remotion.");
  }
  // limpa bundles antigos (mantém só o atual)
  for (const e of fs.readdirSync(BUNDLE_ROOT)) {
    if (e !== String(stamp) && !e.includes(".tmp-")) fs.rmSync(path.join(BUNDLE_ROOT, e), { recursive: true, force: true });
  }
  return final;
}

export function getBundle(log: (m: string) => void): Promise<string> {
  const stamp = remotionStamp();
  if (bundlePromise && stamp !== bundleStamp) {
    log("Os estilos do Remotion mudaram: refazendo o bundle…");
    bundlePromise = null;
  }
  if (!bundlePromise) {
    bundleStamp = stamp;
    fs.mkdirSync(BUNDLE_ROOT, { recursive: true });
    bundlePromise = buildBundle(stamp, log).catch((e) => {
      bundlePromise = null;
      throw e;
    });
  }
  return bundlePromise;
}
