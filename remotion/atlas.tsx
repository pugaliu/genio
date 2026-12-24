// Mapa-múndi animado (cenas "map" com lat/lon) e selo de data/lugar, nas cores e na fonte de cada estilo de fotos.
// Fronteiras: Natural Earth (domínio público), pelo pacote world-atlas. O mapa é projetado uma vez, já centrado no
// destino; a viagem é só um zoom nesse desenho.
import React, { useMemo } from "react";
import { AbsoluteFill, interpolate } from "remotion";
import { geoContains, geoGraticule10, geoMercator, geoPath, type GeoPermissibleObjects } from "d3-geo";
import { feature } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";
import atlas from "world-atlas/countries-50m.json";
import { useCurrentFrame } from "./clock";
import { fitFont, MONO, SANS, SERIF, useLayout } from "./common";
import type { RenderScene, StyleId, VideoProps } from "./types";
import { learnedFontCss } from "./learned";
import { EASE } from "./ease";
import { docTheme, rgba } from "./doc/look";

export type AtlasLook = { sea: string; land: string; border: string; hot: string; accent: string; text: string; label: string; font: string; upper?: boolean; filter?: string; dash?: boolean };
const LOOKS: Partial<Record<StyleId, AtlasLook>> = {
  documentario: { sea: "#0d1420", land: "#273142", border: "#46546c", hot: "#7a5f30", accent: "#e8b04a", text: "#ffffff", label: "rgba(0,0,0,0.66)", font: SERIF },
  keynote: { sea: "#eef2f7", land: "#cfd8e3", border: "#ffffff", hot: "#8db4ff", accent: "#2563eb", text: "#0f172a", label: "#ffffff", font: SANS },
  terminal: { sea: "#030a05", land: "#06240f", border: "#1f8f45", hot: "#0f5c29", accent: "#5cff8d", text: "#5cff8d", label: "#030a05", font: MONO, upper: true },
  colagem: { sea: "#c9dbe0", land: "#f1e4c4", border: "#a98d5f", hot: "#e9b45b", accent: "#b3261e", text: "#fafafa", label: "#151515", font: '"Special Elite", Georgia, serif', dash: true },
  popup: { sea: "#a8d5de", land: "#f6e3b8", border: "#b98a52", hot: "#f0a868", accent: "#c0392b", text: "#4a2f1b", label: "#fff6e0", font: SERIF },
  sticker: { sea: "#7fd6f5", land: "#ffffff", border: "#c9d6e2", hot: "#ffd23f", accent: "#ff4f79", text: "#ffffff", label: "#ff4f79", font: '"Baloo 2", "Segoe UI Black", sans-serif' },
  quadro: { sea: "#fbf8f0", land: "#efe7d4", border: "#3a3a3a", hot: "#ffd98a", accent: "#d9412f", text: "#222222", label: "#ffffff", font: '"Caveat", "Segoe Print", cursive', dash: true },
  cartoon30: { sea: "#d9d9d9", land: "#8f8f8f", border: "#2b2b2b", hot: "#f2f2f2", accent: "#111111", text: "#f5f5f5", label: "#111111", font: SERIF, filter: "grayscale(1) contrast(1.08)", upper: true },
  noir: { sea: "#0a0a0c", land: "#2c2c30", border: "#77767a", hot: "#d9d6ce", accent: "#ff2436", text: "#f1eee6", label: "rgba(0,0,0,0.78)", font: '"Oswald", "Arial Narrow", sans-serif', upper: true },
  aurora: { sea: "#0a1030", land: "#1c2c5e", border: "#4b6fc0", hot: "#2f8f9b", accent: "#7df9d0", text: "#ffffff", label: "rgba(255,255,255,0.14)", font: SANS },
};

/** Aparência do mapa no estilo do vídeo; null = o estilo tem mapa próprio (8-bit) ou não usa mapa (histórias). */
export function atlasLook(video: Pick<VideoProps, "style" | "custom" | "doc" | "cine">): AtlasLook | null {
  if (video.style === "noir" && video.cine) return { ...LOOKS.noir!, sea: "#14111d", land: "#3a3346", border: "#7d7288", hot: "#f0b45a", text: "#f3e9d2" };
  if (video.style === "documentario" && video.doc) {
    const th = docTheme(video.doc);
    return { sea: th.base, land: th.land, border: th.edge, hot: th.hot, accent: th.accent, text: "#ffffff", label: rgba(th.deep, 0.78), font: th.font, upper: true };
  }
  const c = video.custom;
  if (video.style === "aprendido" && c)
    return { sea: c.palette.background, land: c.palette.surface, border: c.palette.text, hot: c.palette.accent2, accent: c.palette.accent, text: c.palette.text, label: c.palette.background, font: learnedFontCss(c.headingFont), upper: c.uppercase };
  return LOOKS[video.style] ?? null;
}
export const hasAtlas = (v: RenderScene["visual"]) => v.type === "map" && typeof v.lat === "number" && typeof v.lon === "number";

const topo = atlas as unknown as Topology<{ countries: GeometryCollection; land: GeometryCollection }>;
const COUNTRIES = feature(topo, topo.objects.countries).features;
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

