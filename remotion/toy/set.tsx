// Mundo 3D de brinquedo — os 15 cenários. O protagonista fica perto de x = 0, z = 0; quem anda faz o mundo passar (`scroll`).
import React from "react";
import type { Setting, Time } from "../stick/core";
import { INDOOR, sin } from "../stick/core";
import { Ball, Box, Clay, Cyl, LIGHT, rnd, shade, Torus, type V3 } from "./base";

/** Repete um objeto a cada `wide` unidades enquanto o chão anda. */
const wrap = (x: number, scroll: number, wide: number) => ((((x - scroll + wide / 2) % wide) + wide) % wide) - wide / 2;

type Ctx = { t: number; scroll: number; dark: boolean; time: Time };

/** Espalha `n` objetos: sorteio fixo por semente, com um corredor livre na frente e atrás do personagem. */
const Scatter: React.FC<{ seed: string; n: number; wide?: number; near?: number; far?: number; front?: boolean; scroll: number; children: (i: number, r: (k: string, a?: number, b?: number) => number) => React.ReactNode }> = ({ seed, n, wide = 46, near = -4, far = -20, front = false, scroll, children }) => (
  <>
    {Array.from({ length: n }, (_, i) => {
      const r = (k: string, a = 0, b = 1) => rnd(`${seed}-${i}-${k}`, a, b);
      const z = front && i % 6 === 0 ? r("z", 2.6, 3.4) : r("z", far, near);
      const x = wrap(((i + r("x", 0, 0.8)) / n) * wide, scroll, wide);
      return (
        <group key={i} position={[x, 0, z]} rotation={[0, r("ry", 0, 6.28), 0]}>
          {children(i, r)}
        </group>
      );
    })}
  </>
);

const Tree: React.FC<{ k: number; c: string; pine?: boolean }> = ({ k, c, pine }) => (
  <group scale={k}>
    <Cyl a={[0.18, 0.28, 1.6, 8]} c="#7a5136" p={[0, 0.8, 0]} />
    {pine ? (
      [0, 1, 2].map((i) => <Cyl key={i} a={[0.02, 1.25 - i * 0.3, 1.5, 8]} c={shade(c, i * 0.09)} p={[0, 1.9 + i * 0.9, 0]} />)
    ) : (
      <>
        <Ball a={1.05} c={c} p={[0, 2.4, 0]} />
        <Ball a={0.75} c={shade(c, 0.12)} p={[0.65, 2.9, 0.2]} />
        <Ball a={0.7} c={shade(c, -0.1)} p={[-0.65, 2.75, -0.1]} />
      </>
    )}
  </group>
);

const Building: React.FC<{ w: number; h: number; d: number; c: string; seed: string; dark: boolean }> = ({ w, h, d, c, seed, dark }) => {
  const cols = Math.max(2, Math.floor(w / 0.9));
  const rows = Math.max(2, Math.floor(h / 1.25));
  return (
    <group>
      <Box a={[w, h, d]} c={c} p={[0, h / 2, 0]} />
      <Box a={[w + 0.25, 0.25, d + 0.25]} c={shade(c, 0.25)} p={[0, h, 0]} />
      {Array.from({ length: cols * rows }, (_, i) => {
        const on = rnd(`${seed}w${i}`) < (dark ? 0.5 : 0.12);
        return <Box key={i} a={[0.45, 0.62, 0.06]} c={on ? "#ffd98a" : shade(c, -0.45)} e={on ? "#ffc35c" : undefined} ei={dark ? 1.3 : 0.4} p={[((i % cols) + 0.5) * (w / cols) - w / 2, (Math.floor(i / cols) + 0.55) * (h / rows), d / 2 + 0.02]} shadow={false} />;
      })}
    </group>
  );
};

const House: React.FC<{ c: string; roof: string; dark: boolean }> = ({ c, roof, dark }) => (
  <group>
    <Box a={[3.2, 2.4, 2.6]} c={c} p={[0, 1.2, 0]} />
    <Cyl a={[0.05, 2.55, 1.5, 4]} c={roof} p={[0, 3.15, 0]} rot={[0, Math.PI / 4, 0]} />
    <Box a={[0.7, 1.35, 0.1]} c={shade(roof, -0.25)} p={[0, 0.68, 1.32]} />
    {[-1, 1].map((k) => (
      <Box key={k} a={[0.65, 0.65, 0.08]} c="#ffe7a8" e="#ffcf70" ei={dark ? 1.4 : 0.15} p={[k * 1.05, 1.4, 1.32]} shadow={false} />
    ))}
    <Box a={[0.4, 1, 0.4]} c={shade(roof, -0.1)} p={[0.9, 3.5, 0]} />
  </group>
);

