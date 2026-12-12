// Comentário fixado com o link do produto (Fase 13), pelo Chrome do canal (mesmo perfil do upload).
// Fluxo: abre o Studio → CONFERE o canal (nunca comenta com outro canal) → abre o vídeo em youtube.com → se já houver
// um comentário nosso fixado com o link, termina → senão comenta com o texto do vídeo → menu do comentário → Fixar →
// confirma. Screenshots + árvore de acessibilidade em data/logs/upload/comentario-<video>-<hora>/.
// Falhou? Volta para "pendente" e tenta de novo mais tarde (até 3 vezes; lib/pinComment.ts). Nunca em loop.
import type { BrowserContext, Page } from "playwright-core";
import { getChannel } from "../channels";
import { getDb } from "../db";
import { pinBlocker, pinFailed, setPinState } from "../pinComment";
import { getVideo } from "../videos";
import { humanPause, log, makeShooter, openProfile, pause } from "./browser";
import { CHANNEL_ID_IN_URL, COMMENT_TEXT, commentSel, isVisible, LOGIN_URL, pageHasText, STUDIO_URL } from "./selectors";

async function waitUntil(fn: () => Promise<boolean> | boolean, timeoutMs: number, everyMs = 1000): Promise<boolean> {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    if (await fn()) return true;
    await pause(everyMs);
  }
  return false;
}

