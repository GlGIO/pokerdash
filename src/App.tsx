import { useEffect, useMemo, useState } from "react";
import "./App.css";
import type { Tournament } from "./data/types";
import { fetchTournaments } from "./live/api";
import {
  computeRanking,
  computeTotals,
  computeRecords,
  seasonsOf,
  bySeason,
  seasonRace,
  trophies,
} from "./lib/stats";
import { todayLocal } from "./live/logic";
import { Masthead } from "./components/Masthead";
import { Controls } from "./components/Controls";
import { ChampionFeature } from "./components/ChampionFeature";
import { Leaderboard } from "./components/Leaderboard";
import { Ledger } from "./components/Ledger";
import { TrophyRoom } from "./components/TrophyRoom";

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
  const records = useMemo(() => computeRecords(filtered, ranking), [filtered, ranking]);
  const shelves = useMemo(() => trophies(all, todayLocal()), [all]);
  const race = useMemo(() => seasonRace(ranking), [ranking]);

  // Card de destaque: o ano filtrado; em "Todas", o troféu fechado mais recente.
  const featured =
    season === "all"
      ? (shelves.find((y) => y.status === "closed" && y.season) ?? null)
      : (shelves.find((y) => y.year === season) ?? null);
  const featuredYear = featured?.year ?? season;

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

        <ChampionFeature
          season={featuredYear}
          trophy={featured}
          race={season === "all" ? null : race}
          records={records}
        />
        <Leaderboard ranking={ranking} selected={player} onSelect={togglePlayer} />
        <TrophyRoom years={shelves} />
        <Ledger tournaments={filtered} selectedPlayer={player} />

        <footer className="colofon-foot">
          <span className="colofon-foot__suits" aria-hidden>
            ♠ ♥ ♦ ♣
          </span>
          <span>Pokerzinho</span>
        </footer>
      </div>
    </div>
  );
}
