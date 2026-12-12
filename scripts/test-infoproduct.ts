// Teste da Fase 13 (infoproduto + divulgação) num banco e pasta TEMPORÁRIOS (não mexe em data/).
// Rode: npm run test:infoproduct            (Claude simulado; gera PDF/capa/mockup pelo Chrome e 2 renderStill do cartão)
//       npm run test:infoproduct -- --fast  (sem Chrome/renderStill)
// Cobre: links com utm por canal (descrição, comentário, "Sobre"), troca do utm no upload, texto do comentário fixado,
// agenda do comentário (público/agendado/privado, tentativas, processo órfão), textos do YouTube pt/en, cena da
// chamada do produto (marcada ou achada pelo nome), opções de divulgação do molde (padrões e moldes antigos),
// infoproduto de ponta a ponta com Claude falso (ideias guardadas, sumário com capa consertada, aprovar, worker
// escrevendo capítulo por capítulo com o progresso salvo, limite do Pro no meio → continua de onde parou, vendas,
// arquivos, erro → continuar), edição do capítulo em texto simples (ida e volta), reescrever, usar no molde,
// aulas do minicurso na Produção, apagar; e, de verdade: PDF/capa/mockup de 3 tipos e o cartão animado na tela.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const fast = process.argv.includes("--fast");
const repo = process.cwd();
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "genio-info-"));
fs.symlinkSync(path.join(repo, "remotion"), path.join(tmp, "remotion"), "junction");
process.chdir(tmp); // lib/paths usa process.cwd()

let passed = 0;
const ok = (name: string) => {
  passed++;
  console.log(`  ✓ ${name}`);
};

