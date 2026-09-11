import { useEffect, useMemo, useState } from "react";
import "./App.css";
import type { Tournament } from "./data/types";
import { fetchTournaments } from "./live/api";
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
  // Torneios agora moram no Neon; buscamos pela API na montagem.
  const [tournaments, setTournaments] = useState<Tournament[] | null>(null);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    fetchTournaments()
      .then(setTournaments)
      .catch(() => setLoadError(true));
  }, []);

  const all = useMemo(() => tournaments ?? [], [tournaments]);
  const seasons = useMemo(() => seasonsOf(all), [all]);

  // Temporada corrente (ano atual) por padrão; se ainda não houve torneio neste
  // ano, cai para "Todas". `null` = automático (segue os dados sem effect).
  const autoSeason = useMemo(() => {
    const year = String(new Date().getFullYear());
    return seasons.includes(year) ? year : "all";
  }, [seasons]);
  const [seasonChoice, setSeasonChoice] = useState<string | null>(null);
  const season = seasonChoice ?? autoSeason;
  const [player, setPlayer] = useState<string | null>(null);

  const filtered = useMemo(() => bySeason(all, season), [all, season]);

  const ranking = useMemo(() => computeRanking(filtered), [filtered]);
  const totals = useMemo(() => computeTotals(filtered), [filtered]);
  const champion = useMemo(() => reigningChampion(filtered), [filtered]);
  const records = useMemo(() => computeRecords(filtered, ranking), [filtered, ranking]);

  function toggleSeason(s: string) {
    setSeasonChoice(s); // escolha manual manda
    setPlayer(null); // troca de temporada limpa o recorte de jogador
  }

  function togglePlayer(p: string) {
    setPlayer((cur) => (cur === p ? null : p));
    document.getElementById("torneios")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  if (tournaments === null) {
    return (
      <div className="almanac">
        <div className="wrap">
          <p className="almanac__loading">
            {loadError ? "Não foi possível carregar os torneios." : "Carregando o almanaque…"}
          </p>
        </div>
      </div>
    );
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
