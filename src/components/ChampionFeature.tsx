import type { RecordItem, SeasonRace, YearTrophies } from "../lib/stats";
import { campaign, moneyShort } from "../lib/format";
import { Trophy } from "./Trophy";

const joinNames = (names: string[]) =>
  names.length <= 1 ? names[0] ?? "" : `${names.slice(0, -1).join(", ")} e ${names.at(-1)}`;

/**
 * Card de destaque da temporada:
 * - temporada aberta → corrida (líder, pontos, vantagem);
 * - temporada fechada → campeão do ano com troféu (co-campeões, se empate).
 */
function SeasonCard({ year, trophy, race }: { year: string; trophy: YearTrophies | null; race: SeasonRace | null }) {
  const champ = trophy?.status === "closed" ? trophy.season : null;

  if (champ) {
    const shared = champ.players.length > 1;
    return (
      <figure className="champ champ--crowned">
        <figcaption className="champ__label">
          {shared ? `Co-campeões de ${year}` : `Campeão de ${year}`}
        </figcaption>
        <div className="champ__trophy">
          <Trophy size={56} />
        </div>
        <p className={`champ__name${shared ? " champ__name--shared" : ""}`}>{joinNames(champ.players)}</p>
        <p className="champ__line">
          <span className="champ__pts fig">{champ.points} pts</span>
          <span className="champ__ctx">{campaign(champ.first, champ.second, champ.third)}</span>
        </p>
        {shared && (
          <p className="champ__note">
            Empate em pontos e em prêmio — o troféu de {year} é dividido.
          </p>
        )}
      </figure>
    );
  }

  if (!race) return null;
  const tied = race.leaders.length > 1;
  const lead = race.leaders[0];
  return (
    <figure className="champ">
      <figcaption className="champ__label">Corrida {year}</figcaption>
      <div className="champ__crown" aria-hidden>
        ♠
      </div>
      <p className={`champ__name${tied ? " champ__name--shared" : ""}`}>
        {joinNames(race.leaders.map((l) => l.player))}
      </p>
      <p className="champ__line">
        <span className="champ__pts fig">{lead.points} pts</span>
        <span className="champ__ctx">
          {tied
            ? "empatados na liderança"
            : race.chaser
              ? `${race.gap} à frente de ${race.chaser.player}`
              : "sozinho na frente"}
        </span>
      </p>
      <p className="champ__note">
        5 pts por título, 3 por vice, 1 por 3º. Empate: prêmio total
        {lead.totalWon > 0 ? ` (${tied ? "" : `${lead.player}: `}${moneyShort(lead.totalWon)})` : ""}.
      </p>
    </figure>
  );
}

export function ChampionFeature({
  season,
  trophy,
  race,
  records,
}: {
  /** Ano mostrado no card (o filtro, ou o ano do último troféu em "Todas"). */
  season: string;
  trophy: YearTrophies | null;
  race: SeasonRace | null;
  records: RecordItem[];
}) {
  return (
    <section className="feature" aria-label="Destaques">
      <SeasonCard year={season} trophy={trophy} race={race} />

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
