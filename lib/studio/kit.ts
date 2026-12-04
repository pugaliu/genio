// Aplica o kit do canal (Fase 15) no YouTube Studio pelo Chrome do canal (mesmo perfil do upload).
// Fluxo: abre o Studio → CONFERE o canal → Personalização: foto do perfil, banner e marca d'água (Enviar → arquivo →
// Concluído) → Informações básicas: descrição ("Sobre") → Publicar (no modo "Revisar antes de agendar" o DONO clica)
// → Conteúdo → Playlists: cria as 3 playlists que ainda não existem (nunca duplica).
// Cada item é independente: se um falhar, avisa e segue com os outros. Screenshots em data/logs/upload/kit-<molde>-<hora>/.
import type { BrowserContext, Page } from "playwright-core";
import path from "node:path";
import { getChannel } from "../channels";
import { applyBlocker, getKit, KIT_FILES, kitDir, setKitApply, type KitApplyResult, type KitItemResult } from "../channelKit";
import { getTemplate } from "../templates";
import { humanPause, log, makeShooter, openProfile, pause } from "./browser";
import { CHANNEL_ID_IN_URL, isVisible, KIT_TEXT, kitSection, kitSel, LOGIN_URL, pageHasText, STUDIO_URL } from "./selectors";

const REVIEW_WAIT_MS = 60 * 60_000; // espera o dono clicar em Publicar por até 1 h

async function waitUntil(fn: () => Promise<boolean> | boolean, timeoutMs: number, everyMs = 1000): Promise<boolean> {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    if (await fn()) return true;
    await pause(everyMs);
  }
  return false;
}

const firstLine = (e: unknown) => (e instanceof Error ? e.message.split("\n")[0] : String(e)).slice(0, 200);

/** Playlists que já deram certo numa aplicação anterior (para nunca criar duas vezes). */
export function playlistsDone(prev: KitApplyResult): Set<string> {
  return new Set((prev.playlists ?? []).filter((x) => x.ok).map((x) => x.title.trim().toLowerCase()));
}

/** Resultado final: success (tudo certo), partial (parte) ou error (nada entrou). */
export function overallStatus(r: KitApplyResult): "success" | "partial" | "error" {
  const items: KitItemResult[] = [r.banner, r.avatar, r.watermark, r.about, ...(r.playlists ?? [])].filter((x): x is KitItemResult => !!x);
  if (!items.length) return "error";
  const ok = items.filter((x) => x.ok).length;
  return ok === items.length ? "success" : ok ? "partial" : "error";
}

/** Envia uma imagem numa seção da Personalização (Enviar/Alterar → arquivo → Concluído). */
async function uploadImage(p: Page, heading: RegExp, file: string, extra?: (p: Page) => Promise<void>): Promise<KitItemResult> {
  try {
    const section = kitSection(p, heading);
    const btn = kitSel.uploadIn(section);
    if (!(await isVisible(btn, 10_000))) return { ok: false, message: "não achei o botão Enviar/Alterar desta seção" };
    await btn.scrollIntoViewIfNeeded();
    const [chooser] = await Promise.all([p.waitForEvent("filechooser", { timeout: 15_000 }), btn.click()]);
    await chooser.setFiles(file);
    await pause(3000);
    if (await pageHasText(p, KIT_TEXT.imageTooBig)) return { ok: false, message: "o Studio recusou o tamanho da imagem" };
    const done = kitSel.dialogDone(p);
    if (await isVisible(done, 30_000)) {
      if (extra) await extra(p).catch(() => {});
      await humanPause();
      await done.click();
      await pause(2500);
    }
    return { ok: true, message: "enviada" };
  } catch (e) {
    for (let i = 0; i < 2; i++) {
      await p.keyboard.press("Escape").catch(() => {});
      await pause(500);
    }
    return { ok: false, message: firstLine(e) };
  }
}

