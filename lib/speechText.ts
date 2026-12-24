// Texto ESCRITO → texto FALADO (pt-BR), para as vozes do Estúdio: "1.200 km" → "mil e duzentos quilômetros".
// Regra das skills de voz (docs/PESQUISA-VOZ.md): modelo de voz erra número, símbolo, sigla e abreviação; normalize ANTES.
// Devolve um par por palavra escrita, assim o tempo da fala volta para a palavra certa na legenda.
export type SpeechToken = { w: string; s: string };

const U = ["zero", "um", "dois", "três", "quatro", "cinco", "seis", "sete", "oito", "nove", "dez", "onze", "doze", "treze", "quatorze", "quinze", "dezesseis", "dezessete", "dezoito", "dezenove"];
const D = ["", "", "vinte", "trinta", "quarenta", "cinquenta", "sessenta", "setenta", "oitenta", "noventa"];
const C = ["", "cento", "duzentos", "trezentos", "quatrocentos", "quinhentos", "seiscentos", "setecentos", "oitocentos", "novecentos"];

function below1000(n: number, fem: boolean): string {
  if (n === 100) return "cem";
  const parts: string[] = [];
  const c = Math.floor(n / 100);
  if (c) parts.push(fem && c > 1 ? C[c].replace(/os$/, "as") : C[c]);
  const r = n % 100;
  const unit = (x: number) => (fem && x === 1 ? "uma" : fem && x === 2 ? "duas" : U[x]);
  if (r && r < 20) parts.push(unit(r));
  else if (r) parts.push(D[Math.floor(r / 10)], ...(r % 10 ? [unit(r % 10)] : []));
  return parts.join(" e ");
}

/** Inteiro por extenso (até trilhões). fem = concorda com palavra feminina ("duas mil pessoas"). */
export function numberToWords(n: number, fem = false): string {
  if (!Number.isSafeInteger(n) || Math.abs(n) >= 1e15) return String(n).split("").map((d) => U[Number(d)] ?? d).join(" ");
  if (n < 0) return `menos ${numberToWords(-n, fem)}`;
  if (n === 0) return "zero";
  const scales: [number, string, string][] = [[1e12, "trilhão", "trilhões"], [1e9, "bilhão", "bilhões"], [1e6, "milhão", "milhões"]];
  const groups: { text: string; value: number }[] = [];
  let rest = n;
  for (const [v, one, many] of scales) {
    const q = Math.floor(rest / v);
    if (q) groups.push({ text: `${below1000(q, false)} ${q === 1 ? one : many}`, value: q });
    rest %= v;
  }
  const th = Math.floor(rest / 1000);
  if (th) groups.push({ text: th === 1 ? "mil" : `${below1000(th, fem)} mil`, value: th });
  rest %= 1000;
  if (rest) groups.push({ text: below1000(rest, fem), value: rest });
  return groups.reduce((acc, g, i) => {
    if (!i) return g.text;
    const last = i === groups.length - 1;
    return `${acc}${last && (g.value < 100 || g.value % 100 === 0) ? " e " : " "}${g.text}`;
  }, "");
}

const ORD_U = ["", "primeiro", "segundo", "terceiro", "quarto", "quinto", "sexto", "sétimo", "oitavo", "nono"];
const ORD_D = ["", "décimo", "vigésimo", "trigésimo", "quadragésimo", "quinquagésimo", "sexagésimo", "septuagésimo", "octogésimo", "nonagésimo"];
export function ordinalToWords(n: number, fem = false): string {
  if (n < 1 || n > 99) return numberToWords(n, fem);
  const t = [ORD_D[Math.floor(n / 10)], ORD_U[n % 10]].filter(Boolean).join(" ");
  return fem ? t.replace(/o\b/g, "a") : t;
}

const ROMAN: Record<string, number> = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 };
export function romanToNumber(s: string): number | null {
  if (!/^(?=[IVXLCDM])M{0,3}(CM|CD|D?C{0,3})(XC|XL|L?X{0,3})(IX|IV|V?I{0,3})$/.test(s)) return null;
  return [...s].reduce((a, c, i) => a + (ROMAN[c] < (ROMAN[s[i + 1]] ?? 0) ? -ROMAN[c] : ROMAN[c]), 0);
}

