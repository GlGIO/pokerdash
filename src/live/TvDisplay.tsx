import { useEffect, useRef, useState } from "react";
import type { LiveState } from "../data/types";
import { fetchLive } from "./api";
import { brl, clockTime, elapsedLabel, formatClock, liveTotals, remainingMs } from "./logic";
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

export function TvDisplay() {
  // undefined = carregando; null = sem torneio ativo.
  const [state, setState] = useState<LiveState | null | undefined>(undefined);
  const [now, setNow] = useState(() => Date.now());
  const [error, setError] = useState(false);
  const prevRemaining = useRef<number | null>(null);
  const [flash, setFlash] = useState(false);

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

  return (
    <div className={`tv${flash ? " tv--flash" : ""}`}>
      <header className="tv__top">
        <span className="tv__brand">
          <span className="tv__suit tv__suit--r">♥</span> POKERZINHO
        </span>
        <span className="tv__live" aria-hidden>
          <b /> AO VIVO
        </span>
      </header>

      <main className="tv__grid">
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
        <section className="tv__pot">
          <div className="tv__potlabel">TOTAL NA MESA</div>
          <div
            className="tv__potval fig"
            style={{ fontSize: fitFont(brl(totals.pot), { vw: 6.6, px: 124, min: 34 }) }}
          >
            {brl(totals.pot)}
          </div>
        </section>

        {/* Contadores */}
        <section className="tv__stats">
          <div className="tv__stat">
            <span className="tv__statnum fig">{totals.entries}</span>
            <span className="tv__statlabel">jogadores</span>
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

      <footer className="tv__foot">
        buy-in {brl(state.buyIn)} · rebuy {brl(state.rebuy)}
        {error && <span className="tv__hint"> · reconectando…</span>}
      </footer>
    </div>
  );
}
