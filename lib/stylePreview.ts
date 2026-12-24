// Cenas de demonstração dos estilos (só Node): usadas pelas prévias da aba Moldes (scripts/make-style-previews.ts)
// e pela prévia de 20 s de um estilo aprendido (lib/learnedStyles.ts). Duas imagens livres (Wikimedia/Openverse,
// pelo buscador do próprio Gênio) ficam em cache em data/cache/style-preview-src/.
import { planBackdrops } from "./backdrops";
import fs from "node:fs";
import { drawingsFor, findDrawing } from "./stickIcons";
import { isStoryStyle } from "./craft";
import path from "node:path";
import { download, searchImages } from "./images";
import { DATA_DIR } from "./paths";
import { ffmpeg } from "./proc";
import type { RenderScene, StickScene, StyleId, VideoProps } from "../remotion/types";
import type { LearnedStyleSpec } from "../remotion/learned";

export const PREVIEW_SRC = path.join(DATA_DIR, "cache", "style-preview-src");
export const PREVIEW_FPS = 30;

async function ensureImage(name: string, query: string, log: (m: string) => void) {
  const jpg = path.join(PREVIEW_SRC, `${name}.jpg`);
  const blur = path.join(PREVIEW_SRC, `${name}-blur.jpg`);
  if (fs.existsSync(jpg) && fs.existsSync(blur)) return;
  const cands = await searchImages(query, log);
  for (const c of cands.slice(0, 6)) {
    const tmp = path.join(PREVIEW_SRC, `${name}.bin`);
    try {
      await download(c.url, tmp);
      await ffmpeg(["-i", tmp, "-frames:v", "1", "-vf", "scale='min(1920,iw)':-2,format=yuvj420p", "-q:v", "3", jpg]);
      await ffmpeg(["-i", jpg, "-frames:v", "1", "-vf", "scale=960:-2,boxblur=24:3,eq=brightness=-0.08", "-q:v", "5", blur]);
      log(`imagem ${name}: ${c.title} (${c.license}, ${c.author})`);
      return;
    } catch {
      /* tenta a próxima */
    } finally {
      fs.rmSync(tmp, { force: true });
    }
  }
  throw new Error(`Não achei imagem para “${query}”.`);
}

/** Baixa (uma vez) as 2 imagens das prévias. Devolve false se não deu (sem internet): a prévia sai só com texto. */
export async function ensurePreviewImages(log: (m: string) => void = () => {}): Promise<boolean> {
  fs.mkdirSync(PREVIEW_SRC, { recursive: true });
  try {
    await ensureImage("img1", "oil painting landscape", log);
    await ensureImage("img2", "colorful pigments", log);
    return true;
  } catch (e) {
    log(`Sem imagens de exemplo (${(e as Error).message}); a prévia sai só com texto.`);
    return fs.existsSync(path.join(PREVIEW_SRC, "img1.jpg"));
  }
}

function scene(i: number, frames: number, visual: RenderScene["visual"], narration: string, img: string | null, base: string, chapter = 0): RenderScene {
  const titles = ["O segredo das cores", "Pigmentos que valiam ouro"];
  return {
    index: i,
    id: `p${i}`,
    chapterIndex: chapter,
    chapterTitle: titles[chapter] ?? titles[0],
    isChapterStart: false,
    startFrame: i * frames,
    durationInFrames: frames,
    speechFrames: frames - 8,
    narration,
    visual,
    imageUrl: img && base ? `${base}/${img}.jpg` : null,
    blurUrl: img && base ? `${base}/${img}-blur.jpg` : null,
  };
}

function finish(style: StyleId, scenes: RenderScene[], frames: number, extra: Partial<VideoProps> = {}): VideoProps {
  scenes.forEach((s, i) => (s.isChapterStart = i === 0 || scenes[i - 1].chapterIndex !== s.chapterIndex));
  const captions = scenes.map((s) => ({ start: (s.startFrame + 6) / PREVIEW_FPS, end: (s.startFrame + frames - 4) / PREVIEW_FPS, text: s.narration }));
  return {
    style,
    fps: PREVIEW_FPS,
    width: 1920,
    height: 1080,
    totalFrames: scenes.length * frames,
    title: "Prévia",
    burnSubtitles: true,
    scenes,
    captions,
    edit: { transition: "fade", zoom: "suave" },
    ...extra,
  };
}

