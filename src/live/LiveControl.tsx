import { useCallback, useEffect, useRef, useState } from "react";
import type { LivePlayer, LiveState, PodiumEntry, Tournament } from "../data/types";
import { clearLive, createTournament, fetchLive, getToken, putLive, setToken } from "./api";
import { createSaver, type SaveStatus } from "./saver";
import { parseMoney } from "../lib/format";
import {
  adjustTimer,
  brl,
  elapsedLabel,
  formatClock,
  liveTotals,
  newLiveState,
  remainingMs,
  setLevelDuration,
  splitNewNames,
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
  const [err, setErr] = useState("");

  function start() {
    const b = parseMoney(buyIn);
    const r = parseMoney(rebuy);
    if (b == null || r == null) {
      setErr(`Valor inválido em ${b == null ? "buy-in" : "rebuy"}. Use só números, ex.: 100 ou 62,50.`);
      return;
    }
    onStart(b, r);
  }

  return (
    <section className="panel">
      <h2 className="panel__title">Iniciar torneio</h2>
      <p className="panel__sub">Hoje · {new Date().toLocaleDateString("pt-BR")}</p>
      <div className="ctl__row">
        <label className="field">
          Buy-in (R$)
          <input
            className="fig"
            inputMode="decimal"
            value={buyIn}
            aria-invalid={parseMoney(buyIn) == null}
            onChange={(e) => {
              setBuyIn(e.target.value);
              setErr("");
            }}
          />
        </label>
        <label className="field">
          Rebuy (R$)
          <input
            className="fig"
            inputMode="decimal"
            value={rebuy}
            aria-invalid={parseMoney(rebuy) == null}
            onChange={(e) => {
              setRebuy(e.target.value);
              setErr("");
            }}
          />
        </label>
      </div>
      {err && (
        <p className="ctl__err" role="alert">
          {err}
        </p>
      )}
      <button className="btn btn--go" onClick={start}>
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
  // Nível vencido com o relógio ligado: a ação natural é subir o blind.
  const expired = t.running && rem === 0;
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
    setTimer((tm) => adjustTimer(tm, deltaMs));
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
        {expired ? (
          <button className="btn btn--blue is-due" onClick={nextLevel}>
            Próximo nível ⏭
          </button>
        ) : (
          <button className={`btn ${running ? "btn--pause" : "btn--go"}`} onClick={toggle}>
            {running ? "Pausar ⏸" : "Iniciar ▶"}
          </button>
        )}
        <button className="btn" onClick={() => adjust(60_000)}>
          +1 min
        </button>
      </div>

      <div className="ctl__blindsedit">
        <NumField
          label="SB"
          value={t.smallBlind}
          onCommit={(n) => setTimer((tm) => ({ ...tm, smallBlind: n }))}
        />
        <NumField
          label="BB"
          value={t.bigBlind}
          onCommit={(n) => setTimer((tm) => ({ ...tm, bigBlind: n }))}
        />
        <NumField
          label="Ante"
          value={t.ante}
          onCommit={(n) => setTimer((tm) => ({ ...tm, ante: n }))}
        />
        <NumField
          label="Min/nível"
          value={Math.round(t.levelDurationMs / 60_000)}
          min={1}
          onCommit={(n) => setTimer((tm) => setLevelDuration(tm, n))}
        />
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

/**
 * Campo numérico que deixa apagar e digitar à vontade: o texto fica local
 * enquanto edita e só grava ao sair do campo (ou Enter). Valor inválido volta
 * ao anterior em vez de virar 0.
 */
function NumField({
  label,
  value,
  onCommit,
  min = 0,
}: {
  label: string;
  value: number;
  onCommit: (n: number) => void;
  min?: number;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const parsed = draft == null ? value : parseMoney(draft);
  const invalid = parsed == null || parsed < min;

  function commit() {
    if (draft == null) return;
    if (!invalid && parsed !== value) onCommit(parsed);
    setDraft(null);
  }

  return (
    <label className="field field--sm">
      {label}
      <input
        className="fig"
        inputMode="decimal"
        value={draft ?? String(value)}
        aria-invalid={invalid}
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
          if (e.key === "Escape") {
            setDraft(null);
            e.currentTarget.blur();
          }
        }}
      />
    </label>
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
  const [notice, setNotice] = useState("");
  const totals = liveTotals(state);

  function addPlayers(raw: string) {
    // aceita colar vários nomes (linhas ou vírgulas); ignora quem já está na mesa
    const { added, dupes } = splitNewNames(
      raw,
      state.players.map((p) => p.name),
    );
    setNotice(dupes.length > 0 ? `Já está na lista: ${dupes.join(", ")}` : "");
    if (added.length > 0) {
      update((s) => ({
        ...s,
        players: [...s.players, ...added.map((n): LivePlayer => ({ id: uid(), name: n, rebuys: 0 }))],
      }));
    }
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
          onChange={(e) => {
            setName(e.target.value);
            setNotice("");
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") addPlayers(name);
          }}
        />
        <button className="btn btn--go" onClick={() => addPlayers(name)}>
          + Add
        </button>
      </div>

      {notice && (
        <p className="ctl__notice" role="status">
          {notice}
        </p>
      )}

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
    const picks: [1 | 2 | 3, string, string][] = [
      [1, p1, z1],
      [2, p2, z2],
      [3, p3, z3],
    ];
    const gone = picks.find(([, player]) => player && !names.includes(player));
    if (gone) {
      setErr(`${gone[1]} não está mais na lista de jogadores. Escolha de novo o ${gone[0]}º lugar.`);
      return;
    }
    const badPrize = picks.find(([, player, raw]) => player && raw.trim() !== "" && parseMoney(raw) == null);
    if (badPrize) {
      setErr(`Prêmio do ${badPrize[0]}º inválido. Use só números, ex.: 350 ou 350,50.`);
      return;
    }

    setBusy(true);
    setErr("");

    const podium: PodiumEntry[] = [];
    for (const [place, player, raw] of picks) {
      if (!player) continue;
      const prize = raw.trim() === "" ? null : parseMoney(raw);
      podium.push(
        prize == null ? { place, player, prize: null, prizeNote: "sem prêmio em R$" } : { place, player, prize },
      );
    }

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

      <PodiumPick place="1º" names={names} taken={[p2, p3]} player={p1} onPlayer={setP1} prize={z1} onPrize={setZ1} />
      <PodiumPick place="2º" names={names} taken={[p1, p3]} player={p2} onPlayer={setP2} prize={z2} onPrize={setZ2} />
      <PodiumPick place="3º" names={names} taken={[p1, p2]} player={p3} onPlayer={setP3} prize={z3} onPrize={setZ3} />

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
  taken,
  player,
  onPlayer,
  prize,
  onPrize,
}: {
  place: string;
  names: string[];
  /** Jogadores já escolhidos nas outras colocações (ficam desabilitados aqui). */
  taken: string[];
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
          <option key={`${n}-${i}`} value={n} disabled={taken.includes(n)}>
            {n}
            {taken.includes(n) ? " · já no pódio" : ""}
          </option>
        ))}
      </select>
      <input
        className="ctl__prize fig"
        inputMode="decimal"
        aria-invalid={prize.trim() !== "" && parseMoney(prize) == null}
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
