// Trilhas simples geradas por código (V2 Fase 25), uma "receita musical" por CLIMA (os mesmos de lib/soundCatalog.ts).
// Acordes, baixo, arpejo, sininhos, bateria e drone desenhados pelo sintetizador (lib/synth.ts) num loop de ~1–2 min
// que emenda sem corte (o fim volta para o começo). O FFmpeg repete o loop até cobrir o vídeo, com ducking na mixagem.
// 4 variações por clima (escolhidas pelo id do job): progressão, tom e arpejo mudam. Arquivos em data/cache/music/ (FLAC).
import fs from "node:fs";
import path from "node:path";
import { DATA_DIR } from "./paths";
import { ffmpeg } from "./proc";
import { SOUND_MOODS, type SoundMood } from "./soundCatalog";
import { applyReverb, encodeWav, makeStereo, normalize, renderLayer, rng, SAMPLE_RATE, type SoundLayer, type Stereo, type Wave } from "./synth";

export const MUSIC_CACHE_DIR = path.join(DATA_DIR, "cache", "music");
export const MUSIC_VERSION = 1; // mudar as receitas abaixo → subir a versão (gera arquivos novos)
export const MUSIC_VARIATIONS = 4;

type MusicStyle = {
  bpm: number;
  /** nota base (MIDI) */
  root: number;
  /** escala: 7 graus em semitons */
  scale: number[];
  /** progressões possíveis (graus 0–6), cada acorde dura barsPerChord compassos */
  progressions: number[][];
  barsPerChord: 1 | 2;
  sevenths?: boolean;
  pad: { wave: Wave; gain: number; cutoff: number; attack: number } | null;
  bass: { pattern: "hold" | "pulse" | "eighths" | "octaves"; wave: Wave; gain: number } | null;
  arp: { div: 2 | 4; wave: Wave; gain: number; octave: number; cutoff: number } | null;
  bell: { density: number; gain: number } | null;
  /** passos de 16 por compasso (1 = toca) */
  drums: { kick: string; snare: string; hat: string; gain: number } | null;
  drone: { gain: number; dissonant?: boolean } | null;
  bed?: { wave: "pink" | "brown"; gain: number; cutoff: number };
  reverb: number;
};

const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const MINOR = [0, 2, 3, 5, 7, 8, 10];
const DORIAN = [0, 2, 3, 5, 7, 9, 10];
const PHRYGIAN = [0, 1, 3, 5, 7, 8, 10];

