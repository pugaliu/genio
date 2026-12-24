// Teste do "ofício" dos moldes (sem Claude, sem vídeo): formato Short no molde, estilos de história, orientação de cada estilo,
// campos novos das cenas (estranhezas, elenco 3D, mapa com posição, selo) e o editor de cenas.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { z } from "zod";
import { documentaryCraftLines, isStoryStyle, isUniversalStory, longCraftLines, noirCraftLines, shortCraftLines, styleGuide, weirdWorldLines } from "../lib/craft";
import { applyStick } from "../lib/sceneEdit";
import { findDrawing } from "../lib/stickIcons";
import { draftToTemplate } from "../lib/templateAuto";
import { BUILTIN_STYLES, defaultEditStyle, EDIT_PRESETS, emptyTemplate, SHORT_PRESETS, TemplateInputSchema } from "../lib/templateSchema";
import { ROOT_DIR } from "../lib/paths";
import { CAST_HEADS, SHOTS, STICK_LOOKS, STICK_ODDS, type ScenesFile } from "../remotion/types";
import { atlasLook } from "../remotion/atlas";
import { NOIR, noirDrawings } from "../remotion/stick/noir";
import { heroLook } from "../remotion/stick/characters";
import { STYLES } from "../remotion/styles";
import { blockSchema, isWeird, styleGuidance } from "../worker/steps/script";

// 1) molde Short
const base = { ...emptyTemplate(), name: "Teste" };
assert.equal(TemplateInputSchema.parse(base).format, "long");
assert.ok(TemplateInputSchema.safeParse({ ...base, format: "short", shortSeconds: 40 }).success);
assert.ok(!TemplateInputSchema.safeParse({ ...base, format: "short", shortSeconds: 10 }).success);
const { format: _f, shortSeconds: _s, ...old } = base;
void _f;
void _s;
assert.equal(TemplateInputSchema.parse(old).shortSeconds, 40, "molde antigo ganha os padrões");
const draft = { name: "X1", niche: "n", language: "pt-BR", goal: "", audience: "", targetMinutes: 8, voiceId: "", voiceRate: "0", visualStyle: "mundo3d", scriptRules: { hook: "", structure: "", subscribeCta: "", subscribeCtaMoment: "" }, thumbnailStyle: { preset: "impacto", notes: "" }, productName: "", productUrl: "", productPitch: "", productMoment: "", syntheticContent: false, notes: "", research: "" };
assert.equal(draftToTemplate({ ...draft, format: "short", shortSeconds: 500 }, { description: "", links: [] }, []).shortSeconds, 180);
assert.equal(draftToTemplate(draft, { description: "", links: [] }, []).format, "long");
console.log("✓ formato Short no molde");

// 2) todo estilo e preset existe de ponta a ponta
for (const s of BUILTIN_STYLES) {
  assert.ok(STYLES[s.id as keyof typeof STYLES], `estilo ${s.id} registrado no Remotion`);
  assert.ok(fs.existsSync(path.join(ROOT_DIR, "public", "style-previews", `${s.id}.mp4`)), `prévia de ${s.id}`);
  assert.ok(styleGuidance(s.id).length > 200, `orientação de ${s.id}`);
}
for (const p of EDIT_PRESETS) {
  const f = "preview" in p ? p.preview : p.visualStyle;
  assert.ok(fs.existsSync(path.join(ROOT_DIR, "public", "style-previews", `${f}.mp4`)), `prévia do preset ${p.id}`);
}
assert.ok(SHORT_PRESETS.every((id) => EDIT_PRESETS.some((p) => p.id === id)));
const photo = BUILTIN_STYLES.map((s) => s.id).filter((s) => !isStoryStyle(s));
assert.equal(new Set(photo.map((s) => styleGuide(s))).size, photo.length, "cada estilo de fotos tem o próprio guia");
for (const s of photo) if (s !== "pixel") assert.ok(atlasLook({ style: s as never }), `mapa de ${s}`);
assert.equal(atlasLook({ style: "mundo3d" }), null);
console.log(`✓ ${BUILTIN_STYLES.length} estilos e ${EDIT_PRESETS.length} presets com prévia, orientação e mapa`);

