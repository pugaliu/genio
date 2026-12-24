// Teste da Fase 24: biblioteca do palitinho que cresce, movimento em todos os estilos e FPS no molde.
// Rode: npm run test:stick            (inclui renderStill: peças de exemplo conferidas de verdade, fps 12/30/60 e movimento)
//       npm run test:stick -- --fast  (sem renderStill)
// Banco e pasta temporários, Claude simulado (nenhuma chamada real).
// Cobre: registro de cenários (todo cenário pronto tem desenho), catálogo, conserto da receita (cores, caminho SVG,
// números fora da faixa, poses, ids), migração 14 e biblioteca (salvar/listar/apagar), prompt do roteiro (peças
// existentes + como pedir) e o esquema com extra/newPieces, criação no job (1ª tentativa falha → correção → ok;
// limite do Pro → pendente → a Thumbnail cria depois), cópia no job, props do render (peças só nas cenas que usam;
// movimento e fps), molde (fps/movimento padrão e conserto), timeline da Voz a 24 qps, e renderStill.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const fast = process.argv.includes("--fast");
const repo = process.cwd();
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "genio-stick-"));
fs.symlinkSync(path.join(repo, "remotion"), path.join(tmp, "remotion"), "junction");
process.chdir(tmp); // lib/paths usa process.cwd()

let passed = 0;
const ok = (name: string) => {
  passed++;
  console.log(`  ✓ ${name}`);
};