async function openTab(p: Page, name: RegExp): Promise<boolean> {
  const tab = kitSel.tab(p, name);
  if (await isVisible(tab, 5000)) {
    await tab.click();
    await pause(2500);
    return true;
  }
  return false;
}

async function createPlaylist(p: Page, title: string, description: string, review: boolean): Promise<KitItemResult> {
  try {
    let opened = false;
    const btn = kitSel.newPlaylist(p);
    if (await isVisible(btn, 8000)) {
      await btn.click();
      opened = true;
    } else {
      // botão Criar → Nova playlist
      const create = p.getByRole("button", { name: /^(Create|Criar)$/i }).first();
      if (await isVisible(create, 5000)) {
        await create.click();
        await humanPause();
        const item = kitSel.newPlaylistMenu(p);
        if (await isVisible(item, 5000)) {
          await item.click();
          opened = true;
        }
      }
    }
    if (!opened) return { ok: false, message: "não achei o botão “Nova playlist”" };
    const t = kitSel.playlistTitle(p);
    await t.waitFor({ state: "visible", timeout: 15_000 });
    await humanPause();
    await t.fill(title);
    const d = kitSel.playlistDescription(p);
    if (description && (await isVisible(d, 3000))) {
      await humanPause();
      await d.fill(description);
    }
    const vis = kitSel.playlistVisibility(p);
    if (await isVisible(vis, 3000)) {
      await vis.click().catch(() => {});
      await humanPause();
      const pub = kitSel.publicOption(p);
      if (await isVisible(pub, 3000)) await pub.click().catch(() => {});
      else await p.keyboard.press("Escape").catch(() => {});
      await humanPause();
    }
    const create = kitSel.createPlaylist(p);
    if (review) {
      // modo revisão: o dono confere e clica em Criar (o Gênio espera o diálogo fechar)
      const closed = await waitUntil(async () => !(await isVisible(create)), REVIEW_WAIT_MS, 1500);
      return closed ? { ok: true, message: "criada (você confirmou)" } : { ok: false, message: "você não confirmou em 1 h" };
    }
    await humanPause();
    await create.click();
    const closed = await waitUntil(async () => !(await isVisible(create)), 30_000);
    await pause(2000);
    return closed ? { ok: true, message: "criada" } : { ok: false, message: "o diálogo não fechou depois de “Criar”" };
  } catch (e) {
    for (let i = 0; i < 2; i++) {
      await p.keyboard.press("Escape").catch(() => {});
      await pause(500);
    }
    return { ok: false, message: firstLine(e) };
  }
}