const Lamp: React.FC<{ dark: boolean }> = ({ dark }) => (
  <group>
    <Cyl a={[0.06, 0.09, 4.2]} c="#3d4252" p={[0, 2.1, 0]} />
    <Ball a={0.26} c="#fff2c4" e="#ffd873" ei={dark ? 2.4 : 0.3} p={[0, 4.3, 0]} shadow={false} />
  </group>
);

const Corn: React.FC<{ h: number; sway: number }> = ({ h, sway }) => (
  <group rotation={[0, 0, sway]}>
    <Cyl a={[0.04, 0.06, h, 6]} c="#6fa045" p={[0, h / 2, 0]} />
    {[0.35, 0.55, 0.75].map((k, i) => (
      <Box key={k} a={[0.95, 0.05, 0.16]} c={i % 2 ? "#7fb24e" : "#5f9140"} p={[i % 2 ? 0.32 : -0.32, h * k, 0]} rot={[0, i * 1.1, i % 2 ? 0.6 : -0.6]} />
    ))}
    <Cyl a={[0.1, 0.12, 0.42, 8]} c="#f0c24a" p={[0.13, h * 0.66, 0.08]} rot={[0, 0, -0.35]} />
    <Cyl a={[0.01, 0.1, 0.4, 5]} c="#d9b45a" p={[0, h + 0.15, 0]} />
  </group>
);

const GROUND_C: Partial<Record<Setting, string>> = { rua: "#7cbf63", cidade: "#a9adb9", telhado: "#8d8798", floresta: "#5f9a52", estrada: "#d6b073", praia: "#f0d79c", fazenda: "#8ccb62", milharal: "#b08a52" };

const Road: React.FC<{ scroll: number; c?: string }> = ({ scroll, c = "#565b6b" }) => (
  <group>
    <Box a={[90, 0.06, 4.6]} c={c} p={[0, 0, 0]} shadow={false} />
    {Array.from({ length: 14 }, (_, i) => (
      <Box key={i} a={[1.5, 0.03, 0.16]} c="#f5e9b8" p={[wrap(i * 3.4, scroll, 47.6), 0.045, -1.5]} shadow={false} />
    ))}
  </group>
);

const Cloud: React.FC<{ k: number }> = ({ k }) => (
  <group scale={k}>
    {([[0, 0, 1], [1, -0.15, 0.75], [-1, -0.15, 0.7], [0.4, 0.5, 0.7]] as const).map(([x, y, r], i) => (
      <mesh key={i} position={[x, y, 0]}>
        <sphereGeometry args={[r, 18, 14]} />
        <meshStandardMaterial color="#ffffff" roughness={1} fog={false} />
      </mesh>
    ))}
  </group>
);

