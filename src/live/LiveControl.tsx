import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { LivePlayer, LiveState, PodiumEntry, Tournament } from "../data/types";
import {
  clearLive,
  createTournament,
  fetchLive,
  fetchTournaments,
  getToken,
  putLive,
  setToken,
} from "./api";
import {
  brl,
  DEFAULT_LEVEL_MIN,
  elapsedLabel,
  formatClock,
  liveTotals,
  type LiveTotals,
  newLiveState,
  remainingMs,
  suggestSplit,
  uid,
  waSummary,
} from "./logic";
import "./LiveControl.css";

type SaveStatus = "idle" | "saving" | "error";

export function LiveControl() {
  const [state, setState] = useState<LiveState | null | undefined>(undefined);
  const [now, setNow] = useState(() => Date.now());
  const [save, setSave] = useState<SaveStatus>("idle");
  const [pin, setPin] = useState(() => getToken());
  const [finished, setFinished] = useState<{
    tournament: Tournament;
    totals: LiveTotals;
    players: { name: string; rebuys: number }[];
  } | null>(null);
  const [history, setHistory] = useState<Tournament[]>([]);
  const latest = useRef<LiveState | null>(null);

  // Carrega o estado atual (retoma um torneio em andamento, se houver).
  useEffect(() => {
    fetchLive()
      .then((s) => {
        setState(s);
        latest.current = s;
      })
      .catch(() => setState(null));
  }, []);

  // Carrega o histórico só para sugerir nomes já usados (evita digitar errado).
  useEffect(() => {
    fetchTournaments()
      .then(setHistory)
      .catch(() => {});
  }, []);

  // Nomes conhecidos: pódios + rebuys de todos os torneios, ordenados e sem repetir.
  const knownNames = useMemo(() => {
    const set = new Set<string>();
    for (const t of history) {
      for (const p of t.podium) if (p.player) set.add(p.player.trim());
      for (const r of t.rebuys?.entries ?? []) if (r.player) set.add(r.player.trim());
    }
    return [...set].sort((a, b) => a.localeCompare(b, "pt-BR"));
  }, [history]);

  // Tick local de 1s para o relógio.
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  // Grava o estado inteiro (last-write-wins; só um controle por vez).
  const commit = useCallback((next: LiveState) => {
    latest.current = next;
    setState(next);
    setSave("saving");
    putLive(next)
      .then(() => setSave("idle"))
      .catch(() => setSave("error"));
  }, []);

  // Muta o estado atual com segurança.
  const update = useCallback(
    (fn: (s: LiveState) => LiveState) => {
      const cur = latest.current;
      if (!cur) return;
      commit(fn(cur));
    },
    [commit],
  );

  function savePin(value: string) {
    setPin(value);
    setToken(value);
  }

  if (state === undefined) {
    return <div className="ctl ctl--msg">Carregando…</div>;
  }

  return (
    <div className="ctl">
      <TopBar pin={pin} onPin={savePin} save={save} />

      {finished ? (
        <FinishedCard
          tournament={finished.tournament}
          totals={finished.totals}
          players={finished.players}
          onNew={() => setFinished(null)}
        />
      ) : state === null ? (
        <SetupForm
          onStart={(buyIn, rebuy) => {
            setFinished(null);
            commit(newLiveState(buyIn, rebuy));
          }}
        />
      ) : (
        <>
          <TimerPanel state={state} now={now} update={update} />
          <PlayersPanel state={state} update={update} knownNames={knownNames} />
          <FinishPanel
            state={state}
            onFinished={(t, totals, players) => {
              setFinished({ tournament: t, totals, players });
              setState(null);
              latest.current = null;
            }}
            onDiscard={() => {
              clearLive().catch(() => {});
              setState(null);
              latest.current = null;
            }}
          />
        </>
      )}
    </div>
  );
}

