// Montanhas em relevo no globo do documentário: sombreado real (NOAA ETOPO 2022, public/relief, feito por scripts/build-relief.ts)
// projetado ponto a ponto na mesma esfera do desenho. 128 = plano ou mar (transparente); mais claro = encosta na luz.
import React, { useLayoutEffect, useMemo, useRef, useState } from "react";
import { cancelRender, continueRender, delayRender, staticFile } from "remotion";
import tiles from "./relief-tiles.json";

const HAS = new Set(tiles as string[]);
const TILE = 900; // px por bloco de 15°
const cache = new Map<string, Promise<Uint8Array>>();

/** Lê uma imagem cinza como números. */
const pixels = (file: string, w: number, h: number) => {
  let p = cache.get(file);
  if (!p) {
    p = (async () => {
      const img = new Image();
      img.src = staticFile(`relief/${file}`);
      await img.decode();
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      const g = c.getContext("2d", { willReadFrequently: true })!;
      g.drawImage(img, 0, 0);
      const d = g.getImageData(0, 0, w, h).data;
      const out = new Uint8Array(w * h);
      for (let i = 0; i < out.length; i++) out[i] = d[i * 4];
      return out;
    })();
    cache.set(file, p);
  }
  return p;
};

export type ReliefView = { lon: number; lat: number; R: number; cx: number; cy: number; W: number; H: number };
type Data = { world: Uint8Array; tile: (Uint8Array | undefined)[] };

/** `area` = o destino e quantos graus em volta precisam de detalhe. Com `home` (contorno do país), desenha só dentro dele, erguido. */
export const Relief: React.FC<{ view: ReliefView; area: { lon: number; lat: number; deg: number }; strength: number; home?: { d: string; dx: number; dy: number } }> = ({ view, area, strength, home }) => {
  const base = useRef<HTMLCanvasElement>(null);
  const [data, setData] = useState<Data | null>(null);
  const [wait] = useState(() => delayRender("relevo"));
  const need = useMemo(() => {
    const out = new Set<number>();
    const dLon = Math.min(180, area.deg / Math.max(0.15, Math.cos((Math.min(80, Math.abs(area.lat) + area.deg / 2) * Math.PI) / 180)));
    for (let la = Math.max(-89.9, area.lat - area.deg); la <= Math.min(89.9, area.lat + area.deg); la += 5)
      for (let lo = area.lon - dLon; lo <= area.lon + dLon; lo += 5) {
        const x = Math.floor((((lo + 180) % 360) + 360) % 360 / 15);
        const y = Math.floor((90 - la) / 15);
        if (HAS.has(`${x}_${y}`)) out.add(y * 24 + x);
      }
    return [...out];
  }, [area.lat, area.lon, area.deg]);

  useLayoutEffect(() => {
    let live = true;
    const tile: Data["tile"] = new Array(288);
    Promise.all([pixels("world.webp", 4320, 2160), ...need.map(async (k) => void (tile[k] = await pixels(`t_${k % 24}_${Math.floor(k / 24)}.webp`, TILE, TILE)))])
      .then(([world]) => live && setData({ world: world as Uint8Array, tile }))
      .catch((e) => cancelRender(e));
    return () => {
      live = false;
    };
  }, [need]);

  const { lon, lat, R, cx, cy, W, H } = view;
  useLayoutEffect(() => {
    if (!data || !base.current) return;
    const g = base.current.getContext("2d")!;
    const img = g.createImageData(W, H);
    const px = new Uint32Array(img.data.buffer);
    const rad = Math.PI / 180;
    const s0 = Math.sin(lat * rad), c0 = Math.cos(lat * rad);
    const fine = R > 900; // de perto usa os blocos detalhados
    const at = (gx: number, gy: number) => {
      // gx, gy na grade de 21600x10800
      const X = gx < 0 ? gx + 21600 : gx >= 21600 ? gx - 21600 : gx;
      const Y = gy < 0 ? 0 : gy > 10799 ? 10799 : gy;
      const t = data.tile[((Y / TILE) | 0) * 24 + ((X / TILE) | 0)];
      return t ? t[(Y % TILE) * TILE + (X % TILE)] : data.world[((Y / 5) | 0) * 4320 + ((X / 5) | 0)];
    };
    for (let y = 0; y < H; y++) {
      const v = (cy - y) / R;
      for (let x = 0; x < W; x++) {
        const u = (x - cx) / R;
        const q = u * u + v * v;
        if (q >= 1) continue;
        const w = Math.sqrt(1 - q);
        const la = Math.asin(w * s0 + v * c0);
        const lo = lon * rad + Math.atan2(u, w * c0 - v * s0);
        let s: number;
        if (fine) {
          const fx = (((lo / rad + 180) % 360) + 360) % 360 * 60 - 0.5, fy = (90 - la / rad) * 60 - 0.5;
          const ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy;
          s = (at(ix, iy) * (1 - tx) + at(ix + 1, iy) * tx) * (1 - ty) + (at(ix, iy + 1) * (1 - tx) + at(ix + 1, iy + 1) * tx) * ty;
        } else {
          const X = Math.min(4319, (((lo / rad + 180) % 360) + 360) % 360 * 12) | 0;
          s = data.world[Math.min(2159, ((90 - la / rad) * 12) | 0) * 4320 + X];
        }
        const d = s - 128;
        if (d > 2) px[y * W + x] = (Math.min(255, d * 1.25) << 24) | 0xffffff;
        else if (d < -2) px[y * W + x] = Math.min(255, -d * 1.9) << 24;
      }
    }
    g.putImageData(img, 0, 0);
    continueRender(wait);
  });

  const full: React.CSSProperties = { position: "absolute", left: 0, top: 0, width: W, height: H };
  return <canvas ref={base} width={W} height={H} style={{ ...full, opacity: strength, ...(home ? { clipPath: `path("${home.d}")`, transform: `translate(${home.dx}px, ${home.dy}px)` } : {}) }} />;
};
