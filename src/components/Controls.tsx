export function Controls({
  seasons,
  season,
  onSeason,
  selectedPlayer,
  onClearPlayer,
}: {
  seasons: string[];
  season: string;
  onSeason: (s: string) => void;
  selectedPlayer: string | null;
  onClearPlayer: () => void;
}) {
  const options = [{ key: "all", label: "Todas" }, ...seasons.map((y) => ({ key: y, label: y }))];

  return (
    <div className="controls">
      <div className="controls__group">
        <span className="controls__label">Temporada</span>
        <div className="segmented" role="tablist" aria-label="Filtrar por temporada">
          {options.map((o) => (
            <button
              key={o.key}
              role="tab"
              aria-selected={season === o.key}
              className={`seg fig ${season === o.key ? "seg--on" : ""}`}
              onClick={() => onSeason(o.key)}
            >
              {o.label}
            </button>
          ))}
        </div>
      </div>

      {selectedPlayer && (
        <button className="chip-filter" onClick={onClearPlayer}>
          <span className="chip-filter__label">Filtrando</span>
          <span className="chip-filter__name">{selectedPlayer}</span>
          <span className="chip-filter__x" aria-hidden>
            ✕
          </span>
        </button>
      )}
    </div>
  );
}