// ── Topo: PIN + link da TV + status ──────────────────────────────────────────
function TopBar({
  pin,
  onPin,
  save,
}: {
  pin: string;
  onPin: (v: string) => void;
  save: SaveStatus;
}) {
  const [open, setOpen] = useState(false);
  const tvUrl = `${location.origin}/tv`;
  return (
    <header className="ctl__top">
      <div className="ctl__brand">
        POKERZINHO <span className="ctl__tag">controle</span>
      </div>
      <div className="ctl__topright">
        <span className={`ctl__save ctl__save--${save}`}>
          {save === "saving" ? "salvando…" : save === "error" ? "erro ao salvar" : "salvo"}
        </span>
        <a className="ctl__tvlink" href={tvUrl} target="_blank" rel="noreferrer">
          abrir TV ↗
        </a>
        <button className="ctl__pinbtn" onClick={() => setOpen((v) => !v)}>
          PIN {pin ? "🔒" : "⚠️"}
        </button>
      </div>
      {open && (
        <div className="ctl__pinbox">
          <label>
            PIN do controle
            <input
              type="text"
              value={pin}
              onChange={(e) => onPin(e.target.value)}
              placeholder="segredo definido no servidor"
              autoComplete="off"
            />
          </label>
          <p className="ctl__hint">
            Precisa bater com o <code>LIVE_TOKEN</code> configurado. Fica salvo neste aparelho.
          </p>
        </div>
      )}
    </header>
  );
}

// ── Início de torneio ────────────────────────────────────────────────────────
function SetupForm({ onStart }: { onStart: (buyIn: number, rebuy: number) => void }) {
  const [buyIn, setBuyIn] = useState("30");
  const [rebuy, setRebuy] = useState("20");
  return (
    <section className="panel">
      <h2 className="panel__title">Iniciar torneio</h2>
      <p className="panel__sub">Hoje · {new Date().toLocaleDateString("pt-BR")}</p>
      <div className="ctl__row">
        <label className="field">
          Buy-in (R$)
          <input
            className="fig"
            inputMode="numeric"
            value={buyIn}
            onChange={(e) => setBuyIn(e.target.value)}
          />
        </label>
        <label className="field">
          Rebuy (R$)
          <input
            className="fig"
            inputMode="numeric"
            value={rebuy}
            onChange={(e) => setRebuy(e.target.value)}
          />
        </label>
      </div>
      <button
        className="btn btn--go"
        onClick={() => onStart(Number(buyIn) || 0, Number(rebuy) || 0)}
      >
        Começar ▶
      </button>
    </section>
  );
}

