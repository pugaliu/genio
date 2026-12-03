// Catálogo de efeitos sonoros prontos (V2 Fase 25), catalogados por CLIMA. Cada som é uma receita do sintetizador
// (lib/synth.ts) — nada baixado. "whoosh" e "impact" são os do ritmo (Fase 23, receitas do FFmpeg em lib/sfx.ts).
// Sem imports de Node: a tela também lê esta lista.
import type { SoundLayer, SoundRecipe } from "./synth";

export const SOUND_MOODS = [
  { id: "suspense", label: "Suspense", emoji: "😰" },
  { id: "terror", label: "Terror", emoji: "👻" },
  { id: "misterio", label: "Mistério", emoji: "🕵️" },
  { id: "epico", label: "Épico", emoji: "⚔️" },
  { id: "acao", label: "Ação", emoji: "💥" },
  { id: "alegre", label: "Alegre", emoji: "😄" },
  { id: "comedia", label: "Comédia", emoji: "🤡" },
  { id: "triste", label: "Triste", emoji: "😢" },
  { id: "calmo", label: "Calmo", emoji: "🌿" },
  { id: "tecnologia", label: "Tecnologia", emoji: "💻" },
  { id: "natureza", label: "Natureza", emoji: "🌧️" },
  { id: "inspirador", label: "Inspirador", emoji: "✨" },
] as const;
export type SoundMood = (typeof SOUND_MOODS)[number]["id"];
export const SOUND_MOOD_IDS = SOUND_MOODS.map((m) => m.id) as [SoundMood, ...SoundMood[]];
export const moodLabel = (id: string) => SOUND_MOODS.find((m) => m.id === id)?.label ?? id;

export type CatalogSound = {
  id: string;
  label: string;
  moods: SoundMood[];
  /** quando usar (vai para o prompt do roteiro) */
  use: string;
  /** volume na mixagem, multiplica o volume geral dos efeitos (1 = normal) */
  volume: number;
  /** quanto antes da palavra/cena o som começa (s): whoosh e riser chegam no corte */
  lead: number;
  recipe?: SoundRecipe;
  /** sons do ritmo gerados pelo FFmpeg (lib/sfx.ts) */
  ffmpeg?: "whoosh" | "impact";
};

// ───────────────────────── atalhos para montar receitas ─────────────────────────

type L = Partial<SoundLayer> & Pick<SoundLayer, "wave" | "dur">;
const layer = (l: L): SoundLayer => ({ start: 0, attack: 0.005, decay: 0, release: 0.02, gain: 0.6, ...l });
const tone = (freq: number, dur: number, extra: Partial<SoundLayer> = {}) => layer({ wave: "sine", freq, dur, ...extra });
const noise = (dur: number, extra: Partial<SoundLayer> = {}) => layer({ wave: "noise", dur, ...extra });
const midi = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

