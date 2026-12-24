// Lugares — natureza: céu que varia, panorama ao fundo, camadas de peças sorteadas (com parallax e névoa), chão ondulado
// e o tempo (chuva, neve, neblina). O sorteio sai da semente: o mesmo lugar repete igual, outro vídeo dá outro lugar.
import React from "react";
import { GROUND, H, INK, W, sin, type Time } from "../core";
import type { Layer, NatureTheme, Weather } from "./catalog";
import { NATURE } from "./catalog";
import { rng, type Rng } from "./rng";
import { Sprite, SPRITES, spritesOf } from "./sprites";

const P = W + 900; // largura que se repete no parallax (sobra dos dois lados para a câmera)
export const wrap = (x: number, period = P) => ((((x + 450) % period) + period) % period) - 450;

// ───────────────────────── céu ─────────────────────────

const SKIES: Record<Time, [string, string, string][]> = {
  amanhecer: [["#7f8bd6", "#ffb38a", "#ffe2b8"], ["#6a7fc4", "#f2a0a8", "#ffd9c2"], ["#8aa6d8", "#ffd0a0", "#fff0cf"]],
  manha: [["#7cc3ff", "#c9e9ff", "#eef8ff"], ["#8fd0e8", "#d6f0ea", "#fbf6e0"], ["#6fb0ec", "#b9dcf6", "#f4f4ea"]],
  tarde: [["#4fa3f7", "#a9d4ff", "#dff0ff"], ["#4a94d8", "#9ccbe6", "#f3ecd2"], ["#5fb4dc", "#b5dfe6", "#eef6e4"]],
  entardecer: [["#3b3779", "#e0637a", "#ffb067"], ["#4a2f6a", "#c9506a", "#ffcf7a"], ["#2f4a7a", "#e08a5a", "#ffd890"]],
  noite: [["#050822", "#0f1a45", "#1f2d63"], ["#08101c", "#12303f", "#25505a"], ["#120a26", "#2a1a4a", "#4a3266"]],
};

