// Mundo 3D de brinquedo — monta a cena a partir do mesmo "stick" do palitinho: luz do horário, cenário, protagonista e
// coadjuvantes com cabeça de objeto, ameaças, desenhos em volume, estranhezas e câmera por enquadramento.
// Regras do 3D no Remotion: tudo sai do quadro (nunca useFrame nem Math.random) e a luz acompanha o canvas.
import React, { useLayoutEffect, useMemo } from "react";
import { AbsoluteFill, interpolate } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import { NeutralToneMapping, Object3D, PerspectiveCamera, Quaternion, Vector3 } from "three";
import { useCurrentFrame, useVideoConfig } from "../clock";
import { fitFont, useLayout } from "../common";
import type { CastActor, RenderScene, Shot, StickDrawing, StickScene, VideoProps } from "../types";
import { BANG, sin, solve, type Action, type Body } from "../stick/core";
import { heroPose } from "../stick/actions";
import { cartoonAmount, NO_SQUASH, squashAt } from "../stick/cartoon";
import { faceFor } from "../stick/figure";
import { blendBody, enterFrom, heroBody, walkSpeed, zombieBody } from "../stick/motion";
import { HANDS_BUSY } from "../stick/tools";
import { Actor, Head, headAt, Threat3, to3 } from "./actor";
import { Ball, Cyl, LIGHT, rnd, type V3 } from "./base";
import { isRoom, Set3 } from "./set";
import { Car3, Drawing3, Tool3 } from "./things";
import { EASE, spring } from "../ease";

const HERO: CastActor = { head: "bola", color: "#f2994a" };
const ZOMBIE: CastActor = { head: "bola", color: "#6fa36b" };
const SHOT_CYCLE: Shot[] = ["medio", "geral", "baixo", "medio", "close", "alto"];
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

type View = { pos: V3; at: V3; fov: number; roll: number };
const Rig: React.FC<{ view: View }> = ({ view }) => {
  const get = useThree((s) => s.get);
  useLayoutEffect(() => {
    aim(get().camera as PerspectiveCamera, view);
  });
  return null;
};
function aim(cam: PerspectiveCamera, v: View) {
  cam.fov = v.fov;
  cam.position.set(...v.pos);
  cam.up.set(Math.sin(v.roll), Math.cos(v.roll), 0);
  cam.lookAt(...v.at);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld();
}

/** Luz principal com sombra suave, apontada para o personagem. */
const Sun: React.FC<{ color: string; i: number; pos: V3 }> = ({ color, i, pos }) => {
  const target = useMemo(() => new Object3D(), []);
  return (
    <>
      <primitive object={target} />
      <directionalLight color={color} intensity={i} position={pos} target={target} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.03} shadow-radius={5}>
        <orthographicCamera attach="shadow-camera" args={[-12, 12, 12, -8, 0.5, 45]} />
      </directionalLight>
    </>
  );
};

const SIZE = { p: 0.8, m: 1.5, g: 2.7 } as const;

/** Um elemento que entra com mola. */
const Pop: React.FC<{ t: number; delay: number; p: V3; children: React.ReactNode }> = ({ t, delay, p, children }) => {
  const k = spring(t - delay);
  return k <= 0 ? null : (
    <group position={p} scale={Math.max(0.001, k)}>
      {children}
    </group>
  );
};

const SkyEye: React.FC<{ to: V3; k: number; t: number; look: number }> = ({ to, k, t, look }) => {
  const open = Math.max(0.04, Math.min(1, t * 1.6 - k * 0.3)) * ((t + k * 1.3) % 3.6 < 0.14 ? 0.06 : 1);
  // o olho encara a câmera
  const q = new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), new Vector3(...to).normalize());
  return (
    <group quaternion={q} scale={[k > 1 ? 1.5 : 2.1, (k > 1 ? 1.5 : 2.1) * open, 1]}>
      <mesh>
        <sphereGeometry args={[1, 28, 20]} />
        <meshStandardMaterial color="#fff8ee" emissive="#fff0dd" emissiveIntensity={0.35} fog={false} />
      </mesh>
      <mesh position={[look * 0.35, -0.3, 0.86]} scale={[1, 1, 0.3]}>
        <sphereGeometry args={[0.5, 24, 18]} />
        <meshStandardMaterial color="#c2334b" emissive="#7a1024" emissiveIntensity={0.5} fog={false} />
      </mesh>
      <mesh position={[look * 0.38, -0.33, 1.02]} scale={[1, 1, 0.3]}>
        <sphereGeometry args={[0.24, 20, 14]} />
        <meshBasicMaterial color="#120a10" fog={false} />
      </mesh>
    </group>
  );
};