export const MUSIC_STYLES: Record<SoundMood, MusicStyle & { hint: string }> = {
  calmo: {
    hint: "Acordes suaves e sininhos espaçados, sem bateria. Bom para explicação tranquila e relaxamento.",
    bpm: 68, root: 60, scale: MAJOR, barsPerChord: 2, sevenths: true,
    progressions: [[0, 5, 3, 4], [0, 3, 5, 4], [3, 0, 4, 5], [0, 2, 3, 4]],
    pad: { wave: "triangle", gain: 0.16, cutoff: 1600, attack: 1.2 },
    bass: { pattern: "hold", wave: "sine", gain: 0.22 },
    arp: null, bell: { density: 0.35, gain: 0.12 }, drums: null, drone: null, reverb: 0.6,
  },
  misterio: {
    hint: "Menor, lento, arpejo discreto e sinos com eco. Para enigmas, casos não resolvidos, história antiga.",
    bpm: 72, root: 57, scale: DORIAN, barsPerChord: 2,
    progressions: [[0, 6, 5, 6], [0, 3, 6, 4], [0, 5, 3, 6], [0, 2, 6, 3]],
    pad: { wave: "saw", gain: 0.1, cutoff: 900, attack: 1.5 },
    bass: { pattern: "hold", wave: "sine", gain: 0.25 },
    arp: { div: 2, wave: "triangle", gain: 0.08, octave: 1, cutoff: 2500 },
    bell: { density: 0.25, gain: 0.1 }, drums: null, drone: { gain: 0.08 }, reverb: 0.7,
  },
  suspense: {
    hint: "Pulso grave constante, acordes menores e tique-taque no chimbal. Para tensão crescente.",
    bpm: 90, root: 52, scale: MINOR, barsPerChord: 1,
    progressions: [[0, 0, 5, 4], [0, 5, 0, 6], [0, 3, 0, 4], [0, 1, 0, 5]],
    pad: { wave: "saw", gain: 0.08, cutoff: 700, attack: 0.8 },
    bass: { pattern: "eighths", wave: "triangle", gain: 0.24 },
    arp: null, bell: null,
    drums: { kick: "1000000010000000", snare: "0000000000000000", hat: "0010001000100010", gain: 0.5 },
    drone: { gain: 0.07 }, reverb: 0.45,
  },
  terror: {
    hint: "Drone dissonante, ruído grave e notas soltas. Para horror, lendas sombrias, creepypasta.",
    bpm: 60, root: 45, scale: PHRYGIAN, barsPerChord: 2,
    progressions: [[0, 1, 0, 1], [0, 1, 5, 1], [0, 6, 1, 0], [0, 4, 1, 0]],
    pad: { wave: "saw", gain: 0.07, cutoff: 500, attack: 2.5 },
    bass: { pattern: "hold", wave: "sine", gain: 0.25 },
    arp: null, bell: { density: 0.18, gain: 0.08 }, drums: null,
    drone: { gain: 0.12, dissonant: true }, bed: { wave: "brown", gain: 0.06, cutoff: 400 }, reverb: 0.8,
  },
  epico: {
    hint: "Acordes cheios, baixo em oitavas e tambores grandes. Para batalhas, impérios, grandes conquistas.",
    bpm: 100, root: 50, scale: MINOR, barsPerChord: 1,
    progressions: [[0, 5, 2, 6], [0, 6, 5, 6], [5, 6, 0, 0], [0, 3, 5, 6]],
    pad: { wave: "saw", gain: 0.12, cutoff: 2200, attack: 0.4 },
    bass: { pattern: "octaves", wave: "saw", gain: 0.18 },
    arp: { div: 4, wave: "saw", gain: 0.05, octave: 1, cutoff: 3000 },
    bell: null,
    drums: { kick: "1000001010000000", snare: "0000100000001000", hat: "0000000000000000", gain: 0.75 },
    drone: null, reverb: 0.5,
  },
  acao: {
    hint: "Rápido, baixo pulsando e bateria marcada. Para perseguições, esportes, listas rápidas.",
    bpm: 124, root: 52, scale: MINOR, barsPerChord: 1,
    progressions: [[0, 5, 6, 4], [0, 6, 5, 6], [0, 3, 6, 5], [0, 0, 6, 6]],
    pad: { wave: "saw", gain: 0.08, cutoff: 1800, attack: 0.1 },
    bass: { pattern: "eighths", wave: "saw", gain: 0.2 },
    arp: { div: 4, wave: "square", gain: 0.05, octave: 1, cutoff: 2800 },
    bell: null,
    drums: { kick: "1000100010001000", snare: "0000100000001000", hat: "0010101000101010", gain: 0.7 },
    drone: null, reverb: 0.3,
  },
  alegre: {
    hint: "Maior, saltitante, arpejo brilhante e palmas leves. Para curiosidades leves, tutoriais, vlogs.",
    bpm: 112, root: 60, scale: MAJOR, barsPerChord: 1,
    progressions: [[0, 4, 5, 3], [0, 3, 4, 3], [0, 5, 3, 4], [3, 4, 0, 5]],
    pad: { wave: "triangle", gain: 0.12, cutoff: 2500, attack: 0.08 },
    bass: { pattern: "pulse", wave: "triangle", gain: 0.24 },
    arp: { div: 4, wave: "triangle", gain: 0.1, octave: 1, cutoff: 5000 },
    bell: { density: 0.2, gain: 0.08 },
    drums: { kick: "1000000010000000", snare: "0000100000001000", hat: "0010001000100010", gain: 0.45 },
    drone: null, reverb: 0.3,
  },
  comedia: {
    hint: "Pizzicato saltitante e baixo de tuba. Para humor, trapalhadas, histórias engraçadas.",
    bpm: 128, root: 55, scale: MAJOR, barsPerChord: 1,
    progressions: [[0, 4, 0, 4], [0, 3, 4, 0], [0, 5, 1, 4], [0, 0, 3, 4]],
    pad: null,
    bass: { pattern: "pulse", wave: "square", gain: 0.16 },
    arp: { div: 2, wave: "triangle", gain: 0.14, octave: 1, cutoff: 4000 },
    bell: { density: 0.3, gain: 0.08 },
    drums: { kick: "1000000010000000", snare: "0000100000001000", hat: "0000000000000000", gain: 0.4 },
    drone: null, reverb: 0.2,
  },
  triste: {
    hint: "Menor, lento, notas longas de piano suave. Para perdas, despedidas, histórias emocionantes.",
    bpm: 64, root: 57, scale: MINOR, barsPerChord: 2, sevenths: true,
    progressions: [[0, 5, 2, 6], [0, 3, 5, 4], [5, 3, 0, 4], [0, 6, 5, 4]],
    pad: { wave: "triangle", gain: 0.15, cutoff: 1300, attack: 1.4 },
    bass: { pattern: "hold", wave: "sine", gain: 0.2 },
    arp: { div: 2, wave: "sine", gain: 0.09, octave: 1, cutoff: 3000 },
    bell: null, drums: null, drone: null, reverb: 0.7,
  },
  tecnologia: {
    hint: "Sintetizador eletrônico, arpejo em semicolcheias e batida leve. Para tech, IA, ciência, futuro.",
    bpm: 110, root: 57, scale: DORIAN, barsPerChord: 1,
    progressions: [[0, 5, 3, 4], [0, 6, 3, 4], [0, 3, 0, 6], [0, 2, 3, 6]],
    pad: { wave: "saw", gain: 0.08, cutoff: 1500, attack: 0.5 },
    bass: { pattern: "eighths", wave: "square", gain: 0.14 },
    arp: { div: 4, wave: "square", gain: 0.06, octave: 1, cutoff: 3500 },
    bell: null,
    drums: { kick: "1000000010100000", snare: "0000100000001000", hat: "1010101010101010", gain: 0.45 },
    drone: null, reverb: 0.4,
  },
  natureza: {
    hint: "Acordes abertos, sem bateria, com brisa ao fundo. Para natureza, animais, viagens, paz.",
    bpm: 70, root: 62, scale: MAJOR, barsPerChord: 2,
    progressions: [[0, 3, 0, 4], [0, 1, 3, 0], [3, 0, 4, 0], [0, 5, 3, 0]],
    pad: { wave: "sine", gain: 0.2, cutoff: 2000, attack: 1.6 },
    bass: { pattern: "hold", wave: "sine", gain: 0.18 },
    arp: { div: 2, wave: "sine", gain: 0.07, octave: 2, cutoff: 6000 },
    bell: { density: 0.2, gain: 0.08 }, drums: null, drone: null,
    bed: { wave: "pink", gain: 0.025, cutoff: 3000 }, reverb: 0.6,
  },
  inspirador: {
    hint: "Maior, crescendo, piano em colcheias e bumbo leve. Para superação, motivação, finanças, histórias de sucesso.",
    bpm: 96, root: 55, scale: MAJOR, barsPerChord: 1,
    progressions: [[0, 4, 5, 3], [5, 3, 0, 4], [0, 5, 3, 4], [3, 4, 5, 0]],
    pad: { wave: "triangle", gain: 0.14, cutoff: 2200, attack: 0.6 },
    bass: { pattern: "pulse", wave: "sine", gain: 0.24 },
    arp: { div: 2, wave: "triangle", gain: 0.1, octave: 1, cutoff: 4500 },
    bell: { density: 0.15, gain: 0.07 },
    drums: { kick: "1000000010000000", snare: "0000000000001000", hat: "0000000000000000", gain: 0.4 },
    drone: null, reverb: 0.5,
  },
};


