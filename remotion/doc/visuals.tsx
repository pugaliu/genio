// Desenhos que explicam (documentário): dois tamanhos lado a lado na MESMA escala e o corte do chão em camadas com régua.
import React, { useMemo } from "react";
import { AbsoluteFill, interpolate } from "remotion";
import { geoAzimuthalEqualArea, geoPath } from "d3-geo";
import { useCurrentFrame } from "../clock";
import { countUp, fitFont, itemAt, SANS, useLayout } from "../common";
import { clamp, ramp } from "../ease";
import type { DocCompare, DocLayer, RenderScene } from "../types";
import { countryAt } from "./globe";
import { rgba, type DocTheme } from "./look";
import { Punch, SignLine } from "./parts";

/** "4.270 km" → 4270; "2,5 mi" → 2.5. null = sem número. */
export function amountOf(v: string | undefined): number | null {
  const m = v?.match(/\d[\d.,]*/)?.[0];
  if (!m) return null;
  const n = parseFloat(/,\d{1,2}$/.test(m) ? m.replace(/\./g, "").replace(",", ".") : m.replace(/[.,](?=\d{3}\b)/g, ""));
  const unit = v!.toLowerCase().match(/\d\s*(trilh|bilh|milh|mil\b|trillion|billion|million|thousand)/)?.[1] ?? "";
  const k = /^tri/.test(unit) ? 1e12 : /^b/.test(unit) ? 1e9 : /^mil(h|lion)/.test(unit) ? 1e6 : unit ? 1e3 : 1;
  return Number.isFinite(n) ? n * k : null;
}

type Side = { d: string; w: number; h: number; x0: number; y0: number };
/** As duas silhuetas na mesma escala, cabendo na caixa. null = algum lado não é país. */
function outlines(pair: DocCompare[], boxW: number, boxH: number): Side[] | null {
  const homes = pair.map((c) => (typeof c.lat === "number" && typeof c.lon === "number" ? countryAt(c.lat, c.lon) : null));
  if (homes.some((h) => !h) || homes[0]!.index === homes[1]!.index) return null;
  const draw = (k: number) =>
    homes.map((h) => {
      const path = geoPath(geoAzimuthalEqualArea().rotate([-h!.center[0], -h!.center[1]]).scale(k).translate([0, 0]).precision(0.4));
      const [[x0, y0], [x1, y1]] = path.bounds(h!.main);
      return { d: path(h!.main) ?? "", w: x1 - x0, h: y1 - y0, x0, y0 };
    });
  const t = draw(1000);
  return draw(1000 * Math.min(...t.map((s) => Math.min(boxW / s.w, boxH / s.h))));
}