/** Quem cai ou se inclina leva a câmera junto. */
const leanOf = (b: Body, lie: number) => (lie ? 0 : ((b.head[0] + (b.lf[0] + b.rf[0]) / 2) / 200) * 0.85);

/** Corpo de quem está parado no lugar (deslocado para a origem dele). */
const bodyOf = (a: Action, t: number, dir: number): Body => (["dormir", "acordar", "dirigir"].includes(a) ? solve(heroPose("parado", t), 0, dir) : heroBody(a, t, 0, dir));

export const ToyWorld: React.FC<{ scene: RenderScene; s: StickScene; dyn: number }> = ({ scene, s, dyn }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const { vertical } = useLayout();
  const t = frame / fps;
  const dur = scene.durationInFrames / fps;
  const L = LIGHT[s.time];
  const room = isRoom(s.setting);
  const odd = new Set((s.odd ?? []).slice(0, 2));
  const hero = s.hero ?? HERO;
  const running = s.action === "correr" || s.action === "fugir";
  const driving = s.action === "dirigir";
  const lying = s.action === "dormir" || s.action === "acordar";
  const items = s.drawings ?? [];

  // ── movimento: ao ar livre o mundo passa na velocidade do passo; num cômodo o personagem atravessa e para
  let mt = t;
  let scroll = driving ? 9 * t : 0;
  let px = 0;
  let stop = 0;
  const step = walkSpeed(s.action);
  const speed = running ? (step || 410) * 1.35 : step ? step * 1.1 : 0;
  if (speed) {
    mt = t * (running ? 1.35 : 1.1);
    if (room) {
      const span = Math.min(300, (speed / 100) * dur * 100);
      px = -span / 2 + Math.min(span, speed * t);
      stop = Math.max(0, Math.min(1, (speed * t - span) / 30 + 1)) * (speed * dur > span + 5 ? 1 : 0);
    } else scroll = (speed / 100) * t;
  }
  let body = lying || driving ? solve(heroPose("parado", t), 0, 1) : heroBody(s.action, mt, 0, 1);
  if (stop > 0) body = blendBody(body, heroBody("parado", t, 0, 1), stop);
  if (!speed && !lying && !driving) body = enterFrom(s.from, body, t, 0, 1);
  // preparação e impacto: a mesma deformação do 2D, aplicada no corpo 3D
  const sq = dyn > 0 && !speed && !lying && !driving ? squashAt(s.action, t, (q) => heroBody(s.action, Math.max(0, q), 0, 1), cartoonAmount(dyn, s.mood)) : NO_SQUASH;

  const scale = odd.has("gigante") ? 2.3 : odd.has("minusculo") ? 0.34 : 1;
  const grow = scale === 1 ? 1 : 1 + (scale - 1) * interpolate(t, [0.25, 0.85], [0, 1], { ...clamp, easing: EASE.pop });
  const float = odd.has("flutuando") && !(odd.has("nas_alturas") && !room) ? interpolate(t, [0.2, 1.8], [0, room ? 1.1 : 2.4], { ...clamp, easing: EASE.travel }) + sin(t * 1.4) * 0.14 : 0;
  // nas alturas: o mundo inteiro desce e ele paira, com nuvens em volta
  const high = odd.has("nas_alturas") && !room ? interpolate(t, [0, 0.9], [7, 11], { ...clamp, easing: EASE.enter }) : 0;
  const headOff = odd.has("cabeca_solta") ? interpolate(t, [0.3, 1], [0, 0.95], { ...clamp, easing: EASE.impact }) + sin(t * 2.1) * 0.12 : 0;

  // deitado: na cama do quarto/hospital ou no chão
  const bed = s.setting === "quarto" || s.setting === "hospital";
  const up = s.action === "acordar" ? interpolate(t, [0.6, Math.min(2.6, dur * 0.6)], [0, 1], { ...clamp, easing: EASE.travel }) : 0;
  const lie = lying ? 1 - up : 0;
  const lieAt: V3 = bed ? [0.4 * lie, 1.62 * lie, -1.7 * lie] : [1.4 * lie, 0.5 * lie, 0];

  const at: V3 = [px / 100, 0, 0];
  const heroAt: V3 = [at[0] + lieAt[0], lieAt[1] + float + (high ? sin(t * 1.3) * 0.25 : 0), lieAt[2]];
  const face = faceFor(s.action, s.mood);

  // ── câmera
  const asked: Shot = s.shot ?? (driving ? "geral" : odd.has("gigante") ? "baixo" : SHOT_CYCLE[scene.index % SHOT_CYCLE.length]);
  const hiding = s.action === "esconder" || s.action === "espiar";
  const chars = 1 + Math.min(3, s.others?.length ?? 0);
  const shot: Shot = asked === "close" && (chars > 1 || hiding || s.action === "lutar" || s.items?.some((i) => i.place === "chao")) ? "medio" : asked; // no close não cabe mais ninguém
  const wide = driving || running || chars > 1 || items.some((i) => i.place === "chao") || ["remar", "escalar", "lutar", "empurrar", "escrever", "tocar_bateria"].includes(s.action);
  const base = { geral: [21, 0.34, 0.2, 2.9], medio: [15, 0.42, 0.13, 2.35], close: [9.2, 0.6, 0.05, 3.05], baixo: [14, 0.5, -0.12, 2.9], alto: [18, 0.36, 0.6, 1.8], orbita: [16, 0.1, 0.16, 2.35] }[shot];
  const p = interpolate(t, [0, Math.max(0.5, dur)], [0, 1], clamp);
  const k = Math.max(0, Math.min(3, dyn)) / 3;
  const punch = interpolate(t, [0, 0.5], [0.09, 0], { ...clamp, easing: EASE.enter }) * k;
  let dist = base[0] * (vertical ? 1 : 0.8) * (wide && shot !== "close" ? 1.18 : 1) * (1 - 0.12 * p + punch);
  let fy = base[3];
  if (scale > 1) [dist, fy] = [dist * 1.55, fy * 1.75];
  if (scale < 1) [dist, fy] = [Math.max(4.6, dist * 0.42), fy * 0.42];
  if (lie > 0.5) fy = Math.min(fy, 1.9);
  fy += headOff * 0.75 + (s.say && !lie ? 0.45 : 0);
  if (s.action === "escalar") fy += 0.6;
  if (room) dist = Math.min(dist, vertical ? 17 : 13);
  const shake = s.mood === "panico" || s.action === "assustado" ? 0.05 : 0;
  const az = base[1] + (shot === "orbita" ? 0.95 * p : (scene.index % 2 ? 0.07 : -0.07) * (p - 0.5) * 2 * (0.4 + k)) + sin(t * 0.45 + scene.index) * 0.012 * k;
  const el = Math.max(high ? 0.34 : -1, base[2]) + (shot === "alto" ? -0.08 * p : 0);
  const fx = heroAt[0] + (running ? -0.7 : hiding ? 0.9 : s.action === "lutar" || s.action === "empurrar" ? 0.95 : wide ? 0.35 : 0) - lie * 1.7 + leanOf(body, lie);
  const fz = heroAt[2] * 0.6;
  const cy = fy + float * 0.7 + sin(frame * 2.3) * shake;
  const camY = Math.max(0.28, cy + Math.sin(el) * dist);
  const flip = odd.has("cabeca_para_baixo") ? Math.PI * interpolate(t, [0.35, 1.25], [0, 1], { ...clamp, easing: EASE.travel }) : 0;
  const view: View = {
    pos: [fx + Math.sin(az) * Math.cos(el) * dist + sin(frame * 1.9) * shake, camY, fz + Math.cos(az) * Math.cos(el) * dist],
    at: [fx, cy, fz],
    fov: 34,
    roll: flip + sin(t * 0.33 + scene.index * 1.3) * 0.008 * k,
  };

  // lugar no céu (ou na parede) que cai no ponto (u, v) da tela, de -1 a 1, no plano z
  const rest = new PerspectiveCamera(34, width / height, 0.1, 200);
  aim(rest, { ...view, roll: 0 });
  const onScreen = (u: number, v: number, z: number): V3 => {
    const d = new Vector3(u, v, 0.5).unproject(rest).sub(rest.position);
    const m = d.z < -0.01 ? (z - rest.position.z) / d.z : 40;
    return [rest.position.x + d.x * m, rest.position.y + d.y * m, z];
  };
  const sunLow = s.time === "amanhecer" || s.time === "entardecer";
  const eyes: [number, number][] = vertical ? [[-0.6, 0.62], [0.55, 0.78], [0.72, 0.36], [-0.75, 0.24]] : [[-0.7, 0.66], [0.62, 0.7], [0.86, 0.2], [-0.32, 0.78]];

  // ── ameaças: quem corre é perseguido; nos outros casos elas chegam pelo fundo
  const threat = s.threat ?? "zumbi";
  const threats = Array.from({ length: Math.max(0, Math.min(6, Math.round(s.zombies))) }, (_, i) => {
    const attack = s.action === "lutar" && i === 0;
    const pos: V3 = running ? [at[0] - 2.7 - i * 1.15 + sin(t * 2 + i) * 0.25 - p * 0.7, 0, i % 2 ? -1.3 : 0.5 - i * 0.2] : attack ? [at[0] + 2.5, 0, 0] : [at[0] + (i % 2 ? -1 : 1) * (1.7 + i * 0.75), 0, -4.4 + (room ? 0.6 : 0) - (i % 3) * (room ? 0 : 1.3) + p * 1.8];
    return { pos, attack, dir: running ? 1 : pos[0] > at[0] ? -1 : 1, i };
  });

  // coadjuvantes: cada um no seu lugar, virados para o protagonista
  const spots: V3[] = vertical ? [[1.15, 0, -2.1], [-1.75, 0, -1.5], [-0.35, 0, -3.6]] : [[1.9, 0, -1.4], [-2.1, 0, -1.5], [0.3, 0, -3.2]];
  const others = (s.others ?? []).slice(0, 3);
  const busy = HANDS_BUSY.includes(s.action);
  // quem carrega leva o desenho pedido no lugar da caixa
  const cargo = s.action === "carregar" ? items.find((d) => d.place === "mao") : undefined;
  const hand = !busy && !lying && !driving ? items.find((d) => d.place === "mao") : undefined;
  const ground = items.filter((d) => d.place === "chao");
  const back = items.filter((d) => d.place === "fundo");
  const sky = items.filter((d) => d.place === "ceu");
  const rain: StickDrawing[] = odd.has("chuva_de_coisas") ? (items.length ? items : []) : [];

  const heroActor = (key: string, extra?: { tt?: number }) => (
    <Actor key={key} b={extra?.tt !== undefined ? heroBody(lying || driving ? "parado" : s.action, extra.tt, 0, 1) : body} x0={0} dir={1} cast={hero} face={face} t={t + (extra?.tt ?? 0)} headOff={headOff}>
      {!lying && !driving && !cargo && !(high && ["sentar", "escalar", "remar"].includes(s.action)) && <Tool3 action={s.action} b={body} x0={0} dir={1} t={t} />}
      {cargo && (
        <group position={[Math.max(body.rh[0], body.lh[0]) / 100 + 0.35, to3([0, (body.rh[1] + body.lh[1]) / 2], 0, 0)[1] + 0.3, 0.1]} rotation={[0, 0.5, sin(t * 2) * 0.05]}>
          <Drawing3 d={cargo} size={1.25} />
        </group>
      )}
      {hand &&
        (() => {
          const h = to3(body.rh, 0.55, 0);
          const size = SIZE[hand.size ?? "m"] * 0.62;
          return (
            <Pop t={t} delay={hand.at ?? 0.15} p={[h[0] + size * 0.25, h[1] + size * 0.3, h[2]]}>
              <group rotation={[0, 0.35, sin(t * 2) * 0.08]}>
                <Drawing3 d={hand} size={size} />
              </group>
            </Pop>
          );
        })()}
      {s.props.includes("mochila") && <Cyl a={[0.38, 0.42, 0.95]} c="#d0573f" p={[to3(body.sh, 0, 0)[0] - 0.62, to3(body.sh, 0, 0)[1] - 0.45, 0]} />}
    </Actor>
  );

  // balão de fala: a cabeça projetada na tela
  const say = s.say?.trim() ?? "";
  const h0 = headAt(body, 0, headOff);
  const headTop = new Vector3(heroAt[0] + h0[0] * grow, heroAt[1] + (h0[1] + 1.05) * grow, heroAt[2]);
  const cam = new PerspectiveCamera(34, width / height, 0.1, 200);
  aim(cam, view);
  const ndc = headTop.project(cam);

  return (
    <AbsoluteFill style={{ filter: [odd.has("cores_trocadas") ? `hue-rotate(${interpolate(t, [0.2, 1.2], [0, 165], clamp) + sin(t) * 12}deg)` : "", s.mood === "triste" ? "saturate(0.65)" : ""].join(" ").trim() || undefined }}>
      <AbsoluteFill style={{ background: `linear-gradient(${flip ? 180 + (flip * 180) / Math.PI : 180}deg, ${L.sky[0]} 0%, ${L.sky[1]} 62%)` }} />
      <ThreeCanvas width={width} height={height} shadows="percentage" gl={{ antialias: true, toneMapping: NeutralToneMapping, toneMappingExposure: 1.02 }} camera={{ fov: 34, near: 0.1, far: 200, position: view.pos }}>
        <Rig view={view} />
        <fog attach="fog" args={[L.fog, dist + 9, dist + 44]} />
        <hemisphereLight args={[L.amb, L.ground, room ? L.ambI * 1.15 + (L.dark ? 0.5 : 0) : L.ambI]} />
        <Sun color={room && L.dark ? "#ffd9a0" : L.sun} i={room ? L.sunI * 0.85 : L.sunI} pos={room ? [4, 10, 8] : L.pos} />
        <directionalLight color={L.rim} intensity={L.dark ? 1.5 : 0.9} position={[-6, 5, -8]} />
        <pointLight color="#ffe3bd" intensity={L.dark ? 26 : 7} distance={16} position={[at[0] + 2.4, 4.6, 5]} />
        {/* céu: sol/lua, segunda lua, olhos */}
        {!room && (
          <group>
            <mesh position={onScreen(s.time === "manha" || s.time === "amanhecer" ? -0.6 : 0.6, sunLow ? 0.42 : 0.84, -48)}>
              <sphereGeometry args={[L.dark ? 2.3 : 2.8, 30, 22]} />
              <meshBasicMaterial color={L.dark ? "#f4f0d8" : "#fff0b5"} fog={false} />
            </mesh>
            {odd.has("duas_luas") && (
              <mesh position={onScreen(-0.45 + sin(t * 0.4) * 0.03, 0.74, -44)} scale={spring(t - 0.3)}>
                <sphereGeometry args={[3.4, 30, 22]} />
                <meshStandardMaterial color="#e58fb4" emissive="#b2557f" emissiveIntensity={0.6} fog={false} />
              </mesh>
            )}
            {L.dark && Array.from({ length: 70 }, (_, i) => (
              <mesh key={i} position={[rnd(`sx${i}`, -34, 34), rnd(`sy${i}`, 3, 34), -50]}>
                <sphereGeometry args={[0.07 + 0.09 * Math.abs(sin(t * 1.5 + i)), 6, 5]} />
                <meshBasicMaterial color="#ffffff" fog={false} />
              </mesh>
            ))}
          </group>
        )}
        {odd.has("olhos_no_ceu") &&
          eyes.map(([u, v], i) => {
            const q = onScreen(u, v, room ? -4.7 : -26);
            return (
              <group key={i} position={q} scale={room ? 0.42 : 1.15}>
                <SkyEye to={[view.pos[0] - q[0], view.pos[1] - q[1], view.pos[2] - q[2]]} k={i} t={t} look={u > 0 ? -1 : 1} />
              </group>
            );
          })}
        <group position={[0, -high, 0]}>
          <Set3 setting={s.setting} t={t} scroll={scroll} dark={L.dark} time={s.time} />
        </group>
        {high > 0 &&
          [[-2.6, 0.3, -2.5], [2.5, 3.4, -4], [0.5, -2.2, -1.5], [-2.2, 5.4, -6]].map(([x, y, z], i) => (
            <group key={i} position={[((((x + t * 0.35 + 5) % 10) + 10) % 10) - 5, y - ((t * 0.5) % 1.5), z]} scale={0.45 + i * 0.08}>
              {[[0, 0, 1], [1, -0.15, 0.75], [-1, -0.15, 0.7], [0.4, 0.5, 0.7]].map(([a, b, r], j) => (
                <Ball key={j} a={r} c="#ffffff" p={[a, b, 0]} shadow={false} />
              ))}
            </group>
          ))}

        {/* protagonista */}
        <group position={heroAt} scale={[grow * sq.sx, grow * sq.sy, grow * sq.sx]} rotation={[0, 0, (-sq.rot * Math.PI) / 180 + lie * (Math.PI / 2) + (high ? sin(t * 1.1) * 0.13 : 0) + (float ? sin(t * 0.9) * 0.12 : 0)]}>
          {driving ? (
            <group position={[0, sin(t * 17) * 0.02, 0]}>
              <Car3 c={hero.color} spin={scroll / 0.5} />
              <group position={[-0.25, 2.55 + headOff, 0]} rotation={[0, 0.8, sin(t * 5) * 0.03]}>
                <Head kind={hero.head} color={hero.color} face={face} t={t} />
              </group>
            </group>
          ) : (
            heroActor("h")
          )}
        </group>
        {odd.has("clones") &&
          ([[-1.9, 0, -2], [1.9, 0, -2.3], [-0.2, 0, -4.1], [-3.6, 0, -3.8], [3.6, 0, -4.1]] as V3[]).map((q, i) => {
            const kk = spring(t - 0.35 - i * 0.22);
            return kk > 0 && (
              <group key={i} position={[at[0] + q[0], 0, room ? Math.max(-3.9, q[2]) : q[2]]} scale={kk * scale}>
                {heroActor(`c${i}`, { tt: mt + (speed ? i * 0.17 : 0) })}
              </group>
            );
          })}
        {!odd.has("clones") &&
          others.map((o, i) => {
            const act = (o.action ?? "parado") as Action;
            const q = spots[i];
            const d = q[0] > 0 ? -1 : 1;
            const still = speed ? s.action : walkSpeed(act) ? "parado" : act;
            const b = bodyOf(still as Action, mt + i * 0.6 + 0.4, speed ? 1 : d);
            return (
              <group key={i} position={[at[0] + q[0], high ? sin(t * 1.2 + i * 2) * 0.3 : 0, q[2]]}>
                <Actor b={b} x0={0} dir={speed ? 1 : d} cast={o} face={faceFor(act, s.mood)} t={t + i * 1.9 + 0.8}>
                  {!speed && <Tool3 action={act} b={b} x0={0} dir={d} t={t} />}
                </Actor>
              </group>
            );
          })}
        {threats.map((z) => (
          <group key={z.i} position={z.pos}>
            {threat === "zumbi" ? (
              <Actor b={zombieBody(running ? t * 2.2 : t, z.i * 1.7, z.attack, 0, z.dir)} x0={0} dir={z.dir} cast={ZOMBIE} face="zumbi" t={t + z.i} />
            ) : (
              <group rotation={[0, z.dir > 0 ? Math.PI : 0, 0]}>
                <Threat3 kind={threat} t={t} i={z.i} />
              </group>
            )}
          </group>
        ))}

        {/* desenhos prontos em volume */}
        {ground.map((d, i) => {
          const size = SIZE[d.size ?? "m"];
          const x0 = busy ? -1.7 - i * 1.5 : 0.9 + size / 2 + i * 1.7;
          const y = size / 2 + (float ? float * 0.8 + sin(t * 1.3 + i) * 0.2 : 0);
          return (
            <Pop key={d.id} t={t} delay={d.at ?? 0.2 + i * 0.18} p={[x0 - (speed && !room ? (scroll % 16) - 4 : 0), y, others.length ? 0.7 : -1.1]}>
              <group rotation={[0, 0.4 + sin(t * 0.8 + i) * 0.16 + (float ? t * 0.5 : 0), float ? sin(t + i) * 0.3 : 0]}>
                <Drawing3 d={d} size={size} />
              </group>
            </Pop>
          );
        })}
        {back.map((d, i) => {
          const size = SIZE[d.size ?? "m"] * (room ? 1.1 : 1.9);
          return (
            <Pop key={d.id} t={t} delay={d.at ?? 0.15 + i * 0.2} p={[-2.3 + i * 4 - (scroll * 0.6) % 14, size / 2, room ? -3.6 : -5.2]}>
              <group rotation={[0, 0.3, 0]}>
                <Drawing3 d={d} size={size} />
              </group>
            </Pop>
          );
        })}
        {sky.map((d, i) => (
          <Pop key={d.id} t={t} delay={d.at ?? 0.15 + i * 0.2} p={[-1.7 + i * 3.4 + sin(t * 0.5 + i) * 0.25, (room ? 5.4 : 6.6) + sin(t * 1.2 + i * 2) * 0.18, -3]}>
            <group rotation={[0, 0.35 + sin(t * 0.7 + i) * 0.3, 0]}>
              <Drawing3 d={d} size={SIZE[d.size ?? "m"] * 1.2} />
            </group>
          </Pop>
        ))}
        {odd.has("chuva_de_coisas") &&
          Array.from({ length: 22 }, (_, i) => {
            const v = rnd(`rv${i}`, 2.4, 4.2);
            const fall = (t * v + rnd(`ro${i}`, 0, 11)) % 11;
            const q: V3 = [at[0] + rnd(`rx${i}`, -5, 5), 10 - fall, rnd(`rz${i}`, -5, 1.4)];
            const d = rain[i % Math.max(1, rain.length)];
            return (
              <group key={i} position={q} rotation={[t * rnd(`ra${i}`, 0.5, 2), t * rnd(`rb${i}`, 0.5, 2), 0]}>
                {d ? <Drawing3 d={d} size={0.75} /> : <group scale={0.36}><Head kind="peixe" color={["#ff9f43", "#4fb0a5", "#e2574c"][i % 3]} face="neutro" t={t + i} /></group>}
              </group>
            );
          })}

        {/* carro parado, esconderijo, poeira da corrida, confete */}
        {s.props.includes("carro") && !driving && !room && (
          <group position={[-3.4 - ((scroll * 1) % 30), 0, -3.4]}>
            <Car3 c="#5d8fd8" spin={0} />
          </group>
        )}
        {(s.action === "esconder" || s.action === "espiar") && <group position={[1.15, 0, 0.75]}>{room ? <mesh position={[0, 0.75, 0]} castShadow receiveShadow><boxGeometry args={[1.5, 1.5, 1.2]} /><meshStandardMaterial color="#b07a45" roughness={0.8} /></mesh> : [0, 1, 2].map((i) => <Ball key={i} a={0.8 - i * 0.1} c={["#4f9a50", "#5bab5a", "#468a48"][i]} p={[(i - 1) * 0.7, 0.55 + (i % 2) * 0.25, 0]} />)}</group>}
        {running && !high &&
          [0, 1, 2, 3, 4].map((i) => {
            const q = (t * 2.2 + i / 5) % 1;
            return <Ball key={i} a={0.1 + q * 0.28} c="#ffffff" o={0.4 * (1 - q)} p={[at[0] - 0.5 - q * 1.9, 0.15 + q * 0.4, (i - 2) * 0.12]} />;
          })}
        {(s.mood === "triunfo" || s.action === "comemorar") &&
          Array.from({ length: 60 }, (_, i) => {
            const y = 9 - ((t * rnd(`cv${i}`, 1.6, 3) + rnd(`co${i}`, 0, 9)) % 9);
            return (
              <mesh key={i} position={[at[0] + rnd(`cx${i}`, -5, 5), y, rnd(`cz${i}`, -4, 2.5)]} rotation={[t * 4 + i, t * 3 + i, 0]}>
                <boxGeometry args={[0.18, 0.1, 0.02]} />
                <meshStandardMaterial color={["#ff5d5d", "#ffd23f", "#4fc3f7", "#7ee081", "#d58bff"][i % 5]} />
              </mesh>
            );
          })}
        {s.action === "dormir" &&
          [0, 1, 2].map((i) => {
            const q = ((t + i * 0.8) % 2.4) / 2.4;
            return <Ball key={i} a={0.1 + q * 0.18} c="#dff1ff" o={0.75 * (1 - q)} p={[heroAt[0] - 3.4 + q * 0.7, heroAt[1] + 0.9 + q * 1.8, heroAt[2]]} />;
          })}
        {/* partículas do ar: poeira de luz ou vaga-lumes */}
        {k > 0 &&
          Array.from({ length: 26 }, (_, i) => (
            <mesh key={i} position={[at[0] + rnd(`px${i}`, -5, 5) + sin(t * 0.5 + i) * 0.4, rnd(`py${i}`, 0.5, 6.5) + sin(t * 0.7 + i * 2) * 0.35, rnd(`pz${i}`, -3.5, 3)]}>
              <sphereGeometry args={[0.03 + 0.02 * sin(t * 2 + i), 6, 5]} />
              <meshBasicMaterial color={L.dark ? "#ffe27a" : "#ffffff"} transparent opacity={(L.dark ? 0.85 : 0.45) * (0.5 + 0.5 * sin(t * 1.7 + i * 1.3))} />
            </mesh>
          ))}
      </ThreeCanvas>
      {s.mood === "triste" && <Rain3 f={frame} />}
      <AbsoluteFill style={{ background: `radial-gradient(ellipse at 50% 52%, rgba(0,0,0,0) 58%, ${s.mood === "panico" ? `rgba(130,0,20,${0.42 + sin(frame / 4) * 0.1})` : s.mood === "tenso" ? "rgba(8,4,24,0.5)" : "rgba(8,4,24,0.26)"} 100%)` }} />
      {say && !lying && !flip && ndc.z < 1 && <Say text={say} x={((ndc.x + 1) / 2) * width} y={((1 - ndc.y) / 2) * height} />}
    </AbsoluteFill>
  );
};

