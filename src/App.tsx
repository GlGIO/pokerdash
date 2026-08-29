import { useMemo, useState } from "react";
import "./App.css";
import { tournaments } from "./data/tournaments";
import { computeRanking, computeTotals } from "./lib/stats";
import { StatCards } from "./components/StatCards";
import { Ranking } from "./components/Ranking";
import { Tournaments } from "./components/Tournaments";
import { Methodology } from "./components/Methodology";

type Tab = "ranking" | "torneios";

export default function App() {
  const [tab, setTab] = useState<Tab>("ranking");

  const ranking = useMemo(() => computeRanking(tournaments), []);
  const totals = useMemo(() => computeTotals(tournaments), []);

  return (
    <div className="page">
      <header className="masthead">
        <div className="container masthead__inner">
          <div className="brand">
            <span className="brand__suits" aria-hidden>
              <span className="s-red">♥</span>
              <span>♠</span>
              <span className="s-red">♦</span>
              <span>♣</span>
            </span>
            <h1 className="brand__name">Pokerzinho</h1>
          </div>
          <p className="masthead__tag">Ranking e histórico dos torneios do grupo</p>
        </div>
      </header>

      <main className="container">
        <StatCards totals={totals} />

        <div className="segmented" role="tablist" aria-label="Seções">
          <button
            role="tab"
            aria-selected={tab === "ranking"}
            className={`seg ${tab === "ranking" ? "seg--on" : ""}`}
            onClick={() => setTab("ranking")}
          >
            Ranking
          </button>
          <button
            role="tab"
            aria-selected={tab === "torneios"}
            className={`seg ${tab === "torneios" ? "seg--on" : ""}`}
            onClick={() => setTab("torneios")}
          >
            Torneios
          </button>
        </div>

        {tab === "ranking" ? (
          <Ranking ranking={ranking} />
        ) : (
          <Tournaments tournaments={tournaments} />
        )}

        <Methodology />

        <footer className="foot">
          <span>Pokerzinho · apurado das mensagens do grupo</span>
        </footer>
      </main>
    </div>
  );
}