export const PlaceSky: React.FC<{ time: Time; seed: string; f: number; weather?: Weather; own?: [string, string, string] }> = ({ time, seed, f, weather, own }) => {
  const r = rng(`${seed}|ceu|${time}`);
  const c = own ?? r.pick("p", SKIES[time]);
  const night = time === "noite";
  const cover = weather === "nublado" || weather === "chuva" || weather === "tempestade" || weather === "neve" || weather === "neblina";
  const low = time === "amanhecer" || time === "entardecer";
  const sx = r.n("sx", 260, 1660);
  const sy = low ? r.n("sy", 540, 660) : r.n("sy", 130, 300);
  const n = cover ? 9 : 2 + r.i("nc", 4);
  const shape = r.i("sh", 3);
  const white = night ? "rgba(150,165,205,0.30)" : cover ? "rgba(214,219,226,0.82)" : low ? "rgba(255,232,214,0.72)" : "rgba(255,255,255,0.86)";
  return (
    <g>
      <defs>
        <linearGradient id="psky" x1="0" y1={-420} x2="0" y2={GROUND - 40} gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor={c[0]} />
          <stop offset="0.6" stopColor={c[1]} />
          <stop offset="1" stopColor={c[2]} />
        </linearGradient>
      </defs>
      <rect x={-W} y={-1400} width={W * 3} height={H + 1400} fill="url(#psky)" />
      {(night || own) &&
        !cover &&
        Array.from({ length: own && !night ? 40 : 90 }, (_, i) => <circle key={i} cx={r.n(`x${i}`, -100, W + 100)} cy={r.n(`y${i}`, -650, own && !night ? 260 : 560)} r={r.n(`r${i}`, 1, 3.4)} fill="#fff" opacity={0.45 + 0.5 * Math.abs(sin(f / 22 + i))} />)}
      {!own && !cover && (night ? (
        <g>
          <circle cx={sx} cy={sy} r={150} fill="rgba(240,240,210,0.10)" />
          <circle cx={sx} cy={sy} r={70} fill="#f4f1d0" />
          {r.i("lua", 2) ? <circle cx={sx + 28} cy={sy - 16} r={62} fill={c[1]} /> : <g fill="rgba(150,150,120,0.35)"><circle cx={sx - 20} cy={sy - 12} r={14} /><circle cx={sx + 24} cy={sy + 18} r={10} /><circle cx={sx + 10} cy={sy - 30} r={7} /></g>}
        </g>
      ) : (
        <g>
          <circle cx={sx} cy={sy} r={170} fill={low ? "rgba(255,190,110,0.32)" : "rgba(255,245,180,0.32)"} />
          <circle cx={sx} cy={sy} r={r.n("sr", 58, 88)} fill={time === "entardecer" ? "#ff8a3d" : low ? "#ffc45a" : "#ffe06a"} />
        </g>
      ))}
      {!own &&
        Array.from({ length: n }, (_, i) => {
          const k = r.n(`cz${i}`, 0.6, cover ? 2.1 : 1.35);
          const cx = wrap(r.n(`cx${i}`, 0, P) + f * r.n(`cv${i}`, 0.25, 0.7));
          const cy = r.n(`cy${i}`, cover ? -60 : 50, cover ? 330 : 380) - (i % 3 === 0 ? 330 : 0);
          return (
            <g key={i} fill={white} transform={`translate(${cx.toFixed(1)} ${cy.toFixed(1)}) scale(${k.toFixed(2)})`}>
              {shape === 0 ? (
                <><ellipse rx={120} ry={34} /><ellipse cx={60} cy={-22} rx={72} ry={36} /><ellipse cx={-50} cy={-14} rx={62} ry={30} /></>
              ) : shape === 1 ? (
                <><rect x={-140} y={-16} width={280} height={32} rx={16} /><rect x={-80} y={-44} width={190} height={40} rx={20} /><rect x={-20} y={-68} width={90} height={40} rx={20} /></>
              ) : (
                <path d="M-150 20 q-10 -44 40 -44 q14 -50 66 -38 q34 -44 78 -8 q52 -14 58 36 q46 8 34 54 Z" />
              )}
            </g>
          );
        })}
      {cover && !own && <rect x={-W} y={-1400} width={W * 3} height={H + 1400} fill={night ? "rgba(20,24,34,0.45)" : weather === "tempestade" ? "rgba(58,66,82,0.55)" : "rgba(150,158,170,0.38)"} />}
      {weather === "tempestade" && f % 97 < 3 && <rect x={-W} y={-1400} width={W * 3} height={H + 1400} fill="rgba(235,240,255,0.7)" />}
    </g>
  );
};

// ───────────────────────── camadas de peças ─────────────────────────

type Put = { id: string; x: number; y: number; w: number; h: number; flip: boolean; tall: boolean };

/** Sorteia as peças de uma camada, espalhadas por igual com folga (nunca duas iguais lado a lado). */
function lay(l: Layer, r: Rng): Put[] {
  const all = spritesOf(l.g);
  if (!all.length) return [];
  const n = l.n[0] + r.i("n", l.n[1] - l.n[0] + 1);
  // de cada monte entram poucas espécies: um bosque tem uma ou duas árvores, não um mostruário
  const species = 2 + r.i("sp", 3);
  const start = r.i("st", all.length);
  const pool = Array.from({ length: Math.min(all.length, Math.max(species, l.g.length * 2)) }, (_, i) => all[(start + i * (1 + r.i("jump", Math.max(1, all.length - 1)))) % all.length]);
  const step = P / n;
  let last = "";
  const out: Put[] = [];
  for (let i = 0; i < n; i++) {
    let s = r.pick(`s${i}`, pool);
    if (s.id === last && pool.length > 1) s = pool[(pool.indexOf(s) + 1) % pool.length];
    last = s.id;
    let h = r.n(`h${i}`, l.h[0], l.h[1]);
    if (s.w / s.h > 1.7) h *= 0.72; // peça comprida: não vira um gigante
    const max = Math.min(3.1, s.h ? (l.h[1] * 1.2) / s.h : 1); // peça pequena não é esticada até borrar
    h = Math.min(h, s.h * Math.max(max, 0.2));
    out.push({ id: s.id, x: (i + 0.5) * step + r.n(`x${i}`, -0.38, 0.38) * step - 450, y: r.n(`y${i}`, l.y[0], l.y[1]), w: (h * s.w) / s.h, h, flip: r.i(`f${i}`, 2) === 1, tall: s.h > s.w * 1.1 });
  }
  return out.sort((a, b) => a.y - b.y);
}