const Rain3: React.FC<{ f: number }> = ({ f }) => (
  <svg width="100%" height="100%" viewBox="0 0 1000 1000" preserveAspectRatio="none" style={{ position: "absolute", inset: 0 }}>
    {Array.from({ length: 60 }, (_, i) => {
      const y = ((f * rnd(`r3v${i}`, 26, 40) + rnd(`r3o${i}`, 0, 1200)) % 1200) - 100;
      const x = rnd(`r3x${i}`, 0, 1040) - y * 0.06;
      return <line key={i} x1={x} y1={y} x2={x - 4} y2={y + 60} stroke="rgba(220,235,255,0.42)" strokeWidth={2} />;
    })}
  </svg>
);

const Say: React.FC<{ text: string; x: number; y: number }> = ({ text, x, y }) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const { vertical } = useLayout();
  const k = spring((frame - 10) / 30);
  if (k <= 0) return null;
  const w = Math.min(vertical ? 760 : 700, 130 + text.length * 27);
  const cx = Math.max(w / 2 + 40, Math.min(width - w / 2 - 40, x + 60));
  // nunca em cima da legenda do Short (que fica no alto)
  const by = Math.max(vertical ? height * 0.3 : 170, Math.min(height * 0.62, y - 24));
  return (
    <div style={{ position: "absolute", left: cx, top: by, width: w, transform: `translate(-50%, -100%) scale(${k})`, transformOrigin: "50% 100%" }}>
      <div style={{ background: "white", borderRadius: 40, padding: "20px 34px 16px", fontFamily: BANG, fontSize: fitFont(text, 62, 42, 16), lineHeight: 1.08, color: "#1b1a22", textAlign: "center", letterSpacing: 1, boxShadow: "0 14px 34px rgba(0,0,0,0.28)" }}>{text}</div>
      <div style={{ position: "absolute", left: Math.max(50, Math.min(w - 90, x - cx + w / 2)), bottom: -26, width: 0, height: 0, borderLeft: "20px solid transparent", borderRight: "20px solid transparent", borderTop: "30px solid white" }} />
    </div>
  );
};

