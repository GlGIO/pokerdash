import type { PlayerRank } from "../lib/stats";
import { money } from "../lib/format";

function dash(n: number) {
  return n === 0 ? <span className="dash">—</span> : n;
}

export function Ranking({ ranking }: { ranking: PlayerRank[] }) {
  return (
    <div className="panel">
      <div className="panel__head">
        <h2 className="panel__title">Ranking geral</h2>
        <p className="panel__hint">
          Ordenado por títulos, depois vices, depois terceiros lugares.
        </p>
      </div>

      <div className="table-scroll">
        <table className="rank">
          <thead>
            <tr>
              <th className="col-rank">#</th>
              <th className="col-player">Jogador</th>
              <th className="col-num" title="1º lugares">1º</th>
              <th className="col-num" title="2º lugares">2º</th>
              <th className="col-num" title="3º lugares">3º</th>
              <th className="col-num">Pódios</th>
              <th className="col-money">Total ganho</th>
            </tr>
          </thead>
          <tbody>
            {ranking.map((r) => (
              <tr key={r.player} className={r.rank <= 3 ? `top top--${r.rank}` : ""}>
                <td className="col-rank">
                  <span className={`badge badge--${r.rank <= 3 ? r.rank : "flat"}`}>
                    {r.rank}
                  </span>
                </td>
                <td className="col-player">{r.player}</td>
                <td className="col-num tnum">{dash(r.first)}</td>
                <td className="col-num tnum">{dash(r.second)}</td>
                <td className="col-num tnum">{dash(r.third)}</td>
                <td className="col-num tnum strong">{r.podiums}</td>
                <td className="col-money tnum">
                  {r.totalWon > 0 ? money(r.totalWon) : <span className="dash">—</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