const UNITS: Record<string, [string, string, boolean?]> = {
  km: ["quilômetro", "quilômetros"], m: ["metro", "metros"], cm: ["centímetro", "centímetros"], mm: ["milímetro", "milímetros"],
  kg: ["quilo", "quilos"], g: ["grama", "gramas"], mg: ["miligrama", "miligramas"], t: ["tonelada", "toneladas", true],
  l: ["litro", "litros"], ml: ["mililitro", "mililitros"], h: ["hora", "horas", true], min: ["minuto", "minutos"], s: ["segundo", "segundos"],
  "km/h": ["quilômetro por hora", "quilômetros por hora"], "m/s": ["metro por segundo", "metros por segundo"],
  "m²": ["metro quadrado", "metros quadrados"], "km²": ["quilômetro quadrado", "quilômetros quadrados"], "m³": ["metro cúbico", "metros cúbicos"],
  "°c": ["grau Celsius", "graus Celsius"], "ºc": ["grau Celsius", "graus Celsius"], "°": ["grau", "graus"], "%": ["por cento", "por cento"],
};
const ABBR: Record<string, string> = {
  "dr.": "doutor", "dra.": "doutora", "sr.": "senhor", "sra.": "senhora", "prof.": "professor", "profa.": "professora", "etc.": "etcétera.",
  "nº": "número", "n.º": "número", "av.": "avenida", "séc.": "século", "aprox.": "aproximadamente", "vs.": "contra", "vs": "contra", "&": "e", "+": "mais", "=": "igual a", "a.c.": "antes de Cristo", "d.c.": "depois de Cristo",
};
const LETTERS: Record<string, string> = {
  A: "á", B: "bê", C: "cê", D: "dê", E: "é", F: "éfe", G: "gê", H: "agá", I: "í", J: "jota", K: "cá", L: "éle", M: "ême", N: "êne", O: "ó", P: "pê", Q: "quê", R: "érre", S: "ésse", T: "tê", U: "u", V: "vê", W: "dábliu", X: "xis", Y: "ípsilon", Z: "zê",
};
const SPELLED = new Set(["FBI", "CIA", "EUA", "DNA", "RNA", "TV", "KGB", "BBC", "CNN", "GPS", "USB", "ETA", "IRA", "IA", "OMS", "CEO", "URSS", "SUV", "MIT", "ISS", "EUA"]);

/** O substantivo contado é feminino? (só pesa em 1, 2, 200, 300…) */
function feminine(next: string | undefined): boolean {
  const w = (next ?? "").toLowerCase().replace(/[^\p{L}]/gu, "");
  if (!w) return false;
  if (/^(vezes|mulheres|noites|partes|cidades|mortes|mães|árvores|naves|páginas|pontes|crianças|nações|regiões|versões|milhas)$/.test(w)) return true;
  if (/(dade|dades|ção|ções|gem|gens)$/.test(w)) return true;
  if (/^(dias|mapas|planetas|problemas|sistemas|programas|gramas|quilogramas|atletas|astronautas|cinemas|temas|poemas|fantasmas|motoristas|cientistas)$/.test(w)) return false;
  return /as?$/.test(w);
}

