// Desenhos que explicam (documentário): dois tamanhos lado a lado na MESMA escala e o corte do chão em camadas com régua.
import React, { useMemo } from "react";
import { AbsoluteFill, interpolate } from "remotion";
import { geoAzimuthalEqualArea, geoPath } from "d3-geo";
import { useCurrentFrame } from "../clock";
import { countUp, fitFont, itemAt, SANS, useLayout } from "../common";
import { clamp, ramp } from "../ease";
import { mix } from "../stick/cine/look";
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

/** Corte do terreno REAL entre dois lugares (NOAA ETOPO 2022, lib/relief.ts): desenhado da esquerda para a direita, com o mar e o ponto mais alto. */
export const Terrain: React.FC<{ scene: RenderScene; th: DocTheme; captions: boolean }> = ({ scene, th, captions }) => {
  const frame = useCurrentFrame();
  const { width: W, height: H, vertical } = useLayout();
  const { m, km } = scene.visual.terrain!;
  const { from, to } = scene.visual.route!;
  const x0 = vertical ? 90 : 170;
  const x1 = W - x0;
  const bottom = vertical ? H * 0.5 : captions ? H * 0.63 : H * 0.72;
  const top = vertical ? H * 0.28 : H * 0.34;
  const hi = Math.max(...m);
  const lo = Math.min(...m);
  const span = Math.max(500, Math.min(km * 4, 1500), hi - Math.min(0, lo)); // planície não vira montanha
  const floor = Math.min(0, lo);
  const yOf = (v: number) => bottom - ((v - floor) / span) * (bottom - top);
  const xOf = (i: number) => x0 + ((x1 - x0) * i) / (m.length - 1);
  const end = Math.max(40, Math.min(110, scene.speechFrames * 0.6));
  const k = ramp(frame, 6, end, 0, 1, "travel");
  const head = k * (m.length - 1);
  const line = (from0: number, to0: number, floor0?: number) => {
    const pts = [];
    for (let i = from0; i <= Math.min(to0, Math.floor(head)); i++) pts.push(`${xOf(i).toFixed(1)} ${yOf(floor0 === undefined ? m[i] : floor0).toFixed(1)}`);
    const i = Math.min(m.length - 2, Math.floor(head));
    const f = head - i;
    pts.push(`${xOf(head).toFixed(1)} ${yOf(floor0 === undefined ? m[i] * (1 - f) + m[i + 1] * f : floor0).toFixed(1)}`);
    return pts;
  };
  const ground = line(0, m.length - 1);
  // na travessia de um oceano o que impressiona é o fundo, não a praia
  const deep = -lo > hi * 2 && lo < -200;
  const mark = deep ? lo : hi;
  const peak = m.indexOf(mark);
  const peakIn = ramp(frame, 6 + (end - 6) * 0.72, end + 8, 0, 1, "impact");
  const showPeak = Math.abs(mark) > 60 && head >= peak;
  const y = yOf(mark);
  const seaY = yOf(0);
  const fmt = (n: number) => n.toLocaleString("pt-BR");
  const px = Math.max(x0 + 130, Math.min(x1 - 130, xOf(peak)));
  const label: React.CSSProperties = { fontFamily: th.font, fontWeight: th.weight, textTransform: "uppercase", color: "#fff", textShadow: `0 3px 18px ${th.deep}`, lineHeight: 1.1 };
  const push = 1 + 0.04 * interpolate(frame, [0, scene.durationInFrames], [0, 1], clamp);
  const wet = floor < -20;
  return (
    <AbsoluteFill style={{ transform: `scale(${push})` }}>
      <svg width={W} height={H} style={{ position: "absolute", inset: 0 }}>
        <defs>
          <linearGradient id="terra" x1="0" y1={top} x2="0" y2={bottom + 130} gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor={th.hot} />
            <stop offset="0.55" stopColor={th.land} />
            <stop offset="1" stopColor={th.deep} />
          </linearGradient>
        </defs>
        {/* linhas de altitude */}
        {[0.25, 0.5, 0.75, 1].map((q) => <path key={q} d={`M${x0} ${bottom - q * (bottom - top)}H${x1}`} stroke={th.edge} strokeOpacity={0.35} strokeWidth={2} strokeDasharray="4 14" />)}
        {wet && <path d={`M${x0} ${seaY}H${xOf(head)}V${bottom + 130}H${x0}Z`} fill={mix(th.lift, "#5f9fd0", 0.35)} opacity={0.6} />}
        <path d={`M${x0} ${bottom + 130}L${ground.join("L")}L${xOf(head)} ${bottom + 130}Z`} fill="url(#terra)" />
        {/* a face do corte: traços que afundam a partir do chão */}
        {Array.from({ length: 90 }, (_, i) => {
          const at = (i / 89) * (m.length - 1);
          if (at > head) return null;
          const gy = yOf(m[Math.round(at)]);
          return <path key={i} d={`M${xOf(at)} ${gy + 14 + (i % 3) * 8}V${gy + 40 + ((i * 37) % 60)}`} stroke="#000" strokeOpacity={0.16} strokeWidth={5} strokeLinecap="round" />;
        })}
        {wet && <path d={`M${x0} ${seaY}H${xOf(head)}`} stroke="#fff" strokeOpacity={0.5} strokeWidth={3} strokeDasharray="14 10" />}
        <path d={`M${ground.join("L")}`} fill="none" stroke={th.accent} strokeWidth={7} strokeLinejoin="round" strokeLinecap="round" />
        {k < 1 && <circle cx={xOf(head)} cy={Number(ground[ground.length - 1].split(" ")[1])} r={13} fill="#fff" />}
        {showPeak && (
          <g opacity={Math.min(1, peakIn)}>
            <path d={`M${xOf(peak)} ${y - 18}V${y - 74 * peakIn}`} stroke="#fff" strokeWidth={5} strokeLinecap="round" />
            <circle cx={xOf(peak)} cy={y} r={11} fill="#fff" stroke={th.deep} strokeWidth={4} />
          </g>
        )}
        {/* régua da distância */}
        <g transform={`translate(0 ${bottom + 150})`} stroke="#fff" strokeWidth={4} strokeLinecap="round" opacity={0.9}>
          <path d={`M${x0} 0H${xOf(head)}`} />
          <path d={`M${x0} -14V14`} />
          {k >= 1 && <path d={`M${x1} -14V14`} />}
        </g>
      </svg>
      {showPeak && <div style={{ ...label, position: "absolute", left: px - 300, width: 600, top: y - 74 - 74 * th.k, textAlign: "center", fontSize: 58 * th.k, opacity: Math.min(1, peakIn) }}>{fmt(mark).replace("-", "−")} m</div>}
      <div style={{ ...label, position: "absolute", left: x0, top: bottom + 172, fontSize: 40 * th.k, maxWidth: W * 0.38, opacity: ramp(frame, 4, 16) }}>{from.name}</div>
      <div style={{ ...label, position: "absolute", right: W - x1, top: bottom + 172, fontSize: 40 * th.k, maxWidth: W * 0.38, textAlign: "right", opacity: ramp(frame, end - 6, end + 6) }}>{to.name}</div>
      <div style={{ ...label, position: "absolute", left: 0, right: 0, top: bottom + 172, fontSize: 40 * th.k, textAlign: "center", color: th.accent, opacity: ramp(frame, end - 4, end + 8) }}>{fmt(km)} km</div>
      {scene.visual.heading && (
        <div style={{ position: "absolute", left: x0, right: 100, top: vertical ? 220 : 70 }}>
          <Punch th={th} text={scene.visual.heading} size={fitFont(scene.visual.heading, 82, 48, 26)} dur={scene.durationInFrames} />
          <SignLine th={th} width={360} grow={ramp(frame, 4, 24)} />
        </div>
      )}
    </AbsoluteFill>
  );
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
