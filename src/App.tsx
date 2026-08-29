import { useMemo, useState } from "react";
import "./App.css";
import { tournaments } from "./data/tournaments";
import {
  computeRanking,
  computeTotals,
  computeRecords,
  reigningChampion,
  seasonsOf,
  bySeason,
} from "./lib/stats";
import { Masthead } from "./components/Masthead";
import { Controls } from "./components/Controls";
import { ChampionFeature } from "./components/ChampionFeature";
import { Leaderboard } from "./components/Leaderboard";
import { Ledger } from "./components/Ledger";
import { Notes } from "./components/Notes";

export default function App() {
  const seasons = useMemo(() => seasonsOf(tournaments), []);

  // Padrão: a temporada corrente (ano atual). Se ainda não houve torneio neste
  // ano, cai para "Todas" para não abrir vazio.
  const [season, setSeason] = useState<string>(() => {
    const year = String(new Date().getFullYear());
    return seasons.includes(year) ? year : "all";
  });
  const [player, setPlayer] = useState<string | null>(null);
  const filtered = useMemo(() => bySeason(tournaments, season), [season]);

  const ranking = useMemo(() => computeRanking(filtered), [filtered]);
  const totals = useMemo(() => computeTotals(filtered), [filtered]);
  const champion = useMemo(() => reigningChampion(filtered), [filtered]);
  const records = useMemo(() => computeRecords(filtered, ranking), [filtered, ranking]);

  function toggleSeason(s: string) {
    setSeason(s);
    setPlayer(null); // troca de temporada limpa o recorte de jogador
  }

  function togglePlayer(p: string) {
    setPlayer((cur) => (cur === p ? null : p));
    document.getElementById("torneios")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <div className="almanac">
      <div className="wrap">
        <Masthead totals={totals} />

        <Controls
          seasons={seasons}
          season={season}
          onSeason={toggleSeason}
          selectedPlayer={player}
          onClearPlayer={() => setPlayer(null)}
        />

        <ChampionFeature champion={champion} records={records} />
        <Leaderboard ranking={ranking} selected={player} onSelect={togglePlayer} />
        <Ledger tournaments={filtered} selectedPlayer={player} />
        <Notes />

        <footer className="colofon-foot">
          <span className="colofon-foot__suits" aria-hidden>
            ♠ ♥ ♦ ♣
          </span>
          <span>Apurado das mensagens do grupo · Pokerzinho</span>
        </footer>
      </div>
    </div>
  );
}
