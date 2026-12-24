// Mundo 3D de brinquedo — personagens: o corpo segue as mesmas juntas do palitinho (movimento capturado), com braços e
// pernas separados em profundidade, tronco arredondado e cabeça de objeto.
import React from "react";
import { Quaternion, Vector3 } from "three";
import type { CastActor } from "../types";
import { GROUND, sin, type Body } from "../stick/core";
import type { Face } from "../stick/figure";
import { Ball, Box, Clay, Cyl, shade, Torus, type V3 } from "./base";

const UP = new Vector3(0, 1, 0);
/** Cápsula entre dois pontos. */
export const Limb: React.FC<{ a: V3; b: V3; r: number; c: string }> = ({ a, b, r, c }) => {
  const va = new Vector3(...a);
  const d = new Vector3(...b).sub(va);
  const len = Math.max(0.001, d.length());
  const q = new Quaternion().setFromUnitVectors(UP, d.clone().normalize());
  const mid = va.addScaledVector(d, 0.5);
  return (
    <mesh position={mid} quaternion={q} castShadow receiveShadow>
      <capsuleGeometry args={[r, len, 6, 14]} />
      <Clay c={c} />
    </mesh>
  );
};

/** Junta do palitinho → mundo 3D (x relativo à origem da cena, em unidades). */
export const to3 = (p: [number, number], z: number, x0: number): V3 => [(p[0] - x0) / 100, (GROUND - p[1]) / 100, z];

const DARK = "#1b1a22";
/** Olhos, sobrancelhas e boca, olhando para +z local. */
const FaceParts: React.FC<{ face: Face; t: number; r: number; gap?: number; ink?: string; eyes?: boolean }> = ({ face, t, r, gap = 0.23, ink = DARK, eyes = true }) => {
  const blink = (t + 0.7) % 3.1 < 0.12 || face === "dormindo" ? 0.12 : 1;
  const wide = face === "medo" ? 1.25 : 1;
  const z = r;
  return (
    <group>
      {eyes &&
        [-1, 1].map((k) => (
          <group key={k} position={[k * gap, 0.08, z * 0.9]} scale={[1, blink, 1]}>
            <Ball a={0.15 * wide} c="#ffffff" r={0.25} shadow={false} />
            <Ball a={face === "medo" ? 0.055 : 0.082} c={ink} r={0.15} p={[k * -0.012 + sin(t * 0.9) * 0.02, 0, 0.105 * wide]} shadow={false} />
          </group>
        ))}
      {(face === "bravo" || face === "triste" || face === "zumbi") &&
        [-1, 1].map((k) => <Box key={k} a={[0.24, 0.05, 0.05]} c={ink} p={[k * gap, 0.29, z * 0.95]} rot={[0, 0, k * (face === "triste" ? -0.45 : 0.45)]} shadow={false} />)}
      {face === "medo" ? (
        <Ball a={0.12} c={ink} p={[0, -0.26, z * 0.92]} s={[0.8, 1.15, 0.4]} shadow={false} />
      ) : face === "feliz" ? (
        <Torus a={[0.15, 0.032, Math.PI]} c={ink} p={[0, -0.15, z * 0.95]} rot={[0, 0, Math.PI]} shadow={false} />
      ) : face === "triste" ? (
        <Torus a={[0.12, 0.03, Math.PI]} c={ink} p={[0, -0.32, z * 0.93]} shadow={false} />
      ) : (
        <Box a={[0.2, 0.04, 0.04]} c={ink} p={[0, -0.22, z * 0.96]} shadow={false} />
      )}
      {face === "triste" && [-1, 1].map((k) => <Ball key={k} a={0.05} c="#7fd0ff" r={0.1} p={[k * gap, -0.08 - ((t * 0.6 + (k + 1) * 0.25) % 1) * 0.5, z * 0.98]} shadow={false} />)}
    </group>
  );
};