export const MUSIC_MOODS = SOUND_MOODS.map((m) => ({ ...m, hint: MUSIC_STYLES[m.id].hint }));

const XF = 4; // segundos da emenda em cruz das camadas contínuas
const hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
const on = (pattern: string, step: number) => pattern[step % 16] === "1";

/** Notas (MIDI) do acorde no grau `deg`. */
function chordNotes(style: MusicStyle, root: number, deg: number): number[] {
  const n = (d: number) => root + style.scale[((d % 7) + 7) % 7] + 12 * Math.floor(d / 7);
  const notes = [n(deg), n(deg + 2), n(deg + 4)];
  if (style.sevenths) notes.push(n(deg + 6));
  return notes;
}

/** Lista de camadas (notas) do loop inteiro. Seções: A (só base) → B (tudo) → A2 (base + arpejo) → B. */
export function composeLoop(mood: SoundMood, variation: number): { layers: SoundLayer[]; seconds: number; bpm: number } {
  const style = MUSIC_STYLES[mood];
  const rand = rng(1000 + variation * 7777 + mood.length * 31);
  // ritmos rápidos ganham uma 2ª metade com outra progressão (o loop curto cansaria)
  const progs = [style.progressions[variation % style.progressions.length]];
  if (style.barsPerChord === 1) progs.push(style.progressions[(variation + 1) % style.progressions.length]);
  const root = style.root + [0, -2, 2, -3][variation % 4];
  const beat = 60 / style.bpm;
  const bar = beat * 4;
  const chordSec = bar * style.barsPerChord;
  const sections = progs.flatMap((prog) => (["A", "B", "A2", "B"] as const).map((sec) => ({ sec, prog })));
  const seconds = sections.reduce((a, s) => a + s.prog.length * chordSec, 0);
  const layers: SoundLayer[] = [];
  const add = (l: Partial<SoundLayer> & Pick<SoundLayer, "wave" | "dur" | "start">) =>
    layers.push({ attack: 0.01, decay: 0, release: 0.05, gain: 0.2, ...l });

  let cursor = 0;
  sections.forEach(({ sec, prog }) => {
    const full = sec === "B";
    prog.forEach((deg) => {
      const t0 = cursor;
      cursor += chordSec;
      const notes = chordNotes(style, root, deg);
      // acordes (pad): duas vozes levemente desafinadas por nota, emendando no próximo
      if (style.pad)
        notes.forEach((m, i) =>
          [-0.06, 0.06].forEach((det, k) =>
            add({
              wave: style.pad!.wave,
              freq: hz(m) * Math.pow(2, det / 12),
              start: t0,
              dur: chordSec + 0.6,
              attack: style.pad!.attack,
              release: 0.9,
              gain: (style.pad!.gain * (full ? 1 : 0.85)) / notes.length,
              pan: (i / Math.max(1, notes.length - 1) - 0.5) * 0.8 * (k ? 1 : -1),
              filter: { type: "lowpass", freq: style.pad!.cutoff, q: 0.7 },
            }),
          ),
        );
      // baixo
      if (style.bass) {
        const b = style.bass;
        const bn = notes[0] - 24;
        const steps = b.pattern === "hold" ? [0] : b.pattern === "pulse" ? [0, 2] : [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5];
        for (let barI = 0; barI < style.barsPerChord; barI++)
          for (const [k, st] of steps.entries()) {
            const len = b.pattern === "hold" ? bar : b.pattern === "pulse" ? beat * 1.6 : beat * 0.42;
            const m = b.pattern === "octaves" && k % 2 ? bn + 12 : bn;
            add({
              wave: b.wave,
              freq: hz(m),
              start: t0 + barI * bar + st * beat,
              dur: len,
              attack: 0.008,
              decay: b.pattern === "hold" ? 0 : 0.35,
              release: b.pattern === "hold" ? 0.4 : 0.06,
              gain: b.gain,
              filter: { type: "lowpass", freq: 900, q: 0.7 },
            });
          }
      }
      // arpejo (fora da seção A)
      if (style.arp && sec !== "A") {
        const a = style.arp;
        const order = [0, 1, 2, notes.length > 3 ? 3 : 1, 2, 1];
        const count = Math.round((chordSec / beat) * a.div);
        for (let i = 0; i < count; i++) {
          const m = notes[order[i % order.length] % notes.length] + 12 * a.octave;
          add({
            wave: a.wave,
            freq: hz(m),
            start: t0 + (i * beat) / a.div,
            dur: (beat / a.div) * 1.8,
            attack: 0.004,
            decay: 0.18,
            release: 0.05,
            gain: a.gain * (0.8 + 0.4 * rand()),
            pan: (rand() - 0.5) * 0.6,
            filter: { type: "lowpass", freq: a.cutoff, q: 0.8 },
          });
        }
      }
      // sininhos: notas soltas do acorde, 2 oitavas acima
      if (style.bell)
        for (let i = 0; i < style.barsPerChord * 4; i++)
          if (rand() < style.bell.density) {
            const m = notes[Math.floor(rand() * notes.length)] + 24;
            const st = t0 + i * beat + (rand() < 0.3 ? beat / 2 : 0);
            add({ wave: "sine", freq: hz(m), start: st, dur: 2.2, attack: 0.003, decay: 0.55, release: 0.3, gain: style.bell.gain, pan: (rand() - 0.5) * 0.8 });
            add({ wave: "sine", freq: hz(m) * 2.76, start: st, dur: 0.8, attack: 0.002, decay: 0.15, release: 0.1, gain: style.bell.gain * 0.3 });
          }
      // bateria (só na seção B; na A2 só chimbal)
      if (style.drums && sec !== "A")
        for (let barI = 0; barI < style.barsPerChord; barI++)
          for (let st = 0; st < 16; st++) {
            const at = t0 + barI * bar + (st * beat) / 4;
            const g = style.drums.gain;
            if (full && on(style.drums.kick, st)) add({ wave: "sine", freq: 120, freqEnd: 42, start: at, dur: 0.32, attack: 0.002, decay: 0.11, release: 0.05, gain: g });
            if (full && on(style.drums.snare, st)) {
              add({ wave: "noise", start: at, dur: 0.2, attack: 0.001, decay: 0.06, release: 0.03, gain: g * 0.45, filter: { type: "bandpass", freq: 1900, q: 0.8 } });
              add({ wave: "sine", freq: 190, start: at, dur: 0.12, attack: 0.001, decay: 0.04, release: 0.02, gain: g * 0.35 });
            }
            if (on(style.drums.hat, st)) add({ wave: "noise", start: at, dur: 0.06, attack: 0.001, decay: 0.018, release: 0.01, gain: g * 0.22, filter: { type: "highpass", freq: 7000, q: 0.7 } });
          }
    });
  });
  // drone e ruído de fundo atravessam o loop inteiro: passam XF segundos do fim e, com wrap, esse rabo (saindo)
  // cai em cima do começo (entrando) — uma emenda em cruz, sem salto de fase
  if (style.drone) {
    const d = style.drone;
    const base = root - 24;
    const notes = d.dissonant ? [base, base + 1, base + 6] : [base, base + 7];
    notes.forEach((m, i) =>
      add({ wave: i ? "saw" : "sine", freq: hz(m), start: 0, dur: seconds + XF, attack: XF, release: XF, gain: d.gain / (i ? 2 : 1), filter: { type: "lowpass", freq: 600, q: 1 }, tremolo: { rate: 0.13 + i * 0.07, depth: 0.5 }, vibrato: d.dissonant ? { rate: 0.2, depth: 0.2 } : undefined }),
    );
  }
  if (style.bed)
    add({ wave: style.bed.wave, start: 0, dur: seconds + XF, attack: XF, release: XF, gain: style.bed.gain, filter: { type: "lowpass", freq: style.bed.cutoff, q: 0.7 }, tremolo: { rate: 0.1, depth: 0.5 } });
  return { layers, seconds, bpm: style.bpm };
}

