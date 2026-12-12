// Upload de UM vídeo pelo YouTube Studio no Chrome do dono (perfil do canal).
// Fluxo: abre o Studio → CONFERE o canal → Enviar vídeo → título, descrição, thumbnail, "não é para crianças",
// tags, conteúdo alterado/sintético → Próxima (Elementos: legenda .srt se o molde pedir) → Próxima ×2 → visibilidade (Agendar com data/hora, ou Privado/Não listado/Público)
// → espera o envio chegar a 100% → (modo revisão) espera o DONO clicar no botão final, ou clica sozinho.
// Screenshot a cada etapa em data/logs/upload/<id>-video<id>/. Qualquer erro: para, guarda screenshot, "precisa de atenção".
import fs from "node:fs";
import path from "node:path";
import type { BrowserContext, Page } from "playwright-core";
import { getChannel, isDailyBlocked, setDailyBlock } from "../channels";
import { getDb } from "../db";
import { jobDir } from "../jobs";
import { getVideo } from "../videos";
import { productLinkFor } from "../metadataCompose";
import { schedulePinAfterUpload } from "../pinComment";
import { retagProductLinks } from "../productLinks";
import { getTemplate } from "../templates";
import { humanPause, log, makeShooter, openProfile, pause } from "./browser";
import { CHANNEL_ID_IN_URL, isVisible, LOGIN_URL, pageHasText, sel, STUDIO_URL, TEXT } from "./selectors";
import { getUpload, setVideoUploadState, updateUpload } from "./uploads";

const REVIEW_WAIT_MS = 2 * 3600_000; // espera o dono confirmar por até 2 h
const UPLOAD_WAIT_MS = 4 * 3600_000; // envio de arquivo grande: até 4 h

class StopError extends Error {
  constructor(
    message: string,
    public readonly kind: "attention" | "daily_limit" = "attention",
  ) {
    super(message);
  }
}

async function waitUntil(fn: () => Promise<boolean> | boolean, timeoutMs: number, everyMs = 1000): Promise<boolean> {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    if (await fn()) return true;
    await pause(everyMs);
  }
  return false;
}