// 3) orientação do roteiro
const g3 = styleGuidance("mundo3d");
for (const w of [...CAST_HEADS, ...SHOTS, ...STICK_ODDS]) assert.ok(g3.includes(w), `3D fala de ${w}`);
assert.ok(styleGuidance("palitinho").includes("olhos_no_ceu") && styleGuidance("documentario").includes("lat"));
assert.ok(isWeird({ ...base, editStyle: { ...defaultEditStyle(), preset: "mundo-3d" } }) && isWeird({ ...base, niche: "um mundo fictício" }) && !isWeird(base));
assert.ok(shortCraftLines(true, 40).join().includes("40 s") && longCraftLines(false).length > longCraftLines(true).length && documentaryCraftLines().length > 3 && weirdWorldLines().length > 5);
// ninguém é herói fixo: a bandana saiu, e roteiro antigo (sem look ou com ela) cai no homem comum
assert.ok(!STICK_LOOKS.includes("bandana" as never) && !/bandana vermelha|protagonista com bandana/i.test(styleGuidance("palitinho")));
assert.ok(heroLook(undefined) === "homem" && heroLook("bandana") === "homem" && heroLook("menina") === "menina");
for (const l of STICK_LOOKS) assert.ok(styleGuidance("palitinho").includes(l), `roteiro conhece o look ${l}`);
// Stickerman Noir: animado, mas para qualquer assunto; um vermelho só por cena
const noir = styleGuidance("noir");
assert.ok(isStoryStyle("noir") && isUniversalStory("noir") && !isUniversalStory("palitinho") && !isUniversalStory("mundo3d"));
for (const w of ["text_card", "stat", "quote", "map", "vulto", "Nunca duas cartelas"]) assert.ok(noir.includes(w), `noir fala de ${w}`);
assert.ok(!noir.includes("cena do NARRADOR") && styleGuidance("palitinho").includes("cena do NARRADOR"));
assert.ok(noirCraftLines().join().includes("VERMELHO"));
const d = (name: string, word?: string) => ({ id: name, name, place: "chao" as const, body: "", box: 24, line: false, word });
assert.deepEqual(noirDrawings([d("a"), d("b", "chave")]).map((x) => x.color === NOIR.red), [false, true], "vermelho no objeto da palavra");
assert.deepEqual(noirDrawings([d("a"), d("b")]).map((x) => x.color === NOIR.red), [true, false], "sem palavra, no primeiro");
assert.ok(atlasLook({ style: "noir" }));
console.log("✓ orientações do roteiro, looks e noir");

// 4) cenas: campos novos aceitos; valor errado some sem derrubar o roteiro
const scene = (visual: unknown) => ({ narration: "Uma frase de teste para a cena.", visual });
const wrap = (visual: unknown) => ({ title: "Teste", chapters: [{ title: "Um", scenes: [scene(visual)] }] });
const stick = { setting: "rua", action: "andar", time: "manha", zombies: 0, props: [], mood: "calmo" };
const parse = (v: unknown) => blockSchema(1).safeParse(wrap(v));
const ok = parse({ type: "stick", searchTerms: ["street"], stick: { ...stick, odd: ["gigante"], shot: "close", hero: { head: "tv", color: "#e2574c" }, others: [{ head: "nuvem", color: "#8fb7de", action: "rir" }] } });
assert.ok(ok.success, JSON.stringify(ok.error?.issues));
const st = (ok.data as { chapters: { scenes: { visual: { stick?: Record<string, unknown> } }[] }[] }).chapters[0].scenes[0].visual.stick!;
assert.deepEqual(st.odd, ["gigante"]);
assert.equal(st.shot, "close");
assert.equal((st.others as unknown[]).length, 1);
assert.ok(parse({ type: "stick", searchTerms: ["street"], stick: { ...stick, odd: ["nao_existe"], shot: "voando", hero: { head: "pato", color: "azul" } } }).success, "valor errado não derruba");
assert.ok(z.toJSONSchema(blockSchema(2)).properties?.chapters, "o schema do roteiro vira JSON Schema (senão o Claude responde sem formato)");
const map = parse({ type: "map", searchTerms: ["florence"], place: "Florença", lat: 43.7, lon: 11.2, stamp: "1503 · FLORENÇA" });
assert.ok(map.success);
assert.ok(parse({ type: "map", searchTerms: ["harbor"], place: "X", lat: 999, lon: 11 }).success);
console.log("✓ campos novos das cenas");

// 5) editor de cenas: estranheza e câmera
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "genio-craft-"));
const file = { scenes: [{ id: "s001", narration: "x", visual: { type: "stick", searchTerms: ["street"], stick: { ...stick, hero: { head: "tv", color: "#e2574c" } } } }] } as unknown as ScenesFile;
assert.match(applyStick(dir, file, 0, { odd: "clones", shot: "close" })!, /clones.*close/);
assert.equal(applyStick(dir, file, 0, { odd: "clones" }), null, "sem mudança, sem render");
assert.match(applyStick(dir, file, 0, { odd: "" })!, /nenhuma/);
assert.equal(file.scenes[0].visual.stick!.hero!.head, "tv", "elenco preservado");
fs.rmSync(dir, { recursive: true, force: true });
assert.ok(findDrawing("umbrella"));
console.log("✓ editor de cenas");
