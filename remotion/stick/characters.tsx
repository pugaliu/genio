// Biblioteca do palitinho — personagens: o Espantalho narrador, corvo, ameaças (vulto, fantasma, lobo, corvos;
// o zumbi é o próprio boneco com pose de zumbi) e os looks das pessoas (homem, mulher, boné, chapéu, menina, idoso).
import React from "react";
import { INK, sin } from "./core";
import { STICK_LOOKS, type StickScene } from "../types";

export type Look = NonNullable<StickScene["look"]>;
export type Threat = NonNullable<StickScene["threat"]>;

// ───────────────────────── espantalho ─────────────────────────

/** O Espantalho: poste, braços abertos, cabeça de saco costurada, chapéu de palha, camisa xadrez com remendo e palha. */
export const Scarecrow: React.FC<{ x: number; ground: number; scale?: number; t: number; talking: boolean; crows?: number; /** brilho nos olhos (direção de cinema) */ glow?: string }> = ({ x, ground, scale = 1, t, talking, crows = 2, glow }) => {
  const sway = sin(t * 1.1) * 2.2;
  const mouth = talking ? Math.max(0, sin(t * 13) * 0.5 + sin(t * 7.3) * 0.5) : 0.05;
  const headY = -520;
  return (
    <g transform={`translate(${x} ${ground}) scale(${scale}) rotate(${sway} 0 0)`} strokeLinejoin="round" strokeLinecap="round">
      {/* poste e travessa */}
      <rect x={-14} y={-560} width={28} height={560} fill="#7a5230" stroke={INK} strokeWidth={6} />
      <rect x={-260} y={-405} width={520} height={24} rx={6} fill="#7a5230" stroke={INK} strokeWidth={6} />
      {/* calça */}
      <path d="M-70 -190 L -95 -40 L -40 -40 L -5 -150 L 30 -40 L 85 -40 L 70 -190 Z" fill="#3f5f8f" stroke={INK} strokeWidth={6} />
      <rect x={-75} y={-120} width={36} height={30} fill="#c98b4a" stroke={INK} strokeWidth={4} transform="rotate(-8 -57 -105)" />
      {/* palha das pernas */}
      {[-80, -60, 45, 65].map((px, i) => (
        <path key={i} d={`M${px} -40 l ${-8 + i * 4} 30`} stroke="#e8c45a" strokeWidth={6} />
      ))}
      {/* camisa xadrez com braços abertos */}
      <path d="M-250 -420 L -80 -440 L 80 -440 L 250 -420 L 250 -370 L 80 -375 L 85 -190 L -85 -190 L -80 -375 L -250 -370 Z" fill="#b33a2e" stroke={INK} strokeWidth={6} />
      {[-200, -140, -40, 40, 140, 200].map((px) => (
        <line key={px} x1={px} y1={-438} x2={px} y2={px > -90 && px < 90 ? -195 : -372} stroke="rgba(0,0,0,0.28)" strokeWidth={6} />
      ))}
      {[-410, -300, -240].map((py) => (
        <line key={py} x1={-245} y1={py} x2={245} y2={py} stroke="rgba(0,0,0,0.22)" strokeWidth={6} />
      ))}
      <rect x={20} y={-330} width={44} height={40} fill="#e3c77a" stroke={INK} strokeWidth={4} transform="rotate(10 42 -310)" />
      {/* palha das mãos e do pescoço */}
      {[-1, 1].map((d) =>
        [0, 1, 2, 3].map((i) => <path key={`${d}${i}`} d={`M${d * 250} ${-410 + i * 10} l ${d * (24 + i * 4)} ${-6 + i * 6 + sin(t * 3 + i) * 3}`} stroke="#e8c45a" strokeWidth={6} />),
      )}
      {[-24, -8, 8, 24].map((px, i) => (
        <path key={i} d={`M${px} -445 l ${px * 0.4} 26`} stroke="#e8c45a" strokeWidth={6} />
      ))}
      {/* cabeça de saco */}
      <g transform={`rotate(${sin(t * 0.9) * 4} 0 ${headY})`}>
        <path d={`M-78 ${headY - 20} Q -88 ${headY - 120} 0 ${headY - 130} Q 88 ${headY - 120} 78 ${headY - 20} Q 60 ${headY + 70} 0 ${headY + 72} Q -60 ${headY + 70} -78 ${headY - 20} Z`} fill="#d9b97f" stroke={INK} strokeWidth={6} />
        <path d={`M-62 ${headY + 52} Q 0 ${headY + 80} 62 ${headY + 52}`} fill="none" stroke="#8a6a3a" strokeWidth={8} strokeDasharray="10 8" />
        {/* olhos de botão */}
        {[-30, 30].map((ex) => (
          <g key={ex}>
            <circle cx={ex} cy={headY - 40} r={15} fill="#26221e" stroke={INK} strokeWidth={4} />
            <circle cx={ex - 4} cy={headY - 44} r={3} fill="#fff" />
            {glow && <circle cx={ex} cy={headY - 40} r={8 + (talking ? sin(t * 5) * 1.5 : 0)} fill={glow} opacity={0.85} />}
            <path d={`M${ex - 8} ${headY - 40} h 16 M${ex} ${headY - 48} v 16`} stroke="#5a5048" strokeWidth={2} />
          </g>
        ))}
        {/* boca costurada que abre ao falar */}
        <path
          d={`M-42 ${headY + 4} Q 0 ${headY + 14 + mouth * 34} 42 ${headY + 4} Q 0 ${headY + 22 + mouth * 10} -42 ${headY + 4} Z`}
          fill={mouth > 0.15 ? "#3a1f14" : "none"}
          stroke={INK}
          strokeWidth={5}
        />
        {[-30, -15, 0, 15, 30].map((mx) => (
          <line key={mx} x1={mx} y1={headY - 4} x2={mx} y2={headY + 16} stroke={INK} strokeWidth={3} />
        ))}
        {/* chapéu de palha */}
        <ellipse cx={0} cy={headY - 112} rx={140} ry={26} fill="#d9a441" stroke={INK} strokeWidth={6} />
        <path d={`M-70 ${headY - 118} Q -66 ${headY - 210} 0 ${headY - 214} Q 66 ${headY - 210} 70 ${headY - 118} Z`} fill="#e2b34e" stroke={INK} strokeWidth={6} />
        <rect x={-70} y={headY - 140} width={140} height={20} fill="#7a3b2e" stroke={INK} strokeWidth={4} />
      </g>
      {/* corvos pousados no braço */}
      {Array.from({ length: Math.min(3, crows) }, (_, i) => (
        <Crow key={i} x={(i % 2 ? 1 : -1) * (150 + i * 30)} y={-412} t={t + i} perched />
      ))}
    </g>
  );
};

