import { useState } from "react";
import type { Tournament } from "../data/types";
import { money, formatDate, formatCount } from "../lib/format";

const placeLabel: Record<number, string> = { 1: "1º", 2: "2º", 3: "3º" };

function PodiumRow({
  place,
  player,
  prize,
  prizeNote,
}: {
  place: number;
  player: string;
  prize: number | null;
  prizeNote?: string;
}) {
  return (
    <div className={`podium-row podium-row--${place}`}>
      <span className={`place place--${place}`}>{placeLabel[place]}</span>
      <span className="podium-player">{player}</span>
      <span className="podium-prize tnum">
        {prize != null ? money(prize) : <span className="podium-note">{prizeNote}</span>}
      </span>
    </div>
  );
}

function TournamentCard({ t }: { t: Tournament }) {
  const [open, setOpen] = useState(false);
  const hasDetail = Boolean(t.note || t.rebuys);

  return (
    <article className="tcard">
      <header className="tcard__head">
        <div className="tcard__id">#{t.id}</div>
        <div className="tcard__meta">
          <span className="tcard__date">{formatDate(t.date)}</span>
          <div className="chips">
            <span className="chip">buy-in {money(t.buyIn)}</span>
            {t.rebuy != null && <span className="chip">rebuy {money(t.rebuy)}</span>}
          </div>
        </div>
        <div className="tcard__pot">
          {t.pot != null ? (
            <>
              <span className="tcard__pot-value tnum">
                {t.potEstimated ? "≈ " : ""}
                {money(t.pot)}
              </span>
              <span className="tcard__pot-label">pote</span>
            </>
          ) : (
            <span className="tcard__pot-nd">sem valor</span>
          )}
        </div>
      </header>

      {t.podium.length > 0 ? (
        <div className="podium">
          {t.podium.map((p) => (
            <PodiumRow key={p.place} {...p} />
          ))}
        </div>
      ) : (
        <div className="podium podium--empty">Resultado não registrado</div>
      )}

      {hasDetail && (
        <>
          <button
            className="tcard__toggle"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
          >
            {open ? "Ocultar detalhes" : "Ver detalhes"}
            <span className={`caret ${open ? "caret--up" : ""}`} aria-hidden>
              ›
            </span>
          </button>

          {open && (
            <div className="tcard__detail">
              {t.note && <p className="tcard__note">{t.note}</p>}

              {t.rebuys && (
                <div className="rebuys">
                  <div className="rebuys__head">
                    <span>
                      Rebuys{t.rebuys.partial ? " (lista parcial)" : ""} ·{" "}
                      {formatCount(t.rebuys.totalCount)} × {money(t.rebuys.unit)}
                    </span>
                    <span className="tnum">{money(t.rebuys.total)}</span>
                  </div>
                  <ul className="rebuys__list">
                    {t.rebuys.entries.map((e) => (
                      <li key={e.player}>
                        <span className="rebuys__player">{e.player}</span>
                        <span className="rebuys__count tnum">
                          {formatCount(e.count)}× · {money(e.amount)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </article>
  );
}

export function Tournaments({ tournaments }: { tournaments: Tournament[] }) {
  // Mais recentes primeiro.
  const ordered = [...tournaments].sort((a, b) => b.date.localeCompare(a.date));

  return (
    <div className="panel">
      <div className="panel__head">
        <h2 className="panel__title">Torneio a torneio</h2>
        <p className="panel__hint">Do mais recente ao primeiro. Toque num card para ver rebuys e notas.</p>
      </div>
      <div className="tgrid">
        {ordered.map((t) => (
          <TournamentCard key={t.id} t={t} />
        ))}
      </div>
    </div>
  );
}