export const Compare: React.FC<{ scene: RenderScene; th: DocTheme }> = ({ scene, th }) => {
  const frame = useCurrentFrame();
  const { width: W, height: H, vertical } = useLayout();
  const pair = (scene.visual.compare ?? []).slice(0, 2);
  const boxW = vertical ? W * 0.42 : W * 0.32;
  const boxH = vertical ? H * 0.3 : H * 0.44;
  const shapes = useMemo(() => outlines(pair, boxW, boxH), [scene.visual.compare, boxW, boxH]); // eslint-disable-line react-hooks/exhaustive-deps
  const nums = pair.map((c) => amountOf(c.value));
  const top = Math.max(...nums.map((n) => n ?? 0));
  const floor = vertical ? H * 0.52 : H * 0.66;
  const winner = nums[1] !== null && nums[0] !== null && nums[1] > nums[0] ? 1 : 0;
  const push = 1 + 0.035 * interpolate(frame, [0, scene.durationInFrames], [0, 1], clamp);
  return (
    <AbsoluteFill style={{ transform: `scale(${push})` }}>
      {scene.visual.heading && (
        <div style={{ position: "absolute", left: 0, right: 0, top: vertical ? 230 : 76, padding: "0 90px" }}>
          <Punch th={th} text={scene.visual.heading} size={fitFont(scene.visual.heading, 74, 46, 26)} align="center" dur={scene.durationInFrames} />
        </div>
      )}
      <svg width={W} height={H} style={{ position: "absolute", inset: 0 }}>
        <path d={`M${W * 0.06} ${floor + 14}H${W * 0.94}`} stroke={th.edge} strokeWidth={3} />
        {pair.map((c, i) => {
          const at = itemAt(scene, i, 8, 26);
          const p = ramp(frame, at, at + 16, 0, 1, "enter");
          const cx = W * (i ? 0.72 : 0.28);
          const s = shapes?.[i];
          const main = i === winner;
          const h = s ? s.h : boxH * (nums[i] !== null && top ? Math.max(0.04, nums[i]! / top) : 0.6);
          const w = s ? s.w : boxW * 0.62;
          const long = /\bkm\b(?!\s*[²2])/i.test(c.value ?? "");
          return (
            <g key={i} opacity={p}>
              {s ? (
                <g transform={`translate(${cx - s.x0 - s.w / 2} ${floor - s.y0 - s.h + (1 - p) * 50})`}>
                  <path d={s.d} fill="#000" opacity={0.45} transform="translate(12 14)" />
                  {[8, 6, 4, 2].map((o) => <path key={o} d={s.d} fill={th.deep} transform={`translate(${o * 0.4} ${o})`} />)}
                  <path d={s.d} fill={main ? th.hot : th.land} stroke={main ? th.accent : th.soft} strokeWidth={3} strokeLinejoin="round" />
                </g>
              ) : (
                <g>
                  <rect x={cx - w / 2} y={floor - h * p} width={w} height={h * p} fill={main ? th.accent : th.land} />
                  <rect x={cx + w / 2 - 16} y={floor - h * p} width={16} height={h * p} fill="#000" opacity={0.25} />
                </g>
              )}
              {s && long && (
                <g stroke={main ? th.accent : th.soft} strokeWidth={5} strokeLinecap="round" transform={`translate(${cx - w / 2 - 46} ${floor})`}>
                  <path d={`M0 0V${-h * ramp(frame, at + 8, at + 34, 0, 1, "travel")}`} />
                  <path d="M-16 0H16" />
                  <path d={`M-16 ${-h}H16`} opacity={ramp(frame, at + 30, at + 34)} />
                </g>
              )}
            </g>
          );
        })}
      </svg>
      {pair.map((c, i) => {
        const at = itemAt(scene, i, 8, 26);
        const p = ramp(frame, at + 4, at + 34, 0, 1, "enter");
        return (
          <div key={i} style={{ position: "absolute", top: floor + 26, left: W * (i ? 0.72 : 0.28) - W * 0.23, width: W * 0.46, textAlign: "center", opacity: ramp(frame, at + 2, at + 12) }}>
            {c.value && <div style={{ fontFamily: th.font, fontWeight: th.weight, fontSize: fitFont(c.value, vertical ? 92 : 96, 48, 9) * th.k, lineHeight: 1.05, color: i === winner ? th.accent : "white" }}>{countUp(c.value, p)}</div>}
            <div style={{ fontFamily: SANS, fontWeight: 600, fontSize: fitFont(c.name, vertical ? 42 : 40, 28, 22), color: th.soft, marginTop: 4 }}>{c.name}</div>
          </div>
        );
      })}
    </AbsoluteFill>
  );
};

/** Beira de camada: ondulada e sempre igual para a mesma cena. */
const edge = (seed: number, w: number, amp: number) => {
  let d = `M-40 0`;
  for (let x = -40; x <= w + 40; x += 40) d += `L${x} ${(Math.sin(x / 170 + seed * 2.1) * amp + Math.sin(x / 61 + seed * 5.3) * amp * 0.4).toFixed(1)}`;
  return d;
};