/** Cabeças de objeto (~1,25 de altura, centro na origem, rosto em +z). */
export const Head: React.FC<{ kind: CastActor["head"]; color: string; face: Face; t: number }> = ({ kind, color, face, t }) => {
  const F = (r: number, gap?: number, ink?: string) => <FaceParts face={face} t={t} r={r} gap={gap} ink={ink} />;
  switch (kind) {
    case "cubo":
      return (
        <group>
          <Box a={[1.15, 1.1, 1.1]} c={shade(color, 0.35)} />
          {F(0.6)}
        </group>
      );
    case "tv":
      return (
        <group>
          <Box a={[1.45, 1.1, 0.8]} c={shade(color, -0.15)} />
          <Box a={[1.15, 0.82, 0.06]} c="#bff5e4" e="#7fe8cf" ei={0.75} p={[0, 0, 0.41]} shadow={false} />
          {[-1, 1].map((k) => (
            <Cyl key={k} a={[0.02, 0.025, 0.65]} c="#3a3a44" p={[k * 0.22, 0.82, 0]} rot={[0, 0, k * -0.45]} />
          ))}
          {F(0.47, 0.25)}
        </group>
      );
    case "lampada":
      return (
        <group>
          <Ball a={0.62} c="#fff3b8" e="#ffcf4a" ei={0.55 + 0.12 * sin(t * 9)} r={0.2} p={[0, 0.1, 0]} />
          <Cyl a={[0.3, 0.26, 0.34]} c="#a9adb8" r={0.35} p={[0, -0.56, 0]} />
          {F(0.62)}
        </group>
      );
    case "peixe":
      return (
        <group>
          <Ball a={0.62} c={shade(color, 0.12)} s={[1, 0.92, 1.12]} r={0.4} />
          <Cyl a={[0.02, 0.4, 0.5, 4]} c={shade(color, -0.2)} p={[0, 0.05, -0.92]} rot={[Math.PI / 2, sin(t * 5) * 0.35, 0]} s={[0.35, 1, 1]} />
          <Cyl a={[0.02, 0.3, 0.42, 4]} c={shade(color, -0.2)} p={[0, 0.68, -0.05]} s={[0.3, 1, 1]} />
          {[-1, 1].map((k) => (
            <group key={k} position={[k * 0.46, 0.14, 0.42]}>
              <Ball a={0.2} c="#ffffff" r={0.2} shadow={false} />
              <Ball a={0.1} c={DARK} p={[k * 0.05, 0, 0.13]} shadow={false} />
            </group>
          ))}
          <Torus a={[0.13, 0.06]} c={shade(color, -0.3)} p={[0, -0.16, 0.68]} s={[1, face === "medo" ? 1.4 : 0.75 + 0.2 * sin(t * 6), 1]} shadow={false} />
        </group>
      );
    case "nuvem":
      return (
        <group>
          {([[0, 0, 0, 0.55], [-0.5, -0.1, 0, 0.38], [0.5, -0.08, 0, 0.4], [-0.22, 0.32, -0.05, 0.4], [0.27, 0.34, -0.05, 0.36]] as const).map(([x, y, z, r], i) => (
            <Ball key={i} a={r * (1 + 0.025 * sin(t * 2 + i))} c="#f7faff" p={[x, y, z]} r={0.95} />
          ))}
          {F(0.55)}
        </group>
      );
    case "olho":
      return (
        <group>
          <Ball a={0.66} c="#fbf7f2" r={0.18} />
          <group rotation={[sin(t * 0.8) * 0.15, sin(t * 1.3) * 0.3, 0]}>
            <Cyl a={[0.3, 0.32, 0.06]} c={color} p={[0, 0, 0.62]} rot={[Math.PI / 2, 0, 0]} r={0.2} shadow={false} />
            <Cyl a={[0.15, 0.15, 0.08]} c={DARK} p={[0, 0, 0.64]} rot={[Math.PI / 2, 0, 0]} r={0.1} shadow={false} />
            <Ball a={0.05} c="#ffffff" e="#ffffff" p={[-0.09, 0.1, 0.69]} shadow={false} />
          </group>
          {(face === "dormindo" || (t + 0.4) % 3.4 < 0.13) && <Ball a={0.68} c={shade(color, -0.1)} s={[1.01, 1.01, 1.03]} />}
        </group>
      );
    case "flor":
      return (
        <group>
          {Array.from({ length: 9 }, (_, i) => {
            const a = (i / 9) * Math.PI * 2 + sin(t * 1.2) * 0.08;
            return <Ball key={i} a={0.28} c={shade(color, 0.15)} p={[Math.cos(a) * 0.68, Math.sin(a) * 0.68, -0.08]} s={[1, 1, 0.45]} />;
          })}
          <Ball a={0.52} c="#ffd45e" s={[1, 1, 0.8]} />
          {F(0.44, 0.19)}
        </group>
      );
    case "vela":
      return (
        <group>
          <Cyl a={[0.45, 0.5, 1.05]} c="#fff1dc" r={0.5} p={[0, -0.05, 0]} />
          <Ball a={0.17} c="#fff1dc" p={[0.36, 0.3, 0.22]} s={[0.6, 1.7, 0.6]} />
          <Cyl a={[0.025, 0.025, 0.2]} c={DARK} p={[0, 0.56, 0]} />
          <Ball a={0.17} c="#ffb52e" e="#ff9a1f" ei={2.2} p={[sin(t * 11) * 0.03, 0.82, 0]} s={[0.75, 1.5 + 0.15 * sin(t * 17), 0.75]} shadow={false} />
          {F(0.5, 0.19)}
        </group>
      );
    case "balao":
      return (
        <group rotation={[0, 0, sin(t * 1.6) * 0.07]}>
          <Ball a={0.66} c={color} r={0.16} s={[1, 1.14, 1]} p={[0, 0.12, 0]} />
          <Cyl a={[0.02, 0.1, 0.12, 8]} c={shade(color, -0.2)} p={[0, -0.68, 0]} />
          {F(0.66)}
        </group>
      );
    case "relogio":
      return (
        <group>
          <Cyl a={[0.68, 0.68, 0.36, 32]} c={color} rot={[Math.PI / 2, 0, 0]} />
          <Cyl a={[0.57, 0.57, 0.04, 32]} c="#fffaf0" p={[0, 0, 0.19]} rot={[Math.PI / 2, 0, 0]} shadow={false} />
          {Array.from({ length: 12 }, (_, i) => (
            <Box key={i} a={[0.035, 0.09, 0.03]} c={DARK} p={[Math.sin((i * Math.PI) / 6) * 0.48, Math.cos((i * Math.PI) / 6) * 0.48, 0.21]} rot={[0, 0, (-i * Math.PI) / 6]} shadow={false} />
          ))}
          <group rotation={[0, 0, -t * 2.4]} position={[0, 0, 0.24]}>
            <Box a={[0.04, 0.4, 0.03]} c={DARK} p={[0, 0.18, 0]} shadow={false} />
          </group>
          <group rotation={[0, 0, -t * 0.4]} position={[0, 0, 0.24]}>
            <Box a={[0.055, 0.27, 0.03]} c="#d8432f" p={[0, 0.12, 0]} shadow={false} />
          </group>
          {[-1, 1].map((k) => (
            <Ball key={k} a={0.2} c={shade(color, -0.2)} p={[k * 0.42, 0.66, 0]} />
          ))}
          {F(0.24, 0.21)}
        </group>
      );
    case "aquario":
      return (
        <group>
          <Ball a={0.55} c="#4db7e8" e="#2f9fd8" ei={0.5} o={0.8} s={[1, 0.62, 1]} p={[0, -0.16, 0]} />
          <group rotation={[0, t * 1.1, 0]}>
            <group position={[0.3, -0.1 + sin(t * 2) * 0.05, 0]}>
              <Ball a={0.14} c="#ff8a3d" s={[0.6, 0.8, 1.2]} />
              <Cyl a={[0.01, 0.1, 0.16, 4]} c="#ff6b2d" p={[0, 0, -0.2]} rot={[Math.PI / 2, sin(t * 9) * 0.5, 0]} s={[0.3, 1, 1]} />
            </group>
          </group>
          <Ball a={0.68} c="#dff6ff" o={0.28} r={0.05} />
          <Torus a={[0.46, 0.05]} c="#eafaff" p={[0, 0.5, 0]} rot={[Math.PI / 2, 0, 0]} r={0.1} />
        </group>
      );
    default:
      return (
        <group>
          <Ball a={0.62} c={shade(color, 0.45)} />
          {F(0.62)}
        </group>
      );
  }
};

