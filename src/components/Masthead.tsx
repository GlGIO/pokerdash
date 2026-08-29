import type { Totals } from "../lib/stats";
import { moneyShort } from "../lib/format";

export function Masthead({ totals }: { totals: Totals }) {
  const y1 = totals.firstDate.slice(0, 4);
  const y2 = totals.lastDate.slice(0, 4);
  const edition = y1 === y2 ? y1 : `${y1}–${y2}`;

  return (
    <header className="mast">
      <div className="mast__eyebrow">
        <span className="mast__heart" aria-hidden>
          ♥
        </span>
        <span>Almanaque do clube</span>
        <span className="mast__sep" aria-hidden>
          ·
        </span>
        <span className="fig">Edição {edition}</span>
      </div>

      <h1 className="mast__title">Pokerzinho</h1>

      <p className="mast__dek">
        O registro dos torneios caseiros do grupo — cada bolada, cada rebuy e cada
        campeão, reconstruído das conversas.
      </p>

      <dl className="colophon">
        <div className="colophon__item">
          <dt>Torneios</dt>
          <dd className="fig">{totals.tournaments}</dd>
        </div>
        <div className="colophon__item">
          <dt>Movimentado</dt>
          <dd className="fig">{moneyShort(totals.moved)}</dd>
        </div>
        <div className="colophon__item">
          <dt>Em prêmios</dt>
          <dd className="fig">{moneyShort(totals.prizes)}</dd>
        </div>
        <div className="colophon__item">
          <dt>No pódio</dt>
          <dd className="fig">{totals.podiumPlayers}</dd>
        </div>
      </dl>
    </header>
  );
}
