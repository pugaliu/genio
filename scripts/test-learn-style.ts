// Teste da Fase 12 (mais estilos + "aprender estilo") num banco e pasta TEMPORÁRIOS (não mexe em data/).
// Rode: npm run test:learn-style            (sem Claude; renderStill dos estilos novos e do estilo aprendido)
//       npm run test:learn-style -- --fast  (sem o renderStill)
//       npm run test:learn-style -- --live  (+ 1 chamada de verdade ao Claude: aprende um estilo de 5 quadros do cartoon anos 30)
// Cobre: registro dos estilos (tela ↔ Remotion ↔ presets ↔ prévias), receita (validação e conserto), migração e molde
// com estilo aprendido, prints da pasta (poucos, muitos, pasta errada), grades grandes, aprender (Claude simulado: prompt,
// imagens, rascunho, grades guardadas), ajustar, aprovar, apagar (bloqueado em uso), props do render (receita copiada
// para o job e reaproveitada; outros estilos sem mudança no hash), orientação do roteiro e as imagens dos estilos.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const live = process.argv.includes("--live");
const fast = process.argv.includes("--fast");
const repo = process.cwd();
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "genio-learn-"));
fs.symlinkSync(path.join(repo, "remotion"), path.join(tmp, "remotion"), "junction");
process.chdir(tmp); // lib/paths usa process.cwd()

let passed = 0;
const ok = (name: string) => {
  passed++;
  console.log(`  ✓ ${name}`);
};