/** Trecho do comentário usado para achar a nossa conversa na página (1ª linha, sem emoji, até 40 caracteres). */
export function commentSnippet(text: string): string {
  const first = text.split("\n").find((l) => l.replace(/[^\p{L}\p{N}]/gu, "").length >= 4) ?? text;
  return first
    .replace(/[^\p{L}\p{N}\s.,:;!?'"()-]/gu, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 40)
    .trim();
}

export async function pinCommentTask(videoId: number): Promise<void> {
  const v = getVideo(videoId);
  const blocker = pinBlocker(videoId);
  if (!v || blocker) {
    setPinState(videoId, { status: "error", message: blocker ?? "Vídeo não encontrado." });
    return;
  }
  const ch = getChannel(v.channelId!)!;
  const ytId = (getDb().prepare("SELECT youtube_video_id FROM videos WHERE id = ?").get(videoId) as { youtube_video_id: string }).youtube_video_id;
  const text = v.pinComment!.trim();
  const snippet = commentSnippet(text);
  const shooter = makeShooter(`comentario-${videoId}-${new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19)}`);
  const say = (m: string) => {
    setPinState(videoId, { status: "running", message: m });
    log(`  [comentário ${videoId}] ${m}`);
  };
  log(`Comentário fixado: vídeo ${videoId} (${ytId}) → canal “${ch.name}” (${ch.ytChannelId})`);

  let context: BrowserContext | null = null;
  try {
    let page: Page;
    ({ context, page } = await openProfile(ch.slug));
    const p = page;

    // 1) conferência do canal pelo Studio (o mesmo canal fica ativo no youtube.com)
    say("Conferindo o canal no YouTube Studio…");
    await p.goto(`${STUDIO_URL}/channel/${ch.ytChannelId}`, { waitUntil: "domcontentloaded", timeout: 60_000 });
    await waitUntil(() => CHANNEL_ID_IN_URL.test(p.url()) || LOGIN_URL.test(p.url()), 60_000);
    await shooter.shot(p, "studio");
    if (LOGIN_URL.test(p.url()) || !CHANNEL_ID_IN_URL.test(p.url())) {
      setPinState(videoId, { status: "error", message: `O perfil do canal “${ch.name}” não está logado. Clique em “Conectar canal” na Config.` });
      return;
    }
    const active = CHANNEL_ID_IN_URL.exec(p.url())![1];
    if (active !== ch.ytChannelId) {
      setPinState(videoId, { status: "error", message: `Canal errado aberto (${active}); o vídeo é de “${ch.ytChannelName ?? ch.name}”. Nada foi comentado.` });
      return;
    }
    await humanPause();

    // 2) página do vídeo → comentários
    say("Abrindo o vídeo…");
    await p.goto(`https://www.youtube.com/watch?v=${ytId}`, { waitUntil: "domcontentloaded", timeout: 60_000 });
    await pause(5000);
    if (await pageHasText(p, COMMENT_TEXT.unavailable)) throw new Error("O vídeo ainda não está público (ou foi removido).");
    // os comentários só carregam depois de rolar a página
    const ready = await waitUntil(
      async () => {
        await p.mouse.wheel(0, 700).catch(() => {});
        return (await isVisible(commentSel.placeholder(p))) || (await pageHasText(p, COMMENT_TEXT.commentsOff));
      },
      45_000,
      1500,
    );
    await shooter.shot(p, "comentarios");
    await shooter.aria(p, "comentarios");
    if (await pageHasText(p, COMMENT_TEXT.commentsOff)) throw new Error("Os comentários deste vídeo estão desativados.");
    if (!ready) throw new Error("Não achei a caixa de comentário (os comentários não carregaram).");

    // 3) já comentado e fixado? (tentativa anterior que caiu no fim) → não duplica
    const existing = commentSel.thread(p, snippet);
    if (snippet && (await isVisible(existing, 3000))) {
      if (COMMENT_TEXT.pinned.test((await existing.innerText().catch(() => "")) || "")) {
        setPinState(videoId, { status: "done", message: "Comentário com o link já estava fixado ✓" });
        return;
      }
      say("O comentário já existe; fixando…");
    } else {
      say("Escrevendo o comentário…");
      await commentSel.placeholder(p).scrollIntoViewIfNeeded();
      await commentSel.placeholder(p).click();
      const box = commentSel.box(p);
      await box.waitFor({ state: "visible", timeout: 15_000 });
      await box.click();
      const lines = text.split("\n");
      for (let i = 0; i < lines.length; i++) {
        if (i) await p.keyboard.press("Shift+Enter");
        if (lines[i]) await p.keyboard.insertText(lines[i]);
      }
      await humanPause();
      await shooter.shot(p, "texto");
      await commentSel.submit(p).click();
      const posted = await waitUntil(() => isVisible(commentSel.thread(p, snippet)), 30_000, 1500);
      await shooter.shot(p, "comentado");
      if (!posted) throw new Error("Cliquei em Comentar, mas o comentário não apareceu na página.");
    }

    // 4) menu do comentário → Fixar → confirmar
    await humanPause();
    const thread = commentSel.thread(p, snippet);
    await thread.scrollIntoViewIfNeeded();
    await thread.hover().catch(() => {});
    await commentSel.actionMenu(thread).click({ timeout: 15_000 });
    await pause(800);
    await shooter.aria(p, "menu");
    const pin = commentSel.pinItem(p);
    if (!(await isVisible(pin, 5000))) {
      await p.keyboard.press("Escape").catch(() => {});
      throw new Error("Comentei, mas o menu não tem “Fixar” (o Chrome pode estar com outro canal ativo no YouTube). Confira o comentário no vídeo.");
    }
    await pin.click();
    const confirm = commentSel.pinConfirm(p);
    if (await isVisible(confirm, 8000)) {
      await humanPause();
      await confirm.click();
    }
    const pinned = await waitUntil(async () => COMMENT_TEXT.pinned.test((await commentSel.thread(p, snippet).innerText().catch(() => "")) || ""), 20_000, 1500);
    await shooter.shot(p, "fixado");
    if (!pinned) throw new Error("Cliquei em Fixar, mas não vi o “Fixado por”. Confira no vídeo.");
    setPinState(videoId, { status: "done", message: "Comentário com o link publicado e fixado ✓" });
    log(`  [comentário ${videoId}] fixado ✓`);
  } catch (e) {
    const msg = (e instanceof Error ? e.message.split("\n")[0] : String(e)).slice(0, 300);
    log(`  [comentário ${videoId}] ERRO: ${msg}`);
    if (context) {
      const pg = context.pages()[0];
      if (pg && !pg.isClosed()) {
        await shooter.shot(pg, "erro");
        await shooter.aria(pg, "erro");
      }
    }
    pinFailed(videoId, `${msg} (screenshots em ${shooter.dir})`);
  } finally {
    if (context) await context.close().catch(() => {});
  }
}
