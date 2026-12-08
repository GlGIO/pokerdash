import type { YearTrophies } from "../lib/stats";
import { campaign, formatDate, moneyShort } from "../lib/format";
import { Trophy } from "./Trophy";

/** Primeiro ano em que existe Main Event (antes disso, só troféu da temporada). */
const FIRST_MAIN_EVENT_YEAR = "2026";

function Plaque({
  kind,
  title,
  name,
  lines,
  empty,
  badge,
}: {
  kind: "season" | "main";
  title: string;
  name?: string;
  lines: string[];
  empty?: boolean;
  badge?: string;
}) {
  return (
    <article className={`plaque plaque--${kind}${empty ? " plaque--empty" : ""}`}>
      <Trophy empty={empty} size={52} />
      <div className="plaque__body">
        <span className="plaque__title">{title}</span>
        {name ? <span className="plaque__name">{name}</span> : <span className="plaque__open">em disputa</span>}
        {lines.map((l) => (
          <span className="plaque__line fig" key={l}>
            {l}
          </span>
        ))}
      </div>
      {badge && <span className="plaque__badge">{badge}</span>}
    </article>
  );
}

/**
 * Sala de troféus: uma prateleira por ano, sempre com todos os anos (não
 * depende do filtro de temporada).
 */
export function TrophyRoom({ years }: { years: YearTrophies[] }) {
  if (years.length === 0) return null;

  return (
    <section className="section" id="trofeus">
      <div className="section__head">
        <span className="section__num">II</span>
        <div>
          <h2 className="section__title">Sala de troféus</h2>
          <p className="section__note">
            Campeão da temporada (pontos 5/3/1) e vencedor do Main Event de fim de ano.
          </p>
        </div>
      </div>

      <div className="shelves">
        {years.map((y) => {
          const s = y.season;
          const m = y.mainEvent;
          const showMain = m != null || y.year >= FIRST_MAIN_EVENT_YEAR;
          return (
            <div className={`shelf${y.status === "open" ? " shelf--open" : ""}`} key={y.year}>
              <span className="shelf__year fig">{y.year}</span>
              <div className="shelf__plaques">
                {s ? (
                  <Plaque
                    kind="season"
                    title="Temporada"
                    name={s.players.join(" & ")}
                    lines={[`${s.points} pts · ${campaign(s.first, s.second, s.third)}`]}
                    badge={s.players.length > 1 ? "dividido" : undefined}
                  />
                ) : (
                  <Plaque kind="season" title="Temporada" lines={["fecha no Main Event"]} empty />
                )}
                {showMain &&
                  (m ? (
                    <Plaque
                      kind="main"
                      title="Main Event"
                      name={m.player}
                      lines={[
                        formatDate(m.date),
                        [
                          m.prize != null ? moneyShort(m.prize) : null,
                          m.knockouts > 0 ? `${m.knockouts} ${m.knockouts === 1 ? "cabeça" : "cabeças"}` : null,
                        ]
                          .filter(Boolean)
                          .join(" + "),
                      ].filter(Boolean)}
                    />
                  ) : (
                    <Plaque kind="main" title="Main Event" lines={["mesa final em dezembro"]} empty />
                  ))}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
