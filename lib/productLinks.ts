// Links do produto com utm por canal (Fase 13) e textos da divulgação (comentário fixado, cartão na tela).
// Puro (sem banco): usado pela descrição, pelo "Sobre" do kit, pelo upload e pelo comentário fixado.
//
// Cada canal ganha utm_campaign = slug do canal; utm_medium diz de onde veio o clique (descricao, comentario, sobre);
// utm_content = id do vídeo no Gênio. A Kiwify guarda esses parâmetros na venda (Fase 14 separa as vendas por canal).
import type { Template } from "./templateSchema";

export type UtmMedium = "descricao" | "comentario" | "sobre" | "video";

const UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "src"];

/** "Mistérios da História!" → "misterios-da-historia" (o que vai no utm_campaign). */
export function utmSlug(name: string): string {
  return (
    name
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "canal"
  );
}

/** O link sem os parâmetros utm (para achar o link do produto num texto que já tinha utm de outro canal). */
export function stripUtm(url: string): string {
  try {
    const u = new URL(url);
    for (const k of UTM_KEYS) u.searchParams.delete(k);
    return u.toString();
  } catch {
    return url;
  }
}

/** Link com utm do canal. Sem canal = só utm_source/medium. Links inválidos voltam como estão. */
export function withUtm(url: string, o: { campaign?: string | null; medium: UtmMedium; content?: string | number | null }): string {
  if (!url) return url;
  try {
    const u = new URL(stripUtm(url));
    u.searchParams.set("utm_source", "youtube");
    u.searchParams.set("utm_medium", o.medium);
    if (o.campaign) u.searchParams.set("utm_campaign", utmSlug(o.campaign));
    if (o.content != null && String(o.content)) u.searchParams.set("utm_content", String(o.content));
    return u.toString();
  } catch {
    return url;
  }
}

/** O link do produto do molde para um lugar (respeita o "utm" ligado/desligado no molde). */
export function productLink(t: Pick<Template, "productUrl" | "productPromo">, o: { campaign?: string | null; medium: UtmMedium; content?: string | number | null }): string {
  if (!t.productUrl) return "";
  return t.productPromo?.utm === false ? t.productUrl : withUtm(t.productUrl, o);
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Troca no texto todo link do produto (com ou sem utm antigo) pelo link novo. Usado no upload: a descrição foi
 * montada com o canal do molde, mas o vídeo pode ir para outro canal (cada canal tem o seu utm).
 */
export function retagProductLinks(text: string, baseUrl: string, newUrl: string): string {
  if (!text || !baseUrl || !newUrl) return text;
  const base = stripUtm(baseUrl).replace(/\/$/, "");
  // o link base seguido de / ? # ou parâmetros, até um espaço/quebra/fecha-parênteses
  // (?![\w\-./]) = não troca um link maior que só começa igual (ex.: .../abc dentro de .../abcdef)
  const re = new RegExp(`${escapeRe(base)}\\/?(?:[?#&][^\\s)\\]]*)?(?![\\w\\-./])`, "g");
  return text.replace(re, (m) => (stripUtm(m).replace(/\/$/, "") === base ? newUrl : m));
}

/** "Link na descrição" no idioma do vídeo (linha de baixo do cartão na tela). */
export function linkInDescription(language: string): string {
  const l = language.slice(0, 2).toLowerCase();
  if (l === "en") return "Link in the description";
  if (l === "es") return "Enlace en la descripción";
  if (l === "fr") return "Lien dans la description";
  if (l === "de") return "Link in der Beschreibung";
  if (l === "it") return "Link nella descrizione";
  return "Link na descrição";
}

/** Texto do comentário fixado: o do molde (com {link}) ou a chamada do produto + link. */
export function pinnedCommentText(t: Pick<Template, "productName" | "productPitch" | "productPromo" | "language">, link: string): string {
  if (!link) return "";
  const custom = t.productPromo?.commentText?.trim();
  if (custom) return custom.includes("{link}") ? custom.split("{link}").join(link) : `${custom}\n👉 ${link}`;
  const l = t.language.slice(0, 2).toLowerCase();
  const head = t.productPitch?.trim() || (l === "en" ? `Get ${t.productName}:` : l === "es" ? `Consigue ${t.productName}:` : `Conheça ${t.productName}:`);
  // a chamada falada costuma dizer "o link está na descrição": no comentário o link está logo abaixo
  const clean = head
    .replace(/(no |pelo )?link (que está |que esta )?na descri[çc][ãa]o/gi, "link aqui embaixo")
    .replace(/na descri[çc][ãa]o/gi, "aqui embaixo")
    .replace(/in the description( below)?/gi, "right below")
    .replace(/en la descripci[óo]n/gi, "aquí abajo")
    .trim();
  return `📌 ${clean}\n👉 ${link}`.slice(0, 800);
}

const fold = (x: string) =>
  x
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

/**
 * Cena da chamada do produto (Fase 13): a que o roteiro marcou (productCta) ou, em roteiros antigos, a que cita o
 * produto pelo nome (de preferência a que também fala do link/descrição). null = nenhuma.
 */
export function findProductScene(scenes: { id: string; narration: string; productCta?: boolean }[], productName: string): string | null {
  const marked = scenes.find((s) => s.productCta);
  if (marked) return marked.id;
  const name = fold(productName.trim());
  if (!name) return null;
  const words = name.split(/[^a-z0-9]+/).filter((w) => w.length >= 4);
  const mentions = (n: string) => n.includes(name) || (words.length >= 2 && words.filter((w) => n.includes(w)).length >= Math.ceil(words.length * 0.6));
  const hits = scenes.filter((s) => mentions(fold(s.narration)));
  if (!hits.length) return null;
  return (hits.find((s) => /(descri[cç]|link|enlace|lien)/.test(fold(s.narration))) ?? hits[0]).id;
}
