// Teste dos Moldes (Fase 4). Rode: npm run test:templates
// --auto também chama o Claude com web para gerar um molde (gasta um pouco do limite do Pro).
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  createTemplate,
  deleteTemplate,
  emptyTemplate,
  getTemplate,
  listTemplates,
  TemplateConflictError,
  TemplateInputSchema,
  updateTemplate,
} from "../lib/templates";
import { listVoices, makeVoicePreview, parseVoiceList, VOICE_PREVIEW_DIR } from "../lib/voices";
import { draftToTemplate, generateTemplateDraft } from "../lib/templateAuto";
import { getDb } from "../lib/db";

const withAuto = process.argv.includes("--auto");

async function main() {
  // 1) Validação
  const base = { ...emptyTemplate(), name: "Teste Fase 4" };
  assert.ok(TemplateInputSchema.safeParse(base).success);
  assert.ok(!TemplateInputSchema.safeParse({ ...base, name: "" }).success);
  assert.ok(!TemplateInputSchema.safeParse({ ...base, targetMinutes: 5 }).success);
  assert.ok(!TemplateInputSchema.safeParse({ ...base, voiceRate: "10%" }).success);
  assert.ok(!TemplateInputSchema.safeParse({ ...base, productUrl: "loja.com" }).success);
  assert.ok(TemplateInputSchema.safeParse({ ...base, productUrl: "https://loja.com/x" }).success);
  console.log("✓ validação");

  // 2) Banco: criar, ler, editar, um molde por canal, apagar
  const db = getDb();
  const ch = db.prepare("INSERT INTO channels (slug, name) VALUES (?, ?)").run(`teste-f4-${Date.now()}`, "Canal teste F4");
  const channelId = Number(ch.lastInsertRowid);
  const full = {
    ...base,
    channelId,
    niche: "aquarismo",
    scriptRules: { hook: "pergunta", structure: "5 capítulos", subscribeCta: "Inscreva-se", subscribeCtaMoment: "após o 1º capítulo" },
    thumbnailStyle: { preset: "numero" as const, notes: "amarelo", references: true },
    productName: "Guia",
    productUrl: "https://exemplo.com/guia",
    syntheticContent: true,
    referenceLinks: ["https://www.youtube.com/@exemplo"],
  };
  const t = createTemplate(full);
  try {
    const got = getTemplate(t.id)!;
    assert.equal(got.name, "Teste Fase 4");
    assert.equal(got.channelId, channelId);
    assert.deepEqual(got.scriptRules, full.scriptRules);
    assert.deepEqual(got.thumbnailStyle, full.thumbnailStyle);
    assert.deepEqual(got.referenceLinks, full.referenceLinks);
    assert.equal(got.syntheticContent, true);
    assert.ok(listTemplates().some((x) => x.id === t.id));
    assert.throws(() => createTemplate({ ...full, name: "Outro" }), TemplateConflictError);
    const up = updateTemplate(t.id, { ...full, targetMinutes: 25, voiceRate: "-10%" })!;
    assert.equal(up.targetMinutes, 25);
    assert.equal(up.voiceRate, "-10%");
  } finally {
    assert.ok(deleteTemplate(t.id));
    db.prepare("DELETE FROM channels WHERE id = ?").run(channelId);
  }
  assert.equal(getTemplate(t.id), null);
  console.log("✓ banco (criar/ler/editar/um por canal/apagar)");

  // 3) Vozes
  const parsed = parseVoiceList(
    "Name   Gender    ContentCategories      VoicePersonalities\n-----  ------\npt-BR-AntonioNeural               Male      General                Friendly, Positive\nen-US-AvaNeural                   Female    Conversation, Copilot  Expressive, Caring\n",
  );
  assert.deepEqual(parsed.map((v) => v.id), ["pt-BR-AntonioNeural", "en-US-AvaNeural"]);
  assert.equal(parsed[1].personalities, "Expressive, Caring");
  const { voices, source } = await listVoices();
  assert.ok(voices.some((v) => v.locale === "pt-BR"));
  console.log(`✓ vozes: ${voices.length} (${source}), pt-BR: ${voices.filter((v) => v.locale === "pt-BR").map((v) => v.id).join(", ")}`);

  const file = await makeVoicePreview("pt-BR-FranciscaNeural", "-10%");
  const size = fs.statSync(path.join(VOICE_PREVIEW_DIR, file)).size;
  assert.ok(size > 5_000, "MP3 muito pequeno");
  console.log(`✓ amostra de voz: ${file} (${Math.round(size / 1024)} KB)`);

  // 4) Normalização do rascunho automático (sem chamar o Claude)
  const norm = draftToTemplate(
    {
      name: "X",
      niche: "n",
      language: "en",
      goal: "",
      audience: "",
      targetMinutes: 90,
      voiceId: "pt-BR-AntonioNeural", // idioma errado → troca
      voiceRate: "15",
      visualStyle: "keynote",
      scriptRules: { hook: "h", structure: "s", subscribeCta: "c", subscribeCtaMoment: "m" },
      thumbnailStyle: { preset: "impacto", notes: "" },
      productName: "",
      productUrl: "loja.com",
      productPitch: "",
      productMoment: "",
      syntheticContent: false,
      notes: "obs",
      research: "pesquisa",
    },
    { description: "abc", links: [] },
    voices,
  );
  assert.equal(norm.language, "en-US");
  assert.equal(norm.targetMinutes, 60);
  // a voz escolhida é do idioma do molde (pode ser edge-tts "en-US-…" ou local Kokoro/Piper em inglês dos EUA)
  assert.equal(voices.find((v) => v.id === norm.voiceId)?.locale, "en-US", norm.voiceId);
  assert.equal(norm.voiceRate, "+15%");
  assert.equal(norm.productUrl, "");
  assert.equal(norm.mode, "auto");
  console.log("✓ normalização do rascunho");

  // 5) Molde automático de verdade (Claude + web)
  if (withAuto) {
    console.log("… gerando molde automático com o Claude (pode levar alguns minutos)");
    const t0 = Date.now();
    const r = await generateTemplateDraft({
      description:
        "Canal em inglês sobre aquarismo para iniciantes: como montar e manter o primeiro aquário plantado, erros comuns, peixes fáceis. Tom calmo e didático. Sem produto por enquanto.",
      links: ["https://en.wikipedia.org/wiki/Aquascaping"],
    });
    assert.ok(TemplateInputSchema.safeParse(r.template).success);
    console.log(`✓ molde automático em ${Math.round((Date.now() - t0) / 1000)} s:`);
    console.log(JSON.stringify(r.template, null, 2));
  } else {
    console.log("(pule) molde automático — rode com --auto para testar com o Claude");
  }
  console.log("\nTudo certo ✅");
}

main().catch((e) => {
  console.error("❌", e);
  process.exit(1);
});