export async function applyKit(templateId: number): Promise<void> {
  const fail = (message: string) => {
    setKitApply(templateId, { status: "error", message });
    log(`  [kit ${templateId}] PAROU: ${message}`);
  };
  const blocker = applyBlocker(templateId);
  if (blocker) return fail(blocker);
  const t = getTemplate(templateId)!;
  const ch = getChannel(t.channelId!)!;
  const kit = getKit(templateId)!;
  const dir = kitDir(templateId);
  const review = ch.reviewBeforeSchedule;
  const shooter = makeShooter(`kit-${templateId}-${new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19)}`);
  const prev = kit.apply.result;
  const result: KitApplyResult = {};
  const save = (message: string) => {
    setKitApply(templateId, { status: "running", message, result });
    log(`  [kit ${templateId}] ${message}`);
  };
  setKitApply(templateId, { status: "running", message: "Abrindo o Chrome do canal…", result, screenshotDir: shooter.dir });
  log(`Kit do canal: molde ${templateId} “${t.name}” → canal “${ch.name}” (${ch.ytChannelId}), revisão ${review ? "sim" : "não"}`);

  let context: BrowserContext | null = null;
  let closed = false;
  try {
    let page: Page;
    ({ context, page } = await openProfile(ch.slug));
    context.on("close", () => (closed = true));
    const p = page;

    // 1) Studio + conferência do canal (nunca mexe em canal errado)
    await p.goto(`${STUDIO_URL}/channel/${ch.ytChannelId}`, { waitUntil: "domcontentloaded", timeout: 60_000 });
    await waitUntil(() => CHANNEL_ID_IN_URL.test(p.url()) || LOGIN_URL.test(p.url()), 60_000);
    await shooter.shot(p, "studio");
    if (LOGIN_URL.test(p.url()) || !CHANNEL_ID_IN_URL.test(p.url()))
      return fail(`O perfil do canal “${ch.name}” não está logado no YouTube. Clique em “Conectar canal” na Config e faça o login de novo.`);
    const activeId = CHANNEL_ID_IN_URL.exec(p.url())![1];
    if (activeId !== ch.ytChannelId)
      return fail(`Canal errado aberto no Studio (${activeId}); o molde espera “${ch.ytChannelName ?? ch.name}” (${ch.ytChannelId}). Nada foi alterado.`);
    save(`Canal conferido: ${ch.ytChannelName ?? ch.name} ✓`);
    await humanPause();

    // 2) Personalização → imagens
    save("Abrindo a Personalização do canal…");
    await p.goto(`${STUDIO_URL}/channel/${ch.ytChannelId}/editing/images`, { waitUntil: "domcontentloaded", timeout: 60_000 });
    await pause(5000);
    if (!(await pageHasText(p, KIT_TEXT.bannerSection))) {
      // a tela mudou de nome: tenta as abas
      await openTab(p, KIT_TEXT.brandingTab);
      if (!(await pageHasText(p, KIT_TEXT.bannerSection))) await openTab(p, KIT_TEXT.profileTab);
    }
    await shooter.shot(p, "personalizacao");
    await shooter.aria(p, "personalizacao");

    save("Enviando a foto do perfil…");
    result.avatar = await uploadImage(p, KIT_TEXT.pictureSection, path.join(dir, KIT_FILES.avatar));
    await shooter.shot(p, "foto-perfil");
    save(`Foto do perfil: ${result.avatar.message}. Enviando o banner…`);
    result.banner = await uploadImage(p, KIT_TEXT.bannerSection, path.join(dir, KIT_FILES.banner));
    await shooter.shot(p, "banner");
    save(`Banner: ${result.banner.message}. Enviando a marca d'água…`);
    result.watermark = await uploadImage(p, KIT_TEXT.watermarkSection, path.join(dir, KIT_FILES.watermark), async (pp) => {
      const all = kitSel.watermarkEntireVideo(pp);
      if (await isVisible(all, 3000)) await all.click();
    });
    await shooter.shot(p, "marca-dagua");
    await shooter.aria(p, "imagens-enviadas");

    // 3) Informações básicas → descrição ("Sobre")
    save(`Marca d'água: ${result.watermark.message}. Escrevendo o “Sobre”…`);
    try {
      if (!(await openTab(p, KIT_TEXT.basicInfoTab)) && !(await isVisible(kitSel.descriptionBox(p), 3000))) {
        await p.goto(`${STUDIO_URL}/channel/${ch.ytChannelId}/editing/details`, { waitUntil: "domcontentloaded", timeout: 60_000 });
        await pause(5000);
      }
      const box = kitSel.descriptionBox(p);
      await box.waitFor({ state: "visible", timeout: 15_000 });
      await box.scrollIntoViewIfNeeded();
      await box.click();
      await p.keyboard.press("Control+A");
      await p.keyboard.press("Delete");
      await humanPause();
      await box.fill(kit.spec.about);
      result.about = { ok: true, message: "preenchido" };
    } catch (e) {
      result.about = { ok: false, message: firstLine(e) };
    }
    await shooter.shot(p, "sobre");
    await shooter.aria(p, "sobre");

    // 4) Publicar (no modo revisão quem clica é o dono)
    const changed = [result.avatar, result.banner, result.watermark, result.about].some((x) => x?.ok);
    if (changed) {
      const pub = kitSel.publish(p);
      if (review) {
        save("Tudo preenchido. Confira a janela do Chrome e clique em “Publicar” (o Gênio espera até 1 h).");
        const okClick = await waitUntil(async () => closed || p.isClosed() || !(await pub.isEnabled().catch(() => false)), REVIEW_WAIT_MS, 1500);
        if (closed || p.isClosed()) throw new Error("A janela do Chrome foi fechada antes do Gênio ver o “Publicar”. Confira no Studio o que entrou.");
        if (!okClick) throw new Error("Você não clicou em “Publicar” em 1 hora. Nada foi publicado.");
      } else {
        save("Publicando as mudanças da Personalização…");
        await humanPause();
        await pub.click({ timeout: 15_000 });
        const okPub = await waitUntil(async () => !(await pub.isEnabled().catch(() => false)) || (await pageHasText(p, KIT_TEXT.published)), 60_000, 1500);
        if (!okPub) {
          for (const k of ["avatar", "banner", "watermark", "about"] as const)
            if (result[k]?.ok) result[k] = { ok: false, message: "preenchido, mas não consegui confirmar o “Publicar”" };
        }
      }
      await pause(3000);
      await shooter.shot(p, "publicado");
    }

    // 5) Playlists (as que já existem no canal ou já foram criadas antes ficam de fora)
    save("Abrindo as playlists do canal…");
    await p.goto(`${STUDIO_URL}/channel/${ch.ytChannelId}/content/playlists`, { waitUntil: "domcontentloaded", timeout: 60_000 });
    await pause(5000);
    await shooter.shot(p, "playlists");
    await shooter.aria(p, "playlists");
    const done = playlistsDone(prev);
    result.playlists = [];
    for (const pl of kit.spec.playlists) {
      const body = await p.locator("body").innerText({ timeout: 5000 }).catch(() => "");
      if (done.has(pl.title.trim().toLowerCase()) || body.split("\n").some((l) => l.trim().toLowerCase() === pl.title.trim().toLowerCase())) {
        result.playlists.push({ title: pl.title, ok: true, message: "já existia" });
        continue;
      }
      save(`Criando a playlist “${pl.title}”…${review ? " Confira e clique em “Criar” na janela." : ""}`);
      const r = await createPlaylist(p, pl.title, pl.description, review);
      result.playlists.push({ title: pl.title, ...r });
      await shooter.shot(p, `playlist-${result.playlists.length}`);
      await humanPause();
    }

    const status = overallStatus(result);
    const bad = [
      ...(["avatar", "banner", "watermark", "about"] as const).filter((k) => result[k] && !result[k]!.ok).map((k) => `${{ avatar: "foto", banner: "banner", watermark: "marca d'água", about: "Sobre" }[k]}: ${result[k]!.message}`),
      ...result.playlists.filter((x) => !x.ok).map((x) => `playlist “${x.title}”: ${x.message}`),
    ];
    const message =
      status === "success"
        ? "Kit aplicado no Studio ✓"
        : `${status === "partial" ? "Parte do kit entrou." : "Nada do kit entrou."} Faltou: ${bad.join(" · ")}. Veja os screenshots em ${shooter.dir}.`;
    setKitApply(templateId, { status, message, result, finished: true });
    log(`  [kit ${templateId}] ${message}`);
    await pause(2000);
  } catch (e) {
    const msg = firstLine(e);
    const page = context?.pages()[0];
    if (page && !page.isClosed()) {
      await shooter.shot(page, "erro");
      await shooter.aria(page, "erro");
    }
    const anything = overallStatus(result) !== "error";
    setKitApply(templateId, { status: anything ? "partial" : "error", message: `${msg} (screenshots em ${shooter.dir})`, result, finished: anything });
    log(`  [kit ${templateId}] ERRO: ${msg}`);
  } finally {
    if (context && !closed) await context.close().catch(() => {});
  }
}

