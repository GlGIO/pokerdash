import { useCallback, useEffect, useRef, useState } from "react";
import type { LivePlayer, LiveState, PodiumEntry, Tournament } from "../data/types";
import { clearLive, createTournament, fetchLive, getToken, putLive, setToken } from "./api";
import { createSaver, type SaveStatus } from "./saver";
import {
  brl,
  DEFAULT_LEVEL_MIN,
  elapsedLabel,
  formatClock,
  liveTotals,
  newLiveState,
  remainingMs,
  uid,
} from "./logic";
import "./LiveControl.css";

export function LiveControl() {
  const [state, setState] = useState<LiveState | null | undefined>(undefined);
  const [loadError, setLoadError] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [save, setSave] = useState<SaveStatus>("idle");
  const [saver] = useState(() => createSaver(putLive, setSave));
  const [pin, setPin] = useState(() => getToken());
  const [finished, setFinished] = useState<Tournament | null>(null);
  const latest = useRef<LiveState | null>(null);

  // Carrega o estado atual (retoma um torneio em andamento, se houver).
  // Falha de rede NÃO pode cair no "Iniciar torneio": começar um novo ali
  // sobrescreveria o jogo que está rolando no servidor.
  const load = useCallback(() => {
    fetchLive()
      .then((s) => {
        latest.current = s;
        setState(s);
        setLoadError(false);
      })
      .catch(() => setLoadError(true));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Tick local de 1s para o relógio.
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  // Avisa antes de fechar a aba com alteração ainda não gravada.
  useEffect(() => {
    if (save === "idle") return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [save]);

  // Grava o estado inteiro pela fila (um PUT por vez, sempre o mais recente).
  const commit = useCallback(
    (next: LiveState) => {
      latest.current = next;
      setState(next);
      saver.save(next);
    },
    [saver],
  );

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
    saver.retryNow();
  }

  // Encerrar e descartar param a fila antes de apagar o estado no servidor —
  // senão um PUT atrasado recriaria o torneio depois do DELETE. Se der erro,
  // a fila volta a rodar com o estado atual e nada se perde.
  async function finishLive(draft: Omit<Tournament, "id">) {
    await saver.stop();
    try {
      const created = await createTournament(draft); // repetível (liveKey)
      await clearLive();
      latest.current = null;
      setState(null);
      setFinished(created);
    } catch (e) {
      if (latest.current) saver.save(latest.current);
      throw e;
    }
  }

  async function discardLive() {
    await saver.stop();
    try {
      await clearLive();
      latest.current = null;
      setState(null);
    } catch (e) {
      if (latest.current) saver.save(latest.current);
      throw e;
    }
  }

  if (loadError) {
    return (
      <div className="ctl">
        <section className="panel panel--alert" role="alert">
          <h2 className="panel__title">Não deu para carregar o torneio</h2>
          <p className="panel__sub">
            Sem resposta do servidor. Se havia um torneio rolando, ele continua lá — confira a
            conexão e tente de novo.
          </p>
          <button className="btn btn--go" onClick={load}>
            Tentar de novo
          </button>
        </section>
      </div>
    );
  }

  if (state === undefined) {
    return <div className="ctl ctl--msg">Carregando…</div>;
  }

  return (
    <div className="ctl">
      <TopBar pin={pin} onPin={savePin} save={save} onRetry={() => saver.retryNow()} />

      {finished ? (
        <FinishedCard tournament={finished} onNew={() => setFinished(null)} />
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
          <PlayersPanel state={state} update={update} />
          <FinishPanel state={state} onFinish={finishLive} onDiscard={discardLive} />
        </>
      )}
    </div>
  );
}

// ── Topo: PIN + link da TV + status ──────────────────────────────────────────
const SAVE_LABEL: Record<SaveStatus, string> = {
  idle: "salvo",
  saving: "salvando…",
  retrying: "sem conexão · tentar",
  unauthorized: "PIN incorreto",
};

function TopBar({
  pin,
  onPin,
  save,
  onRetry,
}: {
  pin: string;
  onPin: (v: string) => void;
  save: SaveStatus;
  onRetry: () => void;
}) {
  const [open, setOpen] = useState(false);
  const tvUrl = `${location.origin}/tv`;
  const actionable = save === "retrying" || save === "unauthorized";
  return (
    <header className="ctl__top">
      <div className="ctl__brand">
        POKERZINHO <span className="ctl__tag">controle</span>
      </div>
      <div className="ctl__topright">
        {actionable ? (
          <button
            className={`ctl__save ctl__save--${save}`}
            onClick={() => (save === "unauthorized" ? setOpen(true) : onRetry())}
            title={save === "unauthorized" ? "Corrigir o PIN" : "Tentar salvar agora"}
          >
            {SAVE_LABEL[save]}
          </button>
        ) : (
          <span className={`ctl__save ctl__save--${save}`} role="status">
            {SAVE_LABEL[save]}
          </span>
        )}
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
              const mins = Number(e.target.value) || DEFAULT_LEVEL_MIN;
              setTimer((tm) => ({ ...tm, levelDurationMs: mins * 60_000 }));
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
}: {
  state: LiveState;
  update: (fn: (s: LiveState) => LiveState) => void;
}) {
  const [name, setName] = useState("");
  const totals = liveTotals(state);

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
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") addPlayers(name);
          }}
        />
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
  onFinish,
  onDiscard,
}: {
  state: LiveState;
  onFinish: (draft: Omit<Tournament, "id">) => Promise<void>;
  onDiscard: () => Promise<void>;
}) {
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  // O "toque de novo para confirmar" expira sozinho.
  useEffect(() => {
    if (!confirmDiscard) return;
    const id = setTimeout(() => setConfirmDiscard(false), 4000);
    return () => clearTimeout(id);
  }, [confirmDiscard]);

  async function discard() {
    if (!confirmDiscard) {
      setConfirmDiscard(true);
      return;
    }
    setConfirmDiscard(false);
    setBusy(true);
    setErr("");
    try {
      await onDiscard();
    } catch (e) {
      setErr(e instanceof Error ? `Não descartou: ${e.message}` : "Não deu para descartar.");
      setBusy(false);
    }
  }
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
      liveKey: state.startedAt,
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
      await onFinish(draft);
    } catch (e) {
      setErr(
        e instanceof Error
          ? `Não salvou: ${e.message}. Pode tentar de novo — o torneio não duplica.`
          : "Não salvou. Pode tentar de novo — o torneio não duplica.",
      );
      setBusy(false);
    }
  }

  return (
    <section className="panel panel--finish">
      <h2 className="panel__title">Encerrar & salvar no ranking</h2>
      <p className="panel__sub">Pote final: {brl(totals.pot)}. Escolha o pódio.</p>

      <PodiumPick place="1º" names={names} player={p1} onPlayer={setP1} prize={z1} onPrize={setZ1} />
      <PodiumPick place="2º" names={names} player={p2} onPlayer={setP2} prize={z2} onPrize={setZ2} />
      <PodiumPick place="3º" names={names} player={p3} onPlayer={setP3} prize={z3} onPrize={setZ3} />

      {err && (
        <p className="ctl__err" role="alert">
          {err}
        </p>
      )}

      <div className="ctl__finishbtns">
        <button
          className={`btn btn--danger${confirmDiscard ? " is-armed" : " btn--ghost"}`}
          onClick={discard}
          disabled={busy}
          aria-describedby={confirmDiscard ? "discard-hint" : undefined}
        >
          {confirmDiscard ? "Confirmar descarte" : "Descartar"}
        </button>
        <button className="btn btn--go" onClick={finish} disabled={busy}>
          {busy ? "Salvando…" : "Encerrar e salvar ✓"}
        </button>
      </div>
      {confirmDiscard && (
        <p className="ctl__confirm" id="discard-hint">
          Toque de novo para apagar este torneio sem salvar no ranking.
        </p>
      )}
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

function FinishedCard({ tournament, onNew }: { tournament: Tournament; onNew: () => void }) {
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
