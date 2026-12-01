// Abre o Google Chrome INSTALADO do dono com o perfil do canal (janela visível).
// Nada de stealth, fingerprint falso ou proxy: é o Chrome normal, com um perfil próprio por canal.
import fs from "node:fs";
import path from "node:path";
import { chromium, type BrowserContext, type Page } from "playwright-core";
import { profileDir } from "../channels";
import { UPLOAD_LOGS_DIR } from "../paths";
import { STUDIO_LOG } from "./runner";

export async function openProfile(slug: string): Promise<{ context: BrowserContext; page: Page }> {
  const dir = profileDir(slug);
  fs.mkdirSync(dir, { recursive: true });
  let context: BrowserContext;
  try {
    context = await chromium.launchPersistentContext(dir, {
      channel: "chrome",
      headless: false,
      viewport: null, // usa o tamanho da janela
      args: ["--start-maximized"],
      locale: undefined,
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (/ProcessSingleton|profile.*in use|already running|SingletonLock/i.test(msg))
      throw new Error("Esse perfil do Chrome já está aberto em outra janela. Feche a janela do canal e tente de novo.");
    if (/Chromium distribution 'chrome' is not found|not found at/i.test(msg))
      throw new Error("Não achei o Google Chrome instalado. Instale o Chrome (google.com/chrome) e tente de novo.");
    throw e;
  }
  const page = context.pages()[0] ?? (await context.newPage());
  page.setDefaultTimeout(30_000);
  return { context, page };
}

export function log(line: string) {
  const s = `[${new Date().toLocaleString("pt-BR")}] ${line}\n`;
  try {
    fs.mkdirSync(path.dirname(STUDIO_LOG), { recursive: true });
    fs.appendFileSync(STUDIO_LOG, s);
  } catch {}
  process.stdout.write(s);
}

/** Tira screenshot numerado em data/logs/upload/<pasta>/NN-etapa.png (nunca quebra o fluxo). */
export function makeShooter(folder: string) {
  const dir = path.join(UPLOAD_LOGS_DIR, folder);
  fs.mkdirSync(dir, { recursive: true });
  let n = 0;
  return {
    dir,
    async shot(page: Page, step: string) {
      n++;
      const file = path.join(dir, `${String(n).padStart(2, "0")}-${step.replace(/[^\w-]+/g, "_")}.png`);
      try {
        await page.screenshot({ path: file, fullPage: false, timeout: 10_000 });
      } catch {}
      return file;
    },
    /** Árvore de acessibilidade da página (ajuda a corrigir seletores quando o Studio muda). */
    async aria(page: Page, step: string) {
      try {
        const snap = await page.locator("body").ariaSnapshot({ timeout: 10_000 });
        fs.writeFileSync(path.join(dir, `${String(n).padStart(2, "0")}-${step.replace(/[^\w-]+/g, "_")}.aria.yml`), snap);
      } catch {}
    },
  };
}

export const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Pausa "humana" entre ações (sem pressa, sem padrão de robô descontrolado). */
export const humanPause = () => pause(600 + Math.random() * 900);
