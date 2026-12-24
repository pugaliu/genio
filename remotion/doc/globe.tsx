// Globo do documentário: a Terra iluminada de um lado e na sombra do outro; a câmera voa até o país, que se levanta do chão na
// cor do canal. Fronteiras: Natural Earth (domínio público), pelo pacote world-atlas. Desenhado em SVG com d3-geo: em qualquer
// zoom as linhas continuam nítidas, e longe usa o traçado simples (rápido). As montanhas vêm de relief.tsx, entre as camadas.
import React, { useMemo } from "react";
import { AbsoluteFill, interpolate } from "remotion";
import { geoCentroid, geoContains, geoDistance, geoGraticule10, geoInterpolate, geoOrthographic, geoPath, type GeoPermissibleObjects } from "d3-geo";
import { feature } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";
import far from "world-atlas/countries-110m.json";
import near from "world-atlas/countries-50m.json";
import { useCurrentFrame } from "../clock";
import { fitFont, SANS, useLayout } from "../common";
import { clamp, EASE, ramp } from "../ease";
import type { RenderScene } from "../types";
import type { DocTheme } from "./look";
import { Punch, SignLine } from "./parts";
import { Relief } from "./relief";

type Geo = GeoPermissibleObjects & { properties?: { name?: string } };
const load = (t: unknown) => {
  const topo = t as Topology<{ countries: GeometryCollection }>;
  return feature(topo, topo.objects.countries).features as unknown as Geo[];
};
const FAR = load(far);
const NEAR = load(near);
const DEG = 180 / Math.PI;

type Ring = [number, number][];
const polys = (c: Geo): Ring[][] => {
  const g = (c as unknown as { geometry?: { type: string; coordinates: unknown } }).geometry;
  return !g ? [] : g.type === "Polygon" ? [g.coordinates as Ring[]] : g.type === "MultiPolygon" ? (g.coordinates as Ring[][]) : [];
};
/** O país onde o ponto está (só o pedaço de terra contínuo: a França sem a Guiana) ou null (mar, ilha pequena). */
export function countryAt(lat: number, lon: number): { whole: Geo; main: Geo; index: number; radius: number; center: [number, number] } | null {
  let index = -1;
  // porto ou praia: o ponto pode cair na água por poucos km; procura terra em volta, do mais perto para o mais longe
  for (const r of [0, 0.15, 0.35, 0.6]) {
    for (let a = 0; a < (r ? 8 : 1) && index < 0; a++) {
      const p: [number, number] = [lon + (Math.cos((a * Math.PI) / 4) * r) / Math.max(0.2, Math.cos(lat / DEG)), lat + Math.sin((a * Math.PI) / 4) * r];
      index = NEAR.findIndex((c) => geoContains(c, p));
      if (index >= 0) [lon, lat] = p;
    }
    if (index >= 0) break;
  }
  if (index < 0) return null;
  const whole = NEAR[index];
  const ring = polys(whole).find((p) => geoContains({ type: "Polygon", coordinates: p }, [lon, lat])) ?? polys(whole)[0];
  const main = { type: "Polygon", coordinates: ring } as unknown as Geo;
  const center = geoCentroid(main);
  const radius = Math.max(...ring[0].map((p) => geoDistance(center, p))) * DEG;
  return { whole, main, index, radius, center };
}

