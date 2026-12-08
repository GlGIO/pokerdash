import { useState } from "react";
import type { Tournament } from "../data/types";
import { money, formatDate, formatCount } from "../lib/format";
import { bountyEarnings } from "../lib/stats";
import { PotChart } from "./PotChart";

const ord: Record<number, string> = { 1: "1º", 2: "2º", 3: "3º" };

function LedgerRow({ t, highlight }: { t: Tournament; highlight?: string | null }) {
  const [open, setOpen] = useState(false);
  const winner = t.podium.find((p) => p.place === 1);
  const canOpen = t.podium.length > 0 || Boolean(t.note) || Boolean(t.rebuys) || Boolean(t.bounty);
  const heads = t.bounty
    ? [...bountyEarnings(t)].sort((a, b) => b[1].knockouts - a[1].knockouts || b[1].won - a[1].won)
    : [];

  return (
    <div className={`entry ${open ? "entry--open" : ""}${t.mainEvent ? " entry--main" : ""}`}>
      <button
        className="entry__row"
        onClick={() => canOpen && setOpen((v) => !v)}
        aria-expanded={open}
        disabled={!canOpen}
      >
        <span className="entry__num fig">{t.id}</span>
        <span className="entry__date fig">{formatDate(t.date)}</span>
        <span className="entry__pot fig">
          {t.pot != null ? (
            <>
              {t.potEstimated && <span className="entry__approx">≈ </span>}
              {money(t.pot)}
              {t.bounty && <span className="entry__bounty">+ {money(t.bounty.total)} cabeças</span>}
            </>
          ) : (
            <span className="entry__nd">—</span>
          )}
        </span>
        <span className="entry__winner">
          {t.mainEvent && <span className="entry__badge">🏆 Main Event</span>}
          {winner ? (
            winner.player
          ) : (
            <span className="entry__nd">sem resultado</span>
          )}
        </span>
        <span className={`entry__mark ${open ? "entry__mark--open" : ""}`} aria-hidden>
          {canOpen ? "+" : ""}
        </span>
      </button>

      {open && (
        <div className="entry__detail">
          <div className="entry__cols">
            <div className="entry__podium">
              <div className="entry__chips">
                <span className="tag">buy-in <b className="fig">{money(t.buyIn)}</b></span>
                {t.rebuy != null && (
                  <span className="tag">rebuy <b className="fig">{money(t.rebuy)}</b></span>
                )}
                {t.bounty && (
                  <span className="tag tag--bounty">
                    cabeça <b className="fig">{money(t.bounty.value)}</b>
                  </span>
                )}
              </div>
              {t.podium.length > 0 ? (
                <ol className="pod">
                  {t.podium.map((p) => (
                    <li
                      className={`pod__row pod__row--${p.place} ${
                        highlight && p.player === highlight ? "pod__row--hl" : ""
                      }`}
                      key={p.place}
                    >
                      <span className="pod__place">{ord[p.place]}</span>
                      <span className="pod__player">{p.player}</span>
                      <span className="pod__prize fig">
                        {p.prize != null ? (
                          money(p.prize)
                        ) : (
                          <span className="pod__note">{p.prizeNote}</span>
                        )}
                      </span>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="entry__empty">Jogo confirmado, resultado não registrado.</p>
              )}
              {t.note && <p className="entry__text">{t.note}</p>}
            </div>

            {t.bounty && heads.length > 0 && (
              <div className="entry__rebuys entry__heads">
                <div className="rebuy__head">
                  <span>Cabeças</span>
                  <span className="fig">
                    pote {money(t.pot ?? 0)} + cabeças {money(t.bounty.total)}
                  </span>
                </div>
                <ul className="rebuy__list">
                  {heads.map(([player, h]) => (
                    <li key={player}>
                      <span className="rebuy__player">
                        {player}
                        {winner?.player === player && <span className="heads__own"> 🏆</span>}
                      </span>
                      <span className="rebuy__dots" aria-hidden />
                      <span className="heads__ko fig">🎯{h.knockouts}</span>
                      <span className="rebuy__count fig">{money(h.won)}</span>
                    </li>
                  ))}
                </ul>
                <p className="heads__note">🏆 o campeão leva também a própria cabeça.</p>
              </div>
            )}

            {t.rebuys && (
              <div className="entry__rebuys">
                <div className="rebuy__head">
                  <span>
                    Rebuys{t.rebuys.partial ? " · lista parcial" : ""}
                  </span>
                  <span className="fig">
                    {formatCount(t.rebuys.totalCount)} × {money(t.rebuys.unit)} ={" "}
                    {money(t.rebuys.total)}
                  </span>
                </div>
                <ul className="rebuy__list">
                  {t.rebuys.entries.map((e) => (
                    <li key={e.player}>
                      <span className="rebuy__player">{e.player}</span>
                      <span className="rebuy__dots" aria-hidden />
                      <span className="rebuy__count fig">{formatCount(e.count)}×</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function Ledger({
  tournaments,
  selectedPlayer,
}: {
  tournaments: Tournament[];
  selectedPlayer: string | null;
}) {
  const inPlayer = (t: Tournament) =>
    !selectedPlayer || t.podium.some((p) => p.player === selectedPlayer);

  const list = [...tournaments]
    .filter(inPlayer)
    .sort((a, b) => b.date.localeCompare(a.date));

  const note = selectedPlayer
    ? `${list.length} ${list.length === 1 ? "torneio" : "torneios"} com ${selectedPlayer} no pódio.`
    : "Do mais recente ao primeiro. Abra um registro para ver pódio, rebuys e notas.";

  return (
    <section className="section" id="torneios">
      <div className="section__head">
        <span className="section__num">III</span>
        <div>
          <h2 className="section__title">Torneio a torneio</h2>
          <p className="section__note">{note}</p>
        </div>
      </div>

      {!selectedPlayer && <PotChart tournaments={tournaments} />}

      <div className="ledger">
        <div className="ledger__caption">
          <span>№</span>
          <span>Data</span>
          <span>Pote</span>
          <span>Campeão</span>
          <span aria-hidden />
        </div>
        {list.map((t) => (
          <LedgerRow key={t.id} t={t} highlight={selectedPlayer} />
        ))}
      </div>
    </section>
  );
}