/** Prévia curta (4 cenas de ~2,2 s) de um estilo da aba Moldes. `name` pode ser "espantalho" (palitinho com narrador). */
export function demoProps(name: string, base: string, frames = 66): VideoProps {
  const style: StyleId = name === "espantalho" || name === "mundo-estranho" ? "palitinho" : name === "documentario-dark" ? "documentario" : (name as StyleId);
  if (isStoryStyle(style)) {
    const cine = ({ noir: "noir", palitinho: "torto", espantalho: "lampiao" } as const)[name];
    if (cine) frames = Math.max(frames, 90); // dá tempo do corte dentro da cena
    const st: [StickScene, string][] =
      name === "mundo3d"
        ? [
            [{ setting: "rua", action: "andar", time: "manha", zombies: 0, props: [], mood: "calmo", shot: "medio", hero: { head: "tv", color: "#e2574c" } }, "Aqui todo mundo tem cabeça de alguma coisa."],
            [{ setting: "casa", action: "falar", time: "tarde", zombies: 0, props: [], mood: "engracado", say: "Cadê o teto?", hero: { head: "tv", color: "#e2574c" }, others: [{ head: "nuvem", color: "#8fb7de", action: "pensar" }, { head: "vela", color: "#c98a4b", action: "rir" }] }, "E ninguém acha isso estranho."],
            [{ setting: "floresta", action: "assustado", time: "noite", zombies: 0, props: [], mood: "tenso", shot: "geral", odd: ["olhos_no_ceu"], hero: { head: "tv", color: "#e2574c" } }, "Até o céu abrir os olhos."],
            [{ setting: "cidade", action: "andar", time: "entardecer", zombies: 0, props: [], mood: "calmo", odd: ["gigante"], hero: { head: "peixe", color: "#ff9f43" } }, "O peixe cresceu demais."],
          ]
        : name === "noir"
        ? [
            [{ setting: "cidade", action: "andar", time: "noite", zombies: 0, props: [], mood: "tenso", look: "homem", wear: { outfit: "casaco", color: "marrom" }, label: "DIA 12", clock: "23:40", weather: "chuva" }, "Ninguém devia estar na rua."],
            [{ setting: "casa", action: "telefonar", time: "noite", zombies: 0, props: [], mood: "tenso", look: "mulher", insert: { kind: "celular", title: "23:59", lines: ["Você está em casa?", "Estou", "Então quem é na janela?"], at: 1.5 } }, "Aí chegou uma mensagem."],
            [{ setting: "rua", action: "assustado", time: "noite", zombies: 0, props: [], mood: "panico", look: "bone", shot: "close" }, "E ele parou de respirar."],
            [{ setting: "estrada", action: "fugir", time: "noite", zombies: 1, threat: "vulto", props: [], mood: "panico", look: "bone" }, "Alguém vinha logo atrás."],
          ]
        : name === "mundo-estranho"
        ? [
            [{ setting: "rua", action: "andar", time: "tarde", zombies: 0, props: [], mood: "calmo" }, "Nesta cidade, terça é igual a segunda."],
            [{ setting: "cidade", action: "parado", time: "entardecer", zombies: 0, props: [], mood: "calmo", odd: ["duas_luas", "olhos_no_ceu"] }, "Só que o céu olha de volta."],
            [{ setting: "rua", action: "dancar", time: "tarde", zombies: 0, props: [], mood: "engracado", odd: ["clones"] }, "Às 15h, chegam as cópias."],
            [{ setting: "floresta", action: "parado", time: "manha", zombies: 0, props: [], mood: "calmo", odd: ["cabeca_para_baixo"] }, "E o chão troca de lado."],
          ]
        : name === "espantalho"
        ? [
            [{ setting: "milharal", action: "parado", time: "noite", zombies: 0, props: [], mood: "tenso", narrator: true }, "Eu vi tudo daqui do milharal."],
            [{ setting: "fazenda", action: "andar", time: "entardecer", zombies: 0, look: "chapeu", props: [], items: [{ name: "oil lantern", place: "mao", color: "#ffd23f" }], mood: "tenso", flashback: true, label: "1987", clock: "18:40" }, "O velho Tonico voltava pra casa…"],
            [{ setting: "casa", action: "escrever", time: "noite", zombies: 0, look: "mulher", props: [], mood: "tenso", flashback: true, insert: { kind: "caderno", title: "12 de junho", lines: ["O cachorro latiu", "para o poço seco."], at: 1.4 } }, "…e alguém anotou tudo."],
            [{ setting: "celeiro", action: "esconder", time: "noite", zombies: 1, threat: "vulto", look: "menina", props: [], mood: "panico", flashback: true, clock: "23:10" }, "A menina se escondeu no celeiro."],
          ]
        : [
            [{ setting: "rua", action: "andar", time: "manha", zombies: 0, props: [], mood: "engracado", look: "homem", label: "DIA 1", clock: "07:30" }, "No primeiro dia, tudo normal."],
            [{ setting: "mercado", action: "comemorar", time: "tarde", zombies: 0, props: [], mood: "triunfo", look: "mulher", label: "DIA 3", insert: { kind: "placa", title: "Pepino: 900", at: 1.5 } }, "No terceiro, o pepino virou ouro."],
            [{ setting: "cidade", action: "falar", time: "tarde", zombies: 0, props: [], mood: "engracado", look: "idoso", wear: { outfit: "terno", color: "roxo" }, label: "DIA 4", crowd: 8 }, "O prefeito proibiu a sede."],
            [{ setting: "rua", action: "parado", time: "entardecer", zombies: 0, props: [], mood: "tenso", look: "homem", label: "DIA 7", odd: ["olhos_no_ceu", "duas_luas"] }, "E o céu começou a olhar."],
          ];
    const full = st.map(([stick, n]): [StickScene, string] => {
      const map = Object.fromEntries((stick.items ?? []).map((it) => [it.name, findDrawing(it.name)]));
      return [{ ...stick, drawings: drawingsFor(stick.items, map) }, n];
    });
    // nos estilos 2D a prévia mostra os cenários variados, como nos vídeos (semente fixa: a prévia não muda sozinha)
    const scenes = full.map(([stick, n], i) => scene(i, frames, { type: "stick", searchTerms: [], stick }, n, null, base));
    if (style !== "mundo3d") {
      const plan = planBackdrops(scenes, `previa-${name}`, []).scenes;
      for (const s of scenes) if (s.visual.stick && plan[s.id]) s.visual.stick.backdrop = plan[s.id].backdrop;
    }
    return finish(style, scenes, frames, { edit: { transition: cine ? "corte" : "fade", zoom: "suave", dynamics: 2 }, ...(cine ? { cine } : {}) });
  }
  if (name === "documentario") {
    const F = 84;
    return finish(
      style,
      [
        scene(0, F, { type: "stock_image", searchTerms: [], punch: "Por que ninguém copiou esta cor?", punchWord: "ninguém" }, "Por séculos, ninguém copiou esta cor.", "img1", base),
        { ...scene(1, F, { type: "map", searchTerms: [], place: "Afeganistão", heading: "A mina de lápis-lazúli", lat: 35.9, lon: 70.8 }, "Ela vinha de uma montanha.", null, base) },
        scene(2, F, { type: "section", searchTerms: [], heading: "Dentro da mina", layers: [{ name: "Encosta", depth: "0 m" }, { name: "Mármore", depth: "120 m" }, { name: "Pedra azul", depth: "250 m" }] }, "Encosta, mármore e pedra azul.", "img1", base),
        scene(3, F, { type: "stock_image", searchTerms: [], punch: "Mais cara que ouro", punchWord: "ouro" }, "Mais cara que ouro.", "img2", base),
      ],
      F,
      { edit: { transition: "fade", zoom: "suave", dynamics: 2 }, doc: { palette: "abismo", font: "placa", line: "relevo" } },
    );
  }
  if (name === "documentario-dark") {
    const F = 78;
    return finish(
      style,
      [
        scene(0, F, { type: "stock_image", searchTerms: [] }, "Ele pintou um rosto que ninguém reconhece.", "img1", base),
        scene(1, F, { type: "map", searchTerms: [], place: "Florença", heading: "Itália, 1503", lat: 43.77, lon: 11.25 }, "Tudo começa aqui, em Florença.", null, base),
        scene(2, F, { type: "stat", searchTerms: [], statValue: "500", statLabel: "anos sem resposta" }, "E a pergunta segue sem resposta.", "img2", base),
        scene(3, F, { type: "stock_image", searchTerms: [], stamp: "1503 · Florença" }, "Quem era ela?", "img1", base),
      ],
      F,
      { edit: { transition: "corte", zoom: "suave", dynamics: 1 }, doc: { palette: "dossie", font: "arquivo", line: "fita" } },
    );
  }
  const scenes = [
    scene(0, frames, { type: "stock_image", searchTerms: [], heading: "O segredo das cores" }, "Por séculos, pintores guardaram um segredo.", "img1", base),
    scene(1, frames, { type: "list", searchTerms: [], heading: "Três pigmentos raros", items: ["Ultramarino", "Carmim", "Amarelo indiano"] }, "Três pigmentos valiam fortunas.", "img2", base),
    scene(2, frames, { type: "stat", searchTerms: [], statValue: "97%", statLabel: "das tintas vinham de plantas e pedras" }, "Quase tudo vinha da natureza.", "img1", base),
    scene(3, frames, { type: "quote", searchTerms: [], quoteText: "A cor é o lugar onde o cérebro e o universo se encontram.", quoteAuthor: "Paul Klee" }, "E a cor virou arte.", "img2", base),
  ];
  return finish(style, scenes, frames);
}