async function main() {
  const { ffmpeg } = await import("../lib/proc");
  const learned = await import("../remotion/learned");
  const { STYLES } = await import("../remotion/styles");
  const { VISUAL_STYLES, BUILTIN_STYLES, EDIT_PRESETS, emptyTemplate, stylePreviewImage, TemplateInputSchema } = await import("../lib/templateSchema");
  const { getDb } = await import("../lib/db");
  const { createTemplate, getTemplate, updateTemplate } = await import("../lib/templates");
  const ls = await import("../lib/learnedStyles");
  const { buildProps } = await import("../worker/steps/render");
  const { styleGuidance } = await import("../worker/steps/script");
  const { PREVIEW_SRC, demoProps, learnedDemoProps } = await import("../lib/stylePreview");
  type StepContext = import("../worker/context").StepContext;
  type Template = import("../lib/templates").Template;

  console.log("Registro dos estilos");
  for (const s of VISUAL_STYLES) assert.ok(STYLES[s.id as keyof typeof STYLES], `estilo ${s.id} no Remotion`);
  for (const id of Object.keys(STYLES)) assert.ok(VISUAL_STYLES.some((s) => s.id === id), `estilo ${id} na tela`);
  for (const id of ["sticker", "quadro", "cartoon30", "aurora"]) {
    assert.ok(EDIT_PRESETS.some((p) => p.visualStyle === id), `preset de edição para ${id}`);
    for (const ext of ["jpg", "mp4"]) assert.ok(fs.existsSync(path.join(repo, "public", "style-previews", `${id}.${ext}`)), `prévia ${id}.${ext}`);
  }
  for (const p of EDIT_PRESETS) assert.ok(BUILTIN_STYLES.some((s) => s.id === p.visualStyle), p.id);
  assert.ok(!BUILTIN_STYLES.some((s) => (s.id as string) === "aprendido"));
  assert.equal(stylePreviewImage({ visualStyle: "aprendido", learnedStyleId: 7 }), "/api/learned-styles/7/preview?file=jpg");
  assert.equal(stylePreviewImage({ visualStyle: "aurora", learnedStyleId: null }), "/style-previews/aurora.jpg");
  ok(`${VISUAL_STYLES.length} estilos: tela = Remotion; 4 novos com preset e prévia (jpg+mp4); "aprendido" fora dos prontos`);

  console.log("Receita do estilo aprendido");
  ls.LearnedSpecSchema.parse(learned.DEFAULT_LEARNED_SPEC);
  assert.deepEqual(ls.parseSpec(null), learned.DEFAULT_LEARNED_SPEC);
  assert.deepEqual(ls.parseSpec("lixo"), learned.DEFAULT_LEARNED_SPEC);
  const fixed = ls.parseSpec({ palette: { background: "#000000", accent: "vermelho" }, photo: { frame: "hexagono", filter: "bw" }, stepFps: 99, decoration: "stars" });
  assert.equal(fixed.palette.background, "#000000");
  assert.equal(fixed.palette.accent, learned.DEFAULT_LEARNED_SPEC.palette.accent, "cor inválida volta ao padrão");
  assert.equal(fixed.photo.frame, learned.DEFAULT_LEARNED_SPEC.photo.frame, "moldura inválida volta ao padrão");
  assert.equal(fixed.photo.filter, "bw", "o resto do grupo fica");
  assert.equal(fixed.stepFps, learned.DEFAULT_LEARNED_SPEC.stepFps);
  assert.equal(fixed.decoration, "stars");
  assert.ok(learned.learnedScriptHint({ ...fixed, photoShare: 20 }, "Neon", "neon").includes("~20%"));
  ok("receita padrão válida; campos inválidos voltam ao padrão um a um (inclusive dentro dos grupos)");

  console.log("Banco e molde");
  const db = getDb();
  const tables = (db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as { name: string }[]).map((r) => r.name);
  assert.ok(tables.includes("learned_styles"));
  assert.ok((db.prepare("PRAGMA table_info(templates)").all() as { name: string }[]).some((c) => c.name === "learned_style_id"));
  const st0 = ls.createLearnedStyle({ name: "Teste", description: "d", spec: learned.DEFAULT_LEARNED_SPEC, edit: { pace: 2, transition: "fade", zoom: "suave", textMix: "pouco" }, sourceDir: null, notes: "" });
  const base = TemplateInputSchema.parse({ ...emptyTemplate(), name: "Molde A", visualStyle: "aprendido", learnedStyleId: st0.id });
  const tpl = createTemplate(base);
  assert.equal(getTemplate(tpl.id)!.visualStyle, "aprendido");
  assert.equal(getTemplate(tpl.id)!.learnedStyleId, st0.id);
  updateTemplate(tpl.id, { ...base, visualStyle: "sticker" });
  assert.equal(getTemplate(tpl.id)!.learnedStyleId, null, "outro visual = sem estilo aprendido");
  assert.equal(TemplateInputSchema.parse({ ...emptyTemplate(), name: "Sem campo", learnedStyleId: undefined }).learnedStyleId, null);
  ok("migração 13 (tabela + coluna), molde ida e volta com estilo aprendido, outro visual limpa o vínculo");

  console.log("Prints da pasta");
  const mkPrints = async (dir: string, n: number) => {
    fs.mkdirSync(dir, { recursive: true });
    for (let i = 0; i < n; i++)
      await ffmpeg(["-f", "lavfi", "-i", `testsrc2=size=1280x720:rate=1`, "-vf", `hue=h=${i * 30}`, "-frames:v", "1", path.join(dir, `print-${String(i + 1).padStart(2, "0")}.png`)]);
  };
  assert.throws(() => ls.listPrints("nao-existe"), /não existe/);
  const few = path.join(ls.STYLE_INBOX, "poucos");
  await mkPrints(few, 2);
  assert.throws(() => ls.listPrints("poucos"), /5 a 10/);
  const four = path.join(tmp, "quatro");
  await mkPrints(four, 4);
  fs.writeFileSync(path.join(four, "leia.txt"), "não é imagem");
  const r4 = ls.listPrints(four);
  assert.equal(r4.files.length, 4);
  assert.match(r4.warning ?? "", /Só 4/);
  const many = path.join(ls.STYLE_INBOX, "muitos");
  await mkPrints(many, 14);
  const r14 = ls.listPrints(" muitos ");
  assert.equal(r14.files.length, 10);
  assert.ok(r14.files[0].endsWith("print-01.png") && r14.files[9].endsWith("print-14.png"), "10 espalhados, do começo ao fim");
  assert.match(r14.warning ?? "", /usei 10/);
  const seven = path.join(ls.STYLE_INBOX, "sete");
  await mkPrints(seven, 7);
  const sheets = await ls.printSheets(ls.listPrints("sete").files, path.join(tmp, "sheets"));
  assert.equal(sheets.length, 2, "7 prints = 2 grades (6 + 1)");
  assert.ok(sheets.every((s) => fs.statSync(s).size > 5_000));
  ok("pasta errada/poucos prints com mensagem clara, 4 prints com aviso, 14 → 10 espalhados, grades grandes de até 6");

  console.log("Aprender (Claude simulado)");
  const calls: { prompt: string; images?: string[]; purpose?: string }[] = [];
  const answer = {
    name: "Papel e lápis",
    description: "Fundo de papel, fotos em polaroide inclinadas e letra de mão.",
    spec: { ...learned.DEFAULT_LEARNED_SPEC, background: "paper", headingFont: "hand", photo: { ...learned.DEFAULT_LEARNED_SPEC.photo, frame: "polaroid", tilt: 5 }, stepFps: 10 },
    edit: { pace: 2, transition: "corte", zoom: "nenhum", textMix: "medio" },
    notes: "O traço exato do desenho não dá para imitar.",
  };
  const ask: import("../lib/learnedStyles").Ask = async (o) => {
    calls.push({ prompt: o.prompt, images: o.images, purpose: o.purpose });
    o.schema.parse(answer);
    return answer as never;
  };
  const { style: st, warning } = await ls.learnStyle({ dir: "sete", hint: "gostei das polaroides" }, ask);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].purpose, "learn-style");
  assert.equal(calls[0].images?.length, 2);
  assert.match(calls[0].prompt, /7 prints/);
  assert.match(calls[0].prompt, /gostei das polaroides/);
  for (const id of ["polaroid", "paper", "duotone", "glass", "stepFps", "photoShare"]) assert.ok(calls[0].prompt.includes(id), `prompt cita ${id}`);
  assert.equal(warning, null);
  assert.equal(st.status, "draft");
  assert.equal(st.name, "Papel e lápis");
  assert.equal(st.spec.photo.frame, "polaroid");
  assert.equal(st.edit.pace, 2);
  assert.ok(fs.existsSync(path.join(ls.styleDir(st.id), "prints-1.jpg")) && fs.existsSync(path.join(ls.styleDir(st.id), "prints-2.jpg")), "grades guardadas com o estilo");
  const named = await ls.learnStyle({ dir: four, name: "Meu nome" }, ask);
  assert.equal(named.style.name, "Meu nome");
  assert.match(named.style.notes, /Só 4/);
  assert.match(calls[1].prompt, /Meu nome/);
  ok("1 chamada com as 2 grades; prompt com as opções e o comentário do dono; rascunho criado com as grades; nome do dono vale");

  console.log("Ajustar, aprovar, apagar");
  fs.writeFileSync(path.join(ls.styleDir(st.id), "preview.mp4"), "x");
  fs.writeFileSync(path.join(ls.styleDir(st.id), "preview.json"), JSON.stringify({ status: "ready" }));
  assert.equal(ls.getLearnedStyle(st.id)!.preview.status, "ready");
  ls.updateLearnedStyle(st.id, { status: "approved" });
  assert.equal(ls.listLearnedStyles({ approvedOnly: true }).length, 1);
  answer.spec = { ...answer.spec, palette: { ...answer.spec.palette, background: "#222222" } };
  const refined = await ls.refineStyle(st.id, "fundo mais escuro", ask);
  assert.match(calls[2].prompt, /fundo mais escuro/);
  assert.match(calls[2].prompt, /Receita atual/);
  assert.equal(calls[2].images?.length, 2, "o ajuste revê os prints");
  assert.equal(refined.spec.palette.background, "#222222");
  assert.equal(refined.status, "draft", "ajustado volta a rascunho");
  assert.equal(refined.preview.status, "none", "receita mudou: prévia antiga apagada");
  await assert.rejects(() => ls.refineStyle(st.id, "x", ask), /Escreva/);
  fs.writeFileSync(path.join(ls.styleDir(st.id), "preview.json"), JSON.stringify({ status: "rendering" }));
  assert.equal(ls.getLearnedStyle(st.id)!.preview.status, "error", "prévia interrompida vira erro");
  updateTemplate(tpl.id, { ...base, learnedStyleId: st.id });
  assert.deepEqual(ls.getLearnedStyle(st.id)!.usedBy.map((t) => t.id), [tpl.id]);
  assert.throws(() => ls.deleteLearnedStyle(st.id), /em uso/);
  updateTemplate(tpl.id, { ...base, visualStyle: "aurora" });
  assert.equal(ls.deleteLearnedStyle(st.id), true);
  assert.ok(!fs.existsSync(ls.styleDir(st.id)));
  ok("aprovar lista o estilo nos moldes; ajuste com o pedido e a receita atual; apagar bloqueado enquanto um molde usa");

  console.log("Render e roteiro");
  const dir = path.join(tmp, "job");
  const w = (f: string, d: unknown) => {
    fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
    fs.writeFileSync(path.join(dir, f), JSON.stringify(d));
  };
  w("scenes.json", { title: "T", language: "pt-BR", chapters: [{ title: "C" }], scenes: [{ id: "s001", chapterIndex: 0, chapterTitle: "C", narration: "Oi.", visual: { type: "text_card", searchTerms: [], heading: "Oi" } }] });
  w("subtitles.json", [{ start: 0, end: 1, text: "Oi." }]);
  w("timeline.json", { fps: 30, totalFrames: 60, durationSec: 2, scenes: [{ id: "s001", startFrame: 0, durationInFrames: 60, audioSec: 1, audioFile: "audio/s001.mp3" }] });
  w("visuals.json", {});
  const st2 = named.style;
  const t2 = createTemplate(TemplateInputSchema.parse({ ...emptyTemplate(), name: "Molde B", visualStyle: "aprendido", learnedStyleId: st2.id }));
  const ctxFor = (tp: Template, style: string) => ({ dir, template: tp, style, format: "long", job: { id: 1 } }) as unknown as StepContext;
  const p1 = buildProps(ctxFor(t2, "aprendido"), "http://x");
  assert.deepEqual(p1.custom, st2.spec);
  assert.ok(fs.existsSync(path.join(dir, "learned-style.json")), "receita copiada para o job");
  ls.updateLearnedStyle(st2.id, { spec: { ...st2.spec, background: "dots" } });
  assert.equal(buildProps(ctxFor(t2, "aprendido"), "http://x").custom?.background, st2.spec.background, "vídeo já feito não muda com o estilo");
  const pd = buildProps(ctxFor(t2, "documentario"), "http://x");
  assert.ok(!("custom" in pd), "outros estilos: props como antes (hash dos pedaços igual)");
  assert.match(styleGuidance("aprendido", ctxFor(t2, "aprendido")), /Meu nome/);
  for (const id of ["sticker", "quadro", "cartoon30", "aurora"]) assert.match(styleGuidance(id), /stock_image em ~\d+%/, id);
  ok("estilo aprendido: receita nas props, cópia no job reaproveitada; outros estilos sem 'custom'; roteiro orientado para os 5 estilos");

  if (!fast) {
    console.log("renderStill dos estilos novos e do estilo aprendido");
    const { renderStill, selectComposition } = await import("@remotion/renderer");
    const { getBundle, serveDir } = await import("../lib/remotion");
    // imagens de exemplo: as do repositório (se já baixadas) ou geradas pelo FFmpeg
    fs.mkdirSync(PREVIEW_SRC, { recursive: true });
    for (const n of ["img1", "img2"]) {
      for (const suffix of ["", "-blur"]) {
        const src = path.join(repo, "data", "cache", "style-preview-src", `${n}${suffix}.jpg`);
        const dst = path.join(PREVIEW_SRC, `${n}${suffix}.jpg`);
        if (fs.existsSync(src)) fs.copyFileSync(src, dst);
        else await ffmpeg(["-f", "lavfi", "-i", "testsrc2=size=1600x900:rate=1", "-frames:v", "1", dst]);
      }
    }
    const serveUrl = await getBundle((m) => console.log(`    ${m}`));
    const server = await serveDir(PREVIEW_SRC);
    const outDir = path.join(repo, "data", "cache", "style-test");
    fs.mkdirSync(outDir, { recursive: true });
    let count = 0;
    const still = async (props: import("../remotion/types").VideoProps, frame: number, name: string) => {
      const composition = await selectComposition({ serveUrl, id: "Main", inputProps: props, logLevel: "error" });
      const output = path.join(outDir, `${name}.jpg`);
      await renderStill({ composition, serveUrl, inputProps: props, frame, output, imageFormat: "jpeg", jpegQuality: 80, scale: 0.5, logLevel: "error", chromiumOptions: { gl: "angle" } });
      assert.ok(fs.statSync(output).size > 8_000, output);
      count++;
    };
    try {
      for (const id of ["sticker", "quadro", "cartoon30", "aurora"]) {
        const props = demoProps(id, server.url);
        for (const [i, f] of [40, 66 + 45, 132 + 40, 198 + 40].entries()) await still(props, f, `${id}-${i + 1}`);
        const vert = { ...props, format: "short" as const, width: 1080, height: 1920 };
        await still(vert, 40, `${id}-short`);
      }
      const specs: [string, import("../remotion/learned").LearnedStyleSpec][] = [
        ["padrao", learned.DEFAULT_LEARNED_SPEC],
        ["papel", { ...learned.DEFAULT_LEARNED_SPEC, palette: { background: "#efe6d2", surface: "#fffaf0", text: "#2a2420", accent: "#d64532", accent2: "#2f5fb3" }, background: "paper", headingFont: "hand", bodyFont: "typewriter", photo: { frame: "polaroid", filter: "sepia", motion: "float", radius: 0, border: 0, shadow: true, tilt: 5 }, text: { box: "tape", animation: "slide", align: "center" }, decoration: "doodles", stepFps: 10 }],
        ["noir", { ...learned.DEFAULT_LEARNED_SPEC, palette: { background: "#0b0b0b", surface: "#1a1a1a", text: "#f0f0f0", accent: "#e8c547", accent2: "#888888" }, background: "solid", headingFont: "impact", uppercase: true, photo: { frame: "full", filter: "bw", motion: "kenburns", radius: 0, border: 0, shadow: false, tilt: 0 }, text: { box: "highlight", animation: "wipe", align: "left" }, overlays: { grain: true, vignette: 0.7, scanlines: false, flicker: true, lightLeak: false }, captions: { box: "bar", position: "baixo" } }],
        ["neon", { ...learned.DEFAULT_LEARNED_SPEC, palette: { background: "#0a0420", surface: "#1b0f3a", text: "#ffffff", accent: "#ff2bd6", accent2: "#20e3ff" }, background: "grid", headingFont: "pixel", photo: { frame: "tv", filter: "duotone", motion: "shake", radius: 20, border: 0, shadow: true, tilt: 0 }, text: { box: "outline", animation: "type", align: "center" }, decoration: "stars", overlays: { grain: false, vignette: 0.4, scanlines: true, flicker: false, lightLeak: false } }],
      ];
      for (const [name, spec] of specs) {
        const props = learnedDemoProps(spec, server.url);
        for (const f of [40, 75 * 2 + 50, 75 * 5 + 40]) await still(props, f, `aprendido-${name}-${f}`);
        if (name === "papel" || name === "neon") await still(learnedDemoProps(spec, server.url, { vertical: true }), 40, `aprendido-${name}-short`);
      }
      // prévia do estilo (só a imagem; o .mp4 de 20 s não é feito no teste)
      await ls.renderLearnedPreview(st2.id, { stillOnly: true });
      assert.ok(ls.previewPath(st2.id, "jpg"));
      fs.copyFileSync(ls.previewPath(st2.id, "jpg")!, path.join(outDir, "aprendido-previa.jpg"));
      count++;
    } finally {
      server.close();
    }
    ok(`${count} imagens renderizadas em ${outDir}`);
  }

  if (live) {
    console.log("Claude de verdade (1 chamada): aprender o estilo de 5 quadros do cartoon anos 30");
    const { renderStill, selectComposition } = await import("@remotion/renderer");
    const { getBundle, serveDir } = await import("../lib/remotion");
    const serveUrl = await getBundle(() => {});
    const server = await serveDir(PREVIEW_SRC);
    const ref = path.join(ls.STYLE_INBOX, "cartoon-ref");
    fs.mkdirSync(ref, { recursive: true });
    try {
      const props = demoProps("cartoon30", server.url);
      const composition = await selectComposition({ serveUrl, id: "Main", inputProps: props, logLevel: "error" });
      for (const [i, f] of [30, 90, 150, 200, 250].entries())
        await renderStill({ composition, serveUrl, inputProps: props, frame: f, output: path.join(ref, `p${i + 1}.jpg`), imageFormat: "jpeg", scale: 0.5, logLevel: "error", chromiumOptions: { gl: "angle" } });
    } finally {
      server.close();
    }
    const { style: real } = await ls.learnStyle({ dir: "cartoon-ref" });
    console.log(`    → “${real.name}”: ${real.description}\n      ${JSON.stringify(real.spec)}\n      edição ${JSON.stringify(real.edit)}${real.notes ? ` (${real.notes})` : ""}`);
    assert.ok(["bw", "sepia", "faded"].includes(real.spec.photo.filter) || real.spec.overlays.grain, "viu que é antigo/P&B");
    ok("Claude viu os prints e criou uma receita válida");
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
      process.chdir(repo);
      fs.unlinkSync(path.join(tmp, "remotion"));
    } catch {
      /* já removido */
    }
    process.exit(1);
  });