const Outdoor: React.FC<Ctx & { setting: Setting }> = ({ setting, t, scroll, dark, time }) => {
  const g = GROUND_C[setting] ?? "#7cbf63";
  const green = setting === "floresta" || setting === "fazenda" || setting === "rua";
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.03, -10]} receiveShadow>
        <planeGeometry args={[160, 90]} />
        <Clay c={g} r={0.95} />
      </mesh>
      {/* nuvens */}
      {time !== "noite" &&
        [0, 1, 2, 3, 4].map((i) => (
          <group key={i} position={[wrap(i * 11 + t * 0.25, scroll * 0.1, 55), 11 + rnd(`cl${i}`, 0, 6), -26]}>
            <Cloud k={rnd(`cs${i}`, 1.1, 2)} />
          </group>
        ))}
      {/* pedrinhas e tufos: é o que mostra o chão passando */}
      {setting !== "telhado" && (
        <Scatter seed={`tuft-${setting}`} n={46} near={3} far={-9} scroll={scroll}>
          {(i, r) => (green ? <Cyl a={[0.01, 0.09, r("h", 0.18, 0.42), 5]} c={shade(g, r("c", -0.25, 0.1))} p={[0, 0.12, 0]} rot={[0, 0, sin(t * 1.6 + i) * 0.12]} /> : <Ball a={r("h", 0.05, 0.13)} c={shade(g, r("c", -0.3, 0.2))} p={[0, 0.04, 0]} s={[1.3, 0.7, 1]} />)}
        </Scatter>
      )}
      {setting === "rua" && (
        <>
          <Road scroll={scroll} />
          <Box a={[90, 0.16, 0.9]} c="#cfd3da" p={[0, 0.05, -2.8]} />
          <Scatter seed="rua-casa" n={9} near={-7.4} far={-7.6} scroll={scroll} wide={48}>
            {(i, r) => (
              <group rotation={[0, -r("ry", 0, 6.28), 0]}>
                <House c={["#f6c6a4", "#a8d8e8", "#f3e2a0", "#d8b8e6", "#b9e0b0"][i % 5]} roof={["#c4553f", "#5a6fa8", "#a8683c"][i % 3]} dark={dark} />
              </group>
            )}
          </Scatter>
          <Scatter seed="rua-luz" n={6} near={-3.3} far={-3.4} scroll={scroll} wide={48}>
            {() => <Lamp dark={dark} />}
          </Scatter>
          <Scatter seed="rua-arv" n={8} near={-11} far={-15} scroll={scroll} wide={50}>
            {(i, r) => <Tree k={r("k", 1.1, 1.7)} c="#5aa653" />}
          </Scatter>
        </>
      )}
      {(setting === "cidade" || setting === "telhado") && (
        <>
          {setting === "cidade" && <Road scroll={scroll} />}
          {setting === "telhado" && (
            <>
              <Box a={[60, 0.5, 9]} c="#9a93a6" p={[0, -0.25, -0.8]} />
              <Box a={[60, 0.75, 0.35]} c="#b5aebf" p={[0, 0.35, -5]} />
              {[-4.6, 3.6].map((x, i) => (
                <group key={i} position={[wrap(x, scroll, 30), 0, -3.6]}>
                  <Box a={[1.5, 1.1, 1.2]} c="#c9ced8" p={[0, 0.55, 0]} />
                  <Cyl a={[0.42, 0.42, 0.1]} c="#6b7180" p={[0, 1.13, 0]} />
                </group>
              ))}
              <group position={[wrap(-2.6, scroll, 30), 0, -4]}>
                <Cyl a={[1, 1, 1.7, 14]} c="#b57a4a" p={[0, 2.3, 0]} />
                <Cyl a={[0.05, 1.15, 0.7, 14]} c="#7d5333" p={[0, 3.5, 0]} />
                {[-0.6, 0.6].map((x) => (
                  <Cyl key={x} a={[0.07, 0.07, 1.6]} c="#5c4636" p={[x, 0.75, 0.3]} />
                ))}
              </group>
            </>
          )}
          <group position={[0, setting === "telhado" ? -6 : 0, 0]}>
            <Scatter seed="predio" n={16} near={setting === "telhado" ? -10 : -7} far={-19} scroll={scroll * 0.9} wide={56}>
              {(i, r) => (
                <group rotation={[0, -r("ry", 0, 6.28), 0]}>
                  <Building w={r("w", 2.6, 4)} h={r("h", 5, 13)} d={3} c={["#8ea0c9", "#c99a8e", "#a6b7a0", "#b7a3c6", "#d1b98a"][i % 5]} seed={`b${i}`} dark={dark} />
                </group>
              )}
            </Scatter>
          </group>
          {setting === "cidade" && (
            <Scatter seed="cid-luz" n={6} near={-3} far={-3.1} scroll={scroll} wide={48}>
              {() => <Lamp dark={dark} />}
            </Scatter>
          )}
        </>
      )}
      {setting === "floresta" && (
        <>
          <Scatter seed="mata" n={44} near={-3} far={-19} front scroll={scroll} wide={52}>
            {(i, r) => (i % 6 === 0 ? <Ball a={r("k", 0.4, 0.7)} c="#4b8a45" p={[0, 0.2, 0]} s={[1.3, 0.9, 1]} /> : <Tree k={r("k", 1.2, 2.1)} c={["#3f7f49", "#4d9452", "#357055"][i % 3]} pine={i % 3 !== 1} />)}
          </Scatter>
          <Scatter seed="cogu" n={9} near={-1.6} far={-4} scroll={scroll} wide={40}>
            {(i, r) => (
              <group scale={r("k", 0.6, 1.2)}>
                <Cyl a={[0.1, 0.13, 0.4]} c="#fbf0dc" p={[0, 0.2, 0]} />
                <Ball a={0.32} c={["#e0483e", "#8e5bd0", "#f0a03c"][i % 3]} p={[0, 0.42, 0]} s={[1, 0.62, 1]} e={dark ? "#ff7a5c" : undefined} ei={0.6} />
              </group>
            )}
          </Scatter>
        </>
      )}
      {setting === "estrada" && (
        <>
          <Road scroll={scroll} c="#4d4f5c" />
          <Scatter seed="cacto" n={14} near={-4} far={-16} scroll={scroll} wide={54}>
            {(i, r) =>
              i % 3 ? (
                <group scale={r("k", 0.9, 1.6)}>
                  <Cyl a={[0.26, 0.3, 2]} c="#5e9a5a" p={[0, 1, 0]} />
                  <Ball a={0.26} c="#5e9a5a" p={[0, 2, 0]} />
                  <Box a={[0.9, 0.22, 0.22]} c="#5e9a5a" p={[0.4, 1.1, 0]} />
                  <Cyl a={[0.13, 0.13, 0.8]} c="#5e9a5a" p={[0.8, 1.5, 0]} />
                </group>
              ) : (
                <Ball a={r("k", 0.7, 1.7)} c="#c98d57" p={[0, 0.2, 0]} s={[1.4, 0.8, 1]} />
              )
            }
          </Scatter>
          {[0, 1, 2, 3].map((i) => (
            <Cyl key={i} a={[rnd(`ms${i}`, 1, 2.6), 5, rnd(`mh${i}`, 5, 9), 7]} c="#c47f5a" p={[wrap(i * 16, scroll * 0.3, 64), 2.5, -30]} shadow={false} />
          ))}
        </>
      )}
      {setting === "praia" && (
        <>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03 + sin(t * 1.1) * 0.03, -30 + sin(t * 0.8) * 0.35]}>
            <planeGeometry args={[160, 50]} />
            <meshStandardMaterial color={dark ? "#234a8f" : "#35b3d9"} roughness={0.15} metalness={0.15} />
          </mesh>
          {[0, 1, 2].map((i) => (
            <Box key={i} a={[120, 0.05, 0.16]} c="#ffffff" p={[0, 0.07, -5.4 - i * 2.4 + sin(t * 0.8 + i) * 0.45]} shadow={false} />
          ))}
          <Scatter seed="palm" n={7} near={-2.8} far={-4.4} scroll={scroll} wide={46}>
            {(i, r) => (
              <group rotation={[0, 0, r("lean", -0.14, 0.14)]}>
                <Cyl a={[0.13, 0.22, 4.4, 8]} c="#a5764a" p={[0, 2.2, 0]} />
                {Array.from({ length: 7 }, (_, k) => (
                  <group key={k} position={[0, 4.4, 0]} rotation={[0, (k * 6.28) / 7, 0]}>
                    <Box a={[1.9, 0.07, 0.42]} c={k % 2 ? "#4fa858" : "#3f9450"} p={[0.85, -0.18, 0]} rot={[0, 0, -0.42 + sin(t * 1.4 + k) * 0.06]} />
                  </group>
                ))}
              </group>
            )}
          </Scatter>
        </>
      )}
      {(setting === "fazenda" || setting === "milharal") && (
        <>
          {setting === "fazenda" && (
            <>
              <group position={[wrap(-3.8, scroll, 50), 0, -9]}>
                <Box a={[4.6, 3.2, 3.6]} c="#c8473c" p={[0, 1.6, 0]} />
                <Cyl a={[1.25, 3.4, 1.7, 4]} c="#7c3a35" p={[0, 4, 0]} rot={[0, Math.PI / 4, 0]} />
                <Box a={[1.7, 2.2, 0.1]} c="#f6e6d0" p={[0, 1.1, 1.83]} />
                <Box a={[1.45, 1.95, 0.1]} c="#a33a31" p={[0, 1, 1.87]} />
              </group>
              {Array.from({ length: 24 }, (_, i) => (
                <group key={i} position={[wrap(i * 2, scroll, 48), 0, -3.4]}>
                  <Box a={[0.18, 1.2, 0.18]} c="#e9ddc8" p={[0, 0.6, 0]} />
                  {[0.5, 0.95].map((y) => (
                    <Box key={y} a={[2, 0.14, 0.08]} c="#f5ecdb" p={[1, y, 0]} />
                  ))}
                </group>
              ))}
              <Scatter seed="feno" n={6} near={-5} far={-7} scroll={scroll} wide={48}>
                {() => <Cyl a={[0.75, 0.75, 1.2, 18]} c="#e7c25d" p={[0, 0.75, 0]} rot={[Math.PI / 2, 0, 0]} />}
              </Scatter>
              <Scatter seed="faz-arv" n={7} near={-13} far={-19} scroll={scroll} wide={54}>
                {(i, r) => <Tree k={r("k", 1.3, 2)} c="#5aa653" />}
              </Scatter>
            </>
          )}
          {setting === "milharal" &&
            Array.from({ length: 96 }, (_, i) => {
              const row = i % 4;
              const z = i < 84 ? -2.3 - row * 1.25 : 3.1;
              return (
                <group key={i} position={[wrap(Math.floor(i / 4) * 1.3 + rnd(`mx${i}`, 0, 0.7), scroll, 27.3), 0, z]} rotation={[0, rnd(`mr${i}`, 0, 3), 0]}>
                  <Corn h={i < 84 ? rnd(`mh${i}`, 2.6, 3.5) : 0.9} sway={sin(t * 1.3 + i) * 0.05} />
                </group>
              );
            })}
        </>
      )}
    </group>
  );
};

