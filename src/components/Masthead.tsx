import type { Totals } from "../lib/stats";
import { moneyShort } from "../lib/format";

export function Masthead({ totals }: { totals: Totals }) {
  return (
    <header className="mast">
      <div className="mast__eyebrow">
        <span className="mast__heart" aria-hidden>
          ♥
        </span>
        <span>Almanaque do clube</span>
      </div>

      <h1 className="mast__title">Pokerzinho</h1>

      <dl className="colophon">
        <div className="colophon__item">
          <dt>Torneios</dt>
          <dd className="fig">{totals.tournaments}</dd>
        </div>
        <div className="colophon__item">
          <dt>Distribuído</dt>
          <dd className="fig">{moneyShort(totals.distributed)}</dd>
        </div>
        <div className="colophon__item">
          <dt>Campeões</dt>
          <dd className="fig">{totals.champions}</dd>
        </div>
        <div className="colophon__item">
          <dt>No pódio</dt>
          <dd className="fig">{totals.podiumPlayers}</dd>
        </div>
      </dl>
    </header>
  );
}