export type NaturePlan = { theme: NatureTheme; layers: { l: Layer; puts: Put[] }[]; front: Put[]; pan: string[] };

export function planNature(themeId: string, seed: string, view: number, noLayers = false): NaturePlan {
  const theme = NATURE[themeId] ?? NATURE.bosque;
  const place = rng(seed); // o lugar: relevo e fundo
  const angle = rng(`${seed}|v${view}`); // o ângulo: o que está perto
  const layers = (noLayers ? theme.layers.slice(0, 1) : theme.layers).map((l, i) => ({ l, puts: lay(l, (l.k < 0.3 ? place : angle).sub(`c${i}`)) }));
  // moldura da frente: 2 a 4 peças nos cantos, abaixo dos pés
  const fr = angle.sub("frente");
  const pool = spritesOf(theme.front ?? []);
  const front: Put[] = pool.length && !noLayers
    ? [-20, 330, 1610, 1940].filter((_, i) => fr.n(`on${i}`, 0, 1) > 0.25).map((x, i) => {
        const s = fr.pick(`s${i}`, pool);
        const h = Math.min(fr.n(`h${i}`, 150, 230), s.h * 2.4);
        return { id: s.id, x: x + fr.n(`x${i}`, -60, 60), y: 1130, w: (h * s.w) / s.h, h, flip: fr.i(`f${i}`, 2) === 1, tall: false };
      })
    : [];
  const pan = theme.pan ? theme.pan.layers.map((n) => `z-${theme.pan!.set}-${n}`).filter((id) => SPRITES[`pan_${theme.pan!.set}`]?.[id]) : [];
  return { theme, layers, front, pan };
}
export const natureSprites = (p: NaturePlan): string[] => [...p.pan, ...p.front.map((x) => x.id), ...p.layers.flatMap((x) => x.puts.map((y) => y.id))];

/** Linha do chão ondulada (periódica: acompanha o parallax sem emenda). */
const groundPath = (r: Rng, scroll: number, amp: number) => {
  const a = r.n("ga", 0.3, 1) * amp;
  const p1 = r.n("g1", 0, 6.28);
  const p2 = r.n("g2", 0, 6.28);
  const pts: string[] = [];
  for (let x = -500; x <= W + 500; x += 50) {
    const u = ((x + scroll * 1.2) / P) * Math.PI * 2;
    pts.push(`${x} ${(GROUND - 60 + a * (sin(u * 2 + p1) + 0.5 * sin(u * 5 + p2))).toFixed(1)}`);
  }
  return `M${pts.join(" L")} L${W + 500} ${H + 700} L-500 ${H + 700} Z`;
};
const shade = (hex: string, k: number) => {
  const v = [1, 3, 5].map((i) => Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * k))));
  return `rgb(${v.join(",")})`;
};