const ROOM: Record<string, { wall: string; floor: string; trim: string }> = {
  casa: { wall: "#f1c27d", floor: "#b57b4c", trim: "#fff3dd" },
  quarto: { wall: "#8fb7de", floor: "#c39468", trim: "#eaf5ff" },
  mercado: { wall: "#f4e6b8", floor: "#d8dde3", trim: "#d9534a" },
  abrigo: { wall: "#7f8578", floor: "#5e625c", trim: "#a4aa98" },
  hospital: { wall: "#c5e8e2", floor: "#e9f1f0", trim: "#5db7a6" },
  escola: { wall: "#f0dca0", floor: "#c08a57", trim: "#7da35e" },
  celeiro: { wall: "#a8593c", floor: "#cfa35f", trim: "#7c3f2a" },
};

const Bed: React.FC<{ c: string; white?: boolean }> = ({ c, white }) => (
  <group position={[-1.3, 0, -1.7]}>
    <Box a={[4.4, 0.45, 2]} c={white ? "#dfe6ea" : "#8a5a3a"} p={[0, 0.5, 0]} />
    <Box a={[4.2, 0.4, 1.9]} c="#fbfbff" p={[0, 0.9, 0]} />
    <Box a={[2.6, 0.2, 2]} c={c} p={[0.8, 1.08, 0]} />
    <Box a={[0.8, 0.28, 1.3]} c="#ffffff" p={[-1.6, 1.18, 0]} />
    <Box a={[0.2, 1.9, 2.1]} c={white ? "#dfe6ea" : "#8a5a3a"} p={[-2.2, 0.95, 0]} />
  </group>
);