/** Data e hora como o Studio mostra no idioma da página (ex.: "2 de dez. de 2026" / "Dec 2, 2026", "10:00" / "10:00 AM"). */
export function studioDateTime(iso: string, lang: string): { date: string; time: string } {
  const d = new Date(iso);
  const clean = (s: string) => s.replace(/[  ]/g, " ");
  const locale = lang || "en-US";
  return {
    date: clean(new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(d)),
    time: clean(new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit" }).format(d)),
  };
}

const youtubeIdFromUrl = (u: string) => /youtu\.be\/([\w-]{11})/.exec(u)?.[1] ?? /[?&]v=([\w-]{11})/.exec(u)?.[1] ?? /shorts\/([\w-]{11})/.exec(u)?.[1] ?? null;

/** O molde pede para enviar o .srt? (coluna caption_style = JSON { style, uploadSrt }) */
export function wantsSrtUpload(captionStyleJson: string | null): boolean {
  if (!captionStyleJson) return false;
  try {
    return !!(JSON.parse(captionStyleJson) as { uploadSrt?: boolean }).uploadSrt;
  } catch {
    return false;
  }
}

/** Nome do idioma como o Studio mostra (pt e en), para achar na lista. Ex.: pt-BR → /português \(brasil\)|portuguese \(brazil\)/i */
export function languageNameRegex(code: string, uiLang: string): RegExp {
  const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const names = new Set<string>();
  for (const ui of [uiLang, "pt-BR", "en-US"]) {
    try {
      // "Brazilian Portuguese" (dialeto) e "Portuguese (Brazil)" (padrão): o Studio usa um ou outro
      for (const languageDisplay of ["standard", "dialect"] as const) {
        const n = new Intl.DisplayNames([ui], { type: "language", languageDisplay }).of(code);
        if (n) names.add(n);
      }
    } catch {
      /* idioma da interface desconhecido */
    }
  }
  return new RegExp(`^\\s*(${[...names].map(esc).join("|")})\\s*$`, "i");
}

/**
 * "Elementos do vídeo" → Adicionar legendas → (idioma do vídeo, se o Studio pedir) → Enviar arquivo → Com marcação de
 * tempo → Continuar → escolhe o .srt → Concluído. Devolve null se deu certo ou o aviso (nunca lança: o vídeo segue).
 */
async function addSubtitles(p: Page, srt: string, language: string, uiLang: string): Promise<string | null> {
  try {
    const add = sel.subtitlesAddButton(p);
    if (!(await isVisible(add, 10_000))) return "Não achei “Adicionar legendas” no passo Elementos do vídeo; a legenda não foi enviada.";
    await add.scrollIntoViewIfNeeded();
    await add.click();
    await humanPause();
    // o Studio pede o idioma do vídeo antes da primeira legenda
    if (await pageHasText(p, TEXT.subtitlesLanguagePrompt)) {
      const dd = sel.languageDropdown(p);
      if (await isVisible(dd, 5000)) {
        await dd.click();
        await humanPause();
        await sel.languageOption(p, languageNameRegex(language, uiLang)).click({ timeout: 10_000 });
        await humanPause();
      }
      await sel.dialogButton(p, TEXT.confirm).click({ timeout: 10_000 });
      await humanPause();
    }
    await sel.subtitlesUploadFile(p).click({ timeout: 15_000 });
    await humanPause();
    const timing = sel.subtitlesWithTiming(p);
    if (await isVisible(timing, 5000)) await timing.click();
    const [chooser] = await Promise.all([p.waitForEvent("filechooser", { timeout: 15_000 }), sel.dialogButton(p, TEXT.continue).click({ timeout: 10_000 })]);
    await chooser.setFiles(srt);
    await pause(4000);
    await sel.dialogButton(p, TEXT.subtitlesDone).click({ timeout: 30_000 });
    await pause(2500);
    return null;
  } catch (e) {
    // fecha o que tiver ficado aberto para o assistente continuar
    for (let i = 0; i < 2; i++) {
      await p.keyboard.press("Escape").catch(() => {});
      await pause(600);
    }
    const close = sel.dialogButton(p, TEXT.close);
    if (await pageHasText(p, TEXT.subtitlesWithTiming)) await close.click({ timeout: 3000 }).catch(() => {});
    return `Não consegui enviar a legenda .srt (${e instanceof Error ? e.message.split("\n")[0] : e}). Dá para enviar depois no Studio → Legendas.`;
  }
}

export async function uploadVideo(uploadId: number): Promise<void> {
  const up = getUpload(uploadId);
  if (!up) throw new Error(`Upload ${uploadId} não existe.`);
  const video = getVideo(up.videoId);
  const ch = up.channelId ? getChannel(up.channelId) : null;
  const shooter = makeShooter(`${up.id}-video${up.videoId}`);
  updateUpload(up.id, { screenshotDir: shooter.dir });

  const step = (name: string, message: string) => {
    updateUpload(up.id, { step: name, message });
    log(`  [upload ${up.id}] ${name}: ${message}`);
  };
  const fail = (message: string, kind: "error" | "aborted" = "error") => {
    updateUpload(up.id, { status: kind, error: message, message });
    setVideoUploadState(up.videoId, "needs_attention", { error: message });
    log(`  [upload ${up.id}] PAROU: ${message}`);
  };

  // ── conferências antes de abrir o Chrome ──
  if (!video) return fail("Vídeo não encontrado.");
  if (!ch) return fail("Canal não encontrado.");
  if (!ch.ytChannelId) return fail(`O canal “${ch.name}” ainda não foi conectado. Clique em “Conectar canal” na Config.`);
  if (isDailyBlocked(ch)) return fail(`O YouTube avisou limite diário de uploads neste canal. Tente depois de ${new Date(ch.dailyUploadBlockedUntil!).toLocaleString("pt-BR")}.`);
  if (!video.videoPath || !fs.existsSync(video.videoPath)) return fail("Arquivo video.mp4 não encontrado.");
  if (!video.title?.trim()) return fail("O vídeo está sem título.");
  if (up.visibility === "scheduled" && (!up.scheduledAt || new Date(up.scheduledAt).getTime() < Date.now() + 10 * 60_000))
    return fail("A data/hora do agendamento precisa ser pelo menos 15 minutos no futuro.");

  const tpl = getDb()
    .prepare("SELECT t.id, t.synthetic_content, t.caption_style, t.language FROM jobs j JOIN templates t ON t.id = j.template_id WHERE j.id = ?")
    .get(video.jobId) as { id: number; synthetic_content: number; caption_style: string | null; language: string } | undefined;
  // link do produto com o utm do canal de DESTINO (Fase 13): a descrição foi montada com o canal do molde
  const template = tpl ? getTemplate(tpl.id) : null;
  const description =
    template?.productUrl && video.jobId
      ? retagProductLinks(video.description ?? "", template.productUrl, productLinkFor(template, jobDir(video.jobId), "descricao", ch.slug))
      : (video.description ?? "");
  const synthetic = !!tpl?.synthetic_content;
  const srtFile = video.jobId ? path.join(jobDir(video.jobId), "subtitles.srt") : "";
  const wantSrt = !!srtFile && wantsSrtUpload(tpl?.caption_style ?? null) && fs.existsSync(srtFile);

  log(`Upload ${up.id}: vídeo ${video.id} “${video.title}” → canal “${ch.name}” (${ch.ytChannelId}), ${up.visibility}${up.scheduledAt ? ` ${up.scheduledAt}` : ""}, revisão ${up.review ? "sim" : "não"}`);

  let context: BrowserContext | null = null;
  let page: Page | null = null;
  let closed = false;
  let finished = false; // o botão final já foi clicado (pelo Gênio ou pelo dono)
  let attached = false; // o arquivo já foi anexado no Studio (aí vale deixar a janela aberta se der erro)
  let thumbWarning: string | null = null; // miniatura não entrou (o dono resolve na revisão)
  let srtWarning: string | null = null; // legenda .srt não entrou (não impede o envio: dá para pôr depois no Studio)
  try {
    step("abrir", "Abrindo o Chrome do canal…");
    ({ context, page } = await openProfile(ch.slug));
    context.on("close", () => (closed = true));
    const p = page;
    const alive = () => !closed && !p.isClosed();
    const checkLimit = async () => {
      if (await pageHasText(p, TEXT.dailyLimit)) throw new StopError("O YouTube Studio mostrou o aviso de limite diário de uploads deste canal.", "daily_limit");
    };

    // 1) Studio + conferência do canal
    step("studio", "Abrindo o YouTube Studio…");
    await p.goto(STUDIO_URL, { waitUntil: "domcontentloaded", timeout: 60_000 });
    await waitUntil(() => CHANNEL_ID_IN_URL.test(p.url()) || LOGIN_URL.test(p.url()), 60_000);
    await shooter.shot(p, "studio");
    if (LOGIN_URL.test(p.url()) || !CHANNEL_ID_IN_URL.test(p.url()))
      throw new StopError(`O perfil do canal “${ch.name}” não está logado no YouTube. Clique em “Conectar canal” na Config e faça o login de novo.`);
    const activeId = CHANNEL_ID_IN_URL.exec(p.url())![1];
    if (activeId !== ch.ytChannelId)
      throw new StopError(
        `Canal errado aberto no Studio (${activeId}); o molde espera “${ch.ytChannelName ?? ch.name}” (${ch.ytChannelId}). Nada foi enviado. Troque de canal pelo “Conectar canal” e tente de novo.`,
      );
    step("canal-ok", `Canal conferido: ${ch.ytChannelName ?? ch.name} ✓`);
    await humanPause();

    // 2) diálogo de envio + arquivo
    step("enviar", "Abrindo “Enviar vídeos” e anexando o arquivo…");
    // botão Criar → Enviar vídeos (o atalho ?d=ud na URL não abre mais o diálogo)
    await sel.createButton(p).click();
    await humanPause();
    await sel.uploadMenuItem(p).click();
    const input = sel.videoFileInput(p);
    await input.waitFor({ state: "attached", timeout: 30_000 });
    await shooter.shot(p, "dialogo-envio");
    await checkLimit();
    await input.setInputFiles(video.videoPath);
    attached = true;
    const title = sel.titleBox(p);
    await title.waitFor({ state: "visible", timeout: 120_000 });
    await checkLimit();
    await shooter.shot(p, "arquivo-anexado");

    // 3) detalhes — na ordem do Studio: título → miniatura → descrição → "não é para crianças" → (Mostrar mais) → Avançar
    step("titulo", "Preenchendo o título…");
    await humanPause();
    await title.fill(video.title.trim());
    await humanPause();

    if (video.thumbnailPath && fs.existsSync(video.thumbnailPath)) {
      step("miniatura", "Adicionando a miniatura (Miniatura → Enviar arquivo)…");
      try {
        const btn = sel.thumbnailUploadButton(p);
        await btn.scrollIntoViewIfNeeded({ timeout: 15_000 });
        // clica em "Enviar arquivo" e escolhe o arquivo na janela que abre
        const [chooser] = await Promise.all([p.waitForEvent("filechooser", { timeout: 15_000 }), btn.click()]);
        await chooser.setFiles(video.thumbnailPath);
        await pause(4000);
        if (await pageHasText(p, TEXT.thumbnailNeedsVerify)) thumbWarning = "O canal precisa verificar o telefone para usar miniatura personalizada.";
        else if (await isVisible(sel.thumbnailPreview(p), 8000)) log("  miniatura adicionada ✓");
        else log("  miniatura enviada (não consegui confirmar a imagem na tela — confira no screenshot)");
      } catch (e) {
        thumbWarning = `Não consegui adicionar a miniatura (${e instanceof Error ? e.message.split("\n")[0] : e}).`;
      }
      if (thumbWarning) log(`  aviso: ${thumbWarning}`);
      await shooter.shot(p, "miniatura");
      await shooter.aria(p, "miniatura");
    }

    step("descricao", "Preenchendo a descrição…");
    const desc = sel.descriptionBox(p);
    await desc.scrollIntoViewIfNeeded();
    await desc.fill(description);
    await humanPause();

    step("criancas", "Marcando “não é conteúdo para crianças”…");
    const kids = sel.notForKids(p);
    await kids.scrollIntoViewIfNeeded();
    await kids.click();
    await humanPause();

    step("mais", "Abrindo “Mostrar mais” (tags e conteúdo alterado)…");
    const more = sel.showMore(p);
    if (await isVisible(more, 5000)) {
      await more.scrollIntoViewIfNeeded();
      await more.click();
      await humanPause();
    }
    const altered = sel.altered(p, synthetic);
    if (await isVisible(altered, 5000)) {
      await altered.scrollIntoViewIfNeeded();
      await altered.click();
      log(`  conteúdo alterado/sintético: ${synthetic ? "SIM" : "não"}`);
    } else log("  aviso: não achei a pergunta de conteúdo alterado/sintético");
    await humanPause();

    if (video.tags.length) {
      step("tags", `Adicionando ${video.tags.length} tags…`);
      const tags = sel.tagsInput(p);
      if (await isVisible(tags, 5000)) {
        await tags.scrollIntoViewIfNeeded();
        await tags.click();
        await tags.pressSequentially(video.tags.join(",") + ",", { delay: 15 });
        await tags.press("Enter");
      } else log("  aviso: não achei o campo de tags");
    }
    await shooter.shot(p, "detalhes-preenchidos");
    await shooter.aria(p, "detalhes-preenchidos");

    // 4) Próxima ×3 (Elementos do vídeo → Verificações → Visibilidade)
    const lang0 = await p.evaluate(() => document.documentElement.lang || navigator.language).catch(() => "pt-BR");
    for (const name of ["elementos", "verificacoes", "visibilidade"]) {
      step(name, "Avançando…");
      await sel.nextButton(p).click();
      await pause(1500);
      await checkLimit();
      await shooter.shot(p, name);
      if (name === "elementos" && wantSrt) {
        step("legenda", "Enviando a legenda (.srt) — Adicionar legendas → Enviar arquivo…");
        srtWarning = await addSubtitles(p, srtFile, tpl!.language, lang0);
        if (srtWarning) log(`  aviso: ${srtWarning}`);
        else log("  legenda .srt enviada ✓");
        await shooter.shot(p, "legenda");
        await shooter.aria(p, "legenda");
      }
    }

    // 5) visibilidade
    const lang = await p.evaluate(() => document.documentElement.lang || navigator.language);
    let dateWarning: string | null = null;
    if (up.visibility === "scheduled") {
      const { date, time } = studioDateTime(up.scheduledAt!, lang);
      step("agendar", `Agendando para ${date} ${time}…`);
      await sel.scheduleExpand(p).click();
      await humanPause();
      await sel.dateTrigger(p).click();
      const di = sel.dateInput(p);
      await di.waitFor({ state: "visible", timeout: 10_000 });
      await di.fill(date);
      await di.press("Enter");
      await humanPause();
      const ti = sel.timeInput(p);
      await ti.click();
      await ti.fill(time);
      await ti.press("Enter");
      await humanPause();
      // confere o que ficou na tela
      const shownDate = ((await sel.dateTrigger(p).innerText().catch(() => "")) || "").replace(/[  ]/g, " ").trim();
      const shownTime = ((await ti.inputValue().catch(() => "")) || "").replace(/[  ]/g, " ").trim();
      if (!shownDate.includes(date) || shownTime !== time)
        dateWarning = `A data/hora na tela ficou “${shownDate} ${shownTime}”, esperado “${date} ${time}”.`;
    } else {
      const v = up.visibility === "public" ? "PUBLIC" : up.visibility === "unlisted" ? "UNLISTED" : "PRIVATE";
      step("visibilidade", `Marcando ${up.visibility === "public" ? "Público" : up.visibility === "unlisted" ? "Não listado" : "Privado"}…`);
      await sel.visibilityRadio(p, v).click();
      await humanPause();
    }
    await shooter.shot(p, "visibilidade-escolhida");
    await shooter.aria(p, "visibilidade-escolhida");
    if (dateWarning && !up.review) throw new StopError(`${dateWarning} Nada foi agendado.`);
    if (thumbWarning && !up.review) throw new StopError(`${thumbWarning} Nada foi publicado.`);

    // 6) link do vídeo (aparece no painel do diálogo)
    let link: string | null = null;
    await waitUntil(async () => {
      link = await sel.videoLink(p).getAttribute("href").catch(() => null);
      return !!link;
    }, 60_000);
    if (link) updateUpload(up.id, { youtubeUrl: link });

    // 7) espera o arquivo terminar de subir (fechar a janela antes cancelaria o envio)
    step("enviando", "Enviando o arquivo para o YouTube…");
    const uploaded = await waitUntil(
      async () => {
        if (!alive()) return true;
        const body = await p.locator("body").innerText({ timeout: 5000 }).catch(() => "");
        const m = TEXT.uploading.exec(body);
        if (m) {
          updateUpload(up.id, { message: `Enviando o arquivo: ${m[0].match(/\d+\s*%/)?.[0] ?? ""}` });
          return false;
        }
        return true;
      },
      UPLOAD_WAIT_MS,
      3000,
    );
    if (!alive()) throw new StopError("A janela do Chrome foi fechada durante o envio. Nada foi agendado.");
    if (!uploaded) throw new StopError("O envio do arquivo demorou mais de 4 horas.");
    await checkLimit();
    await shooter.shot(p, "envio-concluido");

    // 8) botão final
    const done = sel.doneButton(p);
    const finalLabel = up.visibility === "scheduled" ? "Programar" : up.visibility === "private" ? "Salvar" : "Publicar";
    if (up.review) {
      setVideoUploadState(up.videoId, "awaiting_review");
      step(
        "revisao",
        `${dateWarning ? `⚠ ${dateWarning} Corrija na janela. ` : ""}${thumbWarning ? `⚠ ${thumbWarning} Adicione a miniatura à mão na janela. ` : ""}${srtWarning ? `⚠ ${srtWarning} ` : ""}Tudo preenchido. Confira a janela do Chrome e clique em “${finalLabel}” quando estiver tudo certo. (O Gênio espera até 2 h.)`,
      );
      const ok = await waitUntil(async () => !alive() || !(await isVisible(done)), REVIEW_WAIT_MS, 1500);
      if (!alive()) {
        // a janela fechou: pode ter sido depois do clique (raro) ou sem confirmar
        throw new StopError("A janela do Chrome foi fechada sem o Gênio ver a confirmação. Confira no YouTube Studio se o vídeo foi salvo/agendado.");
      }
      if (!ok) throw new StopError("Você não confirmou em 2 horas. Nada foi agendado; a janela foi fechada.");
      finished = true;
    } else {
      step("confirmar", `Clicando em “${finalLabel}”…`);
      await humanPause();
      await done.click();
      finished = true;
      await waitUntil(async () => !(await isVisible(done)), 60_000);
    }
    await pause(4000);
    await shooter.shot(p, "final");
    await checkLimit();

    // pega o link de novo se ainda não tinha (diálogo "Vídeo programado/publicado")
    if (!link) link = await sel.videoLink(p).getAttribute("href").catch(() => null);
    const finalStatus = up.visibility === "scheduled" ? "scheduled" : "published";
    const msg = `${up.visibility === "scheduled" ? "Agendado" : up.visibility === "private" ? "Salvo como privado" : up.visibility === "unlisted" ? "Salvo como não listado" : "Publicado"} ✓${link ? ` — ${link}` : ""}${srtWarning ? ` (⚠ ${srtWarning})` : wantSrt ? " (com legenda .srt)" : ""}`;
    updateUpload(up.id, { status: "success", step: "fim", message: msg, ...(link ? { youtubeUrl: link } : {}) });
    setVideoUploadState(up.videoId, finalStatus, { error: null, ...(link ? { youtubeUrl: link, youtubeVideoId: youtubeIdFromUrl(link) } : {}) });
    log(`  [upload ${up.id}] ${msg}`);
    // comentário fixado com o link do produto (Fase 13): agora (público/não listado) ou depois da estreia (agendado)
    try {
      const pin = schedulePinAfterUpload(up.videoId, { visibility: up.visibility ?? "private", scheduledAt: up.scheduledAt, channelSlug: ch.slug });
      if (pin) log(`  [upload ${up.id}] comentário fixado: ${pin === "pending" ? "na agenda" : "não dá (vídeo privado)"}`);
    } catch (e) {
      log(`  [upload ${up.id}] comentário fixado não agendado: ${e instanceof Error ? e.message : e}`);
    }
    await pause(2000);
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    if (page && !page.isClosed()) {
      await shooter.shot(page, "erro");
      await shooter.aria(page, "erro");
    }
    if (e instanceof StopError && e.kind === "daily_limit") {
      const until = new Date(Date.now() + 24 * 3600_000);
      setDailyBlock(ch.id, until);
      updateUpload(up.id, { status: "aborted", error: message, message: `${message} O Gênio para os uploads deste canal até amanhã.` });
      // veio da fila automática? volta para a fila e espera o canal liberar (o horário é refeito se tiver passado)
      const fromQueue = !!(getDb().prepare("SELECT upload_queued_at FROM videos WHERE id = ?").get(up.videoId) as { upload_queued_at: string | null } | undefined)
        ?.upload_queued_at;
      setVideoUploadState(up.videoId, fromQueue ? "queued_upload" : "ready", {
        error: fromQueue
          ? `Limite diário do YouTube: continua na fila e sai depois de ${until.toLocaleString("pt-BR")}.`
          : `Limite diário do YouTube: envie de novo depois de ${until.toLocaleString("pt-BR")}.`,
      });
      log(`  [upload ${up.id}] limite diário — canal bloqueado até ${until.toISOString()}`);
    } else {
      const friendly = e instanceof StopError ? message : `Erro no Studio: ${message.split("\n")[0]} (veja os screenshots em ${shooter.dir})`;
      fail(finished ? `${friendly} (o botão final já tinha sido clicado: confira no Studio)` : friendly);
      // no modo revisão a janela fica aberta para o dono terminar à mão ou ver o que houve
      if (up.review && attached && context && !closed && !finished) {
        updateUpload(up.id, { message: `${friendly} A janela do Chrome ficou aberta: termine à mão se quiser e feche a janela.` });
        await waitUntil(() => closed, 60 * 60_000, 2000);
      }
    }
  } finally {
    if (context && !closed) await context.close().catch(() => {});
  }
}
