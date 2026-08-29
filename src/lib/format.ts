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
