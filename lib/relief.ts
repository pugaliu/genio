// Perfil real do terreno entre dois lugares (cena "section" com route, no documentário): altitude do ETOPO 2022 da NOAA ao longo do
// caminho mais curto. Usa o arquivo original (data/relief, ~1,8 km por ponto) quando existe; senão, a cópia reduzida do projeto.
import fs from "node:fs";
import path from "node:path";
import { geoDistance, geoInterpolate } from "d3-geo";
import sharp from "sharp";
import type { Scene, TerrainProfile } from "../remotion/types";
import { DATA_DIR, ROOT_DIR } from "./paths";

export const RELIEF_TIF = path.join(DATA_DIR, "relief", "ETOPO_2022_v1_60s_N90W180_surface.tif");
export const ELEV_FILE = path.join(ROOT_DIR, "assets", "relief", "elev.png");
export const TERRAIN_FILE = "terrain.json";
const SAMPLES = 480;
const EARTH_KM = 6371;

type Spot = { lat: number; lon: number };
type Grid = { at: (lon: number, lat: number) => number };

let reduced: Promise<Grid> | null = null;
const reducedGrid = () =>
  (reduced ??= sharp(ELEV_FILE, { limitInputPixels: false })
    .toColourspace("grey16")
    .raw({ depth: "ushort" })
    .toBuffer({ resolveWithObject: true })
    .then(({ data, info }) => {
      const z = new Uint16Array(data.buffer, data.byteOffset, info.width * info.height * info.channels);
      return { at: bilinear((x, y) => z[(y * info.width + x) * info.channels] - 12000, info.width, info.height, 0, 0, info.width) };
    }));

/** Leitura suave entre os pontos da grade; `x0`,`y0` = canto do recorte dentro do mundo de largura `world`. */
const bilinear = (z: (x: number, y: number) => number, w: number, h: number, x0: number, y0: number, world: number) => (lon: number, lat: number) => {
  const k = world / 360;
  const fx = (lon + 180) * k - 0.5 - x0;
  const fy = (90 - lat) * k - 0.5 - y0;
  const ix = Math.floor(fx), iy = Math.floor(fy);
  const tx = fx - ix, ty = fy - iy;
  const cx = (x: number) => (w === world ? (x + w) % w : Math.max(0, Math.min(w - 1, x)));
  const cy = (y: number) => Math.max(0, Math.min(h - 1, y));
  const top = z(cx(ix), cy(iy)) * (1 - tx) + z(cx(ix + 1), cy(iy)) * tx;
  const bot = z(cx(ix), cy(iy + 1)) * (1 - tx) + z(cx(ix + 1), cy(iy + 1)) * tx;
  return top * (1 - ty) + bot * ty;
};

async function gridFor(pts: [number, number][]): Promise<Grid> {
  const crosses = pts.some((p, i) => i && Math.abs(p[0] - pts[i - 1][0]) > 180);
  if (!crosses && fs.existsSync(RELIEF_TIF)) {
    const xs = pts.map((p) => (p[0] + 180) * 60), ys = pts.map((p) => (90 - p[1]) * 60);
    const left = Math.max(0, Math.floor(Math.min(...xs)) - 3), top = Math.max(0, Math.floor(Math.min(...ys)) - 3);
    const width = Math.min(21600, Math.ceil(Math.max(...xs)) + 3) - left, height = Math.min(10800, Math.ceil(Math.max(...ys)) + 3) - top;
    if (width * height <= 40e6) {
      const { data } = await sharp(RELIEF_TIF, { limitInputPixels: false }).extract({ left, top, width, height }).extractChannel(0).raw({ depth: "float" }).toBuffer({ resolveWithObject: true });
      const z = new Float32Array(data.buffer, data.byteOffset, width * height);
      return { at: bilinear((x, y) => z[y * width + x], width, height, left, top, 21600) };
    }
  }
  return reducedGrid();
}

/** Altitudes (m; negativo = fundo do mar) do caminho mais curto entre dois pontos, da esquerda (a) para a direita (b). */
export async function profileBetween(a: Spot, b: Spot): Promise<TerrainProfile> {
  const go = geoInterpolate([a.lon, a.lat], [b.lon, b.lat]);
  const pts = Array.from({ length: SAMPLES }, (_, i) => go(i / (SAMPLES - 1)));
  const g = await gridFor(pts);
  return { km: Math.round(geoDistance([a.lon, a.lat], [b.lon, b.lat]) * EARTH_KM), m: pts.map(([lon, lat]) => Math.round(g.at(lon, lat))) };
}

/** Calcula os perfis que o roteiro pediu e guarda no vídeo (terrain.json). Só refaz o que falta. */
export async function saveTerrain(dir: string, scenes: Pick<Scene, "id" | "visual">[]): Promise<number> {
  const want = scenes.filter((s) => s.visual.type === "section" && s.visual.route);
  if (!want.length) return 0;
  const have = readTerrain(dir);
  const out: Record<string, TerrainProfile & { key: string }> = {};
  for (const s of want) {
    const { from, to } = s.visual.route!;
    const key = [from.lat, from.lon, to.lat, to.lon].join();
    out[s.id] = have[s.id]?.key === key ? have[s.id] : { key, ...(await profileBetween(from, to)) };
  }
  fs.writeFileSync(path.join(dir, TERRAIN_FILE), JSON.stringify(out), "utf8");
  return want.length;
}
export function readTerrain(dir: string): Record<string, TerrainProfile & { key: string }> {
  try {
    return JSON.parse(fs.readFileSync(path.join(dir, TERRAIN_FILE), "utf8"));
  } catch {
    return {};
  }
}