export const Section: React.FC<{ scene: RenderScene; th: DocTheme; captions: boolean }> = ({ scene, th, captions }) => {
  const frame = useCurrentFrame();
  const { width: W, height: H, vertical } = useLayout();
  const layers: DocLayer[] = (scene.visual.layers ?? []).slice(0, 6);
  const n = Math.max(1, layers.length);
  const y0 = vertical ? H * 0.24 : H * 0.24;
  const y1 = vertical ? H * 0.64 : captions ? H * 0.85 : H * 0.95;
  const step = (y1 - y0) / n;
  const spread = Math.max(14, Math.floor((scene.speechFrames * 0.75) / n));
  const at = layers.map((_, i) => (i ? itemAt(scene, i, 8, spread) : Math.min(8, itemAt(scene, 0, 8, spread)))); // a 1ª camada já abre a cena
  const now = at.filter((a) => frame >= a).length - 1; // camada que está sendo dita
  const dive = interpolate(frame, [0, scene.durationInFrames], [0, 1], clamp);
  const ruler = vertical ? 70 : 120;
  const depthAt = Math.max(0, layers.length ? ramp(frame, at[0], at[n - 1] + 14) : 0);
  return (
    <AbsoluteFill style={{ transform: `scale(${1.02 + 0.05 * dive}) translateY(${-14 * dive}px)` }}>
      <svg width={W} height={H} style={{ position: "absolute", inset: 0 }}>
        {layers.map((_, i) => {
          const p = ramp(frame, at[i], at[i] + 16, 0, 1, "enter");
          const y = y0 + i * step + (1 - p) * 70;
          const tone = [th.land, th.lift, th.base, th.deep][Math.min(3, Math.floor((i / n) * 4))];
          const on = i === now;
          return (
            <g key={i} transform={`translate(0 ${y})`} opacity={p}>
              <path d={`${edge(i + scene.index, W, 13)}V${H}H-40Z`} fill={tone} />
              {/* textura: pedrinhas e riscos, cada vez mais fechados para baixo */}
              {Array.from({ length: 26 + i * 8 }, (_, k) => {
                const x = (k * 733.3 + i * 191) % W;
                const yy = 34 + ((k * 97.7 + i * 53) % Math.max(20, step - 40));
                return i % 2 ? <path key={k} d={`M${x} ${yy}h${18 + (k % 4) * 9}`} stroke={th.edge} strokeOpacity={0.35} strokeWidth={3} /> : <circle key={k} cx={x} cy={yy} r={2 + (k % 3)} fill={th.edge} opacity={0.4} />;
              })}
              <path d={edge(i + scene.index, W, 13)} fill="none" stroke={on ? th.accent : th.edge} strokeWidth={on ? 7 : 3} />
              {on && <path d={`${edge(i + scene.index, W, 13)}V${step}H-40Z`} fill={rgba(th.accent, 0.13)} />}
            </g>
          );
        })}
        {/* régua de profundidade */}
        <g transform={`translate(${ruler} ${y0})`} stroke="#fff" strokeLinecap="round">
          <path d={`M0 0V${(y1 - y0) * depthAt}`} strokeWidth={5} />
          {Array.from({ length: n * 5 }, (_, i) => (i / (n * 5) <= depthAt ? <path key={i} d={`M0 ${(i * step) / 5}h${i % 5 ? 14 : 30}`} strokeWidth={4} opacity={i % 5 ? 0.6 : 1} /> : null))}
        </g>
      </svg>
      {layers.map((l, i) => {
        const p = ramp(frame, at[i] + 4, at[i] + 16, 0, 1, "enter");
        const on = i === now;
        const size = Math.min(step * 0.42, fitFont(l.name, vertical ? 68 : 80, 40, 18));
        return (
          <div key={i} style={{ position: "absolute", left: ruler + 64, right: vertical ? 90 : 150, top: y0 + i * step, height: step, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 30, opacity: p, transform: `translateX(${(1 - p) * 40}px)` }}>
            <span style={{ fontFamily: th.font, fontWeight: th.weight, textTransform: "uppercase", fontSize: size * th.k, lineHeight: 1.05, color: on ? "white" : th.soft, textShadow: `0 3px 18px ${th.deep}` }}>{l.name}</span>
            {l.depth && <span style={{ fontFamily: th.font, fontWeight: th.weight, fontSize: size * th.k, color: on ? th.accent : th.soft, whiteSpace: "nowrap", textShadow: `0 3px 18px ${th.deep}` }}>{l.depth}</span>}
          </div>
        );
      })}
      {scene.visual.heading && (
        <div style={{ position: "absolute", left: ruler, right: 100, top: vertical ? 220 : 76 }}>
          <Punch th={th} text={scene.visual.heading} size={fitFont(scene.visual.heading, 82, 48, 26)} dur={scene.durationInFrames} />
          <SignLine th={th} width={360} grow={ramp(frame, 4, 24)} />
        </div>
      )}
    </AbsoluteFill>
  );
};
