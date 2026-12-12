// Teste da Fase 15 (kit do canal) num banco e pasta TEMPORÁRIOS (não mexe em data/).
// Rode: npm run test:kit            (Claude simulado; desenha as imagens com renderStill)
//       npm run test:kit -- --fast  (sem o renderStill)
// Cobre: conserto do que o Claude devolve (textos longos, cores ruins, playlists repetidas/faltando), iniciais e
// "inscreva-se" por idioma, prompt (idioma, produto, frequência, pedido, kit atual), montar com o Claude (1 chamada),
// link do produto no "Sobre", rascunho → aprovar (e editar volta para rascunho), fotos candidatas (a imagem da
// thumbnail primeiro), foto de fundo 2560x1440, o que falta para aplicar (canal, conexão, aprovação, imagens),
// resultado da aplicação (tudo/parte/nada, playlists que não duplicam), textos do Studio em pt e en, processo
// órfão e o desenho das 3 imagens (tamanho, formato, transparência, limite do YouTube) em todos os layouts.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const fast = process.argv.includes("--fast");
const repo = process.cwd();
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "genio-kit-"));
fs.symlinkSync(path.join(repo, "remotion"), path.join(tmp, "remotion"), "junction");
process.chdir(tmp); // lib/paths usa process.cwd()

let passed = 0;
const ok = (name: string) => {
  passed++;
  console.log(`  ✓ ${name}`);
};