const Extra: React.FC<{ kind: NonNullable<NatureTheme["extra"]>; r: Rng; f: number; par: (k: number) => number }> = ({ kind, r, f, par }) => {
  if (kind === "vulcao") {
    const x = r.n("vx", 500, 1400) + par(0.08);
    return (
      <g>
        {Array.from({ length: 7 }, (_, i) => {
          const q = ((f / 160 + i / 7) % 1 + 1) % 1;
          return <circle key={i} cx={x + sin(i * 2.1) * 60 * q + q * 120} cy={330 - q * 520} r={50 + q * 130} fill="rgba(70,62,66,0.5)" opacity={1 - q} />;
        })}
        <path d={`M${x - 640} 860 Q${x - 220} 600 ${x - 90} 330 L${x + 90} 330 Q${x + 240} 620 ${x + 660} 860 Z`} fill="#5d4640" />
        <path d={`M${x + 90} 330 Q${x + 240} 620 ${x + 660} 860 L${x + 240} 860 Q${x + 120} 600 ${x + 30} 330 Z`} fill="#46332f" />
        <path d={`M${x - 90} 330 h180 l-20 70 l-26 -24 l-20 190 l-30 -170 l-26 90 l-24 -110 Z`} fill="#ff7a2f" />
        <path d={`M${x - 60} 332 h120 l-30 40 l-26 90 l-22 -90 Z`} fill="#ffd35a" />
        <circle cx={x} cy={330} r={220} fill="rgba(255,120,50,0.18)" />
      </g>
    );
  }
  if (kind === "planetas") {
    const x = r.n("px", 300, 1600);
    const c = r.pick("pc", ["#e8a07a", "#7fc4d8", "#c99ae0", "#e8d08a"]);
    const R = r.n("pr", 90, 190);
    return (
      <g>
        <circle cx={x} cy={r.n("py", 150, 330)} r={R} fill={c} />
        {r.i("anel", 2) === 1 && <ellipse cx={x} cy={r.n("py", 150, 330)} rx={R * 1.75} ry={R * 0.34} fill="none" stroke="rgba(255,235,210,0.75)" strokeWidth={12} transform={`rotate(-16 ${x} ${r.n("py", 150, 330)})`} />}
        <circle cx={(x + 760) % W} cy={r.n("p2", 90, 420)} r={R * 0.32} fill={r.pick("pd", ["#9fb8e8", "#e0c0a0", "#b0e0c0"])} />
      </g>
    );
  }
  if (kind === "bolhas")
    return (
      <g>
        {[0, 1, 2, 3].map((i) => <path key={i} d={`M${200 + i * 480} -700 l160 0 l${-260} 1600 l-240 0 Z`} fill="rgba(255,255,255,0.06)" />)}
        {Array.from({ length: 26 }, (_, i) => {
          const q = (f * r.n(`bv${i}`, 0.8, 2) + r.n(`by${i}`, 0, 1500)) % 1500;
          return <circle key={i} cx={r.n(`bx${i}`, 0, W) + sin(f / 20 + i) * 14} cy={860 - q} r={r.n(`br${i}`, 4, 16)} fill="rgba(255,255,255,0.16)" stroke="rgba(255,255,255,0.55)" strokeWidth={2} />;
        })}
      </g>
    );
  if (kind === "nuvens")
    return (
      <g>
        {Array.from({ length: 16 }, (_, i) => (
          <g key={i} transform={`translate(${wrap(r.n(`nx${i}`, 0, P) + f * 0.3 + par(0.2 + (i % 4) * 0.1)).toFixed(1)} ${(560 + (i % 4) * 82).toFixed(0)}) scale(${r.n(`nk${i}`, 1.2, 2.2).toFixed(2)})`} fill={["#dbe8f6", "#e6eff9", "#f0f6fc", "#ffffff"][i % 4]}>
            <ellipse rx={150} ry={48} /><ellipse cx={70} cy={-34} rx={86} ry={52} /><ellipse cx={-62} cy={-24} rx={78} ry={44} />
          </g>
        ))}
      </g>
    );
  return null;
};

/** Lápides sorteadas (na frente do chão). */
const Tombs: React.FC<{ r: Rng; par: (k: number) => number }> = ({ r, par }) => (
  <g stroke={INK} strokeWidth={5} strokeLinejoin="round">
    {Array.from({ length: 11 }, (_, i) => {
      const h = r.n(`th${i}`, 90, 170);
      const kind = r.i(`tk${i}`, 3);
      return (
        <g key={i} transform={`translate(${wrap((i + r.n(`tx${i}`, 0.1, 0.9)) * (P / 11) + par(0.6)).toFixed(1)} ${r.n(`ty${i}`, 846, 868).toFixed(0)}) rotate(${r.n(`ta${i}`, -7, 7).toFixed(1)})`} fill={r.pick(`tc${i}`, ["#9da19d", "#8d928f", "#adaca2"])}>
          {kind === 0 ? <path d={`M-42 0 v${-h + 40} q42 -56 84 0 v${h - 40} Z`} /> : kind === 1 ? <path d={`M-14 0 v${-h * 0.62} h-32 v-26 h32 v-34 h28 v34 h32 v26 h-32 v${h * 0.62} Z`} /> : <path d={`M-48 0 v${-h * 0.8} h96 v${h * 0.8} Z`} />}
        </g>
      );
    })}
  </g>
);