/** Etiqueta curta da história (só quando o roteiro pede: DIA 1, 07:30…). */
const Tag: React.FC<{ s: StickScene }> = ({ s }) => {
  const frame = useCurrentFrame();
  const { vertical } = useLayout();
  const text = [s.label, s.clock].filter(Boolean).join(" · ").toUpperCase();
  if (!text) return null;
  return (
    <div style={{ position: "absolute", left: vertical ? 48 : 60, top: vertical ? 150 : 48, transform: `scale(${spring((frame - 3) / 30)})`, transformOrigin: "0 50%", background: "rgba(20,16,34,0.78)", color: "white", fontFamily: BANG, fontSize: 44, letterSpacing: 3, padding: "12px 28px 8px", borderRadius: 18 }}>{text}</div>
  );
};

/** Cenas de texto: letras grandes sobre o mundo desfocado. */
const Card: React.FC<{ scene: RenderScene }> = ({ scene }) => {
  const frame = useCurrentFrame();
  const v = scene.visual;
  const text = v.heading || v.quoteText || v.statValue || scene.chapterTitle;
  const sub = v.items?.join(" • ") || v.statLabel || (v.quoteAuthor ? `— ${v.quoteAuthor}` : "");
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", padding: 70 }}>
      <div style={{ transform: `scale(${spring((frame - 2) / 30)})`, textAlign: "center", fontFamily: BANG, color: "white", textShadow: "0 10px 0 rgba(0,0,0,0.28)" }}>
        <div style={{ fontSize: fitFont(text, 170, 84, 16), lineHeight: 1.02, letterSpacing: 3 }}>{text}</div>
        {sub && <div style={{ fontSize: 58, marginTop: 24, color: "#ffe08a" }}>{sub}</div>}
      </div>
    </AbsoluteFill>
  );
};

export const DEFAULT_TOY: StickScene = { setting: "floresta", action: "parado", time: "entardecer", zombies: 0, props: [], mood: "calmo", shot: "geral" };

export const Scene: React.FC<{ scene: RenderScene; video: VideoProps }> = ({ scene, video }) => {
  const s = scene.visual.stick ?? null;
  const dyn = video.edit?.dynamics ?? 2;
  return (
    <AbsoluteFill style={{ background: "#26304f" }}>
      <AbsoluteFill style={!s ? { filter: "blur(14px) brightness(0.62)", transform: "scale(1.06)" } : s.flashback ? { filter: "sepia(0.7) contrast(1.05)" } : undefined}>
        <ToyWorld scene={scene} s={s ?? DEFAULT_TOY} dyn={dyn} />
      </AbsoluteFill>
      {s ? <Tag s={s} /> : <Card scene={scene} />}
    </AbsoluteFill>
  );
};