async function main() {
  const { getDb } = await import("../lib/db");
  const kitLib = await import("../lib/channelKit");
  const { createTemplate, emptyTemplate, getTemplate } = await import("../lib/templates");
  const { createChannel, setConnected } = await import("../lib/channels");
  const { ffmpeg, mediaSize, runProc } = await import("../lib/proc");
  const { jobDir } = await import("../lib/jobs");
  const { overallStatus, playlistsDone } = await import("../lib/studio/kit");
  const { KIT_TEXT } = await import("../lib/studio/selectors");
  const { busyMessage } = await import("../lib/studio/runner");
  const S = kitLib;
  const db = getDb();

  // ───────── esquema e conserto ─────────
  assert.equal(S.initials("Mistérios da História"), "MH");
  assert.equal(S.initials("aquarismo"), "A");
  assert.equal(S.initials("The Deep Ocean"), "DO");
  assert.equal(S.subscribeWord("pt-BR"), "INSCREVA-SE");
  assert.equal(S.subscribeWord("en-US"), "SUBSCRIBE");
  assert.equal(S.subscribeWord("es-MX"), "SUSCRÍBETE");
  const fb = S.defaultKitSpec("Mistérios da História", "pt-BR");
  const messy = S.repairKitSpec(
    {
      channelName: "  Mistérios   da História  ",
      banner: { layout: "neon", headline: "x".repeat(90), highlight: "palavra-que-não-está", tagline: "t".repeat(200), badge: "Vídeo novo toda terça e quinta às 18h sem falta" },
      avatar: { layout: "foto", monogram: "mhx-y" },
      watermark: { layout: "botao", text: "inscreva-se agora mesmo" },
      colors: { bg: "preto", bg2: "#123456", accent: "#FFB703", text: "#fff" },
      about: "curto",
      keywords: ["história", "História", "mistérios, antigos", "", "x".repeat(60)],
      playlists: [
        { title: "Egito", description: "a" },
        { title: "egito", description: "duplicada" },
        { title: "x", description: "curta demais" },
        { title: "Roma", description: "\n\n\n\nRoma antiga\r\n" },
      ],
    },
    fb,
  );
  S.ChannelKitSpecSchema.omit({ about: true }).parse(messy);
  assert.equal(messy.channelName, "Mistérios da História");
  assert.equal(messy.banner.layout, "foto", "layout desconhecido → o padrão");
  assert.equal(messy.banner.headline.length, 40);
  assert.equal(messy.banner.highlight, "", "destaque que não está no texto some");
  assert.equal(messy.banner.tagline.length, 80);
  assert.ok(messy.banner.badge.length <= 36);
  assert.equal(messy.avatar.monogram, "MHX");
  assert.equal(messy.watermark.text, "INSCREVA-SE AG");
  assert.deepEqual(messy.colors, { bg: fb.colors.bg, bg2: "#123456", accent: "#FFB703", text: fb.colors.text });
  assert.deepEqual(messy.keywords, ["história", "mistérios antigos", "x".repeat(40)]);
  assert.deepEqual(
    messy.playlists.map((p) => p.title),
    ["Egito", "Roma", "Comece por aqui"],
    "repetidas e curtas saem; completa com as padrão até 3",
  );
  assert.equal(messy.playlists[1].description, "Roma antiga");
  assert.ok(S.contrastRatio("#ffffff", "#000000") > 20 && S.contrastRatio("#777777", "#7a7a7a") < 1.1);
  assert.equal(S.repairKitSpec(null, fb).channelName, fb.channelName, "lixo → padrão sem lançar");
  ok("conserto do kit: textos cortados, cores ruins trocadas, 3 playlists sem repetir, iniciais e “inscreva-se” por idioma");

  // ───────── molde + canal ─────────
  const ch = createChannel("Canal Teste");
  const tid = createTemplate({
    ...emptyTemplate(),
    name: "Mistérios da História",
    niche: "história antiga",
    language: "pt-BR",
    audience: "adultos curiosos",
    channelId: ch.id,
    productName: "Guia do Egito",
    productUrl: "https://exemplo.com/guia",
    productPitch: "o guia completo do Egito",
  }).id;
  db.prepare("UPDATE channels SET upload_every_days = 7 WHERE id = ?").run(ch.id);
  const t = getTemplate(tid)!;

  // ───────── prompt ─────────
  const prompt0 = S.buildKitPrompt(t, { hint: "cores escuras com dourado", current: null, everyDays: 7, channelName: "Mistérios TV" });
  for (const s of ["Português (Brasil)", "história antiga", "Guia do Egito", "1 vídeo por semana", "cores escuras com dourado", "Mistérios TV", "exatamente 3", "notes"])
    assert.ok(prompt0.includes(s), `prompt tem “${s}”`);
  assert.ok(!prompt0.includes("https://exemplo.com/guia"), "o link não vai para o Claude (o Gênio põe no Sobre)");
  ok("prompt: idioma, nicho, produto, frequência, nome no YouTube, pedido do dono; sem o link");

  // ───────── montar com o Claude (simulado) ─────────
  const asks: string[] = [];
  const answer = {
    channelName: "Mistérios da História",
    banner: { layout: "gradiente", headline: "Mistérios da História", highlight: "História", tagline: "Os segredos que os livros não contam", badge: "Vídeo novo toda terça" },
    avatar: { layout: "monograma", monogram: "MH" },
    watermark: { layout: "botao", text: "INSCREVA-SE" },
    colors: { bg: "#14110f", bg2: "#3b2a1a", accent: "#ffb703", text: "#ffffff" },
    about: "Histórias reais do mundo antigo contadas sem enrolação, para quem ama mistérios. Toda semana um vídeo novo sobre Egito, Roma e civilizações perdidas.",
    keywords: ["história antiga", "egito", "roma", "mistérios"],
    playlists: [
      { title: "Egito Antigo", description: "Faraós, pirâmides e segredos do Nilo." },
      { title: "Roma", description: "Imperadores e batalhas." },
      { title: "Civilizações perdidas", description: "Povos que sumiram." },
    ],
    notes: "Dourado sobre marrom escuro lembra papiro.",
  };
  const ask = async (o: { prompt: string }) => {
    asks.push(o.prompt);
    return structuredClone(answer);
  };
  // sem imagens do molde ainda: sem foto de fundo, sem erro
  const k1 = await S.generateKit(tid, { hint: "cores escuras" }, ask as never);
  assert.equal(asks.length, 1, "1 chamada ao Claude");
  assert.equal(k1.status, "draft");
  assert.equal(k1.spec.banner.layout, "gradiente");
  assert.match(k1.spec.about, /Guia do Egito: https:\/\/exemplo\.com\/guia\?utm_source=youtube&utm_medium=sobre&utm_campaign=[\w-]+$/, "link do produto (com utm do canal) no fim do Sobre");
  assert.ok(k1.spec.about.length <= S.ABOUT_MAX);
  assert.equal(k1.notes, "Dourado sobre marrom escuro lembra papiro.");
  assert.equal(k1.hasPhoto, false);
  assert.match(asks[0], /cores escuras/);
  // de novo: o prompt leva o kit atual; o link não duplica
  await S.generateKit(tid, {}, ask as never);
  assert.match(asks[1], /Kit atual/);
  assert.equal(S.getKit(tid)!.spec.about.split("https://exemplo.com/guia").length, 2, "link só uma vez");
  // Sobre longo demais: o link cabe mesmo assim
  const long = S.composeAbout("a".repeat(2000), t);
  assert.ok(long.length <= S.ABOUT_MAX && /https:\/\/exemplo\.com\/guia\?utm_[^\s]+$/.test(long));
  ok("montar com o Claude: 1 chamada, rascunho salvo, link do produto no Sobre (uma vez, cabendo em 1000), notas; refazer parte do kit atual");

  // ───────── aprovar / editar ─────────
  assert.throws(() => S.approveKit(tid), /desenhadas/, "sem imagens não aprova");
  const dir = S.kitDir(tid);
  fs.mkdirSync(dir, { recursive: true });
  for (const f of [S.KIT_FILES.banner, S.KIT_FILES.avatar, S.KIT_FILES.watermark]) fs.writeFileSync(path.join(dir, f), "x");
  S.approveKit(tid);
  assert.equal(S.getKit(tid)!.status, "approved");
  assert.ok(S.getKit(tid)!.approvedAt);
  S.saveKitSpec(tid, { ...S.getKit(tid)!.spec, about: "Texto novo do canal, escrito pelo dono à mão." });
  assert.equal(S.getKit(tid)!.status, "draft", "editar volta para rascunho");
  assert.throws(() => S.saveKitSpec(tid, { ...S.getKit(tid)!.spec, playlists: [] }), "kit sem 3 playlists é recusado");
  ok("aprovar exige as imagens; editar volta para “esperando aprovação”; kit inválido é recusado");

  // ───────── o que falta para aplicar ─────────
  assert.match(S.applyBlocker(tid)!, /Aprove/);
  S.approveKit(tid);
  assert.match(S.applyBlocker(tid)!, /não foi conectado/);
  setConnected(ch.id, "UC" + "a".repeat(22), "Mistérios TV");
  assert.equal(S.applyBlocker(tid), null);
  fs.rmSync(path.join(dir, S.KIT_FILES.watermark));
  assert.match(S.applyBlocker(tid)!, /watermark\.png/);
  fs.writeFileSync(path.join(dir, S.KIT_FILES.watermark), "x");
  const tNoCh = createTemplate({ ...emptyTemplate(), name: "Sem canal" }).id;
  await S.generateKit(tNoCh, {}, ask as never);
  for (const f of [S.KIT_FILES.banner, S.KIT_FILES.avatar, S.KIT_FILES.watermark]) {
    fs.mkdirSync(S.kitDir(tNoCh), { recursive: true });
    fs.writeFileSync(path.join(S.kitDir(tNoCh), f), "x");
  }
  S.approveKit(tNoCh);
  assert.match(S.applyBlocker(tNoCh)!, /não tem canal/);
  assert.match(S.applyBlocker(99999)!, /não encontrado/);
  ok("aplicar só com kit aprovado, canal escolhido e conectado e as 3 imagens prontas");

  // ───────── resultado da aplicação ─────────
  assert.equal(overallStatus({}), "error");
  assert.equal(overallStatus({ banner: { ok: true, message: "" }, about: { ok: true, message: "" } }), "success");
  assert.equal(overallStatus({ banner: { ok: true, message: "" }, playlists: [{ title: "a", ok: false, message: "" }] }), "partial");
  assert.equal(overallStatus({ banner: { ok: false, message: "" } }), "error");
  const done = playlistsDone({ playlists: [{ title: " Egito Antigo ", ok: true, message: "" }, { title: "Roma", ok: false, message: "" }] });
  assert.ok(done.has("egito antigo") && !done.has("roma"), "só as criadas com sucesso contam (nunca duplica)");
  S.setKitApply(tid, { status: "running", message: "Abrindo…" });
  S.failOrphanKits("O processo parou.");
  assert.equal(S.getKit(tid)!.apply.status, "error");
  assert.equal(S.getKit(tid)!.apply.message, "O processo parou.");
  S.setKitApply(tid, { status: "partial", message: "parte", result: { banner: { ok: true, message: "enviada" } }, finished: true });
  assert.equal(S.getKit(tid)!.apply.result.banner?.ok, true);
  assert.ok(S.getKit(tid)!.apply.at);
  assert.match(busyMessage({ pid: 1, kind: "kit", targetId: tid, startedAt: "" }), /kit/);
  ok("resultado: tudo/parte/nada, playlists já criadas não se repetem, processo órfão vira erro, trava do navegador");

  // ───────── textos do Studio (pt e en) ─────────
  const must: [RegExp, string[]][] = [
    [KIT_TEXT.pictureSection, ["Imagem", "Foto do perfil", "Picture", "Profile picture"]],
    [KIT_TEXT.bannerSection, ["Imagem do banner", "Banner image"]],
    [KIT_TEXT.watermarkSection, ["Marca d'água do vídeo", "Marca d’água do vídeo", "Video watermark"]],
    [KIT_TEXT.uploadButton, ["Enviar", "Alterar", "Upload", "Change"]],
    [KIT_TEXT.publish, ["Publicar", "Publish"]],
    [KIT_TEXT.basicInfoTab, ["Informações básicas", "Basic info"]],
    [KIT_TEXT.newPlaylist, ["Nova playlist", "New playlist"]],
    [KIT_TEXT.createPlaylist, ["Criar", "Create"]],
    [KIT_TEXT.dialogDone, ["Concluído", "Done"]],
  ];
  for (const [re, list] of must) for (const s of list) assert.ok(re.test(s), `${re} aceita “${s}”`);
  assert.ok(!KIT_TEXT.publish.test("Publicar vídeo") && !KIT_TEXT.uploadButton.test("Enviar vídeos"), "não confunde com outros botões");
  ok("textos da Personalização e das Playlists em português e inglês");

  // ───────── fotos candidatas ─────────
  assert.deepEqual(S.photoCandidates(t), [], "sem vídeos (e sem prévia do estilo nesta pasta): nenhuma");
  const job = Number(db.prepare("INSERT INTO jobs (template_id, status) VALUES (?, 'ready')").run(tid).lastInsertRowid);
  const jd = jobDir(job);
  fs.mkdirSync(path.join(jd, "images"), { recursive: true });
  const colors = ["0x8a5a2b", "0x1f4e79", "0x2e7d32"];
  for (let i = 0; i < 3; i++)
    await ffmpeg([
      "-f",
      "lavfi",
      "-i",
      `gradients=s=1600x900:c0=${colors[i]}:c1=0x101010:x0=0:y0=0:x1=1600:y1=900,format=yuv420p`,
      "-frames:v",
      "1",
      "-f",
      "image2",
      "-c:v",
      "mjpeg",
      path.join(jd, "images", `s00${i + 1}.jpg`),
    ]);
  fs.writeFileSync(path.join(jd, "thumbnails.json"), JSON.stringify({ options: [{ imageScene: "s002" }, { imageScene: "s009" }] }));
  const cands = S.photoCandidates(t);
  assert.deepEqual(
    cands.map((c) => path.basename(c)),
    ["s002.jpg", "s001.jpg", "s003.jpg"],
    "a imagem da thumbnail primeiro; imagem que não existe fica de fora",
  );
  const r1 = await S.pickPhoto(tid, 4);
  assert.deepEqual(r1, { index: 1, total: 3 }, "índice dá a volta");
  const bg = path.join(dir, S.KIT_FILES.photo);
  assert.deepEqual(await mediaSize(bg), { width: 2560, height: 1440 });
  S.removePhoto(tid);
  assert.ok(!fs.existsSync(bg));
  await S.pickPhoto(tid, 0);
  ok("fotos candidatas (thumbnail → imagens dos vídeos), troca dando a volta e foto de fundo 2560x1440");

  // ───────── desenho (renderStill) ─────────
  if (!fast) {
    const out = path.join(repo, "data", "cache", "kit-test");
    fs.mkdirSync(out, { recursive: true });
    const base = S.getKit(tid)!.spec;
    const probe = async (f: string) =>
      (await runProc("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=pix_fmt", "-of", "csv=p=0", f], { timeoutMs: 30_000 })).stdout.trim();
    const variants: { name: string; spec: typeof base; photo: boolean }[] = [
      { name: "foto", spec: { ...base, banner: { ...base.banner, layout: "foto", photo: true }, avatar: { ...base.avatar, layout: "foto" } }, photo: true },
      { name: "gradiente", spec: { ...base, banner: { ...base.banner, layout: "gradiente", photo: true } }, photo: true },
      {
        name: "faixa-sem-foto",
        spec: { ...base, banner: { ...base.banner, layout: "faixa", photo: false, badge: "" }, watermark: { layout: "monograma", text: "" } },
        photo: false,
      },
      {
        name: "ingles-longo",
        spec: {
          ...base,
          channelName: "The Deep Ocean",
          banner: { layout: "gradiente", headline: "The Deep Ocean Mysteries Channel", highlight: "Ocean", tagline: "x".repeat(80), badge: "New video every Tuesday", photo: false },
          avatar: { layout: "monograma", monogram: "DOM" },
          watermark: { layout: "botao", text: "SUBSCRIBE" },
          colors: { bg: "#e8f1f5", bg2: "#b3d4e0", accent: "#0b5563", text: "#0b1b24" },
        },
        photo: false,
      },
    ];
    for (const v of variants) {
      const d = path.join(tmp, "render", v.name);
      fs.mkdirSync(d, { recursive: true });
      if (v.photo) fs.copyFileSync(bg, path.join(d, S.KIT_FILES.photo));
      await S.renderKit(d, v.spec, (m) => console.log(`    ${m}`));
      const b = path.join(d, S.KIT_FILES.banner);
      const a = path.join(d, S.KIT_FILES.avatar);
      const w = path.join(d, S.KIT_FILES.watermark);
      assert.deepEqual(await mediaSize(b), { width: 2560, height: 1440 });
      assert.deepEqual(await mediaSize(a), { width: 800, height: 800 });
      assert.deepEqual(await mediaSize(w), { width: 150, height: 150 });
      assert.ok(fs.statSync(b).size <= S.BANNER.maxBytes && fs.statSync(b).size > 30_000, "banner < 6 MB");
      assert.ok(fs.statSync(a).size <= S.AVATAR.maxBytes, "avatar < 4 MB");
      assert.ok(fs.statSync(w).size <= S.WATERMARK.maxBytes, "marca d'água < 1 MB");
      assert.match(await probe(w), /rgba|ya8|pal8/, "marca d'água com transparência");
      for (const f of [b, a, w]) fs.copyFileSync(f, path.join(out, `${v.name}-${path.basename(f)}`));
    }
    ok(`${variants.length} kits desenhados (3 layouts de banner, com e sem foto, inglês com texto longo) ; imagens em ${out}`);
  }

  console.log(`\nOK — ${passed} grupos de verificações passaram.`);
}

main()
  .then(() => {
    process.chdir(repo);
    fs.unlinkSync(path.join(tmp, "remotion")); // só o atalho (junction), nunca o código de verdade
    try {
      fs.rmSync(tmp, { recursive: true, force: true });
    } catch {
      /* o banco temporário ainda aberto no Windows: o sistema limpa a pasta temporária depois */
    }
    process.exit(0);
  })
  .catch((e) => {
    console.error(e);
    try {
      fs.unlinkSync(path.join(tmp, "remotion"));
    } catch {
      /* já removido */
    }
    process.exit(1);
  });
