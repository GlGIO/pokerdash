import { useEffect, useRef, useState } from "react";
import type { LiveState } from "../data/types";
import { fetchLive } from "./api";
import {
  brl,
  clockTime,
  elapsedLabel,
  formatClock,
  hunters,
  liveTotals,
  remainingMs,
} from "./logic";
import "./TvDisplay.css";

const POLL_MS = 4000;
/**
 * Font-size que encolhe conforme o texto cresce, para caber numa linha só
 * dentro da caixa (blinds "2000 / 8000", pote "R$ 12.345", etc.).
 */
function fitFont(text: string, opts: { vw: number; px: number; min: number }): string {
  const n = Math.max(1, text.length);
  const vw = Math.min(opts.vw, (opts.vw * 6) / n);
  const px = Math.min(opts.px, (opts.px * 6) / n);
  return `clamp(${opts.min}px, ${vw.toFixed(2)}vw, ${Math.round(px)}px)`;
}

/** Quanto tempo a faixa de eliminação nova fica em destaque. */
const KO_HIGHLIGHT_MS = 8000;

export function TvDisplay() {
  // undefined = carregando; null = sem torneio ativo.
  const [state, setState] = useState<LiveState | null | undefined>(undefined);
  const [now, setNow] = useState(() => Date.now());
  const [error, setError] = useState(false);
  const prevRemaining = useRef<number | null>(null);
  const [flash, setFlash] = useState(false);
  const seenKo = useRef<string | null | undefined>(undefined);
  const [freshKo, setFreshKo] = useState(false);

  // Polling do estado.
  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const s = await fetchLive();
        if (alive) {
          setState(s);
          setError(false);
        }
      } catch {
        if (alive) setError(true);
      }
    };
    load();
    const id = setInterval(load, POLL_MS);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);

  // Tick local de 1s para a contagem ficar suave entre um polling e outro.
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  // Flash quando o nível zera (hora de subir o blind).
  const rem = state ? remainingMs(state.timer, now) : 0;
  useEffect(() => {
    if (state?.timer.running && prevRemaining.current != null && prevRemaining.current > 0 && rem === 0) {
      setFlash(true);
      const id = setTimeout(() => setFlash(false), 6000);
      return () => clearTimeout(id);
    }
    prevRemaining.current = rem;
  }, [rem, state?.timer.running]);

  // Destaque quando chega uma eliminação nova pelo polling (não na 1ª carga).
  const lastKoId = state?.knockouts.at(-1)?.id ?? null;
  useEffect(() => {
    if (state === undefined) return;
    const first = seenKo.current === undefined;
    const changed = seenKo.current !== lastKoId;
    seenKo.current = lastKoId;
    if (first || !changed || lastKoId == null) return;
    setFreshKo(true);
    const id = setTimeout(() => setFreshKo(false), KO_HIGHLIGHT_MS);
    return () => clearTimeout(id);
  }, [lastKoId, state]);

  if (state === undefined) {
    return <div className="tv tv--msg">Carregando…</div>;
  }
  if (state === null) {
    return (
      <div className="tv tv--msg">
        <div className="tv__suits" aria-hidden>♠ ♥ ♦ ♣</div>
        <p>Nenhum torneio ao vivo agora.</p>
        {error && <p className="tv__hint">(sem conexão — tentando de novo)</p>}
      </div>
    );
  }

  const totals = liveTotals(state);
  const t = state.timer;
  const running = t.running && rem > 0;
  const pct = t.levelDurationMs > 0 ? Math.max(0, Math.min(100, (rem / t.levelDurationMs) * 100)) : 0;
  const low = running && rem <= 60_000; // último minuto do nível
  const withBounty = state.bounty > 0;
  const topHunters = withBounty ? hunters(state).slice(0, 3) : [];
  const names = new Map(state.players.map((p) => [p.id, p.name]));
  const lastKo = state.knockouts.at(-1);

  return (
    <div className={`tv${flash ? " tv--flash" : ""}${state.mainEvent ? " tv--main" : ""}`}>
      <header className="tv__top">
        {state.mainEvent ? (
          <span className="tv__brand tv__brand--main">
            <span aria-hidden>🏆</span> MAIN EVENT {state.date.slice(0, 4)}
          </span>
        ) : (
          <span className="tv__brand">
            <span className="tv__suit tv__suit--r">♥</span> POKERZINHO
          </span>
        )}
        <span className="tv__live" aria-hidden>
          <b /> AO VIVO
        </span>
      </header>

      <main className={`tv__grid${withBounty ? " tv__grid--bounty" : ""}`}>
        {/* Relógio + nível — o herói */}
        <section className="tv__clockwrap">
          <div className="tv__level">NÍVEL {t.level}</div>
          <div className={`tv__clock fig${!running ? " is-paused" : ""}${low ? " is-low" : ""}`}>
            {formatClock(rem)}
          </div>
          <div className="tv__progress" aria-hidden>
            <span
              className={`tv__progressfill${low ? " is-low" : ""}`}
              style={{ width: `${pct}%` }}
            />
          </div>
          <div className="tv__clockstate">
            {rem === 0 ? "SUBIU O BLIND ♠" : running ? "restante no nível" : "pausado"}
          </div>
        </section>

        {/* Blinds — chips, sempre azul */}
        <section className="tv__blinds">
          <div className="tv__blindslabel">
            <span className="tv__suit tv__suit--b">♠</span> BLINDS
          </div>
          <div
            className="tv__blindsval fig"
            style={{ fontSize: fitFont(`${t.smallBlind}/${t.bigBlind}`, { vw: 6.2, px: 120, min: 32 }) }}
          >
            {t.smallBlind}
            <span className="tv__slash">/</span>
            {t.bigBlind}
          </div>
          {t.ante > 0 && <div className="tv__ante fig">ante {t.ante}</div>}
        </section>

        {/* Pote — dinheiro é sempre dourado */}
        <section className={`tv__pot${withBounty ? " tv__pot--split" : ""}`}>
          <div className="tv__potmain">
            <div className="tv__potlabel">{withBounty ? "PÓDIO" : "TOTAL NA MESA"}</div>
            <div
              className="tv__potval fig"
              style={{
                // dividido com as cabeças, o card tem metade da largura
                fontSize: fitFont(
                  brl(totals.pot),
                  withBounty ? { vw: 4.2, px: 96, min: 26 } : { vw: 6.6, px: 124, min: 34 },
                ),
              }}
            >
              {brl(totals.pot)}
            </div>
          </div>
          {withBounty && (
            <div className="tv__potside">
              <div className="tv__bountylabel">CABEÇAS</div>
              <div
                className="tv__bountyval fig"
                style={{ fontSize: fitFont(brl(totals.bountyPool), { vw: 3.2, px: 72, min: 22 }) }}
              >
                {brl(totals.bountyPool)}
              </div>
              <div className="tv__bountyeach fig">{brl(state.bounty)} cada</div>
            </div>
          )}
        </section>

        {withBounty && (
          <section className="tv__hunters">
            <div className="tv__hunterslabel">
              <span className="tv__suit tv__suit--r">♦</span> CAÇADORES
            </div>
            {topHunters.length === 0 ? (
              <p className="tv__huntersempty">Ninguém caiu ainda.</p>
            ) : (
              <ol className="tv__hunterlist">
                {topHunters.map((h, i) => (
                  <li key={h.id} className="tv__hunter">
                    <span className="tv__hunterpos fig">{i + 1}</span>
                    <span className="tv__huntername">{h.name}</span>
                    <span className="tv__hunterko fig">🎯{h.knockouts}</span>
                    <span className="tv__hunterwon fig">{brl(h.won)}</span>
                  </li>
                ))}
              </ol>
            )}
          </section>
        )}

        {/* Contadores */}
        <section className="tv__stats">
          <div className="tv__stat">
            <span className="tv__statnum fig">
              {withBounty ? `${totals.alive}/${totals.entries}` : totals.entries}
            </span>
            <span className="tv__statlabel">{withBounty ? "vivos" : "jogadores"}</span>
          </div>
          <div className="tv__stat">
            <span className="tv__statnum fig">{totals.totalRebuys}</span>
            <span className="tv__statlabel">rebuys</span>
          </div>
          <div className="tv__stat">
            <span className="tv__statnum fig">{clockTime(state.startedAt)}</span>
            <span className="tv__statlabel">início</span>
          </div>
          <div className="tv__stat">
            <span className="tv__statnum fig">{elapsedLabel(state.startedAt, now)}</span>
            <span className="tv__statlabel">rodando</span>
          </div>
        </section>
      </main>

      {withBounty && lastKo && (
        <div className={`tv__ko${freshKo ? " is-fresh" : ""}`} role="status">
          <span aria-hidden>💀</span>
          <span>
            <b>{names.get(lastKo.eliminatedId)}</b> eliminado por <b>{names.get(lastKo.byId)}</b>
          </span>
          <span className="tv__kowon fig">+{brl(state.bounty)}</span>
          {lastKo.rebuy && <span className="tv__koback">voltou com rebuy</span>}
        </div>
      )}

      <footer className="tv__foot">
        buy-in {brl(state.buyIn)} · rebuy {brl(state.rebuy)}
        {withBounty && <> · cabeça {brl(state.bounty)}</>}
        {error && <span className="tv__hint"> · reconectando…</span>}
      </footer>
    </div>
  );
}
