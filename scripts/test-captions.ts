// Teste da Fase 29 (estilos de legenda) num banco e pasta TEMPORÁRIOS (não mexe em data/).
// Rode: npm run test:captions            (sem Claude; renderiza imagens estáticas de cada estilo com renderStill)
//       npm run test:captions -- --fast  (sem o renderStill)
//       npm run test:captions -- --live  (+ 1 chamada de verdade ao Claude: "Criar estilo de legenda" por descrição)
// Cobre: tempos de palavra nas legendas da etapa Voz, reagrupamento por N palavras (fim de frase, pausa de cena),
// legendas antigas sem tempo de palavra, palavras-chave, validação/conserto do estilo salvo, molde ida e volta no
// banco (estilo + enviar .srt), galeria do dono (salvar/listar/apagar), props do render (estilo do visual = props
// iguais às de antes), pedido do "Criar estilo", idioma para o Studio e o render de cada estilo (16:9 e Short).
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const live = process.argv.includes("--live");
const fast = process.argv.includes("--fast");
const repo = process.cwd();
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "genio-captions-"));
// o bundle do Remotion procura remotion/ na pasta atual: aponta para o código de verdade
fs.symlinkSync(path.join(repo, "remotion"), path.join(tmp, "remotion"), "junction");
process.chdir(tmp); // lib/paths usa process.cwd()

let passed = 0;
const ok = (name: string) => {
  passed++;
  console.log(`  ✓ ${name}`);
};