// ───────────────────────── corvo, vulto, fantasma, lobo ─────────────────────────

export const Crow: React.FC<{ x: number; y: number; t: number; perched?: boolean; s?: number }> = ({ x, y, t, perched, s = 1 }) => {
  const flap = perched ? sin(t * 2) * 3 : sin(t * 14) * 26;
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <ellipse cx={0} cy={-16} rx={26} ry={16} fill="#15141a" />
      <circle cx={20} cy={-30} r={11} fill="#15141a" />
      <path d="M30 -31 l 14 4 l -14 4 Z" fill="#e0a030" />
      <circle cx={23} cy={-33} r={2.5} fill="#ffd54a" />
      <path d={`M-6 -20 q -20 ${-24 - flap} -44 ${-6 - flap}`} stroke="#15141a" strokeWidth={10} fill="none" strokeLinecap="round" />
      {perched && <path d="M-4 -2 v 8 M6 -2 v 8" stroke="#e0a030" strokeWidth={3} />}
    </g>
  );
};

/** Ameaça de suspense no lugar do zumbi. `x` = posição no chão; `depth` = tamanho (perspectiva). */
export const ThreatFigure: React.FC<{ kind: Threat; x: number; ground: number; t: number; phase: number; depth: number; dir: number }> = ({ kind, x, ground, t, phase, depth, dir }) => {
  if (kind === "corvo") {
    const y = 330 + ((phase * 97) % 220) + sin(t * 1.5 + phase) * 30;
    return <Crow x={x} y={y} t={t + phase} s={2.4 * depth} />;
  }
  if (kind === "fantasma") {
    const fy = ground - 230 - sin(t * 1.6 + phase) * 22;
    const wave = sin(t * 5 + phase) * 8;
    return (
      <g transform={`translate(${x} ${fy}) scale(${depth})`} opacity={0.82}>
        <path d={`M-70 0 Q -78 -170 0 -180 Q 78 -170 70 0 L 70 120 q -12 ${18 + wave} -24 0 q -12 ${-18 - wave} -24 0 q -12 ${18 + wave} -22 0 q -12 ${-18 - wave} -22 0 q -12 ${18 + wave} -24 0 q -12 ${-18 - wave} -24 0 Z`} fill="#f4f4f8" stroke="#9aa0b8" strokeWidth={5} />
        <ellipse cx={-24} cy={-90} rx={12} ry={18} fill="#1a1a22" />
        <ellipse cx={24} cy={-90} rx={12} ry={18} fill="#1a1a22" />
        <ellipse cx={0} cy={-40} rx={14} ry={20} fill="#1a1a22" />
      </g>
    );
  }
  if (kind === "lobo") {
    const step = sin(t * 7 + phase);
    return (
      <g transform={`translate(${x} ${ground}) scale(${dir * depth} ${depth})`} stroke={INK} strokeWidth={6} strokeLinejoin="round" strokeLinecap="round">
        <ellipse cx={0} cy={-120} rx={120} ry={48} fill="#6e6f78" />
        <path d={`M100 -150 L 175 -165 L 205 -130 L 160 -112 L 110 -105 Z`} fill="#6e6f78" />
        <path d="M120 -160 l 8 -40 l 22 34 Z" fill="#6e6f78" />
        <circle cx={168} cy={-142} r={6} fill="#ffcf3a" stroke="none" />
        <path d={`M-118 -130 q -60 ${-10 + step * 8} -80 40`} fill="none" />
        {[-80, -40, 50, 90].map((lx, i) => (
          <line key={lx} x1={lx} y1={-90} x2={lx + (i % 2 ? step : -step) * 18} y2={0} />
        ))}
      </g>
    );
  }
  // vulto: silhueta alta e escura, olhos que brilham
  const fy = sin(t * 1.3 + phase) * 6;
  return (
    <g transform={`translate(${x} ${ground + fy}) scale(${depth * 1.2})`} opacity={0.93}>
      <path d="M-60 0 Q -70 -200 -40 -300 Q 0 -380 40 -300 Q 70 -200 60 0 Z" fill="#0c0b10" />
      <circle cx={0} cy={-330} r={44} fill="#0c0b10" />
      <ellipse cx={-14} cy={-334} rx={7} ry={4} fill="#f4f0c8" opacity={0.6 + 0.4 * Math.abs(sin(t * 2 + phase))} />
      <ellipse cx={14} cy={-334} rx={7} ry={4} fill="#f4f0c8" opacity={0.6 + 0.4 * Math.abs(sin(t * 2 + phase))} />
      <path d="M-60 -220 q -50 60 -60 140 M60 -220 q 50 60 60 140" stroke="#0c0b10" strokeWidth={18} fill="none" strokeLinecap="round" />
    </g>
  );
};