async function main() {
  const types = await import("../remotion/types");

  const { INDOOR_SETTINGS, OUTDOOR_SETTINGS } = await import("../remotion/stick/settings");
  const { INDOOR } = await import("../remotion/stick/core");
  const { BUILTIN_CATALOG, builtinSummary } = await import("../remotion/stick/catalog");
  const lib = await import("../lib/stickLibrary");
  const { getDb } = await import("../lib/db");
  const { ffmpeg, mediaDuration } = await import("../lib/proc");
  const { EditStyleSchema, defaultEditStyle, emptyTemplate, nearestFps } = await import("../lib/templateSchema");
  const { buildProps } = await import("../worker/steps/render");
  const { blockSchema, styleGuidance } = await import("../worker/steps/script");
  const { voice, videoFps } = await import("../worker/steps/voice");
  type StepContext = import("../worker/context").StepContext;
  type StickPiece = import("../remotion/stick/pieces").StickPiece;

  // ── registro e catálogo ──
  for (const s of types.STICK_SETTINGS) assert.ok(INDOOR_SETTINGS[s] || OUTDOOR_SETTINGS[s], `cenário sem desenho: ${s}`);
  for (const s of INDOOR) assert.ok(INDOOR_SETTINGS[s], s);
  assert.equal(BUILTIN_CATALOG.cenario.length, types.STICK_SETTINGS.length);
  assert.equal(BUILTIN_CATALOG.acao.length, types.STICK_ACTIONS.length);
  assert.ok(builtinSummary().includes("milharal") && builtinSummary().includes("comemorar"));
  ok("todo cenário/ação pronto está registrado e no catálogo");

  // ── conserto da receita ──
  assert.equal(lib.sanitizeShape({ t: "path", d: "M0 0 L 10 10 <script>" }).shape, null);
  assert.equal(lib.sanitizeShape({ t: "path", d: "L0 0" }).shape, null, "caminho tem que começar com M");
  assert.equal(lib.sanitizeShape({ t: "rect", x: 0, y: 0, w: 0, h: 10 }).shape, null);
  assert.equal(lib.sanitizeShape({ t: "triangle" }).shape, null);
  const sh = lib.sanitizeShape({ t: "circle", cx: 99999, cy: 1.234567, r: 20, fill: "red", stroke: "#123", op: 7, anim: "girar", speed: 99 }).shape!;
  assert.equal(sh.cx, 3000);
  assert.equal(sh.cy, 1.23);
  assert.equal(sh.fill, undefined, "cor por nome não vale");
  assert.equal(sh.stroke, "#123");
  assert.equal(sh.op, 1);
  assert.equal(sh.speed, 4);
  assert.equal(lib.sanitizeShape({ t: "rect", x: 1, y: 2, w: 3, h: 4, fill: "rgba(10, 20, 30, 0.5)" }).shape!.fill, "rgba(10, 20, 30, 0.5)");
  assert.equal(lib.sanitizeShape({ t: "poly", pts: [0, 0, 10, 0] }).shape, null, "polígono com 2 pontos");
  assert.equal(lib.slugify("Cemitério Velho!"), "cemiterio-velho");
  const bad = lib.sanitizePiece({ kind: "objeto", shapes: [{ t: "path", d: "alert(1)" }] }, { id: "x-bad", kind: "objeto" });
  assert.equal(bad.piece, null);
  assert.ok(bad.problems.some((p) => p.includes("caminho")));
  const act = lib.sanitizePiece({ kind: "acao", frames: [{ lean: 500, head: 0, la: [1], ra: [1, 2], ll: [0, 0], rl: [0, 0], lift: -5 }, { lean: 0, head: 0, la: [160, 0], ra: [160, 0], ll: [0, 0], rl: [0, 0] }], period: 99, effect: "x" }, { id: "dancar", kind: "acao" }).piece!;
  assert.equal(act.kind, "acao");
  if (act.kind === "acao") {
    assert.equal(act.frames[0].lean, 200);
    assert.deepEqual(act.frames[0].la, [-12, -8], "par inválido volta ao padrão");
    assert.equal(act.frames[0].lift, undefined);
    assert.equal(act.period, 4);
    assert.equal(act.effect, "nenhum");
  }
  assert.equal(lib.sanitizePiece({ kind: "acao", frames: [{}] }, { id: "uma-pose", kind: "acao" }).piece, null);
  assert.equal(lib.sanitizePiece({ kind: "cenario", far: [], near: [] }, { id: "vazio", kind: "cenario" }).piece, null);
  ok("receita consertada campo a campo (cores, caminho SVG, faixas, poses, ids)");

  // ── peças de exemplo (feitas à mão, como o Claude faria) ──
  const cemiterio: StickPiece = lib.sanitizePiece(
    {
      kind: "cenario",
      name: "Cemitério",
      description: "cemitério com lápides tortas, árvore seca e portão",
      base: "aberto",
      ground: "#4f6b3a",
      far: [{ t: "path", d: "M-40 830 Q 400 640 900 800 Q 1400 650 1960 830 Z", fill: "#3d5a32", stroke: "ink", sw: 5 }],
      near: [
        ...[150, 420, 1420, 1700].map((x, i) => ({ t: "rect", x, y: 700 - (i % 2) * 30, w: 110, h: 180 + (i % 2) * 30, rx: 50, fill: "#9aa0a6", stroke: "ink", sw: 6, anim: i === 1 ? "balancar" : undefined, amount: 2, ox: x + 55, oy: 880 })),
        { t: "line", x1: 1610, y1: 880, x2: 1610, y2: 600, stroke: "ink", sw: 10 },
        { t: "line", x1: 1560, y1: 650, x2: 1660, y2: 650, stroke: "ink", sw: 10 },
        { t: "path", d: "M300 880 L 300 520 M300 600 L 230 520 M300 640 L 380 560", fill: "none", stroke: "#3a2a1a", sw: 18 },
        { t: "circle", cx: 1200, cy: 300, r: 30, fill: "#fff59a", op: 0.8, anim: "piscar", night: "noite" },
      ],
      tint: "rgba(220,225,235,0.18)",
    },
    { id: "cemiterio", kind: "cenario" },
  ).piece!;
  const guarda: StickPiece = lib.sanitizePiece(
    {
      kind: "objeto",
      name: "Guarda-chuva",
      description: "guarda-chuva vermelho aberto",
      place: "mao",
      shapes: [
        { t: "line", x1: 0, y1: 20, x2: 0, y2: -150, stroke: "ink", sw: 6 },
        { t: "path", d: "M-110 -140 Q 0 -260 110 -140 Q 55 -165 0 -140 Q -55 -165 -110 -140 Z", fill: "#e5484d", stroke: "ink", sw: 5 },
      ],
    },
    { id: "guarda-chuva", kind: "objeto" },
  ).piece!;
  const dragao: StickPiece = lib.sanitizePiece(
    {
      kind: "personagem",
      name: "Dragão",
      description: "dragãozinho verde voando",
      role: "ameaca",
      motion: "voar",
      shapes: [
        { t: "poly", pts: [-20, -120, -120, -230, -40, -150], fill: "#5fae4a", stroke: "ink", sw: 5, anim: "balancar", amount: 18, speed: 2, ox: -20, oy: -120 },
        { t: "ellipse", cx: 0, cy: -100, rx: 90, ry: 45, fill: "#6cc04f", stroke: "ink", sw: 6 },
        { t: "circle", cx: 95, cy: -140, r: 38, fill: "#6cc04f", stroke: "ink", sw: 6 },
        { t: "circle", cx: 108, cy: -150, r: 7, fill: "ink", anim: "piscar", speed: 0.5 },
        { t: "path", d: "M-90 -100 Q -170 -60 -200 -120", fill: "none", stroke: "ink", sw: 10 },
      ],
    },
    { id: "dragao", kind: "personagem" },
  ).piece!;
  const dancar: StickPiece = lib.sanitizePiece(
    {
      kind: "acao",
      name: "Dançar",
      description: "dança balançando os braços",
      period: 1,
      loop: true,
      move: "parado",
      face: "feliz",
      effect: "notas",
      frames: [
        { lean: -8, head: -10, la: [-150, -30], ra: [40, 60], ll: [-20, 10], rl: [10, 30] },
        { lean: 8, head: 10, la: [-40, -60], ra: [150, 30], ll: [-10, 30], rl: [20, 10], lift: 20 },
      ],
    },
    { id: "dancar", kind: "acao" },
  ).piece!;
  assert.ok(cemiterio && guarda && dragao && dancar);
  assert.equal(cemiterio.kind === "cenario" && cemiterio.near.length, 8);
  ok("4 peças de exemplo válidas (cenário, objeto, personagem, ação)");

  // ── banco (migração 14) ──
  const db = getDb();
  assert.ok((db.pragma("user_version", { simple: true }) as number) >= 14);
  lib.savePiece(cemiterio, null, 7);
  lib.savePiece(guarda, null, null);
  assert.equal(lib.listPieces().length, 2);
  assert.equal(lib.getPiece("cemiterio")!.sourceJob, 7);
  assert.ok(lib.deletePiece("guarda-chuva"));
  assert.equal(lib.getPiece("guarda-chuva"), null);
  ok("migração 14 e biblioteca no banco (salvar, listar, apagar)");

  // ── roteiro ──
  const guide = styleGuidance("palitinho");
  assert.ok(guide.includes("extra.setting") && guide.includes("newPieces") && guide.includes("cemiterio"), "a peça existente aparece no prompt");
  const scene = (stick: Record<string, unknown>) => ({ narration: "Ele entrou no cemitério.", visual: { type: "stick", searchTerms: ["stick figure"], stick: { setting: "floresta", action: "andar", time: "noite", zombies: 0, props: [], mood: "tenso", ...stick } } });
  const parsed = blockSchema(1).parse({
    title: "A noite",
    newPieces: [{ id: "dragao", kind: "personagem", description: "dragão verde que voa" }],
    chapters: [{ title: "Um", scenes: [scene({ extra: { setting: "Cemiterio", threat: "dragao" } }), scene({})] }],
  });
  assert.equal(parsed.chapters[0].scenes[0].visual.stick!.extra!.setting, "cemiterio", "id em minúsculas");
  assert.throws(() => blockSchema(1).parse({ title: "A noite", chapters: [{ title: "Um", scenes: [scene({ extra: { setting: "cemitério velho" } })] }] }));
  ok("prompt do roteiro lista a biblioteca e o esquema aceita extra/newPieces");

  // ── peças do job: criar (com correção), limite do Pro, cópia no job ──
  const dir = path.join(tmp, "data", "jobs", "1");
  fs.mkdirSync(dir, { recursive: true });
  const w = (name: string, v: unknown) => fs.writeFileSync(path.join(dir, name), JSON.stringify(v, null, 2));
  const st = (extra?: Record<string, unknown>, more: Record<string, unknown> = {}) => ({ setting: "floresta", action: "andar", time: "noite", zombies: 1, props: [], mood: "tenso", ...(extra ? { extra } : {}), ...more });
  const scenesFile = {
    title: "Teste",
    language: "pt-BR",
    chapters: [{ title: "Um" }],
    stickRequests: [
      { id: "dragao", kind: "personagem", description: "dragão verde que voa" },
      { id: "dancar", kind: "acao", description: "dança" },
    ],
    scenes: [
      { id: "s001", chapterIndex: 0, chapterTitle: "Um", narration: "Cemitério à noite.", visual: { type: "stick", searchTerms: [], stick: st({ setting: "cemiterio", threat: "dragao" }) } },
      { id: "s002", chapterIndex: 0, chapterTitle: "Um", narration: "Sem nada novo.", visual: { type: "stick", searchTerms: [], stick: st() } },
      { id: "s003", chapterIndex: 0, chapterTitle: "Um", narration: "Dança.", visual: { type: "stick", searchTerms: [], stick: st({ action: "dancar", props: ["sumiu"] }) } },
    ],
  };
  w("scenes.json", scenesFile);
  const needs = lib.jobNeeds(scenesFile as never);
  assert.deepEqual(needs.used.sort(), ["cemiterio", "dancar", "dragao", "sumiu"]);
  assert.deepEqual(needs.existing.map((p) => p.id), ["cemiterio"]);
  assert.deepEqual(needs.toCreate.map((r) => r.id).sort(), ["dancar", "dragao"]);
  assert.deepEqual(needs.unknown, ["sumiu"]);

  // renderStill simulado: imagem branca com um quadrado vermelho só quando a peça está na cena (posição muda com o quadro)
  const fakeStill: import("../lib/stickLibrary").StillRenderer = async (props, frame, output) => {
    const has = props.scenes.some((s) => (s.visual.stick?.pieces ?? []).some((p) => (p.kind === "cenario" ? p.far.length + p.near.length > 0 : true)));
    const vf = has ? `drawbox=x=${10 + (frame % 200)}:y=10:w=60:h=60:color=red:t=fill` : "null";
    await ffmpeg(["-f", "lavfi", "-i", "color=c=white:s=480x270", "-vf", vf, "-frames:v", "1", output]);
  };
  const prompts: string[] = [];
  let round = 0;
  const ask = (async (o: { prompt: string }) => {
    prompts.push(o.prompt);
    round++;
    if (round === 1)
      return {
        pieces: [
          { id: "dragao", kind: "personagem", name: "Dragão", description: "", shapes: [{ t: "path", d: "javascript:alert(1)" }] },
          { ...dancar, id: "dancar" },
        ],
      };
    return { pieces: [{ ...dragao, id: "Dragao" }] };
  }) as unknown as import("../lib/stickLibrary").Ask;
  const logs: string[] = [];
  let r = await lib.resolveJobPieces(dir, { jobId: 1, log: (m) => logs.push(m), ask, still: fakeStill, paused: true });
  assert.equal(r.file!.status, "pending", "no limite do Pro fica pendente");
  assert.equal(round, 0, "nenhuma chamada durante a pausa");
  assert.deepEqual(r.file!.pieces.map((p) => p.id), ["cemiterio"], "a que já existe entra mesmo pendente");
  r = await lib.resolveJobPieces(dir, { jobId: 1, log: (m) => logs.push(m), ask, still: fakeStill });
  assert.equal(round, 2, "1 chamada + 1 correção");
  assert.ok(prompts[1].includes("ATENÇÃO") && prompts[1].includes("dragao") && !prompts[1].includes('id "dancar"'), "a correção pede só a que falhou");
  assert.ok(prompts[0].includes("Já existe pronto") && prompts[0].includes("poses-chave"));
  assert.equal(r.file!.status, "done");
  assert.ok(r.changed);
  assert.deepEqual(r.file!.pieces.map((p) => p.id).sort(), ["cemiterio", "dancar", "dragao"]);
  assert.deepEqual(r.file!.failed.map((f) => f.id), ["sumiu"]);
  assert.equal(lib.getPiece("dragao")!.sourceJob, 1);
  assert.equal(lib.getPiece("dragao")!.uses, 1);
  assert.ok(fs.existsSync(path.join(lib.LIBRARY_DIR, "dragao.png")), "prévia da conferência guardada");
  // de novo: nada muda, nenhuma chamada
  r = await lib.resolveJobPieces(dir, { jobId: 1, log: () => {}, ask, still: fakeStill });
  assert.equal(round, 2);
  assert.equal(r.changed, false);
  // apagar da biblioteca não muda o job (cópia)
  lib.deletePiece("dancar");
  assert.ok(lib.readJobPieces(dir).some((p) => p.id === "dancar"));
  ok("job: pendente no limite → cria com 1 chamada + 1 correção → cópia no job; peça desconhecida = plano B");

  // peça que não aparece (fora da tela) é reprovada pela conferência (simulada)
  const invisivel = lib.sanitizePiece({ kind: "objeto", place: "chao", shapes: [{ t: "rect", x: 2900, y: -2900, w: 10, h: 10 }] }, { id: "invisivel", kind: "objeto" }).piece!;
  const blankStill: import("../lib/stickLibrary").StillRenderer = async (_p, _f, output) => {
    await ffmpeg(["-f", "lavfi", "-i", "color=c=white:s=480x270", "-frames:v", "1", output]);
  };
  const reason = await lib.checkPiece(invisivel, blankStill, path.join(tmp, "chk"), path.join(tmp, "chk", "p.png"));
  assert.ok(reason && reason.includes("quase não aparece"));
  ok("conferência reprova peça que não aparece");

  // ── props do render ──
  const t = { ...emptyTemplate(), id: 1, createdAt: "", updatedAt: "" } as unknown as import("../lib/templates").Template;
  t.editStyle = { ...defaultEditStyle(), dynamics: 2, fps: 24 };
  w("timeline.json", { fps: 24, totalFrames: 300, durationSec: 12.5, scenes: ["s001", "s002", "s003"].map((id, i) => ({ id, startFrame: i * 100, durationInFrames: 100, audioSec: 3, audioFile: `audio/${id}.mp3` })) });
  w("visuals.json", { s001: null, s002: null, s003: null });
  w("subtitles.json", [{ start: 0, end: 2, text: "Oi" }]);
  const ctx = { dir, template: t, style: "palitinho", format: "long", job: { id: 1 } } as unknown as StepContext;
  const props = buildProps(ctx, ".");
  assert.equal(props.fps, 24);
  assert.deepEqual(props.edit, { transition: "fade", zoom: "suave", dynamics: 2, link: true });
  assert.deepEqual(props.scenes[0].visual.stick!.pieces!.map((p) => p.id).sort(), ["cemiterio", "dragao"]);
  assert.equal(props.scenes[1].visual.stick!.pieces, undefined, "cena sem peça extra = props iguais às de antes");
  assert.deepEqual(props.scenes[2].visual.stick!.pieces!.map((p) => p.id), ["dancar"]);
  assert.equal(props.scenes[0].speechFrames, 72, "fala em quadros do fps do job");
  t.editStyle = { ...t.editStyle, dynamics: 0 };
  assert.deepEqual(buildProps(ctx, ".").edit, { transition: "fade", zoom: "suave", link: true }, "movimento 0 não entra nas props");
  ok("props do render: peças só nas cenas que usam, movimento e fps");

  // ── molde: fps e movimento ──
  const old = EditStyleSchema.parse({ ...defaultEditStyle(), fps: undefined, dynamics: undefined });
  assert.equal(old.fps, 30);
  assert.equal(old.dynamics, 2);
  assert.equal(EditStyleSchema.parse({ ...defaultEditStyle(), fps: 25, dynamics: 9 }).fps, 24);
  assert.equal(EditStyleSchema.parse({ ...defaultEditStyle(), fps: "60", dynamics: 9 }).dynamics, 3);
  assert.equal(nearestFps(50), 60);
  const { createTemplate, getTemplate } = await import("../lib/templates");
  const created = createTemplate({ ...emptyTemplate(), name: "Palitinho 12", visualStyle: "palitinho", editStyle: { ...defaultEditStyle(), fps: 12, dynamics: 3 } });
  const back = getTemplate(created.id)!;
  assert.equal(back.editStyle.fps, 12);
  assert.equal(back.editStyle.dynamics, 3);
  assert.equal(videoFps({ template: back }), 12);
  db.prepare("UPDATE templates SET edit_style = json_remove(json_remove(edit_style, '$.fps'), '$.dynamics') WHERE id = ?").run(created.id);
  assert.equal(getTemplate(created.id)!.editStyle.fps, 30, "molde antigo = 30 qps");
  assert.equal(getTemplate(created.id)!.editStyle.dynamics, 2);
  ok("molde: fps (12/24/30/60) e movimento (0–3), padrões e conserto");

  // ── Voz a 24 qps (áudio já existente: só os tempos e a narração) ──
  const vdir = path.join(tmp, "data", "jobs", "2");
  fs.mkdirSync(path.join(vdir, "audio"), { recursive: true });
  fs.writeFileSync(path.join(vdir, "scenes.json"), JSON.stringify({ ...scenesFile, scenes: scenesFile.scenes.slice(0, 2) }));
  for (const id of ["s001", "s002"]) {
    await ffmpeg(["-f", "lavfi", "-i", "sine=frequency=440:duration=1.3", "-c:a", "libmp3lame", path.join(vdir, "audio", `${id}.mp3`)]);
    fs.writeFileSync(path.join(vdir, "audio", `${id}.words.json`), JSON.stringify([{ text: "Oi", start: 0.1, end: 0.6 }]));
  }
  const tv = { ...t, editStyle: { ...t.editStyle, fps: 24 } };
  const vctx = { dir: vdir, template: tv, style: "palitinho", format: "long", job: { id: 2 }, log: () => {}, progress: () => {}, checkCancelled: () => {}, signal: new AbortController().signal } as unknown as StepContext;
  await voice(vctx);
  const tl = JSON.parse(fs.readFileSync(path.join(vdir, "timeline.json"), "utf8")) as { fps: number; totalFrames: number; durationSec: number; scenes: { durationInFrames: number; startFrame: number }[] };
  assert.equal(tl.fps, 24);
  assert.equal(tl.scenes[1].startFrame, tl.scenes[0].durationInFrames);
  assert.ok(Math.abs(tl.durationSec - tl.totalFrames / 24) < 1e-9);
  assert.ok(fs.existsSync(path.join(vdir, "audio", "wav", "s001-24qps.wav")));
  const nd = await mediaDuration(path.join(vdir, "narration.wav"));
  assert.ok(Math.abs(nd - tl.durationSec) < 0.05, `narração ${nd} vs ${tl.durationSec}`);
  ok(`Voz a 24 qps: timeline em quadros de 24 e narração do mesmo tamanho (${tl.durationSec.toFixed(2)} s)`);

  if (!fast) {
    console.log("renderStill (peças de verdade, fps e movimento)");
    const still = await lib.remotionStill();
    const out = path.join(repo, "data", "cache", "stick-test");
    fs.mkdirSync(out, { recursive: true });
    for (const p of [cemiterio, guarda, dragao, dancar]) {
      const why = await lib.checkPiece(p, still, path.join(tmp, "chk"), path.join(out, `${p.id}.png`));
      assert.equal(why, null, `${p.id}: ${why}`);
    }
    ok(`4 peças de exemplo desenhadas e aprovadas pela conferência (imagens em ${out})`);
    const why = await lib.checkPiece(invisivel, still, path.join(tmp, "chk"), path.join(out, "invisivel.png"));
    assert.ok(why && why.includes("quase não aparece"), String(why));
    ok("peça fora da tela reprovada no renderStill de verdade");

    // mesmo instante em 30 e 60 qps (e 12) = mesma imagem: as animações não mudam de velocidade com o fps
    const { snapshotProps } = await import("./stick-snapshots");
    const vis = [{ type: "stick" as const, searchTerms: [], stick: { setting: "rua", action: "correr", time: "manha", zombies: 3, props: ["taco"], mood: "panico" } as never }, { type: "list" as const, searchTerms: [], heading: "Três coisas", items: ["Um", "Dois", "Três"] }];
    const at = async (fps: number, sec: number, name: string, dyn = 0, style?: string) => {
      const props = snapshotProps({ fps, visuals: vis, dynamics: dyn });
      if (style) props.style = style as never;
      const f = path.join(out, name);
      await still(props, Math.round(sec * fps), f, 0.5);
      return f;
    };
    for (const sec of [1.0, 5.5]) {
      const a = await at(30, sec, `fps30-${sec}.png`);
      const b = await at(60, sec, `fps60-${sec}.png`);
      const c = await at(12, sec, `fps12-${sec}.png`);
      const d1 = await lib.imageDiff(a, b);
      const d2 = await lib.imageDiff(a, c);
      assert.ok(d1 < 0.004 && d2 < 0.004, `t=${sec}s: 30×60 ${(d1 * 100).toFixed(2)}%, 30×12 ${(d2 * 100).toFixed(2)}%`);
    }
    ok("fps 12/30/60: o mesmo segundo do vídeo dá a mesma imagem (animações na mesma velocidade)");

    // movimento: com dyn 2 a imagem muda (câmera/partículas/textos); sem, igual à de antes
    for (const style of ["palitinho", "documentario", "keynote", "aurora", "sticker"]) {
      const a = await at(30, 1.2, `dyn0-${style}.png`, 0, style);
      const b = await at(30, 1.2, `dyn2-${style}.png`, 2, style);
      const c = await at(30, 5.2, `dyn2-lista-${style}.png`, 2, style);
      assert.ok((await lib.imageDiff(a, b)) > 0.001, `${style}: movimento não mudou nada`);
      assert.ok(fs.statSync(c).size > 5000);
    }
    ok("movimento ligado muda a imagem em 5 estilos (quadros em data/cache/stick-test para conferir a olho)");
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
    try {
      process.chdir(repo);
      fs.unlinkSync(path.join(tmp, "remotion"));
    } catch {
      /* já removido */
    }
    process.exit(1);
  });