export const Nature: React.FC<{ plan: NaturePlan; seed: string; view: number; time: Time; f: number; scroll: number; weather?: Weather; bare?: boolean }> = ({ plan, seed, view, time, f, scroll, weather, bare }) => {
  const { theme } = plan;
  const r = rng(seed);
  const angle = rng(`${seed}|v${view}`);
  const par = (k: number) => -scroll * k;
  const base = weather === "neve" && !theme.cave ? "#e8eff6" : r.pick("chao", theme.ground);
  const beach = !!theme.beach;
  const waterTop = beach ? 640 : 772;
  const flipPan = r.i("panf", 2) === 1;
  const putAll = (puts: Put[], k: number) =>
    puts.map((p, i) => <Sprite key={i} id={p.id} x={wrap(p.x + par(k))} y={p.y} w={p.w} h={p.h} flip={p.flip} sway={p.tall && k >= 0.45 && !theme.cave ? sin(f / 34 + p.x) * 0.55 : 0} />);
  const layers = (near: boolean) =>
    plan.layers.map(({ l, puts }, i) => ((l.k >= 0.3) === near ? <g key={i} opacity={l.haze ? 1 - l.haze * 0.75 : undefined}>{putAll(puts, l.k)}</g> : null));
  const front = r.pick("agua", theme.water ?? ["#3fa7d6"]);
  return (
    <g>
      {theme.cave ? (
        <CaveBack color={r.pick("cave", theme.cave)} r={r} />
      ) : (
        <PlaceSky time={time} seed={seed} f={f} weather={theme.extra === "bolhas" || theme.extra === "planetas" ? undefined : weather} own={theme.sky} />
      )}
      {theme.extra && theme.extra !== "tumulos" && theme.extra !== "ilha" && <Extra kind={theme.extra} r={r} f={f} par={par} />}
      {plan.pan.map((id, i) => {
        const k = 0.06 + i * 0.09;
        const x0 = (((r.n(`pz${i}`, 0, W) - scroll * k) % W) + W) % W;
        return (
          <g key={id} transform={flipPan ? `translate(${W} 0) scale(-1 1)` : undefined}>
            {[-1, 0, 1].map((q) => <Sprite key={q} id={id} x={x0 + q * W} y={H + (theme.pan!.y ?? 0)} w={W + 1} h={H} />)}
          </g>
        );
      })}
      {theme.water && layers(false)}
      {theme.water && (
        <g>
          <rect x={-W} y={waterTop} width={W * 3} height={260} fill={front} />
          {Array.from({ length: 14 }, (_, i) => {
            const y = waterTop + 12 + r.n(`wy${i}`, 0, 1) * (GROUND - 70 - waterTop);
            return <path key={i} d={`M${wrap(r.n(`wx${i}`, 0, P) + sin(f / 40 + i) * 26 + par(0.3)).toFixed(1)} ${y.toFixed(0)} q 40 -9 80 0 t 80 0`} fill="none" stroke="rgba(255,255,255,0.5)" strokeWidth={4} strokeLinecap="round" />;
          })}
        </g>
      )}
      {!theme.water && layers(false)}
      {theme.extra !== "nuvens" ? (
        <>
          <path d={groundPath(r, scroll, theme.cave ? 12 : 9)} fill={shade(base, theme.cave ? 1.25 : 1.12)} />
          <g transform="translate(0 24)"><path d={groundPath(r, scroll, theme.cave ? 12 : 9)} fill={base} /></g>
          {/* manchas e pedrinhas do chão */}
          {Array.from({ length: 16 }, (_, i) => (
            <ellipse key={i} cx={wrap(angle.n(`mx${i}`, 0, P) + par(1.2))} cy={angle.n(`my${i}`, 868, 1060)} rx={angle.n(`mr${i}`, 20, 130)} ry={angle.n(`mq${i}`, 4, 13)} fill={shade(base, i % 2 ? 0.87 : 1.1)} opacity={0.75} />
          ))}
        </>
      ) : (
        <rect x={-W} y={GROUND - 34} width={W * 3} height={900} fill="#fdfeff" />
      )}
      {theme.extra === "tumulos" && !bare && <Tombs r={angle} par={par} />}
      {layers(true)}
    </g>
  );
};