/** Prévia de 20 s (8 cenas de 2,5 s, todos os tipos de cena) de um estilo aprendido. */
export function learnedDemoProps(spec: LearnedStyleSpec, base: string, opts: { vertical?: boolean } = {}): VideoProps {
  const F = 75;
  const scenes = [
    scene(0, F, { type: "stock_image", searchTerms: [], heading: "O segredo das cores" }, "Por séculos, pintores guardaram um segredo.", "img1", base),
    scene(1, F, { type: "text_card", searchTerms: [], heading: "Ninguém contava como era feito" }, "E ninguém contava como era feito.", null, base),
    scene(2, F, { type: "list", searchTerms: [], heading: "Três pigmentos raros", items: ["Ultramarino", "Carmim", "Amarelo indiano"] }, "Três pigmentos valiam fortunas.", "img2", base),
    scene(3, F, { type: "stat", searchTerms: [], statValue: "97%", statLabel: "das tintas vinham de plantas e pedras" }, "Quase tudo vinha da natureza.", "img1", base),
    scene(4, F, { type: "stock_image", searchTerms: [], heading: "Pedras moídas à mão" }, "O azul mais caro vinha de uma pedra.", "img2", base, 1),
    scene(5, F, { type: "map", searchTerms: [], place: "Afeganistão", heading: "Afeganistão" }, "Ela só existia nas montanhas do Afeganistão.", "img1", base, 1),
    scene(6, F, { type: "quote", searchTerms: [], quoteText: "A cor é o lugar onde o cérebro e o universo se encontram.", quoteAuthor: "Paul Klee" }, "E a cor virou arte.", null, base, 1),
    scene(7, F, { type: "stock_image", searchTerms: [], heading: "E hoje?" }, "Hoje, qualquer um compra esse azul.", "img2", base, 1),
  ];
  const props = finish("aprendido", scenes, F, { custom: spec, edit: { transition: "fade", zoom: "suave" } });
  if (opts.vertical) return { ...props, format: "short", width: 1080, height: 1920 };
  return props;
}