// ── Timer / blinds ───────────────────────────────────────────────────────────
function TimerPanel({
  state,
  now,
  update,
}: {
  state: LiveState;
  now: number;
  update: (fn: (s: LiveState) => LiveState) => void;
}) {
  const t = state.timer;
  const rem = remainingMs(t, now);
  const running = t.running && rem > 0;
  const pct = t.levelDurationMs > 0 ? Math.max(0, Math.min(100, (rem / t.levelDurationMs) * 100)) : 0;
  const low = running && rem <= 60_000;

  function setTimer(fn: (timer: LiveState["timer"]) => LiveState["timer"]) {
    update((s) => ({ ...s, timer: fn(s.timer) }));
  }

  function toggle() {
    if (running) {
      // pausar: congela o restante
      setTimer((tm) => ({ ...tm, running: false, remainingMs: rem, levelEndsAt: null }));
    } else {
      // iniciar/retomar
      setTimer((tm) => ({
        ...tm,
        running: true,
        levelEndsAt: Date.now() + (tm.remainingMs ?? tm.levelDurationMs),
        remainingMs: null,
      }));
    }
  }

  function adjust(deltaMs: number) {
    setTimer((tm) => {
      if (tm.running && tm.levelEndsAt != null) {
        return { ...tm, levelEndsAt: Math.max(Date.now(), tm.levelEndsAt + deltaMs) };
      }
      return { ...tm, remainingMs: Math.max(0, (tm.remainingMs ?? tm.levelDurationMs) + deltaMs) };
    });
  }

  function resetLevel() {
    setTimer((tm) => ({
      ...tm,
      remainingMs: tm.running ? null : tm.levelDurationMs,
      levelEndsAt: tm.running ? Date.now() + tm.levelDurationMs : null,
    }));
  }

  function nextLevel() {
    setTimer((tm) => ({
      ...tm,
      level: tm.level + 1,
      smallBlind: tm.bigBlind,
      bigBlind: tm.bigBlind * 2,
      remainingMs: tm.running ? null : tm.levelDurationMs,
      levelEndsAt: tm.running ? Date.now() + tm.levelDurationMs : null,
    }));
  }

  return (
    <section className="panel">
      <div className="panel__head">
        <h2 className="panel__title">Timer · Nível {t.level}</h2>
        <span className="ctl__elapsed">rodando {elapsedLabel(state.startedAt, now)}</span>
      </div>

      <div className={`ctl__clock fig${!running ? " is-paused" : ""}${low ? " is-low" : ""}${rem === 0 ? " is-up" : ""}`}>
        {formatClock(rem)}
      </div>

      <div className="ctl__progress" aria-hidden>
        <span className={`ctl__progressfill${low ? " is-low" : ""}`} style={{ width: `${pct}%` }} />
      </div>

      <div className="ctl__timerbtns">
        <button className="btn" onClick={() => adjust(-60_000)}>
          −1 min
        </button>
        <button className={`btn ${running ? "btn--pause" : "btn--go"}`} onClick={toggle}>
          {running ? "Pausar ⏸" : "Iniciar ▶"}
        </button>
        <button className="btn" onClick={() => adjust(60_000)}>
          +1 min
        </button>
      </div>

      <div className="ctl__blindsedit">
        <label className="field field--sm">
          SB
          <input
            className="fig"
            inputMode="numeric"
            value={t.smallBlind}
            onChange={(e) => setTimer((tm) => ({ ...tm, smallBlind: Number(e.target.value) || 0 }))}
          />
        </label>
        <label className="field field--sm">
          BB
          <input
            className="fig"
            inputMode="numeric"
            value={t.bigBlind}
            onChange={(e) => setTimer((tm) => ({ ...tm, bigBlind: Number(e.target.value) || 0 }))}
          />
        </label>
        <label className="field field--sm">
          Ante
          <input
            className="fig"
            inputMode="numeric"
            value={t.ante}
            onChange={(e) => setTimer((tm) => ({ ...tm, ante: Number(e.target.value) || 0 }))}
          />
        </label>
        <label className="field field--sm">
          Min/nível
          <input
            className="fig"
            inputMode="numeric"
            value={Math.round(t.levelDurationMs / 60_000)}
            onChange={(e) => {
              const mins = Math.max(1, Number(e.target.value) || DEFAULT_LEVEL_MIN);
              const dur = mins * 60_000;
              // Aplica no relógio já: se estiver pausado ajusta o restante,
              // se estiver rodando reprograma o fim do nível.
              setTimer((tm) => ({
                ...tm,
                levelDurationMs: dur,
                remainingMs: tm.running ? null : dur,
                levelEndsAt: tm.running ? Date.now() + dur : null,
              }));
            }}
          />
        </label>
      </div>

      <div className="ctl__timerbtns">
        <button className="btn btn--ghost" onClick={resetLevel}>
          Reiniciar nível
        </button>
        <button className="btn btn--blue" onClick={nextLevel}>
          Próximo nível ⏭
        </button>
      </div>
    </section>
  );
}