async function main() {
  const style = await import("../remotion/captions/style");
  const { buildCaptions, toSrt } = await import("../worker/steps/voice");
  const { CaptionStyleSchema, parseCaptionStyle, emptyTemplate } = await import("../lib/templateSchema");
  const { getDb } = await import("../lib/db");
  const { createTemplate, getTemplate } = await import("../lib/templates");
  const cs = await import("../lib/captionStyles");
  const { buildProps } = await import("../worker/steps/render");
  const { wantsSrtUpload, languageNameRegex } = await import("../lib/studio/upload");
  type Caption = import("../remotion/types").Caption;
  type StepContext = import("../worker/context").StepContext;
  type Template = import("../lib/templates").Template;

  console.log("Legendas com tempo de palavra (etapa Voz)");
  const words = [
    { text: "Ninguém", start: 0, end: 0.4 },
    { text: "sabia", start: 0.4, end: 0.7 },
    { text: "o", start: 0.7, end: 0.8 },
    { text: "que", start: 0.8, end: 0.95 },
    { text: "havia", start: 0.95, end: 1.3 },
    { text: "ali", start: 1.3, end: 1.6 },
    { text: "Em", start: 1.9, end: 2.0 },
    { text: "mil", start: 2.0, end: 2.2 },
    { text: "novecentos", start: 2.2, end: 2.7 },
    { text: "tudo", start: 2.7, end: 3.0 },
    { text: "mudou", start: 3.0, end: 3.4 },
  ];
  const caps = buildCaptions("Ninguém sabia o que havia ali. Em 1900, tudo mudou.", words, 10, 3.5);
  assert.ok(caps.every((c) => c.words && c.words.length > 0), "toda legenda tem palavras");
  assert.equal(caps[0].words![0].s, 10);
  assert.equal(caps[0].words![0].t, "Ninguém");
  assert.equal(caps.flatMap((c) => c.words!).map((w) => w.t).join(" "), "Ninguém sabia o que havia ali. Em 1900, tudo mudou.");
  assert.ok(!toSrt(caps).includes('"t"'), "o .srt continua só com o texto");
  ok("palavras com tempo absoluto e pontuação recuperada; .srt igual ao de antes");

  console.log("Reagrupar por N palavras");
  const r3 = style.regroupCaptions(caps, 3);
  assert.ok(r3.every((c) => c.words!.length <= 3));
  assert.ok(r3.some((c) => c.text.endsWith("ali.")), "quebra no fim da frase");
  assert.ok(r3.every((c) => c.text === c.words!.map((w) => w.t).join(" ")));
  for (let i = 0; i < r3.length - 1; i++) assert.ok(r3[i].end <= r3[i + 1].start + 1e-9, "sem sobreposição");
  const r1 = style.regroupCaptions(caps, 1);
  assert.equal(r1.length, caps.flatMap((c) => c.words!).length);
  // pausa longa (troca de cena) quebra o bloco mesmo com espaço sobrando
  const twoScenes: Caption[] = [
    { start: 0, end: 1, text: "uma frase", words: [{ t: "uma", s: 0, e: 0.5 }, { t: "frase", s: 0.5, e: 1 }] },
    { start: 2, end: 3, text: "outra cena", words: [{ t: "outra", s: 2, e: 2.5 }, { t: "cena", s: 2.5, e: 3 }] },
  ];
  assert.equal(style.regroupCaptions(twoScenes, 10).length, 2);
  // legenda antiga (sem words): tempos estimados dentro do bloco
  const old = style.captionWords({ start: 5, end: 7, text: "três palavras aqui" });
  assert.equal(old.length, 3);
  assert.equal(old[0].s, 5);
  assert.ok(Math.abs(old[2].e - 7) < 1e-9);
  assert.equal(style.regroupCaptions([{ start: 5, end: 7, text: "três palavras aqui" }], 2).length, 2);
  ok("blocos de até N palavras, quebra em frase e em pausa, legendas antigas sem tempo de palavra");

  const k = style.keywordIndexes(["Em", "1987", "um", "pescador", "abriu", "a", "tampa"]);
  assert.ok(k.has(1) && k.has(3) && !k.has(0));
  assert.equal(style.captionAtTime(caps, 10.5)?.text, caps[0].text);
  assert.equal(style.captionAtTime(caps, 0), null);
  ok("palavras-chave (números e palavras longas) e legenda do instante");

  console.log("Estilos e validação");
  for (const p of style.CAPTION_PRESETS) {
    const s = style.presetStyle(p.id);
    assert.equal(s.preset, p.id);
    CaptionStyleSchema.parse(s);
  }
  assert.equal(style.presetStyle("nao-existe").preset, "estilo");
  const fixed = parseCaptionStyle({ preset: "karaoke", size: 999, textColor: "verde", font: "baloo" });
  assert.equal(fixed.size, style.DEFAULT_CAPTION_STYLE.size);
  assert.equal(fixed.textColor, "#ffffff");
  assert.equal(fixed.font, "baloo");
  assert.equal(parseCaptionStyle(null).preset, "estilo");
  ok(`${style.CAPTION_PRESETS.length} estilos prontos válidos; estilo salvo com campo inválido é consertado campo a campo`);

  console.log("Molde no banco");
  const db = getDb();
  const input = { ...emptyTemplate(), name: "Molde legenda", burnSubtitles: true, uploadSrt: true, captionStyle: { ...style.presetStyle("cinema"), size: 62 } };
  const t = createTemplate(input);
  const back = getTemplate(t.id)!;
  assert.equal(back.uploadSrt, true);
  assert.equal(back.captionStyle.preset, "cinema");
  assert.equal(back.captionStyle.size, 62);
  const raw = (db.prepare("SELECT caption_style FROM templates WHERE id = ?").get(t.id) as { caption_style: string }).caption_style;
  assert.equal(wantsSrtUpload(raw), true);
  db.prepare("UPDATE templates SET caption_style = NULL WHERE id = ?").run(t.id);
  const legacy = getTemplate(t.id)!;
  assert.equal(legacy.captionStyle.preset, "estilo");
  assert.equal(legacy.uploadSrt, false);
  assert.equal(wantsSrtUpload(null), false);
  assert.equal(wantsSrtUpload("{lixo"), false);
  ok("estilo + enviar .srt salvos e lidos; molde antigo = legenda do estilo visual e sem .srt");

  const saved = cs.saveCaptionStyle("Amarelo grosso", { ...style.presetStyle("contorno-shorts"), textColor: "#ffee00" }, "pedido de teste");
  assert.equal(saved.style.preset, `meu:${saved.id}`);
  assert.equal(cs.listCaptionStyles().length, 1);
  assert.equal(cs.listCaptionStyles()[0].style.textColor, "#ffee00");
  assert.ok(cs.deleteCaptionStyle(saved.id));
  assert.equal(cs.listCaptionStyles().length, 0);
  ok("galeria do dono: salvar, listar e apagar");

  console.log("Props do render");
  const dir = path.join(tmp, "job");
  const w = (f: string, d: unknown) => {
    fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
    fs.writeFileSync(path.join(dir, f), JSON.stringify(d));
  };
  w("scenes.json", {
    title: "T",
    language: "pt-BR",
    chapters: [{ title: "C" }],
    scenes: [{ id: "s001", chapterIndex: 0, chapterTitle: "C", narration: "x", visual: { type: "text_card", searchTerms: [], heading: "x" } }],
  });
  w("timeline.json", { fps: 30, totalFrames: 150, durationSec: 5, scenes: [{ id: "s001", startFrame: 0, durationInFrames: 150, audioSec: 4, audioFile: "audio/s001.mp3" }] });
  w("visuals.json", {});
  w("subtitles.json", caps);
  const ctxFor = (tpl: Template, format: "long" | "short" = "long") =>
    ({ dir, template: tpl, style: "documentario", format, job: { id: 1 } }) as unknown as StepContext;
  const plain = buildProps(ctxFor({ ...back, burnSubtitles: true, captionStyle: style.presetStyle("estilo") }), "http://x");
  assert.ok(!("captionStyle" in plain), "estilo do visual: props sem captionStyle (hash dos pedaços igual ao de antes)");
  assert.deepEqual(plain.captions, caps);
  const styled = buildProps(ctxFor({ ...back, burnSubtitles: true, captionStyle: { ...style.presetStyle("karaoke"), wordsPerLine: 2 } }), "http://x");
  assert.equal(styled.captionStyle?.preset, "karaoke");
  assert.ok(styled.captions.every((c) => (c.words?.length ?? 0) <= 2));
  const notBurned = buildProps(ctxFor({ ...back, burnSubtitles: false, captionStyle: style.presetStyle("karaoke") }), "http://x");
  assert.ok(!("captionStyle" in notBurned));
  const short = buildProps(ctxFor({ ...back, burnSubtitles: false, captionStyle: style.presetStyle("uma-palavra") }, "short"), "http://x");
  assert.equal(short.captionStyle?.preset, "uma-palavra");
  ok("estilo do molde entra no render (vídeo com legenda queimada e Shorts), legendas reagrupadas; sem estilo = como antes");

  console.log("Criar estilo de legenda / Studio");
  assert.equal(cs.CaptionAutoRequestSchema.safeParse({ description: "" }).success, false);
  assert.equal(cs.CaptionAutoRequestSchema.safeParse({ description: "amarela com contorno" }).success, true);
  assert.equal(cs.CaptionAutoRequestSchema.safeParse({ description: "", image: "data:image/png;base64,AAAA" }).success, true);
  assert.equal(cs.CaptionAutoRequestSchema.safeParse({ description: "x", image: "data:text/html;base64,AAAA" }).success, false);
  const prompt = cs.captionAutoPrompt("amarela", true);
  for (const id of ["baloo", "karaoke", "caixa", "faixa", "maquina", "meio"]) assert.ok(prompt.includes(`"${id}"`), id);
  assert.ok(prompt.includes("PRINT"));
  const re = languageNameRegex("pt-BR", "pt-BR");
  assert.ok(re.test("Português (Brasil)") && re.test("Portuguese (Brazil)") && !re.test("Português (Portugal)"));
  assert.ok(languageNameRegex("en-US", "en").test("English (United States)"));
  ok("pedido validado (descrição ou print), prompt com todas as opções, idioma do vídeo em pt/en para o Studio");

  if (live) {
    console.log("Claude de verdade (1 chamada)");
    const r = await cs.generateCaptionStyle({ description: "legenda amarela bem grossa com contorno preto, 2 palavras por vez no meio da tela, palavra falada em verde", image: null });
    CaptionStyleSchema.parse(r.style);
    console.log(`    → “${r.name}”: ${JSON.stringify(r.style)}${r.notes ? ` (${r.notes})` : ""}`);
    assert.ok(r.style.wordsPerLine <= 3);
    ok("Claude criou um estilo válido a partir da descrição");
  }

  if (!fast) {
    console.log("renderStill de cada estilo (CaptionPreview e Main)");
    const { renderStill, selectComposition } = await import("@remotion/renderer");
    const { getBundle } = await import("../lib/remotion");
    const serveUrl = await getBundle((m) => console.log(`    ${m}`));
    const outDir = path.join(repo, "data", "cache", "caption-test");
    fs.mkdirSync(outDir, { recursive: true });
    const sample = style.sampleCaptions();
    const frame = Math.round((sample[1].words![4].s + 0.05) * 30); // meio da 2ª frase (palavra "pescador")
    const list = style.CAPTION_PRESETS.filter((p) => p.id !== "estilo");
    for (const p of list) {
      for (const vertical of p.id === "contorno-shorts" || p.id === "karaoke" ? [false, true] : [false]) {
        const inputProps = { style: style.presetStyle(p.id), imageUrl: null, vertical };
        const composition = await selectComposition({ serveUrl, id: "CaptionPreview", inputProps, logLevel: "error" });
        const output = path.join(outDir, `${p.id}${vertical ? "-short" : ""}.jpg`);
        await renderStill({ composition, serveUrl, inputProps, frame, output, imageFormat: "jpeg", jpegQuality: 85, logLevel: "error", chromiumOptions: { gl: "angle" } });
        assert.ok(fs.statSync(output).size > 10_000, output);
      }
    }
    // o vídeo de verdade (composição Main) com o estilo do molde
    // as legendas do teste começam em 10 s; traz para o começo do vídeo de 5 s
    const shifted = caps.map((c) => ({ ...c, start: c.start - 10, end: c.end - 10, words: c.words!.map((x) => ({ ...x, s: x.s - 10, e: x.e - 10 })) }));
    const mainProps = { ...styled, captionStyle: style.presetStyle("caixa-palavra"), captions: style.regroupCaptions(shifted, 4) };
    const comp = await selectComposition({ serveUrl, id: "Main", inputProps: mainProps, logLevel: "error" });
    const mainOut = path.join(outDir, "main-caixa-palavra.jpg");
    await renderStill({ composition: comp, serveUrl, inputProps: mainProps, frame: 15, output: mainOut, imageFormat: "jpeg", logLevel: "error", chromiumOptions: { gl: "angle" } });
    assert.ok(fs.statSync(mainOut).size > 10_000);
    ok(`${list.length + 2} prévias + 1 quadro do vídeo renderizados em ${outDir}`);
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