/** Desenha o loop (emenda sem corte) e devolve o áudio. */
export function renderLoop(mood: SoundMood, variation: number): Stereo {
  const { layers, seconds } = composeLoop(mood, variation);
  const buf = makeStereo(seconds);
  layers.forEach((l, i) => renderLayer(buf, l, 0, 77 + i, true));
  applyReverb(buf, MUSIC_STYLES[mood].reverb, true);
  // compressão leve (deixa o volume mais parelho) e pico em 0,9
  normalize(buf, 1);
  for (const ch of [buf.left, buf.right]) for (let i = 0; i < ch.length; i++) ch[i] = Math.tanh(ch[i] * 1.6) / Math.tanh(1.6);
  normalize(buf, 0.9);
  return buf;
}

export const isMusicMood = (v: unknown): v is SoundMood => typeof v === "string" && v in MUSIC_STYLES;

export function musicFile(mood: SoundMood, variation: number): string {
  return path.join(MUSIC_CACHE_DIR, `${mood}-${variation % MUSIC_VARIATIONS}-v${MUSIC_VERSION}.flac`);
}

/** Garante o loop do clima/variação (gera uma vez, em FLAC: sem perda e sem folga na emenda). */
export async function ensureMusic(mood: SoundMood, variation: number): Promise<string> {
  const out = musicFile(mood, variation);
  if (fs.existsSync(out) && fs.statSync(out).size > 10_000) return out;
  fs.mkdirSync(MUSIC_CACHE_DIR, { recursive: true });
  const wav = out.replace(/\.flac$/, ".tmp.wav");
  const tmp = out.replace(/\.flac$/, ".tmp.flac");
  fs.writeFileSync(wav, encodeWav(renderLoop(mood, variation % MUSIC_VARIATIONS)));
  try {
    await ffmpeg(["-y", "-i", wav, "-c:a", "flac", "-ar", String(SAMPLE_RATE), tmp]);
    fs.renameSync(tmp, out);
  } finally {
    fs.rmSync(wav, { force: true });
  }
  return out;
}