// ───────────────────────── cabelo e chapéu das pessoas ─────────────────────────

/** Aparência de quem age na cena; roteiros antigos (sem look ou com um que saiu) caem no homem de cabelo curto. */
export const heroLook = (look?: string): Look => ((STICK_LOOKS as readonly string[]).includes(look ?? "") ? (look as Look) : "homem");

export const HeadAccessory: React.FC<{ hx: number; hy: number; dir: number; look: Look; r: number; /** chapéu de feltro desta cor, em vez do de palha */ felt?: string }> = ({ hx, hy, dir, look, r, felt }) => {
  if (look === "chapeu" || look === "idoso") {
    const c = look === "idoso" ? "#8a8a8a" : (felt ?? "#e2b34e");
    return (
      <g stroke={INK} strokeWidth={5}>
        <ellipse cx={hx} cy={hy - r + 6} rx={r * (felt && look === "chapeu" ? 1.42 : 1.7)} ry={10} fill={c} />
        <path d={`M${hx - r * 0.85} ${hy - r + 4} Q ${hx - r * 0.8} ${hy - r - 38} ${hx} ${hy - r - 40} Q ${hx + r * 0.8} ${hy - r - 38} ${hx + r * 0.85} ${hy - r + 4} Z`} fill={c} />
        <rect x={hx - r * 0.85} y={hy - r - 6} width={r * 1.7} height={9} fill={look === "idoso" ? "#444" : felt ? "#1d1922" : "#7a3b2e"} strokeWidth={3} />
        {look === "idoso" && <path d={`M${hx + dir * 4} ${hy + 10} q ${dir * 10} 8 ${dir * 24} 0`} stroke="#ddd" strokeWidth={6} fill="none" />}
      </g>
    );
  }
  if (look === "homem")
    return (
      <path
        d={`M${hx - r} ${hy - 6} Q ${hx - r - 4} ${hy - r - 14} ${hx} ${hy - r - 13} Q ${hx + r + 4} ${hy - r - 14} ${hx + r} ${hy - 6} Q ${hx + dir * r * 0.3} ${hy - r * 0.95} ${hx - r} ${hy - 6} Z`}
        fill="#4a3426"
        stroke={INK}
        strokeWidth={5}
      />
    );
  if (look === "mulher")
    return (
      <g stroke={INK} strokeWidth={5}>
        <path d={`M${hx - dir * r * 0.35} ${hy - r + 2} Q ${hx - dir * (r + 26)} ${hy - r * 0.6} ${hx - dir * (r + 16)} ${hy + r + 20} Q ${hx - dir * (r - 4)} ${hy + r + 26} ${hx - dir * (r - 8)} ${hy + r * 0.7} Q ${hx - dir * (r + 2)} ${hy} ${hx - dir * r * 0.35} ${hy - r + 2} Z`} fill="#8c3f2b" />
        <path d={`M${hx - r} ${hy - 4} Q ${hx - r - 2} ${hy - r - 12} ${hx} ${hy - r - 11} Q ${hx + r + 2} ${hy - r - 12} ${hx + r} ${hy - 4} Q ${hx + dir * r * 0.5} ${hy - r * 0.9} ${hx - dir * r * 0.2} ${hy - r * 0.75} Q ${hx - dir * r * 0.7} ${hy - r * 0.6} ${hx - dir * r} ${hy - 4} Z`} fill="#8c3f2b" />
      </g>
    );
  if (look === "bone")
    return (
      <g stroke={INK} strokeWidth={5}>
        <path d={`M${hx - r - 1} ${hy - 12} Q ${hx - r} ${hy - r - 18} ${hx} ${hy - r - 17} Q ${hx + r} ${hy - r - 18} ${hx + r + 1} ${hy - 12} Z`} fill="#3f7fd9" />
        <path d={`M${hx + dir * (r - 12)} ${hy - 20} q ${dir * 34} -2 ${dir * 42} 10 l ${-dir * 44} 0 Z`} fill="#2f62ad" />
      </g>
    );
  if (look === "menina")
    return (
      <g stroke={INK} strokeWidth={5}>
        <circle cx={hx - dir * (r + 6)} cy={hy - 6} r={14} fill="#7a4a2a" />
        <path d={`M${hx - dir * (r + 6)} ${hy + 4} q ${-dir * 10} 30 ${-dir * 4} 52`} stroke="#7a4a2a" strokeWidth={12} fill="none" />
        <path d={`M${hx - r} ${hy - r * 0.4} Q ${hx} ${hy - r * 1.5} ${hx + r} ${hy - r * 0.4}`} fill="#7a4a2a" />
        <path d={`M${hx - 6} ${hy - r - 4} l -18 -10 l 0 20 Z M${hx + 6} ${hy - r - 4} l 18 -10 l 0 20 Z`} fill="#e0478a" strokeWidth={3} />
      </g>
    );
  return null;
};

