// Direção de cinema das animações 2D (remotion/stick/cine): qual molde usa qual, o arquivo guardado no vídeo (cine-look.json, escrito
// com o roteiro; sem ele o vídeo é de antes e não muda), a aparência fixa de cada personagem e as regras para o roteiro. Sem Claude.
import fs from "node:fs";
import path from "node:path";
import { autoCine, CINE_IDS, type CineId, type Wear } from "../remotion/stick/cine/look";
import type { Scene, StickScene } from "../remotion/types";
import type { TemplateInput } from "./templateSchema";

export const CINE_FILE = "cine-look.json";

/** A direção do molde num estilo visual. null = desenho clássico (ou estilo que não é animação 2D). */
export function cineOf(style: string, e: Pick<TemplateInput["editStyle"], "cine" | "preset">): CineId | null {
  if (style !== "noir" && style !== "palitinho") return null;
  if (e.cine === "classico") return null;
  if (e.cine && e.cine !== "auto") return e.cine;
  return autoCine(style, e.preset);
}

export function readCine(dir: string): CineId | null {
  try {
    const id = JSON.parse(fs.readFileSync(path.join(dir, CINE_FILE), "utf8")).look;
    return (CINE_IDS as readonly string[]).includes(id) ? (id as CineId) : null;
  } catch {
    return null;
  }
}
export function saveCine(dir: string, look: CineId | null) {
  const f = path.join(dir, CINE_FILE);
  if (look) fs.writeFileSync(f, JSON.stringify({ look }), "utf8");
  else fs.rmSync(f, { force: true });
}

type Person = { look: NonNullable<StickScene["look"]>; wear?: Wear };
const key = (who?: string) => who?.trim().toLowerCase() ?? "";

/** O mesmo nome (who) tem sempre o mesmo look e a mesma roupa: vale a 1ª vez em que apareceu com roupa. */
export function castOf(scenes: Pick<Scene, "visual">[]): Map<string, Person> {
  const cast = new Map<string, Person>();
  for (const { visual } of scenes)
    for (const p of [visual.stick, visual.stick?.partner]) {
      const k = key(p?.who);
      if (!p || !k) continue;
      const had = cast.get(k);
      if (!had) cast.set(k, { look: p.look ?? "homem", wear: p.wear });
      else if (!had.wear && p.wear) had.wear = p.wear;
    }
  return cast;
}
export function withCast(s: StickScene, cast: Map<string, Person>): StickScene {
  const me = cast.get(key(s.who));
  const other = s.partner ? cast.get(key(s.partner.who)) : undefined;
  return { ...s, ...(me ?? {}), ...(s.partner ? { partner: { ...s.partner, ...(other ?? {}) } } : {}) };
}

/** Direção para o roteiro. */
export function cineCraftLines(look: CineId): string[] {
  const own =
    look === "noir"
      ? [
          "- Clima: noite, tons fundos de ameixa e azul, luz âmbar de lâmpada. O item com word aparece em VERMELHO e é a única cor forte da tela: que seja o objeto que carrega a frase (a prova, o dinheiro, a chave). Sem objeto importante, sem items.",
          "- Transforme o abstrato em algo que se vê: ansiedade = ele anda sozinho à noite e um vulto o segue; dívida = empurra um peso; decisão = uma rota com dois destinos. Nunca um boneco parado explicando.",
          "- Tom de quem investiga: sóbrio, frases curtas, um detalhe concreto por cena, ironia seca de vez em quando. Assunto leve: trate o banal como um caso a resolver.",
        ]
      : look === "torto"
        ? [
            "- Clima: cor forte e estranha, violeta com luz amarela e turquesa. O mundo é ridículo, a imagem é levada a sério: enquadre a bobagem como cena de filme importante.",
            "- Use o detalhe como piada visual: o aviso da prefeitura, a multa, a manchete, o cardápio absurdo (placa, cartao, tela, celular), sempre com um texto específico e seco.",
            "- label = 'DIA N' em TODAS as cenas: o contador fica o tempo todo na tela. O povo aparece: crowd nas cenas de praça, fila, assembleia.",
          ]
        : [
            "- Clima: noite na roça, escuro quente, luz de lampião. O medo mora no que a luz não alcança: ameaça ao longe primeiro, perto só na virada.",
            "- Alterne o Espantalho (narrator) com a história que ele viu. O detalhe é a pista: o caderno da avó, o relógio parado, a placa da porteira, a lanterna no chão.",
            "- Nas cenas da história o visual já é de memória, à luz do lampião; label com o ano na 1ª cena de cada capítulo.",
          ];
  return [
    "",
    "## Direção de cinema (como a cena é filmada)",
    "- O Gênio corta sozinho cada cena em planos: geral (onde), médio (o que faz), close no rosto (o que sente) e detalhe (o objeto na tela inteira). Escreva frases que alimentem isso: um lugar, um gesto, uma reação, uma coisa concreta.",
    "- insert = o plano de detalhe. Use em ~1 de cada 3 cenas, com word = a palavra da narração em que ele entra. Escolha pelo que a frase conta:",
    "  objeto (o 1º desenho de items em tela cheia) · relogio (title = 'HH:MM') · celular (title = hora ou contato, lines = mensagens) · caderno (title + lines escritas à mão) · cartao (carta, ingresso, crachá, multa: title + lines) · placa (title curto) · tela (TV, manchete: title + lines) · rota (lines = [de, até], title = a distância ou o tempo) · calendario (lines = 3 a 6 datas ou dias curtos, title opcional).",
    "  Textos do detalhe no idioma do vídeo, curtos (title até 28 letras, lines até 30), só com informação da narração. Assunto real: nada de documento, data ou mensagem inventados. Não repita o mesmo tipo de detalhe em cenas vizinhas.",
    "- A ação escrever é numa prancheta de papel em pé (na escola, na lousa). Quem lê ou anota num caderno: ação pensar, com insert caderno.",
    "- História de época: ponha o ano em label na 1ª cena de cada época (os cenários tiram computador, televisão e semáforo sozinhos); digitar vira máquina de escrever. Mala, pacote ou objeto carregado: action carregar ou andar, com o item em place mao.",
    "- who = nome curto e fixo de quem age (ex.: 'Marta', 'prefeito'); wear = a roupa dessa pessoa { outfit, color }, coerente com quem ela é. Na 1ª vez preencha who, look e wear; depois basta repetir o who. Pessoas importantes: roupas e cores bem diferentes.",
    "- partner = a outra pessoa, de frente para quem age { who, look, wear, action }: conversa, discussão, entrega. crowd = 1 a 8 figurantes ao fundo, só quando a frase fala de gente.",
    "- Dê espaço ao rosto: 1 cena em cada 4 ou 5 com shot 'close', numa reação forte. mood define a cara (panico = olhos arregalados, triste = boca caída, tenso = sério).",
    "- Ordem que funciona: detalhe estranho → lugar → rosto → consequência. No gancho, comece no meio do gesto, com o detalhe na 1ª ou na 2ª cena.",
    "- Troque de lugar a cada 2 ou 3 cenas; não passe de 3 no mesmo.",
    ...own,
  ];
}