/** Calças em cor neutra: separam as pernas do tronco. */
const PANTS = ["#39405e", "#4b3a4f", "#2f4f57", "#5a4636"];

export type ActorProps = {
  b: Body;
  x0: number; // px do palitinho que vira x = 0
  dir: number;
  cast: CastActor;
  face: Face;
  t: number;
  /** cabeça solta do corpo (estranheza) */
  headOff?: number;
  children?: React.ReactNode;
};

/** Onde fica o centro da cabeça grande. */
export function headAt(b: Body, x0: number, lift = 0): V3 {
  const n = to3(b.neck, 0, x0);
  const h = to3(b.head, 0, x0);
  const d = new Vector3(h[0] - n[0], h[1] - n[1], 0).normalize().multiplyScalar(0.72);
  return [n[0] + d.x, n[1] + d.y + lift, 0];
}

export const Actor: React.FC<ActorProps> = ({ b, x0, dir, cast, face, t, headOff = 0, children }) => {
  const J = (p: [number, number], z: number) => to3(p, z, x0);
  const limb = shade(cast.color, -0.16);
  const pants = PANTS[parseInt(cast.color.slice(1), 16) % PANTS.length];
  const n = to3(b.neck, 0, x0);
  const hd = headAt(b, x0, headOff);
  const tilt = -Math.atan2(hd[0] - n[0], Math.max(0.2, hd[1] - headOff - n[1]));
  const zL = -0.26;
  const zR = 0.26;
  const hip = to3(b.hip, 0, x0);
  const foot = (f: [number, number], toe: [number, number] | undefined, z: number) => {
    const p = J(f, z);
    const q = toe ? J(toe, z) : ([p[0] + dir * 0.2, p[1], z] as V3);
    const a = Math.atan2(q[1] - p[1], q[0] - p[0]);
    return <Ball a={0.2} c={"#f4efe6"} p={[(p[0] + q[0]) / 2, Math.max(0.1, (p[1] + q[1]) / 2 + 0.06), z]} rot={[0, 0, a]} s={[1.35, 0.62, 0.85]} />;
  };
  return (
    <group>
      {/* pernas */}
      <Limb a={[hip[0], hip[1], -0.16]} b={J(b.lk, zL * 0.75)} r={0.15} c={pants} />
      <Limb a={J(b.lk, zL * 0.75)} b={J(b.lf, zL * 0.75)} r={0.13} c={pants} />
      <Limb a={[hip[0], hip[1], 0.16]} b={J(b.rk, zR * 0.75)} r={0.15} c={pants} />
      <Limb a={J(b.rk, zR * 0.75)} b={J(b.rf, zR * 0.75)} r={0.13} c={pants} />
      {foot(b.lf, b.lt, zL * 0.75)}
      {foot(b.rf, b.rt, zR * 0.75)}
      {/* tronco */}
      <Limb a={[hip[0], hip[1] + 0.16, 0]} b={[n[0], n[1] - 0.34, 0]} r={0.43} c={cast.color} />
      <Ball a={0.45} c={pants} p={[hip[0], hip[1] + 0.12, 0]} s={[1, 0.72, 1]} />
      {/* braços */}
      {([[b.le, b.lh, -1], [b.re, b.rh, 1]] as const).map(([e, h, k]) => (
        <group key={k}>
          <Limb a={J(b.sh, k * 0.4)} b={J(e, k * 0.5)} r={0.115} c={limb} />
          <Limb a={J(e, k * 0.5)} b={J(h, k * 0.42)} r={0.1} c={limb} />
          <Ball a={0.16} c={shade(cast.color, 0.4)} p={J(h, k * 0.42)} />
        </group>
      ))}
      {/* cabeça virada entre a frente dele e a câmera */}
      <group position={hd} rotation={[0, 0, tilt * 0.8]}>
        <group rotation={[0, dir * 0.72 + sin(t * 0.7) * 0.08, 0]}>
          <Head kind={cast.head} color={cast.color} face={face} t={t} />
        </group>
      </group>
      {children}
    </group>
  );
};