export const GlobeScene: React.FC<{ scene: RenderScene; th: DocTheme }> = ({ scene, th }) => {
  const frame = useCurrentFrame();
  const { width: W, height: H, vertical } = useLayout();
  const { lat = 0, lon = 0, from } = scene.visual;
  const dur = scene.durationInFrames;
  const at = useMemo(() => {
    const home = countryAt(lat, lon);
    // quanto da Terra cabe na largura da tela no fim da viagem: o país com folga, sem ficar grande nem pequeno demais
    const span = Math.min(58, Math.max(vertical ? 13 : 20, (home?.radius ?? 8) * 2.7));
    const close = NEAR.filter((c, i) => i !== home?.index && geoDistance(geoCentroid(c), [lon, lat]) * DEG < span * 1.4 + 30);
    return { home, close, span, end: (Math.min(W, H * 1.35) / span) * DEG };
  }, [lat, lon, W, H, vertical]);

  const origin: [number, number] = from ? [from.lon, from.lat] : [lon - 58, lat * 0.35 + 6];
  const away = geoDistance(origin, [lon, lat]) * DEG;
  const trip = Math.min(72, Math.max(30, dur * 0.46));
  const p = interpolate(frame, [0, trip], [0, 1], { ...clamp, easing: EASE.travel });
  const drift = interpolate(frame, [trip, Math.max(trip + 1, dur + 20)], [0, 1], clamp);
  const here = geoInterpolate(origin, [lon, lat])(p);
  const R0 = Math.min(W, H) * (vertical ? 0.46 : 0.43);
  // perto do lugar anterior a câmera não precisa voltar ao espaço: sobe só o bastante para mostrar os dois
  const start = from ? Math.max(R0, Math.min(at.end * 0.8, ((Math.min(W, H) * 0.5) / Math.max(8, away)) * DEG)) : R0;
  const R = Math.exp(interpolate(p, [0, 1], [Math.log(start), Math.log(at.end)])) * (1 + 0.06 * drift);
  const cx = W / 2;
  const cy = vertical ? H * 0.44 : H * 0.47;
  const lift = ramp(frame, trip - 12, trip + 6, 0, 1, "enter");

  const proj = geoOrthographic().rotate([-here[0] - drift * 1.4, -here[1]]).scale(R).translate([cx, cy]).clipAngle(90).clipExtent([[-60, -60], [W + 60, H + 60]]).precision(0.5);
  const path = geoPath(proj);
  const view = { lon: here[0] + drift * 1.4, lat: here[1], R, cx, cy };
  const zoomed = R > R0 * 1.9;
  const land = (zoomed ? at.close : FAR).map((c) => path(c) ?? "").join("");
  const home = at.home ? (path(at.home.whole) ?? "") : "";
  const pin = proj([lon, lat]) ?? [cx, cy];
  const pinIn = ramp(frame, trip - 4, trip + 8, 0, 1, "impact");
  const arc = from && away > 1.2 ? (path({ type: "LineString", coordinates: Array.from({ length: 40 }, (_, i) => geoInterpolate(origin, [lon, lat])((i / 39) * p)) } as GeoPermissibleObjects) ?? "") : "";
  const place = scene.visual.place || scene.visual.heading || "";
  const sub = scene.visual.heading && scene.visual.heading !== place ? scene.visual.heading : "";
  const depth = Math.round(12 * lift);
  const sun = Math.max(0, 1 - Math.log(R / R0) / 2.4); // de perto a sombra do globo vira só um lado mais escuro
  return (
    <AbsoluteFill style={{ background: `radial-gradient(circle at 50% 45%, ${th.base}, ${th.deep} 75%)` }}>
      <svg width={W} height={H} style={{ position: "absolute", inset: 0 }}>
        <defs>
          <radialGradient id="gsea" cx="36%" cy="30%" r="78%">
            <stop offset="0" stopColor={th.lift} />
            <stop offset="0.5" stopColor={th.base} />
            <stop offset="1" stopColor={th.deep} />
          </radialGradient>
          <radialGradient id="gshade" cx="34%" cy="28%" r="82%">
            <stop offset="0" stopColor="#fff" stopOpacity="0.16" />
            <stop offset="0.38" stopColor="#fff" stopOpacity="0" />
            <stop offset="0.62" stopColor="#000" stopOpacity="0.28" />
            <stop offset="1" stopColor="#000" stopOpacity="0.86" />
          </radialGradient>
          <radialGradient id="gair" cx="50%" cy="50%" r="50%">
            <stop offset="0.9" stopColor={th.accent} stopOpacity="0.34" />
            <stop offset="1" stopColor={th.accent} stopOpacity="0" />
          </radialGradient>
          <linearGradient id="gside" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#fff" stopOpacity="0.07" />
            <stop offset="0.5" stopColor="#000" stopOpacity="0" />
            <stop offset="1" stopColor="#000" stopOpacity="0.5" />
          </linearGradient>
        </defs>
        {/* estrelas */}
        {sun > 0.02 &&
          Array.from({ length: 70 }, (_, i) => (
            <circle key={i} cx={(i * 397.7) % W} cy={(i * 211.3 + ((i * i) % 97) * 7) % H} r={0.8 + (i % 4) * 0.5} fill="#fff" opacity={sun * (0.2 + ((i * 7) % 10) / 20)} />
          ))}
        <circle cx={cx} cy={cy} r={R * 1.09} fill="url(#gair)" opacity={0.5} />
        <circle cx={cx} cy={cy} r={R} fill="url(#gsea)" />
        <path d={path(geoGraticule10()) ?? ""} fill="none" stroke={th.edge} strokeOpacity={0.2} strokeWidth={1.2} />
        <path d={land} fill={th.land} stroke={th.edge} strokeWidth={1.4} strokeLinejoin="round" />
      </svg>
      <Relief view={{ ...view, W, H }} area={{ lon, lat, deg: at.span * 0.95 }} strength={0.85} />
      <svg width={W} height={H} style={{ position: "absolute", inset: 0 }}>
        <circle cx={cx} cy={cy} r={R} fill="url(#gshade)" opacity={sun} />
        <rect width={W} height={H} fill="url(#gside)" opacity={1 - sun} />
        {/* o país: um bloco que sobe do mapa */}
        {home && (
          <g strokeLinejoin="round">
            <path d={home} fill="#000" opacity={0.4 * lift} transform={`translate(${depth * 1.6} ${depth * 1.9})`} style={{ filter: `blur(${depth}px)` }} />
            {Array.from({ length: Math.ceil(depth / 2) }, (_, i) => <path key={i} d={home} fill={th.base} stroke={th.base} strokeWidth={2} transform={`translate(${-i * 0.5} ${-i * 1.6})`} />)}
            <path d={home} fill={th.hot} fillOpacity={0.25 + 0.75 * ramp(frame, trip * 0.5, trip)} stroke={th.accent} strokeWidth={3} transform={`translate(${-depth * 0.25} ${-depth * 0.8})`} />
          </g>
        )}
      </svg>
      {home && lift > 0 && <Relief view={{ ...view, W, H }} area={{ lon, lat, deg: at.span * 0.95 }} strength={0.8 * ramp(frame, trip * 0.5, trip)} home={{ d: home, dx: -depth * 0.25, dy: -depth * 0.8 }} />}
      <svg width={W} height={H} style={{ position: "absolute", inset: 0 }}>
        {arc && <path d={arc} fill="none" stroke="#fff" strokeWidth={6} strokeLinecap="round" strokeDasharray="2 18" opacity={0.92} />}
        <g transform={`translate(${pin[0]} ${pin[1] - depth * 0.8})`}>
          {frame > trip && [0, 0.5].map((o) => { const k = ((frame - trip) / 48 + o) % 1; return <circle key={o} r={12 + k * 84} fill="none" stroke="#fff" strokeWidth={4 * (1 - k)} opacity={0.8 * (1 - k)} />; })}
          <circle r={15 * Math.max(0, pinIn)} fill="#fff" stroke={th.deep} strokeWidth={5} />
        </g>
      </svg>
      <AbsoluteFill style={{ background: `linear-gradient(to ${vertical ? "bottom" : "top"}, ${th.deep} 0%, rgba(0,0,0,0) ${vertical ? 34 : 38}%)`, opacity: ramp(frame, trip - 14, trip) * 0.95 }} />
      {place && frame > trip - 8 && (
        <div style={{ position: "absolute", left: vertical ? 70 : 110, right: vertical ? 70 : 110, top: vertical ? H * 0.11 : undefined, bottom: vertical ? undefined : 120 }}>
          <SignLine th={th} width={vertical ? 420 : 520} grow={ramp(frame, trip - 6, trip + 14)} />
          <Punch th={th} text={place} size={fitFont(place, vertical ? 120 : 140, 70, 16)} delay={trip - 6} dur={dur + 20} />
          {sub && <div style={{ fontFamily: SANS, fontWeight: 600, fontSize: vertical ? 40 : 38, color: th.soft, marginTop: 6, opacity: ramp(frame, trip + 8, trip + 20) }}>{sub}</div>}
        </div>
      )}
    </AbsoluteFill>
  );
};