// ── Jogadores + rebuys ───────────────────────────────────────────────────────
function PlayersPanel({
  state,
  update,
  knownNames,
}: {
  state: LiveState;
  update: (fn: (s: LiveState) => LiveState) => void;
  knownNames: string[];
}) {
  const [name, setName] = useState("");
  const totals = liveTotals(state);

  // Só sugere quem ainda não está na mesa.
  const inTable = new Set(state.players.map((p) => p.name.toLowerCase()));
  const suggestions = knownNames.filter((n) => !inTable.has(n.toLowerCase()));

  function addPlayers(raw: string) {
    // aceita colar vários nomes (linhas ou vírgulas)
    const names = raw
      .split(/[\n,]+/)
      .map((n) => n.trim())
      .filter(Boolean);
    if (names.length === 0) return;
    update((s) => ({
      ...s,
      players: [...s.players, ...names.map((n): LivePlayer => ({ id: uid(), name: n, rebuys: 0 }))],
    }));
    setName("");
  }

  function setRebuys(id: string, delta: number) {
    update((s) => ({
      ...s,
      players: s.players.map((p) =>
        p.id === id ? { ...p, rebuys: Math.max(0, p.rebuys + delta) } : p,
      ),
    }));
  }

  function remove(id: string) {
    update((s) => ({ ...s, players: s.players.filter((p) => p.id !== id) }));
  }

  return (
    <section className="panel">
      <div className="panel__head">
        <h2 className="panel__title">Jogadores</h2>
        <span className="ctl__pot fig">{brl(totals.pot)}</span>
      </div>

      <div className="ctl__addrow">
        <input
          className="ctl__addinput"
          placeholder="Nome (ou cole vários)"
          value={name}
          list="known-names"
          autoComplete="off"
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") addPlayers(name);
          }}
        />
        <datalist id="known-names">
          {suggestions.map((n) => (
            <option key={n} value={n} />
          ))}
        </datalist>
        <button className="btn btn--go" onClick={() => addPlayers(name)}>
          + Add
        </button>
      </div>

      <div className="ctl__totals">
        <span>
          <b className="fig">{totals.entries}</b> jogadores
        </span>
        <span>
          <b className="fig">{totals.totalRebuys}</b> rebuys
        </span>
        <span>
          buy-in <b className="fig">{brl(state.buyIn)}</b> · rebuy{" "}
          <b className="fig">{brl(state.rebuy)}</b>
        </span>
      </div>

      <ul className="ctl__players">
        {state.players.length === 0 && <li className="ctl__empty">Ninguém ainda. Adicione acima.</li>}
        {state.players.map((p) => (
          <li key={p.id} className="ctl__player">
            <span className="ctl__pname">{p.name}</span>
            <span className="ctl__rebuys">
              <button className="chip" onClick={() => setRebuys(p.id, -1)} aria-label="menos rebuy">
                −
              </button>
              <span className="ctl__rcount fig">{p.rebuys}</span>
              <button className="chip chip--add" onClick={() => setRebuys(p.id, 1)} aria-label="mais rebuy">
                +
              </button>
            </span>
            <button className="ctl__rm" onClick={() => remove(p.id)} aria-label="remover">
              ✕
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

// ── Encerramento: escolhe pódio e grava ──────────────────────────────────────
function FinishPanel({
  state,
  onFinished,
  onDiscard,
}: {
  state: LiveState;
  onFinished: (
    t: Tournament,
    totals: LiveTotals,
    players: { name: string; rebuys: number }[],
  ) => void;
  onDiscard: () => void;
}) {
  const [p1, setP1] = useState("");
  const [p2, setP2] = useState("");
  const [p3, setP3] = useState("");
  const [z1, setZ1] = useState("");
  const [z2, setZ2] = useState("");
  const [z3, setZ3] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const totals = liveTotals(state);
  const names = state.players.map((p) => p.name);

  // Sugestão padrão de divisão: 50% / 30% / 20% do pote.
  const split = suggestSplit(totals.pot);
  function applySplit() {
    setZ1(String(split[0]));
    setZ2(String(split[1]));
    setZ3(String(split[2]));
  }

  async function finish() {
    if (!p1) {
      setErr("Escolha ao menos o 1º lugar.");
      return;
    }
    setBusy(true);
    setErr("");

    const podium: PodiumEntry[] = [];
    const add = (place: 1 | 2 | 3, player: string, prizeRaw: string) => {
      if (!player) return;
      const prize = prizeRaw.trim() === "" ? null : Number(prizeRaw) || 0;
      podium.push(
        prize == null ? { place, player, prize: null, prizeNote: "sem prêmio em R$" } : { place, player, prize },
      );
    };
    add(1, p1, z1);
    add(2, p2, z2);
    add(3, p3, z3);

    const rebuyEntries = state.players
      .filter((p) => p.rebuys > 0)
      .map((p) => ({ player: p.name, count: p.rebuys, amount: p.rebuys * state.rebuy }));

    const draft: Omit<Tournament, "id"> = {
      date: state.date,
      buyIn: state.buyIn,
      rebuy: state.rebuy,
      pot: totals.pot,
      podium,
      note: `${totals.entries} buy-ins + ${totals.totalRebuys} rebuys.`,
      rebuys:
        totals.totalRebuys > 0
          ? {
              unit: state.rebuy,
              totalCount: totals.totalRebuys,
              total: totals.totalRebuys * state.rebuy,
              entries: rebuyEntries,
            }
          : undefined,
    };

    try {
      const created = await createTournament(draft);
      await clearLive();
      onFinished(
        created,
        totals,
        state.players.map((p) => ({ name: p.name, rebuys: p.rebuys })),
      );
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Erro ao encerrar");
      setBusy(false);
    }
  }

  return (
    <section className="panel panel--finish">
      <h2 className="panel__title">Encerrar & salvar no ranking</h2>
      <p className="panel__sub">Pote final: {brl(totals.pot)}. Escolha o pódio.</p>

      {totals.pot > 0 && (
        <button className="btn btn--ghost ctl__splitbtn" type="button" onClick={applySplit}>
          Sugerir 50/30/20 · {brl(split[0])} / {brl(split[1])} / {brl(split[2])}
        </button>
      )}

      <PodiumPick place="1º" names={names} player={p1} onPlayer={setP1} prize={z1} onPrize={setZ1} />
      <PodiumPick place="2º" names={names} player={p2} onPlayer={setP2} prize={z2} onPrize={setZ2} />
      <PodiumPick place="3º" names={names} player={p3} onPlayer={setP3} prize={z3} onPrize={setZ3} />

      {err && <p className="ctl__err">{err}</p>}

      <div className="ctl__finishbtns">
        <button className="btn btn--danger btn--ghost" onClick={onDiscard} disabled={busy}>
          Descartar
        </button>
        <button className="btn btn--go" onClick={finish} disabled={busy}>
          {busy ? "Salvando…" : "Encerrar e salvar ✓"}
        </button>
      </div>
    </section>
  );
}

function PodiumPick({
  place,
  names,
  player,
  onPlayer,
  prize,
  onPrize,
}: {
  place: string;
  names: string[];
  player: string;
  onPlayer: (v: string) => void;
  prize: string;
  onPrize: (v: string) => void;
}) {
  return (
    <div className="ctl__podrow">
      <span className="ctl__place fig">{place}</span>
      <select className="ctl__select" value={player} onChange={(e) => onPlayer(e.target.value)}>
        <option value="">—</option>
        {names.map((n, i) => (
          <option key={`${n}-${i}`} value={n}>
            {n}
          </option>
        ))}
      </select>
      <input
        className="ctl__prize fig"
        inputMode="numeric"
        placeholder="R$ prêmio"
        value={prize}
        onChange={(e) => onPrize(e.target.value)}
      />
    </div>
  );
}

function FinishedCard({
  tournament,
  totals,
  players,
  onNew,
}: {
  tournament: Tournament;
  totals: LiveTotals;
  players: { name: string; rebuys: number }[];
  onNew: () => void;
}) {
  const [copied, setCopied] = useState(false);

  async function copyWhats() {
    const msg = waSummary(tournament, totals, players);
    try {
      await navigator.clipboard.writeText(msg);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // fallback: abre o WhatsApp já com o texto
      window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, "_blank", "noreferrer");
    }
  }

  return (
    <section className="panel panel--done">
      <h2 className="panel__title">Torneio salvo! 🏆</h2>
      <p className="panel__sub">
        Torneio {tournament.id} · {new Date(tournament.date + "T00:00").toLocaleDateString("pt-BR")} ·
        pote {brl(tournament.pot ?? 0)}
      </p>
      <ul className="ctl__donepod">
        {tournament.podium.map((p) => (
          <li key={p.place}>
            <b className="fig">{p.place}º</b> {p.player}
            {p.prize != null && <span className="fig"> · {brl(p.prize)}</span>}
          </li>
        ))}
      </ul>
      <button className="btn btn--green ctl__wabtn" type="button" onClick={copyWhats}>
        {copied ? "Copiado! ✓" : "Copiar resumo p/ WhatsApp 📋"}
      </button>
      <div className="ctl__finishbtns">
        <a className="btn btn--blue" href="/">
          Ver ranking
        </a>
        <button className="btn btn--go" onClick={onNew}>
          Novo torneio
        </button>
      </div>
    </section>
  );
}
