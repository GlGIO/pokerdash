import type { Totals } from "../lib/stats";
import { moneyShort, monthLabel } from "../lib/format";

export function StatCards({ totals }: { totals: Totals }) {
  const period =
    totals.firstDate && totals.lastDate
      ? `${monthLabel(totals.firstDate)} – ${monthLabel(totals.lastDate)}`
      : "";

  const cards = [
    { label: "Torneios", value: String(totals.tournaments), sub: period },
    { label: "Movimentado", value: moneyShort(totals.moved), sub: "em potes" },
    { label: "Em prêmios", value: moneyShort(totals.prizes), sub: "distribuídos" },
    { label: "No pódio", value: String(totals.podiumPlayers), sub: "jogadores distintos" },
  ];

  return (
    <section className="stats" aria-label="Resumo">
      {cards.map((c) => (
        <div className="stat" key={c.label}>
          <div className="stat__label">{c.label}</div>
          <div className="stat__value tnum">{c.value}</div>
          <div className="stat__sub">{c.sub}</div>
        </div>
      ))}
    </section>
  );
}
