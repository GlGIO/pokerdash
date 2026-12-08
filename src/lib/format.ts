const brl = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const brl0 = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

/** R$ 1.091,50 */
export function money(value: number): string {
  return brl.format(value);
}

/** R$ 8.990 — sem centavos, para os cards de destaque. */
export function moneyShort(value: number): string {
  return brl0.format(value);
}

const monthsShort = [
  "jan", "fev", "mar", "abr", "mai", "jun",
  "jul", "ago", "set", "out", "nov", "dez",
];

/** "08 ago 2026" a partir de "2026-08-08" (sem fuso, parse manual). */
export function formatDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return `${String(d).padStart(2, "0")} ${monthsShort[m - 1]} ${y}`;
}

/** "ago/2026" */
export function monthLabel(iso: string): string {
  const [y, m] = iso.split("-").map(Number);
  return `${monthsShort[m - 1]}/${y}`;
}

/** Formata contagem de rebuy permitindo meio (0.5 → "½", 1.5 → "1½"). */
export function formatCount(count: number): string {
  const whole = Math.floor(count);
  const half = count - whole >= 0.5;
  if (whole === 0 && half) return "½";
  return half ? `${whole}½` : String(whole);
}

/**
 * Lê um valor digitado no celular, no jeito brasileiro ou não:
 * "50" → 50 · "50,5" → 50.5 · "1.000" → 1000 · "1.000,50" → 1000.5 · "50.5" → 50.5.
 * Aceita "R$" e espaços. Devolve `null` se não for um número ≥ 0 — quem chama
 * decide o que fazer (nunca vira 0 em silêncio).
 */
export function parseMoney(raw: string): number | null {
  const s = raw.replace(/r\$/i, "").replace(/\s+/g, "");
  if (s === "") return null;

  let normalized: string;
  if (s.includes(",")) {
    // vírgula = decimal; pontos são milhar
    if (!/^\d{1,3}(\.\d{3})*,\d+$|^\d+,\d+$/.test(s)) return null;
    normalized = s.replace(/\./g, "").replace(",", ".");
  } else if (/^\d{1,3}(\.\d{3})+$/.test(s)) {
    // só pontos em grupos de 3 → milhar ("1.000", "12.500")
    normalized = s.replace(/\./g, "");
  } else if (/^\d+(\.\d+)?$/.test(s)) {
    normalized = s; // "50" ou "50.5"
  } else {
    return null;
  }

  const n = Number(normalized);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

/** "3 títulos, 2 vices, 1 terceiro" — só o que existe. */
export function campaign(first: number, second: number, third: number): string {
  const parts: string[] = [];
  if (first) parts.push(`${first} ${first === 1 ? "título" : "títulos"}`);
  if (second) parts.push(`${second} ${second === 1 ? "vice" : "vices"}`);
  if (third) parts.push(`${third} ${third === 1 ? "terceiro" : "terceiros"}`);
  return parts.join(", ");
}