// ───────────────────────── clima automático ─────────────────────────

const MOOD_WORDS: [SoundMood, RegExp][] = [
  ["terror", /terror|horror|assombr|fantasma|zumbi|creepy|macabr|demon|maldi|sobrenatural|haunt|ghost|scary/],
  ["suspense", /suspense|crime|assassin|desaparec|sequestr|true crime|thriller|perig|sobreviv|apocal/],
  ["misterio", /mist[eé]ri|enigma|segredo|lenda|conspira|antig|arqueolog|oculto|mystery|secret|unsolved|ancient/],
  ["epico", /guerra|batalh|imp[eé]rio|rei|mitolog|her[oó]i|conquist|roman|viking|war|battle|empire|epic/],
  ["acao", /a[cç][aã]o|esporte|futebol|corrida|luta|carro|velocidade|action|sport|race|fight/],
  ["tecnologia", /tecnolog|intelig[eê]ncia artificial|\bia\b|program|computa|rob[oô]|ci[eê]ncia|espa[cç]o|futur|tech|\bai\b|science|space/],
  ["comedia", /com[eé]dia|engra[cç]|humor|piada|palha[cç]|funny|comedy|meme/],
  ["triste", /trist|perda|luto|despedid|trag[eé]d|sad|tragic|grief/],
  ["natureza", /natureza|animal|bicho|floresta|oceano|viagem|planta|jardim|nature|wildlife|animals|travel|garden/],
  ["inspirador", /motiva|supera|sucesso|finan|dinheiro|empreend|investi|neg[oó]cio|inspira|success|money|business|invest/],
  ["alegre", /curiosidade|divers|crian[cç]a|receita|culin[aá]ria|tutorial|dica|vlog|fun|kids|recipe|tips/],
  ["calmo", /relax|medita|calm|dormir|sono|paz|sleep|relax|asmr/],
];

/** Clima pela primeira palavra-chave que aparecer no texto (nicho, título, resumo). Nada → "misterio" em histórias, "calmo" no resto. */
export function guessMood(text: string, story = false): SoundMood {
  const t = text.toLowerCase();
  for (const [mood, re] of MOOD_WORDS) if (re.test(t)) return mood;
  return story ? "misterio" : "calmo";
}
