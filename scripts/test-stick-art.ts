// Teste da biblioteca de desenhos e dos movimentos capturados do palitinho (sem Claude, sem internet, sem render).
// Rode: npm run test:stick-art
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { STICK_ACTIONS, type Scene, type StickItem } from "../remotion/types";
import type { Body } from "../remotion/stick/core";
import { MOTION_COUNT, enterFrom, hasMotion, heroBody, sampleMotion, walkSpeed, zombieBody } from "../remotion/stick/motion";
import { GAME_ICONS_CREDIT, drawingCount, drawingsFor, findDrawing, readJobDrawings, resolveJobDrawings, searchDrawings } from "../lib/stickIcons";
import { blockSchema, styleGuidance } from "../worker/steps/script";
import { findStickDrawings } from "../worker/steps/visuals";
import type { StepContext } from "../worker/context";

const ok = (m: string) => console.log(`  ✓ ${m}`);
const pts = (b: Body) => Object.values(b).filter((v): v is [number, number] => Array.isArray(v) && typeof v[0] === "number");
// ponto a ponto, pelo nome (os dedos do pé só existem no movimento capturado)
const jump = (a: Body, b: Body) =>
  Math.max(...(Object.keys(a) as (keyof Body)[]).map((k) => {
    const [p, q] = [a[k], b[k]] as unknown as [unknown, unknown];
    return Array.isArray(p) && Array.isArray(q) ? Math.hypot(p[0] - q[0], p[1] - q[1]) : 0;
  }));

// ── desenhos ──
assert.ok(drawingCount() > 8000, String(drawingCount()));
for (const [name, want] of [["tractor", "tractor"], ["trator", "tractor"], ["old oil lantern", "lantern"], ["cow", "cow"], ["television", "tv"], ["boat", "boat"], ["rope", "rope"], ["scarecrow", "scarecrow"]])
  assert.ok(findDrawing(name)?.id.includes(want), `${name} → ${findDrawing(name)?.id}`);
assert.equal(findDrawing("xyzzy plugh"), null);
assert.ok(searchDrawings("lobo", 5).length > 0);
for (const n of ["tractor", "cow"]) assert.ok(!/<script|<image|href=|on\w+=/i.test(findDrawing(n)!.body));
ok(`${drawingCount()} desenhos; busca em português e inglês; nome sem desenho = null`);

// ── movimentos ──
for (const a of STICK_ACTIONS) {
  let worst = 0;
  let prev = heroBody(a, 0, 800, 1);
  for (let i = 1; i <= 60 * 12; i++) {
    const b = heroBody(a, i / 60, 800, 1);
    assert.ok(pts(b).length >= 10 && pts(b).every((p) => p.every(Number.isFinite)), `${a}: ponto inválido em ${i / 60}s`);
    worst = Math.max(worst, jump(prev, b));
    prev = b;
  }
  // golpes são rápidos; um salto (loop mal emendado) passaria disto num quadro de 1/60 s
  assert.ok(worst < 45, `${a}: salto de ${worst.toFixed(0)} px`);
}
assert.ok(MOTION_COUNT >= 40);
assert.ok(hasMotion("andar") && sampleMotion("andar", 1, 800, 1) && walkSpeed("andar") > 100 && !walkSpeed("sentar"));
assert.ok(pts(zombieBody(1, 0.3, true, 900, -1)).every((p) => p.every(Number.isFinite)));
const target = heroBody("cavar", 0, 800, 1);
assert.ok(jump(enterFrom("andar", target, 0, 800, 1), target) > 5, "começa na pose da ação anterior");
assert.ok(jump(enterFrom("andar", heroBody("cavar", 3, 800, 1), 3, 800, 1), heroBody("cavar", 3, 800, 1)) < 0.01);
ok(`${MOTION_COUNT} movimentos; as ${STICK_ACTIONS.length} ações sem saltos por 12 s; passagem suave da ação anterior`);

// ── roteiro → job → crédito ──
const items: StickItem[] = [{ name: "cow", place: "fundo", color: "#ffffff", size: "m" }, { name: "xyzzy plugh", place: "chao" }];
const stick = { setting: "fazenda", action: "cavar", time: "tarde", zombies: 0, props: [], mood: "calmo", items };
const parsed = blockSchema(1).parse({ title: "Teste", chapters: [{ title: "Um", scenes: [{ narration: "Ele cavou.", visual: { type: "stick", searchTerms: ["farm"], stick } }] }] });
assert.equal(parsed.chapters[0].scenes[0].visual.stick!.items!.length, 2);
assert.ok(styleGuidance("palitinho").includes("items:") && styleGuidance("palitinho").includes("cavar"));
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "genio-art-"));
try {
  const scenes = [{ id: "s001", chapterIndex: 0, chapterTitle: "Um", narration: "x", visual: { type: "stick", searchTerms: [], stick } }] as unknown as Scene[];
  fs.writeFileSync(path.join(dir, "scenes.json"), JSON.stringify({ scenes }));
  const ctx = { dir, log: () => {} } as unknown as StepContext;
  findStickDrawings(ctx);
  findStickDrawings(ctx); // de novo: não duplica o crédito
  const credits = JSON.parse(fs.readFileSync(path.join(dir, "credits.json"), "utf8")) as { provider: string; license: string }[];
  assert.equal(credits.filter((c) => c.provider === GAME_ICONS_CREDIT.provider).length, 1);
  assert.equal(credits[0].license, "CC BY 3.0");
  assert.deepEqual(resolveJobDrawings(dir, scenes).missing, ["xyzzy plugh"]);
  const d = drawingsFor(items, readJobDrawings(dir));
  assert.equal(d.length, 1);
  assert.equal(d[0].place, "fundo");
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
ok("roteiro com items → stick-drawings.json → crédito CC BY uma vez; desenho que não existe é ignorado");
console.log("\nOK");
process.exit(0);