const Shelf: React.FC<{ seed: string; w?: number; colors: string[]; frame: string }> = ({ seed, w = 3, colors, frame }) => (
  <group>
    <Box a={[w, 3.4, 0.12]} c={shade(frame, -0.2)} p={[0, 1.7, -0.35]} />
    {[0.1, 1.15, 2.2, 3.3].map((y) => (
      <Box key={y} a={[w, 0.1, 0.8]} c={frame} p={[0, y, 0]} />
    ))}
    {Array.from({ length: 24 }, (_, i) => {
      const h = rnd(`${seed}h${i}`, 0.35, 0.72);
      return <Box key={i} a={[(w / 8) * 0.72, h, 0.4]} c={colors[Math.floor(rnd(`${seed}c${i}`) * colors.length)]} p={[((i % 8) + 0.5) * (w / 8) - w / 2, 0.15 + Math.floor(i / 8) * 1.05 + h / 2, 0.08]} />;
    })}
  </group>
);

const Indoor: React.FC<Ctx & { setting: Setting }> = ({ setting, t, dark, time }) => {
  const r = ROOM[setting] ?? ROOM.casa;
  const L = LIGHT[time];
  const pop = ["#e2574c", "#f2b134", "#4fb0a5", "#6b7fd7", "#ed8fb0"];
  return (
    <group>
      <Box a={[17, 0.2, 15]} c={r.floor} p={[1, -0.1, 1.5]} shadow={false} />
      {Array.from({ length: 9 }, (_, i) => (
        <Box key={i} a={[17, 0.01, 0.035]} c={shade(r.floor, -0.22)} p={[1, 0.006, -5 + i * 1.4]} shadow={false} />
      ))}
      <Box a={[17, 18, 0.2]} c={r.wall} p={[1, 9, -5]} shadow={false} />
      <Box a={[0.2, 18, 15]} c={shade(r.wall, -0.1)} p={[-6.4, 9, 1.5]} shadow={false} />
      <Box a={[17, 0.35, 0.12]} c={r.trim} p={[1, 0.17, -4.86]} shadow={false} />
      <Box a={[0.12, 0.35, 15]} c={r.trim} p={[-6.25, 0.17, 1.5]} shadow={false} />
      {/* janela com o céu do horário */}
      {setting !== "abrigo" && (
        <group position={[2.4, 4, -4.86]}>
          <Box a={[2.7, 2.7, 0.12]} c={r.trim} shadow={false} />
          <Box a={[2.3, 2.3, 0.14]} c={L.sky[1]} e={L.sky[1]} ei={dark ? 0.35 : 0.7} shadow={false} />
          <Box a={[0.1, 2.3, 0.18]} c={r.trim} shadow={false} />
          <Box a={[2.3, 0.1, 0.18]} c={r.trim} shadow={false} />
        </group>
      )}
      {setting === "quarto" && (
        <>
          <Bed c="#e2574c" />
          <Box a={[1, 1.1, 1]} c="#8a5a3a" p={[1.9, 0.55, -4]} />
          <Cyl a={[0.25, 0.42, 0.5]} c="#ffe6a6" e="#ffc75e" ei={dark ? 1.6 : 0.3} p={[1.9, 1.65, -4]} shadow={false} />
          <Cyl a={[1.7, 1.7, 0.05, 30]} c="#e9b7c6" p={[1.2, 0.03, 0.6]} shadow={false} />
        </>
      )}
      {setting === "hospital" && (
        <>
          <Bed c="#79c9bc" white />
          <Cyl a={[0.04, 0.04, 3.4]} c="#aab4bb" p={[1.4, 1.7, -2.6]} />
          <Box a={[0.45, 0.7, 0.16]} c="#d7f3ff" p={[1.4, 3.2, -2.6]} />
          <Box a={[1.5, 0.45, 0.06]} c="#e2574c" p={[-2.6, 5.2, -4.85]} shadow={false} />
          <Box a={[0.45, 1.5, 0.06]} c="#e2574c" p={[-2.6, 5.2, -4.85]} shadow={false} />
        </>
      )}
      {setting === "casa" && (
        <>
          <group position={[-2.6, 0, -3.6]}>
            <Box a={[3.4, 0.7, 1.3]} c="#4f8f8a" p={[0, 0.55, 0]} />
            <Box a={[3.4, 1.3, 0.4]} c="#5aa39d" p={[0, 1.2, -0.5]} />
            {[-1, 1].map((k) => (
              <Box key={k} a={[0.4, 1.05, 1.3]} c="#478079" p={[k * 1.75, 0.75, 0]} />
            ))}
          </group>
          <Box a={[1.5, 1.1, 0.08]} c="#b5533c" p={[-2.6, 4.2, -4.86]} />
          <Box a={[1.2, 0.8, 0.1]} c="#ffe9bd" p={[-2.6, 4.2, -4.85]} shadow={false} />
          <group position={[4.7, 0, -3.8]}>
            <Cyl a={[0.4, 0.3, 0.7]} c="#d97f52" p={[0, 0.35, 0]} />
            {[0, 1, 2, 3, 4].map((i) => (
              <Ball key={i} a={0.5} c="#58a055" p={[Math.cos(i * 1.26) * 0.4, 1.3 + (i % 2) * 0.5, Math.sin(i * 1.26) * 0.4]} s={[0.7, 1.3, 0.7]} />
            ))}
          </group>
          <Cyl a={[2.2, 2.2, 0.05, 34]} c="#cf6a52" p={[0.4, 0.03, 0.2]} shadow={false} />
        </>
      )}
      {setting === "mercado" && (
        <>
          {[-4.3, -0.9, 5.4].map((x, i) => (
            <group key={x} position={[x, 0, -4.2]}>
              <Shelf seed={`m${i}`} colors={pop} frame="#e8ecef" />
            </group>
          ))}
          <group position={[-5.7, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
            <Shelf seed="ml" colors={pop} frame="#e8ecef" />
          </group>
        </>
      )}
      {setting === "abrigo" && (
        <>
          <group position={[-3.4, 0, -4.1]}>
            <Shelf seed="ab" colors={["#8e9a6b", "#b0713e", "#6e7a86"]} frame="#6d5a44" />
          </group>
          {[0, 1, 2].map((i) => (
            <Cyl key={i} a={[0.55, 0.55, 1.4]} c={["#a5503c", "#5f7a56", "#7c7f86"][i]} p={[2 + i * 1.25, 0.7, -4]} />
          ))}
          {[6.2, 7].map((y) => (
            <Cyl key={y} a={[0.12, 0.12, 17]} c="#96998f" p={[1, y - 0.6, -4.6]} rot={[0, 0, Math.PI / 2]} />
          ))}
        </>
      )}
      {setting === "escola" && (
        <>
          <Box a={[4.8, 2.3, 0.14]} c="#8a5a3a" p={[-2, 3.7, -4.84]} />
          <Box a={[4.5, 2, 0.16]} c="#2f6b50" p={[-2, 3.7, -4.82]} shadow={false} />
          {[0, 1, 2].map((i) => (
            <Box key={i} a={[2.6 - i * 0.6, 0.06, 0.02]} c="#e8f4ea" p={[-2.6 - i * 0.3, 4.3 - i * 0.5, -4.72]} shadow={false} />
          ))}
          {([[-3.4, -2.6], [2.9, -2.8], [-3.8, 0.4]] as const).map(([x, z]) => (
            <group key={x} position={[x, 0, z]}>
              <Box a={[1.6, 0.12, 1]} c="#d9a066" p={[0, 1.25, 0]} />
              {[-0.7, 0.7].map((k) => (
                <Box key={k} a={[0.1, 1.2, 0.9]} c="#6b7180" p={[k, 0.6, 0]} />
              ))}
            </group>
          ))}
        </>
      )}
      {setting === "celeiro" && (
        <>
          {([[-4.4, 0, -3.8], [-2.7, 0, -3.8], [-3.5, 1.15, -3.8], [4.4, 0, -3.6]] as V3[]).map((p, i) => (
            <Box key={i} a={[1.6, 1.1, 1.2]} c={shade("#e3bd58", i * 0.04)} p={[p[0], p[1] + 0.56, p[2]]} />
          ))}
          {[-6, -1.4, 5.6].map((x) => (
            <Box key={x} a={[0.4, 18, 0.4]} c="#6e3a26" p={[x, 9, -4.7]} />
          ))}
          <Torus a={[0.6, 0.09]} c="#d8b25c" p={[-1.4, 4.4, -4.4]} />
        </>
      )}
      {/* luminária do teto, balançando de leve */}
      <group position={[0.2, 9, -1.8]} rotation={[0, 0, sin(t * 0.9) * 0.05]}>
        <Cyl a={[0.025, 0.025, 9]} c="#3a3a44" p={[0, 2.5, 0]} />
        <Cyl a={[0.15, 0.6, 0.45]} c={r.trim} p={[0, -2.1, 0]} />
        <Ball a={0.2} c="#fff2c4" e="#ffd873" ei={2} p={[0, -2.32, 0]} shadow={false} />
      </group>
    </group>
  );
};

export const isRoom = (s: string) => INDOOR.includes(s);
export const Set3: React.FC<Ctx & { setting: Setting }> = (p) => (isRoom(p.setting) ? <Indoor {...p} /> : <Outdoor {...p} />);