/** Parede de caverna: rocha em faixas e o teto irregular com estalactites. */
const CaveBack: React.FC<{ color: string; r: Rng }> = ({ color, r }) => (
  <g>
    <rect x={-W} y={-1400} width={W * 3} height={H + 1400} fill={color} />
    <ellipse cx={r.n("cg", 500, 1400)} cy={600} rx={900} ry={480} fill="rgba(255,255,255,0.06)" />
    <ellipse cx={r.n("ch", 500, 1400)} cy={690} rx={520} ry={300} fill="rgba(255,255,255,0.06)" />
    <path d={`M-500 -1400 V60 ${Array.from({ length: 30 }, (_, i) => { const x = -500 + i * 100; return `L${x + 30} ${r.n(`c${i}`, 20, 90).toFixed(0)} L${x + 60} ${r.n(`d${i}`, 110, 330).toFixed(0)} L${x + 84} ${r.n(`e${i}`, 30, 90).toFixed(0)}`; }).join(" ")} L${W + 600} -1400 Z`} fill={shade(color, 0.55)} />
  </g>
);

/** Moldura da frente (abaixo dos pés, nos cantos): dá profundidade sem tapar o personagem. */
export const NatureFront: React.FC<{ plan: NaturePlan; scroll: number}> = ({ plan, scroll }) =>
  plan.front.length ? (
    <g opacity={0.96}>
      {plan.front.map((p, i) => <Sprite key={i} id={p.id} x={scroll ? wrap(p.x - scroll * 1.6) : p.x} y={p.y} w={p.w} h={p.h} flip={p.flip} />)}
    </g>
  ) : null;

/** O tempo por cima da cena: chuva, tempestade, neve ou neblina. */
export const WeatherFront: React.FC<{ weather?: Weather; f: number; seed: string }> = ({ weather, f, seed }) => {
  if (!weather || weather === "limpo" || weather === "nublado") return null;
  const r = rng(`${seed}|tempo`);
  const top = -760;
  const span = H + 160 - top;
  if (weather === "neblina")
    return (
      <g>
        {[0, 1, 2, 3, 4].map((i) => <ellipse key={i} cx={wrap(r.n(`fx${i}`, 0, P) + f * (0.6 + i * 0.2))} cy={620 + i * 90} rx={760} ry={120} fill="rgba(226,231,238,0.26)" />)}
        <rect x={-W} y={-1400} width={W * 3} height={H + 2000} fill="rgba(215,222,230,0.16)" />
      </g>
    );
  if (weather === "neve")
    return (
      <g fill="#fff">
        {Array.from({ length: 170 }, (_, i) => {
          const z = r.n(`z${i}`, 0.5, 1.6);
          return <circle key={i} cx={wrap(r.n(`x${i}`, 0, P) + sin(f / 26 + i) * 34 - f * 0.8 * z)} cy={top + ((r.n(`y${i}`, 0, span) + f * 4.2 * z) % span)} r={6 * z} opacity={0.92} />;
        })}
      </g>
    );
  const heavy = weather === "tempestade";
  return (
    <g stroke="rgba(214,230,250,0.62)" strokeLinecap="round">
      {Array.from({ length: heavy ? 130 : 84 }, (_, i) => {
        const z = r.n(`z${i}`, 0.7, 1.4);
        const x = wrap(r.n(`x${i}`, 0, P) - f * 5 * z);
        const y = top + ((r.n(`y${i}`, 0, span) + f * 36 * z) % span);
        return <line key={i} x1={x} y1={y} x2={x - (heavy ? 22 : 10) * z} y2={y + 62 * z} strokeWidth={2.6 * z} />;
      })}
    </g>
  );
};
