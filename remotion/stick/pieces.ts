// Peças NOVAS da biblioteca do palitinho (Fase 24), criadas pelo Claude quando um roteiro pede algo que não existe
// (um cemitério, um dragão, um guarda-chuva, "dançar"…). Nunca é código: é uma RECEITA de formas simples (retângulo,
// círculo, elipse, linha, polígono, caminho SVG) com cores e animações prontas, validada pelo zod (lib/stickLibrary.ts)
// e testada com renderStill antes de entrar na biblioteca. Sem imports de Node aqui (o Remotion também usa).

export const PIECE_KINDS = ["cenario", "objeto", "personagem", "acao"] as const;
export type PieceKind = (typeof PIECE_KINDS)[number];

export const SHAPE_TYPES = ["rect", "circle", "ellipse", "line", "poly", "path"] as const;
export const SHAPE_ANIMS = ["nenhuma", "balancar", "girar", "pulsar", "piscar", "flutuar", "tremer", "deslizar"] as const;

/** Uma forma. Coordenadas em px do mundo 1920x1080 (cenário) ou relativas ao pé da peça (objeto/personagem). */
export type PieceShape = {
  t: (typeof SHAPE_TYPES)[number];
  x?: number; // rect: canto; poly/path: deslocamento opcional
  y?: number;
  w?: number;
  h?: number;
  r?: number; // circle
  cx?: number; // circle/ellipse
  cy?: number;
  rx?: number; // ellipse (e cantos do rect)
  ry?: number;
  x1?: number; // line
  y1?: number;
  x2?: number;
  y2?: number;
  pts?: number[]; // poly: x1,y1,x2,y2,… (fechado)
  d?: string; // path: só comandos M L H V C S Q T A Z e números
  fill?: string; // "#rrggbb", "none", "ink" (tinta do palitinho) ou rgba(…)
  stroke?: string;
  sw?: number; // espessura do traço
  op?: number; // opacidade 0–1
  anim?: (typeof SHAPE_ANIMS)[number];
  speed?: number; // ciclos por segundo da animação (0,1–4)
  amount?: number; // intensidade (graus, px ou escala, conforme a animação)
  ox?: number; // centro da animação (girar/balançar/pulsar)
  oy?: number;
  night?: "sempre" | "dia" | "noite"; // só aparece de dia/de noite (ex.: janela acesa)
};

export type PoseKey = {
  lean: number;
  head: number;
  la: [number, number];
  ra: [number, number];
  ll: [number, number];
  rl: [number, number];
  lift?: number;
};

type Base = { id: string; name: string; description: string };

export type CenarioPiece = Base & {
  kind: "cenario";
  base: "aberto" | "fechado"; // aberto = céu do horário + chão; fechado = parede + chão + janela
  ground: string; // cor do chão (aberto) ou do piso (fechado)
  wall?: string; // cor da parede (fechado)
  window?: boolean; // fechado: janela com o céu (padrão sim)
  far: PieceShape[]; // aberto: atrás do chão (horizonte, montanhas, prédios); fechado: na parede
  near: PieceShape[]; // na frente do chão, atrás dos personagens (árvores, lápides, móveis)
  parallax?: boolean; // as camadas deslizam quando o boneco corre (padrão sim no aberto)
  tint?: string; // véu de cor por cima (ex.: neblina "rgba(200,210,230,0.25)")
};

export type ObjetoPiece = Base & {
  kind: "objeto";
  place: "mao" | "chao" | "fundo" | "ceu"; // na mão do boneco, no chão ao lado dele, ao fundo ou no céu
  shapes: PieceShape[]; // (0,0) = ponto de apoio (pé do objeto; na mão = onde a mão segura). y negativo = para cima
};

export type PersonagemPiece = Base & {
  kind: "personagem";
  role: "ameaca" | "companheiro"; // ameaça = no lugar dos zumbis (quantidade = zombies); companheiro = ao lado do boneco
  motion: "andar" | "flutuar" | "voar" | "parado" | "pular";
  shapes: PieceShape[]; // (0,0) = pé, olhando para a DIREITA; y negativo = para cima (altura típica 150–400)
};

export type AcaoPiece = Base & {
  kind: "acao";
  period: number; // segundos de um ciclo (0,3–4)
  loop: boolean; // repete o ciclo; senão para na última pose
  frames: PoseKey[]; // 2 a 8 poses-chave (passam suavemente de uma para a outra)
  move: "parado" | "andar" | "correr";
  face: "feliz" | "neutro" | "medo" | "bravo" | "dormindo";
  effect?: "nenhum" | "estrelas" | "suor" | "coracoes" | "notas" | "fumaca" | "brilho";
};

export type StickPiece = CenarioPiece | ObjetoPiece | PersonagemPiece | AcaoPiece;

/** O que a cena usa da biblioteca (ids de peças criadas). O campo padrão (setting/action/threat…) é o "plano B". */
export type StickExtra = {
  setting?: string;
  action?: string;
  threat?: string;
  companion?: string;
  props?: string[];
};

/** Todos os ids de peça que uma cena usa. */
export function extraIds(e: StickExtra | undefined): string[] {
  if (!e) return [];
  return [e.setting, e.action, e.threat, e.companion, ...(e.props ?? [])].filter((x): x is string => !!x);
}

export const PIECE_KIND_LABEL: Record<PieceKind, string> = {
  cenario: "Cenário",
  objeto: "Objeto",
  personagem: "Personagem",
  acao: "Ação",
};
