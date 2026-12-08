import type { Tournament } from "../data/types";
import { money, moneyShort } from "../lib/format";

export function PotChart({ tournaments }: { tournaments: Tournament[] }) {
  const chrono = [...tournaments].sort((a, b) => a.date.localeCompare(b.date));
  const withPot = chrono.filter((t) => t.pot != null);
  if (withPot.length < 2) return null;

  // Altura = pote + cabeças; a parte das cabeças fica empilhada no topo.
  const total = (t: Tournament) => (t.pot ?? 0) + (t.bounty?.total ?? 0);
  const maxPot = Math.max(...withPot.map(total));
  const maxId = withPot.reduce((m, t) => (total(t) > total(m) ? t : m), withPot[0]).id;
  const hasBounty = withPot.some((t) => t.bounty);

  return (
    <figure className="chart">
      <figcaption className="chart__cap">
        <span className="chart__title">As boladas ao longo do tempo</span>
        <span className="chart__unit">pote por torneio</span>
      </figcaption>

      <div className="chart__plot" role="img" aria-label="Gráfico de barras do pote de cada torneio ao longo do tempo">
        {chrono.map((t, i) => {
          const prevYear = i > 0 ? chrono[i - 1].date.slice(0, 4) : "";
          const year = t.date.slice(0, 4);
          const isYearStart = year !== prevYear;
          const h = t.pot != null ? Math.max(3, (total(t) / maxPot) * 100) : 0;
          const headsPct = t.bounty && total(t) > 0 ? (t.bounty.total / total(t)) * 100 : 0;
          const isMax = t.id === maxId;

          return (
            <div className="bar" key={t.id}>
              {isMax && t.pot != null && (
                <span className="bar__peak fig">{moneyShort(total(t))}</span>
              )}
              {t.pot != null ? (
                <span
                  className={`bar__fill ${t.potEstimated ? "bar__fill--est" : ""} ${
                    isMax ? "bar__fill--peak" : ""
                  }`}
                  style={{ height: `${h}%` }}
                >
                  {headsPct > 0 && (
                    <span className="bar__heads" style={{ height: `${headsPct}%` }} />
                  )}
                </span>
              ) : (
                <span className="bar__missing" />
              )}
              <span className="bar__tip">
                <b className="fig">
                  {t.pot != null
                    ? `${t.potEstimated ? "≈ " : ""}${money(t.pot)}`
                    : "sem valor"}
                  {t.bounty && ` + ${money(t.bounty.total)} cabeças`}
                </b>
                Torneio {t.id} · {t.date.split("-").reverse().join("/")}
              </span>
              {isYearStart && <span className="bar__year fig">{year}</span>}
            </div>
          );
        })}
      </div>
      <p className="chart__foot">
        <span className="chart__swatch chart__swatch--est" aria-hidden /> pote estimado ·
        {hasBounty && (
          <>
            {" "}
            <span className="chart__swatch chart__swatch--heads" aria-hidden /> cabeças ·{" "}
          </>
        )}
        buy-ins que foram de R$ 20 a R$ 100
      </p>
    </figure>
  );
}