export const AtlasScene: React.FC<{ scene: RenderScene; look: AtlasLook }> = ({ scene, look }) => {
  const frame = useCurrentFrame();
  const { width: W, height: H, vertical } = useLayout();
  const { lat = 0, lon = 0 } = scene.visual;
  const map = useMemo(() => {
    // ~2.400 km de largura no fim da viagem
    const proj = geoMercator().rotate([-lon, 0]).center([0, lat]).scale((vertical ? W * 1.5 : W) * 2.5).translate([0, 0]).precision(0.6);
    const path = geoPath(proj);
    const home = COUNTRIES.findIndex((c) => geoContains(c as GeoPermissibleObjects, [lon, lat]));
    return { all: COUNTRIES.filter((_, i) => i !== home).map((c) => path(c as GeoPermissibleObjects) ?? "").join(""), home: home >= 0 ? (path(COUNTRIES[home] as GeoPermissibleObjects) ?? "") : "", grid: path(geoGraticule10()) ?? "" };
  }, [lat, lon, W, vertical]);

  // a viagem termina antes da metade da cena; depois a câmera só respira
  const trip = Math.min(66, Math.max(30, scene.durationInFrames * 0.45));
  const z = Math.exp(interpolate(frame, [0, trip], [Math.log(0.15), 0], { ...clamp, easing: EASE.travel })) * (1 + 0.05 * interpolate(frame, [trip, Math.max(trip + 1, scene.durationInFrames + 20)], [0, 1], clamp));
  const land = interpolate(frame, [trip - 8, trip + 4], [0, 1], { ...clamp, easing: EASE.impact });
  const label = interpolate(frame, [trip, trip + 12], [0, 1], { ...clamp, easing: EASE.enter });
  const place = scene.visual.place || scene.visual.heading || "";
  const sub = scene.visual.heading && scene.visual.heading !== place ? scene.visual.heading : "";
  const cy = vertical ? H * 0.46 : H * 0.5;
  return (
    <AbsoluteFill style={{ background: look.sea, filter: look.filter }}>
      <svg width={W} height={H} viewBox={`${-W / 2} ${-cy} ${W} ${H}`} style={{ position: "absolute", inset: 0 }}>
        <g transform={`scale(${z.toFixed(5)})`} strokeLinejoin="round">
          <path d={map.grid} fill="none" stroke={look.border} strokeOpacity={0.22} strokeWidth={1.2} vectorEffect="non-scaling-stroke" />
          <path d={map.all} fill={look.land} stroke={look.border} strokeWidth={1.6} vectorEffect="non-scaling-stroke" />
          {map.home && <path d={map.home} fill={look.hot} fillOpacity={0.25 + 0.75 * interpolate(frame, [trip * 0.55, trip], [0, 1], clamp)} stroke={look.accent} strokeWidth={3.2} strokeDasharray={look.dash ? "10 8" : undefined} vectorEffect="non-scaling-stroke" />}
        </g>
        {[0, 1].map((i) => {
          const k = frame < trip ? 0 : ((frame - trip) / 45 + i * 0.5) % 1;
          return k > 0 && <circle key={i} r={18 + k * 120} fill="none" stroke={look.accent} strokeWidth={5 * (1 - k)} opacity={1 - k} />;
        })}
        <g transform={`translate(0 ${(1 - Math.min(1, land)) * -160}) scale(${(vertical ? 4.6 : 4) * Math.max(0, land)}) translate(-12 -32)`} opacity={Math.min(1, land * 2)}>
          <path d="M12 0C5.4 0 0 5.4 0 12c0 9 12 20 12 20s12-11 12-20C24 5.4 18.6 0 12 0z" fill={look.accent} stroke={look.sea} strokeWidth={0.8} />
          <circle cx="12" cy="12" r="4.6" fill={look.sea} />
        </g>
      </svg>
      <AbsoluteFill style={{ background: "radial-gradient(ellipse at 50% 48%, rgba(0,0,0,0) 55%, rgba(0,0,0,0.34) 100%)" }} />
      {place && (
        <div style={{ position: "absolute", left: 0, right: 0, top: cy + (vertical ? 70 : 60), display: "flex", justifyContent: "center", opacity: label, transform: `translateY(${(1 - label) * 30}px)` }}>
          <div style={{ background: look.label, color: look.text, fontFamily: look.font, textTransform: look.upper ? "uppercase" : undefined, padding: "14px 34px 16px", textAlign: "center", borderBottom: `6px solid ${look.accent}`, maxWidth: W * 0.8 }}>
            <div style={{ fontSize: fitFont(place, vertical ? 78 : 74, 44, 16), fontWeight: 700, lineHeight: 1.08 }}>{place}</div>
            {sub && <div style={{ fontSize: 34, opacity: 0.85, marginTop: 6 }}>{sub}</div>}
          </div>
        </div>
      )}
    </AbsoluteFill>
  );
};

/** Selo curto de data/lugar: escreve sozinho no canto, fica o tempo de ler e sai. */
export const Stamp: React.FC<{ text: string; look: AtlasLook; dur: number }> = ({ text, look, dur }) => {
  const frame = useCurrentFrame();
  const { vertical } = useLayout();
  const typed = Math.floor(interpolate(frame, [8, 8 + text.length * 1.4], [0, text.length], clamp));
  const end = Math.min(dur - 6, 8 + text.length * 1.4 + 75);
  const o = interpolate(frame, [4, 10, end, end + 10], [0, 1, 1, 0], clamp);
  if (o <= 0) return null;
  return (
    <div style={{ position: "absolute", left: vertical ? 56 : 96, top: vertical ? 210 : 84, opacity: o, filter: look.filter, display: "flex", alignItems: "stretch" }}>
      <div style={{ width: 8, background: look.accent }} />
      <div style={{ background: look.label.startsWith("rgba(255") ? "rgba(8,12,34,0.62)" : look.label, color: look.text, fontFamily: look.font, fontSize: vertical ? 44 : 38, letterSpacing: 3, textTransform: "uppercase", padding: "12px 24px 12px 20px", whiteSpace: "pre" }}>
        {text.slice(0, typed)}
        <span style={{ opacity: typed < text.length ? 1 : 0 }}>▌</span>
      </div>
    </div>
  );
};