const TRAIL = /[.,!?;:…)\]"”'’]+$/;
const LEAD = /^[("“'‘[]+/;

function spokenNumber(raw: string, next: string | undefined): string | null {
  const fem = feminine(next);
  if (/^\d{1,3}(\.\d{3})+$/.test(raw)) return numberToWords(Number(raw.replace(/\./g, "")), fem);
  if (/^\d+$/.test(raw)) return raw.length > 1 && raw.startsWith("0") ? [...raw].map((d) => U[Number(d)]).join(" ") : numberToWords(Number(raw), fem);
  const dec = /^(\d{1,3}(?:\.\d{3})*|\d+),(\d+)$/.exec(raw);
  if (dec) {
    const frac = dec[2];
    const tail = frac.startsWith("0") ? [...frac].map((d) => U[Number(d)]).join(" ") : numberToWords(Number(frac));
    return `${numberToWords(Number(dec[1].replace(/\./g, "")))} vírgula ${tail}`;
  }
  return null;
}

function hourWords(h: number, m: number): string {
  const hh = `${numberToWords(h, true)} ${h === 1 ? "hora" : "horas"}`;
  return m ? `${numberToWords(h, true)} e ${numberToWords(m)}` : hh;
}

function speakToken(tok: string, prev: string | undefined, next: string | undefined): string {
  const low = tok.toLowerCase();
  if (ABBR[low]) return ABBR[low];
  if (/^[—–-]+$/.test(tok)) return ","; // travessão solto = pausa
  const lead = LEAD.exec(tok)?.[0] ?? "";
  let core = tok.slice(lead.length);
  let trail = TRAIL.exec(core)?.[0] ?? "";
  core = core.slice(0, core.length - trail.length);
  if (ABBR[(core + ".").toLowerCase()] && trail.startsWith(".")) return ABBR[(core + ".").toLowerCase()] + trail.slice(1).replace(/["”'’)\]]/g, "");
  trail = trail.replace(/["”'’)\]]/g, "");
  const end = (s: string) => s + trail;

  const money = /^(R\$|US\$|\$|€|£)(\d[\d.,]*)$/.exec(core);
  if (money) {
    const v = spokenNumber(money[2], undefined);
    const cur = { "R$": "reais", "US$": "dólares", $: "dólares", "€": "euros", "£": "libras" }[money[1]] ?? "";
    const cents = /^([\d.]+),(\d{2})$/.exec(money[2]);
    if (cents) return end(`${numberToWords(Number(cents[1].replace(/\./g, "")))} ${cur}${Number(cents[2]) ? ` e ${numberToWords(Number(cents[2]))} centavos` : ""}`);
    // "R$5 milhões" → "cinco milhões de reais": a moeda vai para depois da escala (ver joinMoney)
    if (v) return /^(mil|milh|bilh|trilh)/i.test(next ?? "") ? end(v) : end(`${v} ${cur}`);
  }
  const time = /^(\d{1,2})(?::|h)(\d{2})?$/i.exec(core);
  if (time && Number(time[1]) < 25 && Number(time[2] ?? 0) < 60) return end(hourWords(Number(time[1]), Number(time[2] ?? 0)));
  const ord = /^(\d{1,2})([ºª°])$/.exec(core);
  if (ord && ord[2] !== "°") return end(ordinalToWords(Number(ord[1]), ord[2] === "ª"));
  const unit = /^(-?)(\d[\d.,]*)(km\/h|m\/s|km²|m²|m³|km|cm|mm|kg|mg|ml|min|°C|ºC|°|%|m|g|t|l|h|s)$/i.exec(core);
  if (unit) {
    const u = UNITS[unit[3].toLowerCase()];
    const v = spokenNumber(unit[2], u[2] ? "horas" : undefined);
    if (v) return end(`${unit[1] ? "menos " : ""}${v} ${unit[2] === "1" ? u[0] : u[1]}`);
  }
  const range = /^(\d[\d.]*)[-–](\d[\d.]*)$/.exec(core);
  if (range) {
    const a = spokenNumber(range[1], next);
    const b = spokenNumber(range[2], next);
    if (a && b) return end(`${a} a ${b}`);
  }
  const num = spokenNumber(core, next);
  if (num) return end(num);
  // "120 km": a unidade solta depois de número
  if (prev && /\d$/.test(prev) && UNITS[core.toLowerCase()] && core.toLowerCase() !== "s") return end(UNITS[core.toLowerCase()][prev === "1" ? 0 : 1]);
  if (/^[IVXLCDM]+$/.test(core)) {
    const n = romanToNumber(core);
    const p = (prev ?? "").toLowerCase();
    if (n && /^(século|séculos|capítulo|parte|volume|guerra)$/.test(p)) return end(numberToWords(n));
    if (n && core.length > 1 && /^\p{Lu}/u.test(prev ?? "")) return end(n <= 10 ? ordinalToWords(n, /a$/.test(p)) : numberToWords(n)); // Dom Pedro II
  }
  if (/^\p{Lu}{2,5}$/u.test(core) && (SPELLED.has(core) || !/[AEIOU]/.test(core))) return end([...core].map((c) => LETTERS[c] ?? c).join(" "));
  // PALAVRA EM MAIÚSCULAS (ênfase na legenda): o modelo soletraria
  if (/^\p{Lu}{3,}$/u.test(core) && /[AEIOUÁÉÍÓÚÂÊÔÃÕ]/.test(core)) return end(core.toLowerCase());
  return end(core.replace(/["“”*_#]/g, "").replace(/[—–]/g, ", "));
}

/** Palavras do texto com a forma falada de cada uma. Fora do português, a fala é o próprio texto. */
export function speechTokens(text: string, language = "pt-BR"): SpeechToken[] {
  const raw = text.replace(/(R\$|US\$)\s+(?=\d)/g, "$1").split(/\s+/).filter(Boolean);
  if (!language.toLowerCase().startsWith("pt")) return raw.map((w) => ({ w, s: w }));
  const out: SpeechToken[] = [];
  let currency = "";
  raw.forEach((w, i) => {
    let s = speakToken(w, raw[i - 1], raw[i + 1]);
    const m = /^(R\$|US\$|€|£|\$)\d/.exec(w);
    if (m && /^(mil|milh|bilh|trilh)/i.test(raw[i + 1] ?? "")) currency = { "R$": "reais", "US$": "dólares", $: "dólares", "€": "euros", "£": "libras" }[m[1]] ?? "";
    else if (currency) {
      const p = TRAIL.exec(s)?.[0] ?? "";
      s = `${s.slice(0, s.length - p.length)} ${/^mil\b/i.test(w) ? "" : "de "}${currency}${p}`;
      currency = "";
    }
    out.push({ w, s });
  });
  return out;
}

export const speechText = (text: string, language = "pt-BR") =>
  speechTokens(text, language).map((t) => t.s).filter(Boolean).join(" ").replace(/\s+([,.!?;:…])/g, "$1").replace(/,\s*,/g, ",").trim();
