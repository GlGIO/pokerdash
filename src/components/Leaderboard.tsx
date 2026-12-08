import type { PlayerRank } from "../lib/stats";
import { money } from "../lib/format";

/** Divisão do prêmio total para o tooltip. */
function earnTitle(r: PlayerRank): string {
  if (r.bountyWon === 0) return `${money(r.podiumWon)} em pódios`;
  return `${money(r.podiumWon)} em pódios + ${money(r.bountyWon)} em cabeças (${r.knockouts} eliminações)`;
}

function Pips({ first, second, third }: { first: number; second: number; third: number }) {
  const pips: string[] = [
    ...Array(first).fill("first"),
    ...Array(second).fill("second"),
    ...Array(third).fill("third"),
  ];
  return (
    <span className="pips" aria-hidden>
      {pips.map((k, i) => (
        <span key={i} className={`pip pip--${k}`} />
      ))}
    </span>
  );
}

export function Leaderboard({
  ranking,
  selected,
  onSelect,
}: {
  ranking: PlayerRank[];
  selected: string | null;
  onSelect: (player: string) => void;
}) {
  const maxWon = Math.max(1, ...ranking.map((r) => r.totalWon));

  return (
    <section className="section" id="classificacao">
      <div className="section__head">
        <span className="section__num">I</span>
        <div>
          <h2 className="section__title">Classificação geral</h2>
          <p className="section__note">
            Pontos: 5 por título, 3 por vice, 1 por 3º. Empate se decide no prêmio total
            (pódio + cabeças). Toque num nome para ver só os torneios da pessoa.
          </p>
        </div>
      </div>

      <div className="lb__legend" aria-hidden>
        <span className="lb__key"><i className="pip pip--first" /> Título</span>
        <span className="lb__key"><i className="pip pip--second" /> Vice</span>
        <span className="lb__key"><i className="pip pip--third" /> 3º lugar</span>
      </div>

      <ol className="lb">
        {ranking.map((r) => {
          const isSel = selected === r.player;
          const pct = r.totalWon > 0 ? Math.max(4, (r.totalWon / maxWon) * 100) : 0;
          return (
            <li
              key={r.player}
              className={`lb__row ${r.rank === 1 ? "lb__row--champ" : ""} ${
                isSel ? "lb__row--sel" : ""
              }`}
            >
              <span className="lb__pos fig">{r.rank}</span>

              <button
                className="lb__id"
                onClick={() => onSelect(r.player)}
                aria-pressed={isSel}
                title={`${r.first} títulos · ${r.second} vices · ${r.third} terceiros`}
              >
                <span className="lb__name">{r.player}</span>
                <span className="lb__meta">
                  <Pips first={r.first} second={r.second} third={r.third} />
                  <span className="lb__podiums fig">
                    {r.podiums} {r.podiums === 1 ? "pódio" : "pódios"}
                    {r.knockouts > 0 && <> · 🎯{r.knockouts}</>}
                  </span>
                </span>
              </button>

              <span className="lb__pts">
                <b className="fig">{r.points}</b>
                <span>pts</span>
              </span>

              <span className="lb__earn" title={earnTitle(r)}>
                <span className="lb__bar" style={{ width: `${pct}%` }} aria-hidden />
                <span className="lb__value fig">
                  {r.totalWon > 0
                    ? money(r.totalWon)
                    : <span className="lb__zero">sem prêmio</span>}
                </span>
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
