// Mundo 3D de brinquedo — coisas: os 8 mil desenhos da biblioteca em volume (extrusão do contorno), as ferramentas das
// ações presas às mãos, o carro e a comida.
import React, { useMemo } from "react";
import { BufferGeometry, CatmullRomCurve3, ExtrudeGeometry, TubeGeometry, Vector3 } from "three";
import { SVGLoader } from "three/examples/jsm/loaders/SVGLoader.js";
import type { StickDrawing } from "../types";
import { sin, type Action, type Body } from "../stick/core";
import { sinceHit } from "../stick/motion";
import { Limb, to3 } from "./actor";
import { Ball, Box, Clay, Cyl, shade, Torus, type V3 } from "./base";

/** Desenho em volume, 1 unidade de lado, centrado. */
export const Drawing3: React.FC<{ d: StickDrawing; size: number }> = ({ d, size }) => {
  const geos = useMemo<BufferGeometry[]>(() => {
    const paths = new SVGLoader().parse(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${d.box} ${d.box}">${d.body}</svg>`).paths;
    const k = 1 / d.box;
    const out: BufferGeometry[] = [];
    for (const p of paths) {
      if (d.line) {
        for (const sub of p.subPaths) {
          const pts = sub.getPoints(8).map((v) => new Vector3(v.x, v.y, 0));
          const clean = pts.filter((v, i) => i === 0 || v.distanceTo(pts[i - 1]) > d.box * 0.004);
          if (clean.length < 2) continue;
          out.push(new TubeGeometry(new CatmullRomCurve3(clean, false, "catmullrom", 0.05), Math.min(160, clean.length * 4), d.box * 0.05, 8));
        }
      } else
        for (const s of SVGLoader.createShapes(p))
          out.push(new ExtrudeGeometry(s, { depth: d.box * 0.12, bevelEnabled: true, bevelThickness: d.box * 0.02, bevelSize: d.box * 0.012, bevelSegments: 2, curveSegments: 6 }));
    }
    for (const g of out) {
      g.translate(-d.box / 2, -d.box / 2, d.line ? 0 : -d.box * 0.06);
      // gira meia volta no x (o y do SVG aponta para baixo) sem virar as faces do avesso
      g.rotateX(Math.PI);
      g.scale(k, k, k);
    }
    return out;
  }, [d.body, d.box, d.line]);
  return (
    <group scale={size}>
      {geos.map((g, i) => (
        <mesh key={i} geometry={g} castShadow receiveShadow>
          <Clay c={d.color ?? "#e0a04c"} r={0.55} />
        </mesh>
      ))}
    </group>
  );
};

export const Car3: React.FC<{ c: string; spin: number }> = ({ c, spin }) => (
  <group>
    <Box a={[4.4, 0.9, 1.9]} c={c} p={[0, 0.95, 0]} />
    <Box a={[2.3, 0.35, 1.7]} c={shade(c, 0.2)} p={[-0.3, 1.5, 0]} />
    <Box a={[0.1, 0.7, 1.6]} c="#c8efff" o={0.6} p={[0.95, 1.8, 0]} rot={[0, 0, 0.35]} />
    {[-1.35, 1.35].map((x) =>
      [-1, 1].map((z) => (
        <group key={`${x}${z}`} position={[x, 0.5, z * 0.92]} rotation={[0, 0, -spin]}>
          <Cyl a={[0.5, 0.5, 0.34, 22]} c="#2a2a33" rot={[Math.PI / 2, 0, 0]} />
          <Box a={[0.6, 0.12, 0.38]} c="#d6dae2" shadow={false} />
        </group>
      )),
    )}
    {[-0.6, 0.6].map((z) => (
      <Ball key={z} a={0.17} c="#fff6cf" e="#ffe08a" ei={1.4} p={[2.2, 1.05, z]} shadow={false} />
    ))}
  </group>
);

const WOOD = "#a8703a";
const METAL = "#b4bcc9";
const past = (a: V3, b: V3, d: number): V3 => {
  const v = new Vector3(...b).sub(new Vector3(...a)).normalize().multiplyScalar(d);
  return [b[0] + v.x, b[1] + v.y, b[2] + v.z];
};

/** A ferramenta da ação (mãos em z = ±0,42, como no boneco) e o que fica no lugar. */
export const Tool3: React.FC<{ action: Action; b: Body; x0: number; dir: number; t: number }> = ({ action, b, x0, dir, t }) => {
  const r = to3(b.rh, 0.42, x0);
  const l = to3(b.lh, -0.42, x0);
  const re = to3(b.re, 0.5, x0);
  const mid: V3 = [(r[0] + l[0]) / 2, (r[1] + l[1]) / 2, 0];
  switch (action) {
    case "cavar":
    case "rastelar":
    case "varrer": {
      const low = r[1] < l[1] ? r : l;
      const high = low === r ? l : r;
      const tip: V3 = [low[0] + dir * 0.8, action === "cavar" ? Math.max(-0.1, low[1] - 0.95) : 0.1, 0.1];
      return (
        <group>
          <Limb a={past(low, high, 0.25)} b={low} r={0.05} c={WOOD} />
          <Limb a={low} b={tip} r={0.05} c={WOOD} />
          {action === "cavar" ? (
            <>
              <Box a={[0.5, 0.08, 0.42]} c={METAL} p={tip} rot={[0, 0, -0.8 * dir]} />
              <Ball a={0.7} c="#7a5230" p={[dir * 1.9, 0, 0]} s={[1.2, 0.55, 1]} />
            </>
          ) : action === "varrer" ? (
            <Box a={[0.4, 0.35, 0.7]} c="#e8c04e" p={tip} />
          ) : (
            <Box a={[0.12, 0.18, 0.95]} c={METAL} p={tip} />
          )}
        </group>
      );
    }
    case "cortar_lenha": {
      const h = sinceHit(action, t);
      const tip = past(re, r, 1);
      return (
        <group>
          <Limb a={r} b={tip} r={0.055} c={WOOD} />
          <Box a={[0.2, 0.42, 0.12]} c={METAL} p={tip} />
          <Cyl a={[0.55, 0.6, 0.75, 14]} c="#7a5230" p={[dir * 1.7, 0.37, 0]} />
          <Cyl a={[0.5, 0.5, 0.04, 14]} c="#dcb67f" p={[dir * 1.7, 0.76, 0]} />
          {h !== null && h < 0.5 && [-1, -0.4, 0.4, 1].map((d) => <Box key={d} a={[0.22, 0.1, 0.12]} c="#dcb67f" p={[dir * 1.7 + d * 2.4 * h, 0.9 + 3.6 * h - 7.5 * h * h, d * h]} rot={[h * 9, h * 11 * d, 0]} />)}
        </group>
      );
    }
    case "plantar":
      return (
        <group position={[dir * 1.4, 0, 0]}>
          <Ball a={0.55} c="#7a5230" s={[1, 0.4, 1]} />
          <group rotation={[0, 0, sin(t * 2.2) * 0.09]}>
            <Cyl a={[0.04, 0.05, 0.9]} c="#3e8a4a" p={[0, 0.5, 0]} />
            {[-1, 1].map((k) => (
              <Ball key={k} a={0.26} c="#63c466" p={[k * 0.25, 0.85, 0]} s={[1.2, 0.35, 0.7]} />
            ))}
          </group>
        </group>
      );
    case "pescar": {
      const tip: V3 = [r[0] + dir * 2.1, r[1] + 1.2 + sin(t * 3) * 0.06, 0.42];
      return (
        <group>
          <Limb a={r} b={tip} r={0.035} c={WOOD} />
          <Limb a={tip} b={[tip[0] + dir * 0.2, 0.15, 0.42]} r={0.008} c="#f4f4f4" />
          <Cyl a={[1.2, 1.2, 0.05, 30]} c="#35b3d9" r={0.15} p={[tip[0], 0.03, 0.2]} shadow={false} />
          <Ball a={0.12} c="#e0352b" p={[tip[0] + dir * 0.2, 0.14 + sin(t * 4) * 0.04, 0.42]} />
        </group>
      );
    }
    case "remar": {
      const hip = to3(b.hip, 0, x0);
      return (
        <group>
          <Cyl a={[4.6, 4.6, 0.04, 40]} c="#35a8d4" r={0.15} p={[hip[0], 0.04, 0]} shadow={false} />
          <Ball a={1} c="#8a5a2c" p={[hip[0], 0.42, 0]} s={[2.3, 0.5, 0.95]} />
          <Limb a={past(l, r, 0.1)} b={[r[0] + dir * 0.4, 0.1, 1.2]} r={0.05} c={WOOD} />
          <Box a={[0.3, 0.5, 0.08]} c={WOOD} p={[r[0] + dir * 0.4, 0.15, 1.2]} />
        </group>
      );
    }
    case "cozinhar":
      return (
        <group>
          <Box a={[1.6, 1.15, 1.2]} c="#dfe3e8" p={[dir * 1.45, 0.57, 0]} />
          <Cyl a={[0.55, 0.48, 0.55]} c="#d8574a" p={[dir * 1.35, 1.45, 0]} />
          <Limb a={r} b={[dir * 1.35 + sin(t * 5) * 0.16, 1.6, Math.cos(t * 5) * 0.16]} r={0.04} c={WOOD} />
          {[0, 1, 2].map((i) => {
            const k = (t * 0.5 + i / 3) % 1;
            return <Ball key={i} a={0.12 + k * 0.22} c="#ffffff" o={0.5 * (1 - k)} p={[dir * 1.35 + sin(t * 2 + i * 2) * 0.14, 1.9 + k * 1.4, 0]} />;
          })}
        </group>
      );
    case "beber":
      return <Cyl a={[0.15, 0.11, 0.34]} c="#7fc7ff" p={[r[0], r[1] + 0.16, r[2]]} />;
    case "telefonar":
      return <Box a={[0.18, 0.42, 0.09]} c="#30343f" p={[r[0], r[1] + 0.14, r[2]]} rot={[0, 0, -0.2 * dir]} />;
    case "digitar":
      return (
        <group position={[dir * 1.4, 0, 0]}>
          <Box a={[2, 0.12, 1.4]} c={WOOD} p={[0, 1.78, 0]} />
          {[-0.85, 0.85].map((x) => (
            <Box key={x} a={[0.12, 1.75, 1.2]} c={shade(WOOD, -0.2)} p={[x, 0.87, 0]} />
          ))}
          <Box a={[0.75, 0.06, 0.95]} c="#aab1bd" p={[-0.25, 1.87, 0]} />
          <Box a={[0.06, 0.75, 1.05]} c="#4a5060" p={[0.2 * dir, 2.2, 0]} />
          <Box a={[0.03, 0.62, 0.92]} c="#a8e6ff" e="#6fd0ff" ei={1.1 + 0.2 * sin(t * 7)} p={[0.2 * dir - 0.05 * dir, 2.2, 0]} shadow={false} />
        </group>
      );
    case "escrever":
      return (
        <group position={[dir * 2, 0, -0.5]} rotation={[0, -0.5 * dir, 0]}>
          <Box a={[2.8, 2, 0.12]} c="#8a5a3a" p={[0, 2.9, 0]} />
          <Box a={[2.55, 1.75, 0.14]} c="#2f6b50" p={[0, 2.9, 0.02]} shadow={false} />
          {[0, 1, 2].map((i) => {
            const k = Math.max(0, Math.min(1, t / 1.6 - i * 0.8));
            return k > 0 && <Box key={i} a={[2 * k, 0.07, 0.03]} c="#f4f4ec" p={[-1 + k, 3.4 - i * 0.45, 0.1]} shadow={false} />;
          })}
          {[-1.1, 1.1].map((x) => (
            <Cyl key={x} a={[0.06, 0.06, 2.4]} c={WOOD} p={[x, 1.1, -0.1]} />
          ))}
        </group>
      );
    case "sentar":
      return (
        <group position={[-0.05 * dir, 0, 0]}>
          <Box a={[0.95, 0.16, 1.1]} c={WOOD} p={[0, 0.62, 0]} />
          {[-1, 1].map((x) => [-1, 1].map((z) => <Cyl key={`${x}${z}`} a={[0.06, 0.06, 0.6]} c={shade(WOOD, -0.2)} p={[x * 0.36, 0.3, z * 0.4]} />))}
        </group>
      );
    case "escalar":
      return (
        <group position={[dir * 1.02, 0, 0]}>
          {[-0.5, 0.5].map((z) => (
            <Cyl key={z} a={[0.07, 0.07, 8]} c={WOOD} p={[0, 4, z]} />
          ))}
          {Array.from({ length: 14 }, (_, i) => (
            <Cyl key={i} a={[0.05, 0.05, 1]} c={shade(WOOD, 0.15)} p={[0, 0.4 + i * 0.56, 0]} rot={[Math.PI / 2, 0, 0]} />
          ))}
        </group>
      );
    case "pendurar":
      return (
        <group position={[Math.max(r[0], l[0]) + 0.3 * dir, mid[1] + 0.25, 0]} rotation={[0, -0.9 * dir, 0]}>
          <Box a={[1.2, 0.95, 0.1]} c="#e3b93c" />
          <Box a={[0.95, 0.7, 0.12]} c="#bfe3ff" shadow={false} />
          <Ball a={0.2} c="#5fa35f" p={[0, -0.2, 0.05]} s={[1.8, 0.8, 0.2]} shadow={false} />
        </group>
      );
    case "carregar":
      return (
        <group position={[Math.max(r[0], l[0]) + 0.25 * dir, Math.max(0.5, mid[1] + 0.2), 0]}>
          <Box a={[1, 0.85, 1.05]} c="#c99a5b" />
          <Box a={[1.02, 0.87, 0.2]} c="#e6cc97" shadow={false} />
        </group>
      );
    case "empurrar":
      return <Ball a={1.4} c="#9095a0" p={[dir * 2.45, 1.3, 0]} s={[1, 0.98, 1]} />;
    case "arco_flecha":
      return (
        <group>
          <Torus a={[1, 0.05, Math.PI * 0.9]} c={WOOD} p={[l[0] - 0.75 * dir, l[1], l[2]]} rot={[0, dir > 0 ? 0 : Math.PI, -Math.PI * 0.45]} />
          <Limb a={r} b={past(r, l, 0.5)} r={0.025} c="#f0e6d0" />
          <Cyl a={[0.01, 0.09, 0.2, 6]} c={METAL} p={past(r, l, 0.55)} rot={[0, 0, (-Math.PI / 2) * dir]} />
        </group>
      );
    case "tocar_violino": {
      const n = to3(b.neck, -0.2, x0);
      return (
        <group>
          <Limb a={[n[0] + 0.3 * dir, n[1] - 0.1, -0.1]} b={l} r={0.05} c="#5c3420" />
          <Ball a={0.28} c="#b5652b" p={[n[0] + 0.4 * dir, n[1] - 0.12, -0.1]} s={[1.3, 0.45, 0.9]} />
          <Limb a={r} b={past(r, [n[0] + 0.6 * dir, n[1] + 0.05, -0.1], 0.7)} r={0.02} c="#f0e6d0" />
        </group>
      );
    }
    case "tocar_bateria":
      return (
        <group>
          <Cyl a={[0.72, 0.72, 0.7, 24]} c="#d9493f" p={[dir * 1.6, 0.75, 0]} rot={[0, 0, Math.PI / 2]} />
          <Cyl a={[0.42, 0.42, 0.35, 22]} c="#4d7cc7" p={[dir * 1.05, 1.35, 0.65]} />
          <Cyl a={[0.42, 0.42, 0.35, 22]} c="#4d7cc7" p={[dir * 1.05, 1.35, -0.65]} />
          <Cyl a={[0.6, 0.6, 0.04, 26]} c="#e8bf3e" m={0.6} r={0.3} p={[dir * 1.8, 2.25, 0.8]} rot={[sin(t * 14) * 0.1, 0, 0]} />
          <Limb a={r} b={past(re, r, 0.55)} r={0.03} c="#e9d3a6" />
          <Limb a={l} b={past(to3(b.le, -0.5, x0), l, 0.55)} r={0.03} c="#e9d3a6" />
        </group>
      );
    case "barricar":
      return (
        <group position={[dir * 1.9, 0, 0]}>
          {[0, 1, 2].map((i) => t > i * 1.2 + 0.3 && <Box key={i} a={[0.16, 0.5, 2.8]} c={shade("#b98a52", i * 0.08)} p={[0, 0.9 + i * 0.95, 0]} rot={[(i - 1) * 0.12, 0, 0]} />)}
          <Box a={[0.12, 3.7, 1.9]} c="#7c5636" p={[0.18 * dir, 1.85, 0]} />
        </group>
      );
    case "comer":
      return <Ball a={0.2} c="#e0483e" p={[r[0], r[1] + 0.15, r[2]]} />;
    case "lutar":
      return <Limb a={r} b={past(re, r, 1.1)} r={0.085} c={WOOD} />;
    default:
      return null;
  }
};