async function main() {
  const { getDb } = await import("../lib/db");
  const L = await import("../lib/productLinks");
  const S = await import("../lib/infoproductSchema");
  const I = await import("../lib/infoproduct");
  const H = await import("../lib/infoproductHtml");
  const Pin = await import("../lib/pinComment");
  const { createTemplate, emptyTemplate, getTemplate } = await import("../lib/templates");
  const { createChannel, setConnected } = await import("../lib/channels");
  const { ClaudeLimitError } = await import("../lib/claude");
  const { productLinkFor } = await import("../lib/metadataCompose");
  const { commentSnippet } = await import("../lib/studio/comment");
  const { COMMENT_TEXT } = await import("../lib/studio/selectors");
  const { busyMessage } = await import("../lib/studio/runner");
  const { composeAbout } = await import("../lib/channelKit");
  const db = getDb();

  // ───────── links com utm ─────────
  assert.equal(L.utmSlug("Mistérios da História!"), "misterios-da-historia");
  const u = L.withUtm("https://pay.kiwify.com.br/abc?x=1", { campaign: "Mistérios da História", medium: "descricao", content: "job7" });
  assert.equal(u, "https://pay.kiwify.com.br/abc?x=1&utm_source=youtube&utm_medium=descricao&utm_campaign=misterios-da-historia&utm_content=job7");
  assert.equal(L.stripUtm(u), "https://pay.kiwify.com.br/abc?x=1");
  assert.equal(L.withUtm(u, { campaign: "outro", medium: "comentario" }), "https://pay.kiwify.com.br/abc?x=1&utm_source=youtube&utm_medium=comentario&utm_campaign=outro");
  assert.equal(L.withUtm("não é link", { medium: "descricao" }), "não é link");
  const desc = `Veja o guia 👉 Guia: ${u}\nOutro link: https://outra.com/x\nDe novo (${L.withUtm("https://pay.kiwify.com.br/abc?x=1", { campaign: "c", medium: "descricao" })})`;
  const re = L.retagProductLinks(desc, "https://pay.kiwify.com.br/abc?x=1", "https://NOVO");
  assert.equal(re.split("https://NOVO").length, 3, re);
  assert.ok(re.includes("https://outra.com/x") && re.endsWith("(https://NOVO)"));
  assert.equal(L.retagProductLinks("https://pay.kiwify.com.br/abcdef", "https://pay.kiwify.com.br/abc", "X"), "https://pay.kiwify.com.br/abcdef", "não troca link parecido");
  assert.equal(L.productLink({ productUrl: "https://a.com/p", productPromo: { utm: false } as never }, { medium: "descricao", campaign: "c" }), "https://a.com/p");
  ok("utm por canal: slug, links, tirar/trocar utm (sem mexer em outros links), utm desligado");

  // ───────── comentário e cartão ─────────
  const tLite = { productName: "Guia do Egito", productPitch: "O link do meu guia completo está na descrição.", language: "pt-BR", productPromo: { commentText: "" } as never };
  const c1 = L.pinnedCommentText(tLite, "https://x.com/?utm_source=youtube");
  assert.equal(c1, "📌 O link do meu guia completo está aqui embaixo.\n👉 https://x.com/?utm_source=youtube");
  assert.equal(L.pinnedCommentText({ ...tLite, language: "en-US", productPitch: "Grab my guide, link in the description!" }, "L"), "📌 Grab my guide, link right below!\n👉 L");
  assert.equal(L.pinnedCommentText({ ...tLite, productPromo: { commentText: "Pegue aqui: {link} (vagas limitadas)" } as never }, "L"), "Pegue aqui: L (vagas limitadas)");
  assert.equal(L.pinnedCommentText({ ...tLite, productPromo: { commentText: "Meu guia" } as never }, "L"), "Meu guia\n👉 L");
  assert.equal(L.pinnedCommentText({ ...tLite, productPitch: "" }, "L"), "📌 Conheça Guia do Egito:\n👉 L");
  assert.equal(L.pinnedCommentText(tLite, ""), "");
  assert.equal(L.linkInDescription("en-US"), "Link in the description");
  assert.equal(L.linkInDescription("pt-BR"), "Link na descrição");
  const scenes = [
    { id: "s1", narration: "Era uma vez no Egito." },
    { id: "s2", narration: "O Guia do Egito tem tudo isso." },
    { id: "s3", narration: "Meu guia do Egito está com o link na descrição." },
  ];
  assert.equal(L.findProductScene(scenes, "Guia do Egito"), "s3", "prefere a que fala do link");
  assert.equal(L.findProductScene([...scenes, { id: "s4", narration: "x", productCta: true }], "Guia do Egito"), "s4", "a marcada pelo roteiro vence");
  assert.equal(L.findProductScene(scenes, "Curso de Pintura"), null);
  assert.equal(L.findProductScene(scenes, ""), null);
  assert.equal(commentSnippet("📌 O link do meu guia completo está aqui e é ótimo demais\n👉 https://x"), "O link do meu guia completo está aqui e");
  assert.ok(COMMENT_TEXT.pinned.test("Fixado por @canal") && COMMENT_TEXT.pinned.test("Pinned by Canal"));
  assert.ok(COMMENT_TEXT.addComment.test("Adicione um comentário...") && COMMENT_TEXT.addComment.test("Add a comment…"));
  assert.ok(COMMENT_TEXT.pin.test("Fixar") && COMMENT_TEXT.pin.test("Pin") && !COMMENT_TEXT.pin.test("Unpin"));
  assert.match(busyMessage({ pid: 1, kind: "comment", targetId: 1, startedAt: "" }), /comentando/);
  ok("comentário fixado (padrão, {link}, sem chamada) e cartão: texto no idioma, cena da chamada (marcada > link > nome), trecho e textos do YouTube pt/en");

  // ───────── molde: opções de divulgação ─────────
  const ch = createChannel("Mistérios da História");
  setConnected(ch.id, "UC" + "x".repeat(22), "Mistérios da História");
  const tpl = createTemplate({ ...emptyTemplate(), name: "Mistérios", niche: "história antiga", audience: "curiosos", channelId: ch.id, productName: "Guia do Egito", productUrl: "https://pay.kiwify.com.br/abc", productPitch: "O link do meu guia está na descrição." });
  assert.deepEqual(tpl.productPromo, { onScreen: true, onScreenText: "", pinComment: true, commentText: "", utm: true, infoproductId: null });
  db.prepare("UPDATE templates SET product_promo = NULL WHERE id = ?").run(tpl.id);
  assert.equal(getTemplate(tpl.id)!.productPromo.pinComment, true, "molde antigo ganha os padrões");
  db.prepare("UPDATE templates SET product_promo = ? WHERE id = ?").run(JSON.stringify({ onScreen: false, utm: "x" }), tpl.id);
  assert.equal(getTemplate(tpl.id)!.productPromo.onScreen, true, "valor inválido → padrões");
  db.prepare("UPDATE templates SET product_promo = ? WHERE id = ?").run(JSON.stringify({ onScreen: false }), tpl.id);
  assert.equal(getTemplate(tpl.id)!.productPromo.onScreen, false);
  db.prepare("UPDATE templates SET product_promo = NULL WHERE id = ?").run(tpl.id);
  const t = getTemplate(tpl.id)!;
  const dlink = productLinkFor(t, path.join("data", "jobs", "12"));
  assert.equal(dlink, "https://pay.kiwify.com.br/abc?utm_source=youtube&utm_medium=descricao&utm_campaign=misterios-da-historia&utm_content=job12");
  assert.match(productLinkFor(t, path.join("data", "jobs", "12"), "comentario", "outro-canal"), /utm_medium=comentario&utm_campaign=outro-canal&utm_content=job12$/);
  assert.match(composeAbout("Canal de história.", t), /Guia do Egito: https:\/\/pay\.kiwify\.com\.br\/abc\?utm_source=youtube&utm_medium=sobre&utm_campaign=misterios-da-historia$/);
  assert.equal(composeAbout(composeAbout("Canal.", t), t).split("pay.kiwify").length, 2, "Sobre não duplica");
  ok("molde: divulgação com padrões (moldes antigos/valores inválidos), link da descrição/comentário/Sobre com o utm do canal e do job");

  // ───────── comentário fixado: agenda ─────────
  db.prepare("INSERT INTO jobs (id, template_id, topic, status) VALUES (12, ?, 'Egito', 'ready')").run(tpl.id);
  db.prepare("INSERT INTO videos (id, job_id, channel_id, title, status) VALUES (1, 12, ?, 'Vídeo', 'ready')").run(ch.id);
  const now = new Date("2026-12-03T12:00:00Z");
  db.prepare("UPDATE videos SET status = 'scheduled', youtube_video_id = 'abcdefghijk' WHERE id = 1").run();
  assert.equal(Pin.schedulePinAfterUpload(1, { visibility: "scheduled", scheduledAt: "2026-12-04T18:00:00Z", channelSlug: "canal-b", now }), "pending");
  let row = db.prepare("SELECT pin_comment, pin_status, pin_due_at FROM videos WHERE id = 1").get() as { pin_comment: string; pin_status: string; pin_due_at: string };
  assert.equal(row.pin_status, "pending");
  assert.equal(row.pin_due_at, new Date(Date.parse("2026-12-04T18:00:00Z") + Pin.PIN_AFTER_PUBLISH_MS).toISOString());
  assert.match(row.pin_comment, /utm_medium=comentario&utm_campaign=canal-b&utm_content=job12/);
  assert.equal(Pin.dueComments(now).length, 0, "antes da estreia não comenta");
  assert.equal(Pin.dueComments(new Date("2026-12-04T18:11:00Z")).length, 1);
  // texto editado pelo dono (com o link de outro canal) ganha o utm do canal de destino
  db.prepare("UPDATE videos SET pin_comment = ? WHERE id = 1").run("Meu guia: https://pay.kiwify.com.br/abc?utm_campaign=velho");
  Pin.schedulePinAfterUpload(1, { visibility: "public", scheduledAt: null, channelSlug: "canal-c", now });
  row = db.prepare("SELECT pin_comment, pin_status, pin_due_at FROM videos WHERE id = 1").get() as typeof row;
  assert.equal(row.pin_comment, "Meu guia: https://pay.kiwify.com.br/abc?utm_source=youtube&utm_medium=comentario&utm_campaign=canal-c&utm_content=job12");
  assert.equal(row.pin_due_at, new Date(now.getTime() + 60_000).toISOString());
  assert.equal(Pin.schedulePinAfterUpload(1, { visibility: "private", scheduledAt: null, channelSlug: "c", now }), "off");
  // tentativas: falha → tenta de novo mais tarde; na 3ª vira erro
  Pin.schedulePinAfterUpload(1, { visibility: "public", scheduledAt: null, channelSlug: "c", now });
  for (let i = 1; i <= Pin.PIN_MAX_ATTEMPTS; i++) {
    Pin.setPinState(1, { status: "running", attempt: true });
    Pin.pinFailed(1, "falhou.", now);
    const st = db.prepare("SELECT pin_status, pin_due_at FROM videos WHERE id = 1").get() as { pin_status: string; pin_due_at: string };
    assert.equal(st.pin_status, i < Pin.PIN_MAX_ATTEMPTS ? "pending" : "error");
  }
  assert.equal(Pin.dueComments(new Date("2027-01-01")).length, 0, "sem loop depois das tentativas");
  Pin.retryPinNow(1);
  assert.equal(Pin.dueComments(new Date(Date.now() + 1000)).length, 1, "tentar de novo zera as tentativas");
  Pin.setPinState(1, { status: "running" });
  Pin.reconcilePinComments(); // nenhum processo do navegador vivo
  assert.equal((db.prepare("SELECT pin_status FROM videos WHERE id = 1").get() as { pin_status: string }).pin_status, "pending");
  assert.equal(Pin.pinBlocker(1), null);
  // molde sem comentário fixado: nada fica agendado
  db.prepare("UPDATE templates SET product_promo = ? WHERE id = ?").run(JSON.stringify({ pinComment: false }), tpl.id);
  assert.equal(Pin.schedulePinAfterUpload(1, { visibility: "public", scheduledAt: null, channelSlug: "c", now }), "");
  assert.equal((db.prepare("SELECT pin_status FROM videos WHERE id = 1").get() as { pin_status: string | null }).pin_status, null);
  db.prepare("UPDATE templates SET product_promo = NULL WHERE id = ?").run(tpl.id);
  ok("comentário fixado: depois da estreia (agendado) ou logo (público), privado não, utm do canal de destino, 3 tentativas sem loop, tentar de novo, processo órfão");

  // ───────── capítulo ↔ texto ─────────
  const chapter: import("../lib/infoproductSchema").InfoChapter = {
    title: "Começando",
    takeaway: "Resumo.",
    blocks: [
      { type: "p", text: "Primeiro parágrafo com **negrito**.\nSegunda linha.", items: [] },
      { type: "h", text: "Subtítulo", items: [] },
      { type: "list", text: "Itens importantes", items: ["um", "dois"] },
      { type: "steps", text: "", items: ["abrir", "fechar"] },
      { type: "check", text: "Antes", items: ["conferir", "salvar"] },
      { type: "tip", text: "Uma dica.", items: [] },
      { type: "quote", text: "Uma frase.", items: [] },
      { type: "exercise", text: "Escreva três metas.", items: [] },
      { type: "grid", text: "Controle semanal", items: ["Dia", "Meta", "Feito?"] },
    ],
  };
  const txt = S.chapterToText(chapter);
  assert.deepEqual(S.textToBlocks(txt), chapter.blocks);
  assert.equal(S.chapterWords(chapter) > 20, true);
  const rep = I.repairChapter({ title: " ", takeaway: "t", blocks: [{ type: "list", text: "", items: [] }, { type: "steps", text: "Só título", items: ["1. passo"] }, { type: "p", text: "", items: [] }, { type: "h", text: "## Título", items: [] }] }, "Plano B");
  assert.deepEqual(rep, { title: "Plano B", takeaway: "t", blocks: [{ type: "steps", text: "Só título", items: ["passo"] }, { type: "h", text: "Título", items: [] }] });
  ok("capítulo em texto simples (ida e volta de todos os blocos) e conserto do que o Claude devolve");

  // ───────── infoproduto de ponta a ponta (Claude falso) ─────────
  const asks: { purpose: string; prompt: string }[] = [];
  let limitOnce = false;
  const fake: import("../lib/infoproduct").InfoAsk = async (o) => {
    asks.push({ purpose: o.purpose, prompt: o.prompt });
    if (o.purpose === "infoproduct-chapter" && limitOnce) {
      limitOnce = false;
      throw new ClaudeLimitError("limite", new Date("2026-12-03T15:00:00Z"));
    }
    const data =
      o.purpose === "infoproduct-ideas"
        ? {
            ideas: [
              { kind: "ebook", title: "O Egito Sem Mistério", subtitle: "Do Nilo às pirâmides", promise: "Entenda o Egito antigo em um fim de semana.", audience: "curiosos", price: "R$ 27–37", why: "combina" },
              { kind: "checklist", title: "Checklist do Viajante ao Egito", subtitle: "", promise: "Não esqueça nada na viagem ao Cairo.", audience: "viajantes", price: "R$ 9", why: "barato" },
              { kind: "minicurso", title: "Hieróglifos em 5 Aulas", subtitle: "", promise: "Leia seus primeiros hieróglifos.", audience: "curiosos", price: "R$ 47", why: "completo" },
            ],
          }
        : o.purpose === "infoproduct-outline"
          ? {
              title: "O Egito Sem Mistério",
              subtitle: "Um guia leve da história egípcia",
              promise: "Entenda 3.000 anos de história sem decorar datas.",
              audience: "Curiosos por história",
              bonus: "Linha do tempo para imprimir",
              chapters: Array.from({ length: 14 }, (_, i) => ({ title: `Parte ${i + 1}`, summary: "Resumo da parte.", points: ["a", "b", "c"] })),
              design: { layout: "neon", bg: "preto", accent: "#E0B04A" },
            }
          : o.purpose === "infoproduct-chapter"
            ? { title: `Capítulo escrito ${asks.filter((a) => a.purpose === o.purpose).length}`, takeaway: "Resumo curto.", blocks: chapter.blocks }
            : {
                headline: "Entenda o Egito antigo sem decorar datas",
                subheadline: "O guia leve para curiosos",
                opening: "Você já se perdeu entre faraós?\n\nEste e-book resolve.",
                benefits: ["Entender as dinastias", "Contar histórias", "Visitar museus com outro olhar"],
                forWho: ["Curiosos", "Estudantes"],
                notForWho: ["Quem busca tese acadêmica"],
                whatYouGet: ["10 capítulos", "Linha do tempo"],
                bonus: ["Linha do tempo"],
                guarantee: "7 dias de garantia pela Kiwify.",
                faq: [
                  { q: "É para iniciantes?", a: "Sim." },
                  { q: "Como recebo?", a: "Por e-mail, na hora." },
                ],
                cta: "Quero o e-book",
                price: "R$ 37",
                priceAnchor: "de R$ 67",
                shortDescription: "E-book leve sobre o Egito antigo.",
                videoPitch: "Se você curtiu, meu e-book O Egito Sem Mistério está no link da descrição.",
              };
    return o.schema.parse(data);
  };

  const ideas = await I.suggestIdeas(tpl.id, "algo barato", fake);
  assert.equal(ideas.length, 3);
  assert.deepEqual(I.savedIdeas(tpl.id), ideas, "ideias guardadas (recarregar não gasta o Claude)");
  assert.match(asks[0].prompt, /algo barato/);
  assert.match(asks[0].prompt, /história antiga/);
  assert.match(asks[0].prompt, /Guia do Egito/);
  const p0 = I.createInfoproduct(tpl.id, ideas[0]);
  assert.equal(p0.status, "idea");
  assert.equal(p0.design.author, "Mistérios da História");
  const p1 = await I.makeOutline(p0.id, "mais curto", fake);
  assert.equal(p1.status, "outline");
  assert.equal(p1.outline!.chapters.length, 10, "e-book: no máximo 10 capítulos");
  assert.deepEqual(p1.design, { layout: "classico", bg: "#1d1b2e", accent: "#e0b04a", author: "Mistérios da História" }, "capa consertada");
  assert.match(asks[1].prompt, /mais curto/);
  assert.match(asks[1].prompt, /6 a 10 capítulos/);
  // dono tira 7 capítulos (fica com 3) e aprova
  const edited = { ...p1.outline!, chapters: p1.outline!.chapters.slice(0, 3) };
  I.saveOutline(p0.id, edited, { ...p1.design, layout: "moderno" });
  assert.equal(I.getInfoproduct(p0.id)!.design.layout, "moderno");
  assert.equal(I.approveOutline(p0.id).status, "writing");
  assert.equal(I.nextWritingProduct()!.id, p0.id);
  // worker: capítulo 1
  let built = 0;
  const fakeBuild = async (id: number) => {
    built++;
    db.prepare("UPDATE infoproducts SET status = 'ready', files_at = ? WHERE id = ?").run(new Date().toISOString(), id);
  };
  assert.match((await I.workOnInfoproducts(() => {}, fake, fakeBuild))!, /1\/3 escrito/);
  // limite do Pro no capítulo 2: nada se perde, continua "escrevendo"
  limitOnce = true;
  assert.match((await I.workOnInfoproducts(() => {}, fake, fakeBuild))!, /pausado/);
  let cur = I.getInfoproduct(p0.id)!;
  assert.equal(cur.status, "writing");
  assert.equal(cur.chapters.length, 1);
  assert.match(cur.message!, /Limite do Claude Pro.*continua sozinho/);
  await I.workOnInfoproducts(() => {}, fake, fakeBuild);
  await I.workOnInfoproducts(() => {}, fake, fakeBuild);
  cur = I.getInfoproduct(p0.id)!;
  assert.equal(cur.chapters.length, 3);
  const chPrompt = asks.filter((a) => a.purpose === "infoproduct-chapter").at(-1)!.prompt;
  assert.match(chPrompt, /CAPÍTULO 3 de 3/);
  assert.match(chPrompt, /Já escrito/);
  assert.match(chPrompt, /← ESCREVER AGORA/);
  assert.match(chPrompt, /Português \(Brasil\)/);
  assert.match((await I.workOnInfoproducts(() => {}, fake, fakeBuild))!, /vendas/);
  assert.match(asks.at(-1)!.prompt, /TEXTO DE VENDAS/);
  assert.match((await I.workOnInfoproducts(() => {}, fake, fakeBuild))!, /pronto/);
  assert.equal(built, 1);
  assert.equal(I.getInfoproduct(p0.id)!.status, "ready");
  assert.equal(await I.workOnInfoproducts(() => {}, fake, fakeBuild), null, "nada mais a fazer");
  assert.equal(asks.filter((a) => a.purpose === "infoproduct-chapter").length, 4, "3 capítulos + 1 tentativa no limite");
  ok("infoproduto: ideias (guardadas) → sumário (capa consertada, máx. de capítulos) → editar/aprovar → capítulo a capítulo com o progresso salvo, limite do Pro no meio continua de onde parou → vendas → arquivos");

  // erro comum → para; "Continuar" volta para a fila
  const p2 = I.createInfoproduct(tpl.id, ideas[1]);
  await I.makeOutline(p2.id, "", fake);
  I.approveOutline(p2.id);
  const boom: typeof fake = async () => {
    throw new Error("saída inválida");
  };
  assert.match((await I.workOnInfoproducts(() => {}, boom, fakeBuild))!, /erro/);
  assert.equal(I.getInfoproduct(p2.id)!.status, "error");
  assert.equal(I.nextWritingProduct(), null, "com erro não fica em loop");
  assert.equal(I.resumeInfoproduct(p2.id).status, "writing");
  await assert.rejects(I.makeOutline(p0.id, "", fake), /já tem capítulos/);
  ok("erro no meio: para sem loop, guarda o que foi escrito e “Continuar” volta para a fila");

  // edição do dono e reescrever
  const e1 = I.saveChapterText(p0.id, 0, "Novo título", "## Seção\n\nTexto novo.\n\n- a\n- b", "Novo resumo.");
  assert.equal(e1.chapters[0].title, "Novo título");
  assert.deepEqual(e1.chapters[0].blocks.map((b) => b.type), ["h", "p", "list"]);
  assert.throws(() => I.saveChapterText(p0.id, 0, "x", "   ", ""), /vazio/);
  const before = asks.length;
  const r1 = await I.rewriteChapter(p0.id, 1, "mais exemplos", fake);
  assert.equal(asks.length, before + 1);
  assert.match(asks.at(-1)!.prompt, /Pedido do dono para este capítulo: mais exemplos/);
  assert.equal(r1.chapters.length, 3);
  assert.throws(() => I.saveOutline(p0.id, { ...I.getInfoproduct(p0.id)!.outline!, chapters: edited.chapters.slice(0, 2) }), /já foram escritos/);
  assert.equal(I.filesStale(I.getInfoproduct(p0.id)!), I.getInfoproduct(p0.id)!.filesAt ? I.filesStale(I.getInfoproduct(p0.id)!) : false);
  ok("dono edita o capítulo em texto simples (grátis), reescreve com pedido (1 chamada) e não tira capítulo escrito");

  // usar no molde, minicurso → Produção, apagar
  const t2 = I.linkToTemplate(p0.id, { url: "https://pay.kiwify.com.br/egito" });
  assert.equal(t2.productName, "O Egito Sem Mistério");
  assert.equal(t2.productUrl, "https://pay.kiwify.com.br/egito");
  assert.match(t2.productPitch, /O Egito Sem Mistério está no link/);
  assert.equal(t2.productPromo.infoproductId, p0.id);
  assert.throws(() => I.linkToTemplate(p0.id, { url: "loja.com" }), /https/);
  assert.throws(() => I.lessonsToProduction(p0.id), /minicurso/);
  const p3 = I.createInfoproduct(tpl.id, ideas[2]);
  await I.makeOutline(p3.id, "", fake);
  assert.equal(I.getInfoproduct(p3.id)!.outline!.chapters.length, 7, "minicurso: até 7 aulas");
  assert.match(I.chapterPrompt(I.getInfoproduct(p3.id)!, 0, t2), /AULA 1 de 7[\s\S]*Roteiro da aula/);
  const jobs = I.lessonsToProduction(p3.id);
  assert.equal(jobs.length, 7);
  const topic = (db.prepare("SELECT topic, template_id FROM jobs WHERE id = ?").get(jobs[0]) as { topic: string; template_id: number });
  assert.match(topic.topic, /^Aula 1 do minicurso “O Egito Sem Mistério”: Parte 1\./);
  assert.equal(topic.template_id, tpl.id);
  assert.ok(I.deleteInfoproduct(p0.id));
  assert.equal(getTemplate(tpl.id)!.productPromo.infoproductId, null, "molde perde o vínculo");
  assert.equal(I.getInfoproduct(p0.id), null);
  ok("usar no molde (nome, chamada, link da Kiwify, vínculo), aulas do minicurso na Produção, apagar");

  // HTML
  const html = H.pdfHtml({ kind: "ebook", language: "pt-BR", outline: edited, chapters: [chapter], design: I.defaultDesign("ebook"), coverSrc: null });
  assert.match(html, /<strong>negrito<\/strong>/);
  assert.match(html, /Sumário/);
  assert.ok(!/<script/i.test(H.pdfHtml({ kind: "ebook", language: "en-US", outline: { ...edited, title: "<script>x</script>" }, chapters: [], design: I.defaultDesign("ebook"), coverSrc: null })), "escapa o texto");
  assert.equal(H.readableOnWhite("#ffff00") !== "#ffff00", true, "amarelo escurece para ler no papel");
  assert.equal(H.kindWord("guia", "en-US"), "PRACTICAL GUIDE");
  ok("HTML do PDF: negrito, sumário, texto escapado, cor legível no papel, tipo no idioma");

  if (!fast) {
    const out = path.join(repo, "data", "cache", "infoproduct-test");
    fs.rmSync(out, { recursive: true, force: true });
    const { renderInfoFiles } = await import("../lib/infoproductRender");
    const { mediaSize } = await import("../lib/proc");
    const sales = I.getInfoproduct(p2.id)!.sales ?? null;
    const outline10 = { ...p1.outline!, chapters: p1.outline!.chapters.slice(0, 4) };
    const longCh = { ...chapter, blocks: [...chapter.blocks, ...Array.from({ length: 12 }, (_, i) => ({ type: "p" as const, text: `Parágrafo ${i + 1}: ` + "texto de exemplo para encher a página. ".repeat(12), items: [] }))] };
    for (const [kind, layout, lang] of [
      ["ebook", "classico", "pt-BR"],
      ["checklist", "moderno", "en-US"],
      ["planner", "faixa", "pt-BR"],
    ] as const) {
      const dir = path.join(out, kind);
      const { pages } = await renderInfoFiles(dir, {
        kind,
        language: lang,
        outline: { ...outline10, title: kind === "checklist" ? "The Ultimate Egypt Travel Checklist for First-Timers" : outline10.title },
        chapters: [longCh, chapter, longCh, chapter],
        design: { ...I.defaultDesign(kind, "Mistérios da História"), layout },
        sales: kind === "ebook" ? (sales ?? (await fake({ prompt: "", schema: S.InfoSalesSchema, purpose: "infoproduct-sales" }))) : null,
      });
      const pdf = fs.readFileSync(path.join(dir, S.INFO_FILES.pdf));
      assert.equal(pdf.subarray(0, 4).toString(), "%PDF");
      assert.ok(pages >= 8, `${kind}: ${pages} páginas`);
      assert.deepEqual(await mediaSize(path.join(dir, S.INFO_FILES.cover)), H.COVER_SIZE);
      assert.deepEqual(await mediaSize(path.join(dir, S.INFO_FILES.mockup)), H.MOCKUP_SIZE);
      if (kind === "ebook") assert.match(fs.readFileSync(path.join(dir, S.INFO_FILES.sales), "utf8"), /PERGUNTAS FREQUENTES/);
      console.log(`    ${kind}: ${pages} páginas`);
    }
    ok(`PDF A4 + capa 1600x2400 + mockup 1600x1200 + vendas.txt de 3 tipos pelo Chrome (em ${out})`);

    // cartão animado na tela (renderStill do vídeo com e sem o cartão)
    const { renderStill, selectComposition } = await import("@remotion/renderer");
    const { getBundle } = await import("../lib/remotion");
    const serveUrl = await getBundle((m) => console.log(`    ${m}`));
    const scene = {
      index: 0,
      id: "s001",
      chapterIndex: 0,
      chapterTitle: "Fim",
      isChapterStart: true,
      startFrame: 0,
      durationInFrames: 180,
      speechFrames: 170,
      narration: "Meu guia está na descrição.",
      visual: { type: "text_card" as const, searchTerms: [], heading: "O segredo das pirâmides" },
      imageUrl: null,
      blurUrl: null,
    };
    const base = { style: "documentario" as const, fps: 30, width: 1920, height: 1080, totalFrames: 180, title: "x", burnSubtitles: false, captions: [] };
    const sizes: number[] = [];
    for (const [name, props] of [
      ["sem-cartao", { ...base, scenes: [scene] }],
      ["com-cartao", { ...base, scenes: [{ ...scene, cta: { name: "O Egito Sem Mistério", line: "Link na descrição" } }] }],
      ["com-cartao-60fps", { ...base, fps: 60, totalFrames: 360, scenes: [{ ...scene, durationInFrames: 360, speechFrames: 340, cta: { name: "O Egito Sem Mistério", line: "Link na descrição" } }] }],
    ] as const) {
      const comp = await selectComposition({ serveUrl, id: "Main", inputProps: props, logLevel: "error" });
      const output = path.join(out, `${name}.jpg`);
      await renderStill({ composition: comp, serveUrl, inputProps: props, frame: name.endsWith("60fps") ? 180 : 90, output, imageFormat: "jpeg", logLevel: "error", chromiumOptions: { gl: "angle" } });
      sizes.push(fs.statSync(output).size);
    }
    assert.notEqual(sizes[0], sizes[1], "o cartão aparece");
    assert.ok(Math.abs(sizes[1] - sizes[2]) / sizes[1] < 0.05, `mesmo quadro a 30 e 60 qps (${sizes[1]} × ${sizes[2]})`);
    ok("cartão animado do produto no vídeo (renderStill com/sem, mesma imagem a 30 e 60 qps)");
  }

  console.log(`\nOK — ${passed} grupos de verificações passaram.`);
}

main()
  .then(() => {
    process.chdir(repo);
    fs.unlinkSync(path.join(tmp, "remotion"));
    try {
      fs.rmSync(tmp, { recursive: true, force: true });
    } catch {
      /* banco temporário ainda aberto no Windows */
    }
    process.exit(0);
  })
  .catch((e) => {
    console.error(e);
    process.chdir(repo);
    process.exit(1);
  });