export const SOUND_CATALOG: CatalogSound[] = [
  // ── transições e impactos
  { id: "whoosh", label: "Whoosh", moods: ["acao", "epico", "tecnologia", "suspense", "alegre"], use: "troca de cena rápida, algo passando voando", volume: 1, lead: 0.3, ffmpeg: "whoosh" },
  { id: "impact", label: "Impacto grave", moods: ["epico", "acao", "suspense", "terror"], use: "revelação forte, virada, título de impacto", volume: 1, lead: 0.02, ffmpeg: "impact" },
  {
    id: "riser",
    label: "Tensão subindo",
    moods: ["suspense", "epico", "acao", "terror"],
    use: "segundos antes de uma revelação ou do clímax (entra antes da palavra)",
    volume: 0.8,
    lead: 2.6,
    recipe: {
      duration: 2.8,
      layers: [
        noise(2.8, { wave: "pink", attack: 2.4, release: 0.15, gain: 0.7, filter: { type: "bandpass", freq: 300, freqEnd: 6000, q: 1.2 } }),
        layer({ wave: "saw", freq: 110, freqEnd: 440, dur: 2.8, attack: 2.4, release: 0.15, gain: 0.25, filter: { type: "lowpass", freq: 600, freqEnd: 4000, q: 2 } }),
        tone(55, 2.8, { freqEnd: 110, attack: 2, gain: 0.35, tremolo: { rate: 6, depth: 0.4 } }),
      ],
      reverb: 0.3,
    },
  },
  {
    id: "suspiro-reverso",
    label: "Sucção reversa",
    moods: ["misterio", "suspense", "terror"],
    use: "antes de um corte seco ou de uma frase assustadora",
    volume: 0.8,
    lead: 1.3,
    recipe: { duration: 1.4, layers: [noise(1.4, { wave: "pink", attack: 1.3, release: 0.05, gain: 0.8, filter: { type: "highpass", freq: 800, freqEnd: 3000, q: 0.8 } })], reverb: 0.5 },
  },
  {
    id: "explosao",
    label: "Explosão",
    moods: ["acao", "epico"],
    use: "explosão, desastre, algo desabando",
    volume: 0.9,
    lead: 0.02,
    recipe: {
      duration: 2.5,
      layers: [
        noise(2.5, { wave: "brown", decay: 0.7, gain: 1, drive: 0.5, filter: { type: "lowpass", freq: 2500, freqEnd: 300, q: 0.7 } }),
        noise(0.4, { decay: 0.08, gain: 0.6, filter: { type: "highpass", freq: 1500, q: 0.7 } }),
        tone(60, 1.6, { freqEnd: 30, decay: 0.5, gain: 0.9 }),
      ],
      reverb: 0.25,
    },
  },
  {
    id: "acorde-triunfo",
    label: "Acorde de triunfo",
    moods: ["epico", "inspirador", "alegre"],
    use: "conquista, vitória, final feliz, grande número revelado",
    volume: 0.7,
    lead: 0.02,
    recipe: {
      duration: 2.6,
      layers: [60, 64, 67, 72].flatMap((m, i) => [
        layer({ wave: "saw", freq: midi(m), dur: 2.6, attack: 0.03, decay: 1.4, release: 0.5, gain: 0.22, pan: (i - 1.5) / 3, filter: { type: "lowpass", freq: 3500, freqEnd: 1200, q: 0.8 }, vibrato: { rate: 5, depth: 0.08 } }),
      ]).concat([tone(midi(36), 2.2, { decay: 0.9, gain: 0.5 }), noise(0.3, { decay: 0.06, gain: 0.25, filter: { type: "highpass", freq: 5000, q: 0.7 } })]),
      reverb: 0.45,
    },
  },
  // ── suspense e terror
  {
    id: "batimento",
    label: "Batimento cardíaco",
    moods: ["suspense", "terror"],
    use: "medo, perigo se aproximando, silêncio tenso",
    volume: 1,
    lead: 0,
    recipe: {
      duration: 3.2,
      layers: [
        tone(58, 0.18, { freqEnd: 40, decay: 0.06, gain: 1, repeat: { count: 4, every: 0.85, fade: 0.85 } }),
        tone(52, 0.18, { start: 0.22, freqEnd: 36, decay: 0.07, gain: 0.75, repeat: { count: 4, every: 0.85, fade: 0.85 } }),
      ],
    },
  },
  {
    id: "drone-tenso",
    label: "Drone tenso",
    moods: ["terror", "suspense", "misterio"],
    use: "fundo de tensão por alguns segundos (algo está errado)",
    volume: 0.55,
    lead: 0,
    recipe: {
      duration: 6,
      layers: [
        layer({ wave: "saw", freq: 55, dur: 6, attack: 1.5, release: 1.5, gain: 0.35, filter: { type: "lowpass", freq: 400, q: 2 }, vibrato: { rate: 0.3, depth: 0.15 } }),
        layer({ wave: "saw", freq: 58.3, dur: 6, attack: 2, release: 1.5, gain: 0.3, filter: { type: "lowpass", freq: 500, q: 2 } }),
        tone(82.4, 6, { attack: 2, release: 1.5, gain: 0.2, tremolo: { rate: 0.5, depth: 0.6 } }),
        noise(6, { wave: "brown", attack: 1, release: 1.5, gain: 0.25 }),
      ],
      reverb: 0.5,
    },
  },
  {
    id: "susto",
    label: "Susto (stinger)",
    moods: ["terror"],
    use: "aparição repentina, jump scare, revelação macabra",
    volume: 0.75,
    lead: 0.02,
    recipe: {
      duration: 2.2,
      layers: [
        ...[72, 73, 78, 79].map((m) => layer({ wave: "saw", freq: midi(m), dur: 2.2, decay: 0.6, release: 0.4, gain: 0.22, vibrato: { rate: 9, depth: 0.4 }, filter: { type: "highpass", freq: 600, q: 0.7 } })),
        tone(48, 1.2, { freqEnd: 30, decay: 0.3, gain: 0.8 }),
        noise(0.5, { decay: 0.12, gain: 0.4 }),
      ],
      reverb: 0.6,
    },
  },
  {
    id: "batida-porta",
    label: "Batidas na porta",
    moods: ["suspense", "terror", "misterio"],
    use: "alguém bate na porta, chegada inesperada",
    volume: 1,
    lead: 0,
    recipe: {
      duration: 1.6,
      layers: [
        tone(140, 0.12, { freqEnd: 90, decay: 0.03, gain: 0.9, repeat: { count: 3, every: 0.32, fade: 0.9 } }),
        noise(0.08, { decay: 0.015, gain: 0.5, filter: { type: "bandpass", freq: 900, q: 1.5 }, repeat: { count: 3, every: 0.32, fade: 0.9 } }),
      ],
      reverb: 0.35,
    },
  },
  {
    id: "passos",
    label: "Passos",
    moods: ["suspense", "terror", "misterio"],
    use: "alguém andando, se aproximando no escuro",
    volume: 0.9,
    lead: 0,
    recipe: {
      duration: 3,
      layers: [
        tone(90, 0.1, { freqEnd: 60, decay: 0.03, gain: 0.8, repeat: { count: 5, every: 0.55, fade: 1 } }),
        noise(0.09, { wave: "pink", decay: 0.025, gain: 0.5, filter: { type: "bandpass", freq: 1200, q: 1 }, repeat: { count: 5, every: 0.55, fade: 1 } }),
      ],
      reverb: 0.3,
    },
  },
  {
    id: "tique-taque",
    label: "Relógio (tique-taque)",
    moods: ["suspense", "misterio"],
    use: "tempo acabando, contagem, espera tensa",
    volume: 0.8,
    lead: 0,
    recipe: {
      duration: 4,
      layers: [
        noise(0.03, { decay: 0.006, gain: 0.7, filter: { type: "bandpass", freq: 3200, q: 4 }, repeat: { count: 4, every: 1, fade: 1 } }),
        noise(0.03, { start: 0.5, decay: 0.006, gain: 0.55, filter: { type: "bandpass", freq: 2400, q: 4 }, repeat: { count: 4, every: 1, fade: 1 } }),
      ],
    },
  },
  // ── mistério e magia
  {
    id: "sino-misterio",
    label: "Sino misterioso",
    moods: ["misterio", "calmo", "triste"],
    use: "pista importante, lembrança, lugar antigo",
    volume: 0.7,
    lead: 0,
    recipe: {
      duration: 4,
      layers: [tone(midi(76), 4, { decay: 1.3, gain: 0.6 }), tone(midi(76) * 2.76, 3, { decay: 0.6, gain: 0.25 }), tone(midi(76) * 5.4, 1.5, { decay: 0.25, gain: 0.12 })],
      reverb: 0.7,
    },
  },
  {
    id: "brilho-magico",
    label: "Brilho mágico",
    moods: ["alegre", "inspirador", "misterio"],
    use: "algo mágico, ideia brilhante, transformação",
    volume: 0.6,
    lead: 0,
    recipe: {
      duration: 2.4,
      layers: [84, 88, 91, 96, 100].map((m, i) => tone(midi(m), 0.6, { start: i * 0.09, decay: 0.18, gain: 0.35, pan: ((i % 3) - 1) * 0.6 || undefined })),
      echo: { delay: 0.18, feedback: 0.45, mix: 0.5 },
      reverb: 0.5,
    },
  },
  // ── alegre e comédia
  {
    id: "ding",
    label: "Ding (acerto)",
    moods: ["alegre", "tecnologia", "inspirador"],
    use: "resposta certa, ideia, item marcado numa lista",
    volume: 0.7,
    lead: 0,
    recipe: { duration: 1.4, layers: [tone(midi(88), 1.4, { decay: 0.35, gain: 0.6 }), tone(midi(88) * 2.01, 0.8, { decay: 0.15, gain: 0.2 })], reverb: 0.3 },
  },
  {
    id: "pop",
    label: "Pop",
    moods: ["alegre", "comedia"],
    use: "algo aparecendo na tela, bolha, item surgindo",
    volume: 0.8,
    lead: 0,
    recipe: { duration: 0.25, layers: [tone(500, 0.12, { freqEnd: 1300, decay: 0.03, gain: 0.9 })] },
  },
  {
    id: "boing",
    label: "Boing",
    moods: ["comedia"],
    use: "trapalhada, pulo, algo quicando, piada visual",
    volume: 0.7,
    lead: 0,
    recipe: { duration: 0.9, layers: [layer({ wave: "triangle", freq: 220, freqEnd: 140, dur: 0.9, decay: 0.35, gain: 0.8, vibrato: { rate: 14, depth: 3 } })] },
  },
  {
    id: "apito-sobe",
    label: "Apito subindo",
    moods: ["comedia", "alegre"],
    use: "algo subindo, surpresa engraçada",
    volume: 0.6,
    lead: 0,
    recipe: { duration: 0.8, layers: [tone(500, 0.8, { freqEnd: 1800, attack: 0.05, release: 0.1, gain: 0.7, vibrato: { rate: 6, depth: 0.3 } })] },
  },
  {
    id: "apito-desce",
    label: "Apito descendo",
    moods: ["comedia", "triste"],
    use: "queda, fracasso engraçado, plano que deu errado",
    volume: 0.6,
    lead: 0,
    recipe: { duration: 0.9, layers: [tone(1700, 0.9, { freqEnd: 350, attack: 0.03, release: 0.12, gain: 0.7, vibrato: { rate: 6, depth: 0.3 } })] },
  },
  {
    id: "fracasso",
    label: "Fracasso (wah wah wah)",
    moods: ["comedia", "triste"],
    use: "piada de fracasso, decepção cômica",
    volume: 0.6,
    lead: 0,
    recipe: {
      duration: 2.6,
      layers: [
        ...[62, 61, 60].map((m, i) => layer({ wave: "saw", freq: midi(m), dur: 0.5, start: i * 0.55, attack: 0.04, release: 0.12, gain: 0.45, filter: { type: "lowpass", freq: 700, freqEnd: 1600, q: 3 } })),
        layer({ wave: "saw", freq: midi(59), dur: 1, start: 1.6, attack: 0.04, release: 0.3, gain: 0.45, filter: { type: "lowpass", freq: 1400, q: 3 }, vibrato: { rate: 6, depth: 0.5 } }),
      ],
    },
  },
  {
    id: "rufar",
    label: "Rufar de tambor",
    moods: ["comedia", "epico", "suspense"],
    use: "antes de anunciar o resultado / o número 1 da lista",
    volume: 0.7,
    lead: 0,
    recipe: {
      duration: 2.7,
      layers: [
        noise(0.05, { decay: 0.02, gain: 0.35, attack: 0.002, filter: { type: "bandpass", freq: 2200, q: 0.9 }, repeat: { count: 34, every: 0.06, fade: 1.025 } }),
        tone(70, 0.6, { start: 2.05, freqEnd: 45, decay: 0.15, gain: 0.9 }),
        noise(0.5, { start: 2.05, decay: 0.12, gain: 0.5, filter: { type: "highpass", freq: 3000, q: 0.7 } }),
      ],
    },
  },
  {
    id: "dinheiro",
    label: "Caixa registradora",
    moods: ["alegre", "inspirador"],
    use: "dinheiro, lucro, preço, venda",
    volume: 0.6,
    lead: 0,
    recipe: {
      duration: 1.6,
      layers: [
        noise(0.12, { decay: 0.03, gain: 0.5, filter: { type: "bandpass", freq: 2500, q: 2 }, repeat: { count: 2, every: 0.07, fade: 0.8 } }),
        tone(midi(91), 1.4, { start: 0.15, decay: 0.4, gain: 0.5 }),
        tone(midi(96), 1.4, { start: 0.15, decay: 0.4, gain: 0.35 }),
      ],
      reverb: 0.25,
    },
  },
  // ── tecnologia
  {
    id: "clique",
    label: "Clique",
    moods: ["tecnologia"],
    use: "botão, tela, escolha, interface",
    volume: 0.7,
    lead: 0,
    recipe: { duration: 0.12, layers: [noise(0.04, { decay: 0.006, gain: 0.9, filter: { type: "bandpass", freq: 4000, q: 2 } }), tone(1800, 0.03, { decay: 0.008, gain: 0.4 })] },
  },
  {
    id: "digitando",
    label: "Digitando",
    moods: ["tecnologia", "misterio"],
    use: "alguém digitando, hacker, mensagem sendo escrita",
    volume: 0.6,
    lead: 0,
    recipe: {
      duration: 2.2,
      layers: [
        noise(0.03, { decay: 0.006, gain: 0.8, filter: { type: "bandpass", freq: 3500, q: 2 }, repeat: { count: 14, every: 0.13, fade: 1 } }),
        noise(0.03, { start: 0.06, decay: 0.006, gain: 0.55, filter: { type: "bandpass", freq: 2600, q: 2 }, repeat: { count: 9, every: 0.21, fade: 1 } }),
      ],
    },
  },
  {
    id: "glitch",
    label: "Glitch digital",
    moods: ["tecnologia", "terror"],
    use: "falha, sinal cortando, algo estranho na tela",
    volume: 0.5,
    lead: 0,
    recipe: {
      duration: 0.8,
      layers: [
        layer({ wave: "square", freq: 180, dur: 0.07, gain: 0.5, repeat: { count: 5, every: 0.13, fade: 0.9 } }),
        layer({ wave: "square", freq: 1250, freqEnd: 300, dur: 0.05, start: 0.04, gain: 0.35, repeat: { count: 4, every: 0.17, fade: 0.9 } }),
        noise(0.04, { start: 0.09, gain: 0.4, repeat: { count: 4, every: 0.15, fade: 0.9 } }),
      ],
    },
  },
  {
    id: "bips",
    label: "Bips de computador",
    moods: ["tecnologia"],
    use: "sistema processando, dado aparecendo, alerta",
    volume: 0.5,
    lead: 0,
    recipe: { duration: 1, layers: [1320, 1760, 990, 1980].map((f, i) => layer({ wave: "square", freq: f, dur: 0.08, start: i * 0.12, gain: 0.35, filter: { type: "lowpass", freq: 4000, q: 0.7 } })) },
  },
  {
    id: "erro",
    label: "Erro / buzina",
    moods: ["tecnologia", "comedia"],
    use: "resposta errada, mito desmentido, alerta",
    volume: 0.5,
    lead: 0,
    recipe: { duration: 0.7, layers: [layer({ wave: "square", freq: 110, dur: 0.6, release: 0.05, gain: 0.5, filter: { type: "lowpass", freq: 1200, q: 1 } }), layer({ wave: "square", freq: 116, dur: 0.6, release: 0.05, gain: 0.4, filter: { type: "lowpass", freq: 1200, q: 1 } })] },
  },
  // ── natureza e ambiente
  {
    id: "trovao",
    label: "Trovão",
    moods: ["natureza", "terror", "epico"],
    use: "tempestade, ameaça, momento sombrio",
    volume: 0.9,
    lead: 0,
    recipe: {
      duration: 5,
      layers: [
        noise(0.25, { decay: 0.05, gain: 0.6, filter: { type: "highpass", freq: 1200, q: 0.7 } }),
        noise(5, { wave: "brown", attack: 0.05, decay: 1.4, release: 0.8, gain: 1, tremolo: { rate: 3, depth: 0.5 }, filter: { type: "lowpass", freq: 900, freqEnd: 200, q: 0.7 } }),
      ],
      reverb: 0.4,
    },
  },
  {
    id: "chuva",
    label: "Chuva",
    moods: ["natureza", "triste", "calmo"],
    use: "chuva, melancolia, noite em casa",
    volume: 0.45,
    lead: 0,
    recipe: {
      duration: 8,
      layers: [
        noise(8, { wave: "pink", attack: 1.2, release: 1.5, gain: 0.7, filter: { type: "highpass", freq: 900, q: 0.6 } }),
        noise(0.02, { start: 0.3, decay: 0.005, gain: 0.25, filter: { type: "bandpass", freq: 5000, q: 2 }, repeat: { count: 60, every: 0.123, fade: 1 } }),
      ],
    },
  },
  {
    id: "vento",
    label: "Vento uivando",
    moods: ["natureza", "misterio", "terror", "triste"],
    use: "lugar vazio, deserto, montanha, abandono",
    volume: 0.5,
    lead: 0,
    recipe: {
      duration: 7,
      layers: [
        noise(7, { wave: "pink", attack: 1.5, release: 2, gain: 0.8, filter: { type: "bandpass", freq: 350, freqEnd: 900, q: 4 }, tremolo: { rate: 0.4, depth: 0.5 } }),
        noise(7, { wave: "pink", attack: 2, release: 2, gain: 0.5, filter: { type: "bandpass", freq: 700, freqEnd: 400, q: 6 } }),
      ],
    },
  },
  {
    id: "passaros",
    label: "Passarinhos",
    moods: ["natureza", "calmo", "alegre"],
    use: "manhã, campo, paz, recomeço",
    volume: 0.45,
    lead: 0,
    recipe: {
      duration: 4,
      layers: [
        tone(3200, 0.12, { freqEnd: 4200, decay: 0.05, gain: 0.4, repeat: { count: 3, every: 0.16, fade: 0.8 } }),
        tone(2600, 0.1, { start: 1.4, freqEnd: 3600, decay: 0.04, gain: 0.35, pan: 0.5, repeat: { count: 4, every: 0.13, fade: 0.85 } }),
        tone(3800, 0.18, { start: 2.7, freqEnd: 2900, decay: 0.08, gain: 0.3, pan: -0.5, repeat: { count: 2, every: 0.25, fade: 0.8 } }),
      ],
      reverb: 0.3,
    },
  },
  // ── emoção
  {
    id: "nota-triste",
    label: "Nota triste",
    moods: ["triste", "calmo"],
    use: "perda, despedida, momento emocionante",
    volume: 0.6,
    lead: 0,
    recipe: {
      duration: 5.2,
      layers: [57, 60, 64].map((m, i) => layer({ wave: "triangle", freq: midi(m), dur: 4.5, start: i * 0.35, attack: 0.4, decay: 2, release: 1, gain: 0.35 })),
      reverb: 0.7,
    },
  },
  {
    id: "brilho-sobe",
    label: "Brilho subindo",
    moods: ["inspirador", "alegre", "epico"],
    use: "virada positiva, superação, começo de algo grande",
    volume: 0.55,
    lead: 1.2,
    recipe: {
      duration: 1.8,
      layers: [
        noise(1.4, { wave: "pink", attack: 1.2, release: 0.2, gain: 0.4, filter: { type: "highpass", freq: 2000, freqEnd: 8000, q: 0.7 } }),
        ...[72, 76, 79, 84].map((m, i) => tone(midi(m), 0.6, { start: 0.9 + i * 0.08, decay: 0.25, gain: 0.3 })),
      ],
      reverb: 0.5,
    },
  },
];

export const CATALOG_IDS = new Set(SOUND_CATALOG.map((s) => s.id));
export const catalogSound = (id: string) => SOUND_CATALOG.find((s) => s.id === id) ?? null;

/** Som do catálogo mais parecido (pelo clima e pelas palavras da descrição) — plano B quando um som novo não pôde ser criado. */
export function closestCatalogSound(mood: string | undefined, description = ""): CatalogSound {
  const words = description
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 3);
  let best = SOUND_CATALOG[0];
  let bestScore = -1;
  for (const s of SOUND_CATALOG) {
    const hay = `${s.id} ${s.label} ${s.use}`.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
    let score = mood && s.moods.includes(mood as SoundMood) ? 3 - s.moods.indexOf(mood as SoundMood) * 0.3 : 0;
    for (const w of words) if (hay.includes(w)) score += 2;
    if (score > bestScore) [best, bestScore] = [s, score];
  }
  return best;
}