/** Ameaças (no lugar dos zumbis): vulto, fantasma, lobo, corvo. */
export const Threat3: React.FC<{ kind: string; t: number; i: number }> = ({ kind, t, i }) => {
  const u = t + i * 1.7;
  if (kind === "fantasma")
    return (
      <group position={[0, 1.3 + sin(u * 1.7) * 0.25, 0]}>
        <Ball a={0.75} c="#f4f7ff" e="#9fb4ff" ei={0.35} p={[0, 1, 0]} />
        <Cyl a={[0.75, 0.95, 1.5]} c="#f4f7ff" e="#9fb4ff" ei={0.35} p={[0, 0.25, 0]} />
        {[0, 1, 2, 3, 4].map((k) => (
          <Ball key={k} a={0.3} c="#f4f7ff" e="#9fb4ff" ei={0.35} p={[Math.cos(k * 1.257) * 0.68, -0.5 + sin(u * 3 + k) * 0.08, Math.sin(k * 1.257) * 0.68]} />
        ))}
        {[-0.25, 0.25].map((k) => (
          <Ball key={k} a={0.13} c={DARK} p={[k - 0.3, 1.1, 0.62]} s={[0.8, 1.4, 0.6]} shadow={false} />
        ))}
      </group>
    );
  if (kind === "corvo")
    return (
      <group position={[0, 3.4 + sin(u * 2) * 0.4, 0]}>
        <Ball a={0.45} c="#23232e" s={[1.35, 0.9, 0.9]} />
        <Ball a={0.3} c="#23232e" p={[-0.6, 0.25, 0]} />
        <Cyl a={[0.01, 0.12, 0.38, 8]} c="#e0a030" p={[-0.98, 0.22, 0]} rot={[0, 0, Math.PI / 2]} />
        <Ball a={0.06} c="#ffef9a" e="#ffd23f" p={[-0.72, 0.34, 0.24]} shadow={false} />
        {[-1, 1].map((k) => (
          <group key={k} rotation={[k * sin(u * 9) * 0.8, 0, 0]}>
            <Box a={[0.6, 0.06, 1.1]} c="#2c2c3a" p={[0.05, 0.1, k * 0.65]} />
          </group>
        ))}
      </group>
    );
  if (kind === "lobo")
    return (
      <group>
        <Box a={[1.6, 0.65, 0.6]} c="#5c6070" p={[0, 1.05, 0]} />
        <Box a={[0.6, 0.6, 0.6]} c="#6b7082" p={[-1, 1.45, 0]} />
        <Box a={[0.4, 0.26, 0.32]} c="#4b4f5e" p={[-1.42, 1.34, 0]} />
        {[-1, 1].map((k) => (
          <group key={k}>
            <Cyl a={[0.01, 0.13, 0.3, 4]} c="#4b4f5e" p={[-0.95, 1.88, k * 0.2]} />
            <Ball a={0.07} c="#ffd23f" e="#ffb000" ei={1.5} p={[-1.26, 1.55, k * 0.2]} shadow={false} />
            <Cyl a={[0.1, 0.09, 0.8]} c="#4b4f5e" p={[-0.6 + sin(u * 7 + k) * 0.15, 0.4, k * 0.2]} rot={[0, 0, sin(u * 7 + k) * 0.35]} />
            <Cyl a={[0.1, 0.09, 0.8]} c="#4b4f5e" p={[0.6 - sin(u * 7 + k) * 0.15, 0.4, k * 0.2]} rot={[0, 0, -sin(u * 7 + k) * 0.35]} />
          </group>
        ))}
        <Cyl a={[0.05, 0.14, 0.8]} c="#5c6070" p={[1.05, 1.4, 0]} rot={[0, 0, -0.9]} />
      </group>
    );
  return (
    <group position={[sin(u * 0.9) * 0.12, 0, 0]}>
      <Limb a={[0, 0.6, 0]} b={[0, 3.6, 0]} r={0.6} c="#0c0b12" />
      {[-0.22, 0.22].map((k) => (
        <Ball key={k} a={0.1} c="#ffffff" e="#ffffff" ei={2} p={[k - 0.32, 3.7, 0.5]} shadow={false} />
      ))}
    </group>
  );
};
