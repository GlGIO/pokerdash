import type { RecordItem } from "../lib/stats";

// Provisório até a fase 5 (card da temporada).
type Champion = { player: string; prize: number | null; tournamentId: number; date: string; note?: string };
import { money, formatDate } from "../lib/format";

export function ChampionFeature({
  champion,
  records,
}: {
  champion: Champion | null;
  records: RecordItem[];
}) {
  return (
    <section className="feature" aria-label="Destaques">
      {champion && (
        <figure className="champ">
          <figcaption className="champ__label">Campeão em exercício</figcaption>
          <div className="champ__crown" aria-hidden>
            ♠
          </div>
          <p className="champ__name">{champion.player}</p>
          <p className="champ__line">
            {champion.prize != null && (
              <span className="fig champ__prize">{money(champion.prize)}</span>
            )}
            <span className="champ__ctx fig">
              Torneio {champion.tournamentId} · {formatDate(champion.date)}
            </span>
          </p>
          {champion.note && <p className="champ__note">{champion.note}</p>}
        </figure>
      )}

      <div className="records">
        <h2 className="records__title">Recordes do almanaque</h2>
        <ul className="records__list">
          {records.map((r) => (
            <li className="record" key={r.label}>
              <span className="record__label">{r.label}</span>
              <span className={`record__headline ${r.numeric ? "fig" : "record__name"}`}>
                {r.headline}
              </span>
              <span className="record__sub">{r.sub}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
