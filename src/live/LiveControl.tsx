import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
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
import { createSaver, type SaveStatus } from "./saver";
import { parseMoney } from "../lib/format";
import {
  addKnockout,
  adjustTimer,
  brl,
  elapsedLabel,
  formatClock,
  hunters,
  isOut,
  koCheck,
  lastStanding,
  liveTotals,
  type LiveTotals,
  nameKey,
  newLiveState,
  possibleHunters,
  rebuyAfterKnockout,
  remainingMs,
  removeKnockout,
  removePlayer,
  setLevelDuration,
  splitNewNames,
  suggestSplit,
  timesEliminated,
  toTournamentDraft,
  uid,
  waSummary,
} from "./logic";
import "./LiveControl.css";

export function LiveControl() {
  const [state, setState] = useState<LiveState | null | undefined>(undefined);
  const [loadError, setLoadError] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [save, setSave] = useState<SaveStatus>("idle");
  const [saver] = useState(() => createSaver(putLive, setSave));
  const [pin, setPin] = useState(() => getToken());
  const [finished, setFinished] = useState<{
    tournament: Tournament;
    totals: LiveTotals;
    players: { name: string; rebuys: number }[];
  } | null>(null);
  const [history, setHistory] = useState<Tournament[]>([]);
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

  // Carrega o histórico só para sugerir nomes já usados (evita digitar errado).
  useEffect(() => {
    fetchTournaments()
      .then(setHistory)
      .catch(() => {});
  }, []);

  // Nomes conhecidos: pódios, rebuys e cabeças de todos os torneios, sem repetir.
  const knownNames = useMemo(() => {
    const byKey = new Map<string, string>();
    const add = (n: string | undefined) => {
      if (n && !byKey.has(nameKey(n))) byKey.set(nameKey(n), n.trim());
    };
    for (const t of history) {
      for (const p of t.podium) add(p.player);
      for (const r of t.rebuys?.entries ?? []) add(r.player);
      for (const k of t.bounty?.knockouts ?? []) {
        add(k.by);
        add(k.eliminated);
      }
    }
    return [...byKey.values()].sort((a, b) => a.localeCompare(b, "pt-BR"));
  }, [history]);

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
      const snapshot = latest.current;
      latest.current = null;
      setState(null);
      setFinished({
        tournament: created,
        totals: snapshot ? liveTotals(snapshot) : liveTotals({ ...newLiveState(0, 0) }),
        players: (snapshot?.players ?? []).map((p) => ({ name: p.name, rebuys: p.rebuys })),
      });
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
        <FinishedCard
          tournament={finished.tournament}
          totals={finished.totals}
          players={finished.players}
          onNew={() => setFinished(null)}
        />
      ) : state === null ? (
        <SetupForm
          onStart={(buyIn, rebuy, opts) => {
            setFinished(null);
            commit(newLiveState(buyIn, rebuy, opts));
          }}
        />
      ) : (
        <>
          <TimerPanel state={state} now={now} update={update} />
          <PlayersPanel state={state} update={update} knownNames={knownNames} />
          <FinishPanel state={state} onFinish={finishLive} onDiscard={discardLive} />
        </>
      )}
    </div>
  );
}

// ── Topo: PIN + link da TV + status ──────────────────────────────────────────
/** `npm run dev:mock`: o servidor em memória não pede PIN. */
const MOCK = import.meta.env.MODE === "mock";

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
        {!MOCK && (
          <button className="ctl__pinbtn" onClick={() => setOpen((v) => !v)}>
            PIN {pin ? "🔒" : "⚠️"}
          </button>
        )}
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
const MAIN_EVENT_PRESET = { buyIn: "100", rebuy: "60", bounty: "30" };

function SetupForm({
  onStart,
}: {
  onStart: (buyIn: number, rebuy: number, opts: { bounty: number; mainEvent: boolean }) => void;
}) {
  const [buyIn, setBuyIn] = useState("30");
  const [rebuy, setRebuy] = useState("20");
  const [bounty, setBounty] = useState("0");
  const [mainEvent, setMainEvent] = useState(false);
  const [err, setErr] = useState("");

  const b = parseMoney(buyIn);
  const r = parseMoney(rebuy);
  const h = parseMoney(bounty);
  const hasBounty = h != null && h > 0;

  function applyPreset() {
    setBuyIn(MAIN_EVENT_PRESET.buyIn);
    setRebuy(MAIN_EVENT_PRESET.rebuy);
    setBounty(MAIN_EVENT_PRESET.bounty);
    setMainEvent(true);
    setErr("");
  }

  function start() {
    const bad = b == null ? "buy-in" : r == null ? "rebuy" : h == null ? "bounty" : null;
    if (bad) {
      setErr(`Valor inválido em ${bad}. Use só números, ex.: 100 ou 62,50.`);
      return;
    }
    onStart(b!, r!, { bounty: h!, mainEvent });
  }

  const field = (label: string, value: string, set: (v: string) => void) => (
    <label className="field">
      {label}
      <input
        className="fig"
        inputMode="decimal"
        value={value}
        aria-invalid={parseMoney(value) == null}
        onChange={(e) => {
          set(e.target.value);
          setErr("");
        }}
      />
    </label>
  );

  return (
    <section className={`panel${mainEvent ? " panel--main" : ""}`}>
      <div className="panel__head">
        <h2 className="panel__title">{mainEvent ? "Iniciar Main Event" : "Iniciar torneio"}</h2>
        {!mainEvent && (
          <button className="ctl__link" onClick={applyPreset}>
            preset Main Event
          </button>
        )}
      </div>
      <p className="panel__sub">Hoje · {new Date().toLocaleDateString("pt-BR")}</p>
      <div className="ctl__row ctl__row--3">
        {field("Buy-in (R$)", buyIn, setBuyIn)}
        {field("Rebuy (R$)", rebuy, setRebuy)}
        {field("Bounty (R$)", bounty, setBounty)}
      </div>

      {hasBounty && b != null && r != null && (
        <p className="ctl__split fig">
          Buy-in {brl(b)} → {brl(Math.max(0, b - h!))} pote + {brl(h!)} cabeça
          <br />
          Rebuy {brl(r)} → {brl(Math.max(0, r - h!))} pote + {brl(h!)} cabeça
        </p>
      )}
      {hasBounty && b != null && r != null && (h! > r || h! >= b) && (
        <p className="ctl__notice">
          A cabeça está maior que o {h! >= b ? "buy-in" : "rebuy"} — confira os valores.
        </p>
      )}

      <label className="ctl__check">
        <input type="checkbox" checked={mainEvent} onChange={(e) => setMainEvent(e.target.checked)} />
        <span>
          <b>Main Event</b> · edição especial de fim de ano (vale troféu)
        </span>
      </label>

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
  knownNames,
}: {
  state: LiveState;
  update: (fn: (s: LiveState) => LiveState) => void;
  knownNames: string[];
}) {
  const [name, setName] = useState("");
  const [notice, setNotice] = useState("");
  // Fluxo de eliminação: escolhe quem eliminou → pergunta do rebuy.
  const [koFor, setKoFor] = useState<string | null>(null);
  const [askRebuy, setAskRebuy] = useState<string | null>(null); // id do knockout
  const totals = liveTotals(state);
  const withBounty = state.bounty > 0;
  const byId = new Map(state.players.map((p) => [p.id, p]));
  const huntCount = new Map(hunters(state).map((h) => [h.id, h.knockouts]));
  const lastKo = state.knockouts.at(-1);

  // Vivos primeiro; quem está fora vai para o fim (mantendo a ordem de entrada).
  const ordered = [...state.players].sort(
    (a, b) => Number(isOut(state, a.id)) - Number(isOut(state, b.id)),
  );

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

  function eliminate(hunterId: string) {
    if (!koFor) return;
    const id = uid();
    update((s) => addKnockout(s, koFor, hunterId, id));
    setKoFor(null);
    setAskRebuy(id);
  }

  function answerRebuy(yes: boolean) {
    if (yes && askRebuy) {
      const id = askRebuy;
      update((s) => rebuyAfterKnockout(s, id));
    }
    setAskRebuy(null);
  }

  function undo(id: string) {
    update((s) => removeKnockout(s, id));
    if (askRebuy === id) setAskRebuy(null);
  }

  // Só sugere quem ainda não está na mesa.
  const inTable = new Set(state.players.map((p) => nameKey(p.name)));
  const suggestions = knownNames.filter((n) => !inTable.has(nameKey(n)));

  const koPlayer = koFor ? byId.get(koFor) : null;
  const askKo = askRebuy ? state.knockouts.find((k) => k.id === askRebuy) : null;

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
          onChange={(e) => {
            setName(e.target.value);
            setNotice("");
          }}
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

      {notice && (
        <p className="ctl__notice" role="status">
          {notice}
        </p>
      )}

      <div className="ctl__totals">
        {withBounty ? (
          <span>
            <b className="fig">{totals.alive}</b> de <b className="fig">{totals.entries}</b> vivos
          </span>
        ) : (
          <span>
            <b className="fig">{totals.entries}</b> jogadores
          </span>
        )}
        <span>
          <b className="fig">{totals.totalRebuys}</b> rebuys
        </span>
        {withBounty && (
          <span>
            cabeças <b className="fig ctl__gold">{brl(totals.bountyPool)}</b>
          </span>
        )}
      </div>

      {withBounty && lastKo && !askKo && (
        <div className="ctl__lastko" role="status">
          <span>
            💀 <b>{byId.get(lastKo.eliminatedId)?.name}</b> por <b>{byId.get(lastKo.byId)?.name}</b>
            {lastKo.rebuy && <span className="ctl__muted"> · voltou</span>}
          </span>
          <button className="ctl__link" onClick={() => undo(lastKo.id)}>
            Desfazer
          </button>
        </div>
      )}

      {askKo && (
        <div className="ctl__ask" role="dialog" aria-label="Fez rebuy?">
          <p>
            <b>{byId.get(askKo.eliminatedId)?.name}</b> caiu para{" "}
            <b>{byId.get(askKo.byId)?.name}</b> <span className="ctl__gold fig">+{brl(state.bounty)}</span>
          </p>
          <p className="ctl__asktitle">Fez rebuy?</p>
          <div className="ctl__finishbtns">
            <button className="btn btn--ghost" onClick={() => answerRebuy(false)}>
              Não, está fora
            </button>
            <button className="btn btn--blue" onClick={() => answerRebuy(true)}>
              Sim, volta ({brl(state.rebuy)})
            </button>
          </div>
          <button className="ctl__link ctl__link--center" onClick={() => undo(askKo.id)}>
            Desfazer eliminação
          </button>
        </div>
      )}

      <ul className="ctl__players">
        {state.players.length === 0 && <li className="ctl__empty">Ninguém ainda. Adicione acima.</li>}
        {ordered.map((p) => {
          const out = withBounty && isOut(state, p.id);
          const kos = huntCount.get(p.id) ?? 0;
          return (
            <li key={p.id} className={`ctl__player${out ? " is-out" : ""}`}>
              <span className="ctl__pinfo">
                <span className="ctl__pname">{p.name}</span>
                {withBounty && (kos > 0 || out) && (
                  <span className="ctl__pmeta fig">
                    {kos > 0 && (
                      <span className="ctl__gold">
                        🎯 {kos} · {brl(kos * state.bounty)}
                      </span>
                    )}
                    {out && <span className="ctl__outtag">fora</span>}
                  </span>
                )}
              </span>
              <span className="ctl__rebuys">
                <button className="chip" onClick={() => setRebuys(p.id, -1)} aria-label={`menos rebuy para ${p.name}`}>
                  −
                </button>
                <span className="ctl__rcount fig">{p.rebuys}</span>
                <button className="chip chip--add" onClick={() => setRebuys(p.id, 1)} aria-label={`mais rebuy para ${p.name}`}>
                  +
                </button>
              </span>
              {withBounty && (
                <button
                  className="chip chip--ko"
                  onClick={() => setKoFor(p.id)}
                  disabled={out || possibleHunters(state, p.id).length === 0}
                  aria-label={`${p.name} caiu`}
                  title="Caiu"
                >
                  💀
                </button>
              )}
              <button
                className="ctl__rm"
                onClick={() => update((s) => removePlayer(s, p.id))}
                aria-label={`remover ${p.name}`}
              >
                ✕
              </button>
            </li>
          );
        })}
      </ul>

      {withBounty && state.knockouts.length > 0 && (
        <details className="ctl__kolog">
          <summary>
            Eliminações da noite <span className="fig">({state.knockouts.length})</span>
          </summary>
          <ol>
            {[...state.knockouts].reverse().map((k) => (
              <li key={k.id}>
                <span className="ctl__kotime fig">
                  {new Date(k.at).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
                </span>
                <span className="ctl__kotext">
                  {byId.get(k.eliminatedId)?.name} por {byId.get(k.byId)?.name}
                  {k.rebuy && <span className="ctl__muted"> · voltou</span>}
                </span>
                <button className="ctl__rm" onClick={() => undo(k.id)} aria-label="apagar eliminação">
                  ✕
                </button>
              </li>
            ))}
          </ol>
        </details>
      )}

      {/* Portal: o painel anima com transform, o que prenderia o position:fixed. */}
      {koPlayer && createPortal(
        <div className="sheet" role="dialog" aria-modal="true" aria-label={`Quem eliminou ${koPlayer.name}?`}>
          <button className="sheet__backdrop" aria-label="Cancelar" onClick={() => setKoFor(null)} />
          <div className="sheet__card">
            <p className="sheet__eyebrow">💀 {koPlayer.name} caiu</p>
            <h3 className="sheet__title">Quem eliminou?</h3>
            <div className="sheet__grid">
              {possibleHunters(state, koPlayer.id).map((h) => (
                <button key={h.id} className="btn sheet__pick" onClick={() => eliminate(h.id)}>
                  {h.name}
                  {(huntCount.get(h.id) ?? 0) > 0 && (
                    <span className="sheet__count fig">🎯{huntCount.get(h.id)}</span>
                  )}
                </button>
              ))}
            </div>
            <p className="sheet__hint fig">
              {timesEliminated(state, koPlayer.id) + 1}ª queda de {koPlayer.name} · +{brl(state.bounty)} para quem eliminou
            </p>
            <button className="btn btn--ghost" onClick={() => setKoFor(null)}>
              Cancelar
            </button>
          </div>
        </div>,
        document.body,
      )}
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
  // Fechado durante o jogo para a tela ficar limpa; abre sozinho quando sobra um.
  const [open, setOpen] = useState(false);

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
  const withBounty = state.bounty > 0;
  const check = koCheck(state);
  // Sobrou um só? Ele é o 1º sugerido (dá para trocar).
  const suggested = lastStanding(state)?.name ?? "";
  const first = p1 || suggested;

  // Sugestão padrão de divisão do pódio: 50% / 30% / 20% do pote.
  const split = suggestSplit(totals.pot);
  function applySplit() {
    setZ1(String(split[0]));
    setZ2(String(split[1]));
    setZ3(String(split[2]));
  }

  async function finish() {
    const p1 = first;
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

    const draft = toTournamentDraft(state, podium);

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

  if (!open && !suggested) {
    return (
      <button className="btn btn--ghost ctl__finishopen" type="button" onClick={() => setOpen(true)}>
        Encerrar torneio…
      </button>
    );
  }

  return (
    <section className="panel panel--finish">
      <div className="panel__head">
        <h2 className="panel__title">Encerrar e salvar no ranking</h2>
        {!suggested && (
          <button className="ctl__link" type="button" onClick={() => setOpen(false)} disabled={busy}>
            Fechar
          </button>
        )}
      </div>
      {withBounty ? (
        <p className="panel__sub">
          Prêmio do pódio <b className="fig ctl__gold">{brl(totals.pot)}</b> · cabeças{" "}
          <b className="fig ctl__gold">{brl(totals.bountyPool)}</b>. O campeão leva também a própria
          cabeça.
        </p>
      ) : (
        <p className="panel__sub">Pote final: {brl(totals.pot)}. Escolha o pódio.</p>
      )}

      {totals.pot > 0 && (
        <button className="btn btn--ghost ctl__splitbtn" type="button" onClick={applySplit}>
          Sugerir 50/30/20 · {brl(split[0])} / {brl(split[1])} / {brl(split[2])}
        </button>
      )}

      <PodiumPick place="1º" names={names} taken={[p2, p3]} player={first} onPlayer={setP1} prize={z1} onPrize={setZ1} />
      <PodiumPick place="2º" names={names} taken={[first, p3]} player={p2} onPlayer={setP2} prize={z2} onPrize={setZ2} />
      <PodiumPick place="3º" names={names} taken={[first, p2]} player={p3} onPlayer={setP3} prize={z3} onPrize={setZ3} />

      {withBounty && first && check.diff !== 0 && (
        <p className="ctl__notice">
          Esperado {check.expected} eliminações, registradas {check.registered}. Dá para salvar
          assim mesmo.
        </p>
      )}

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
        placeholder="R$"
        aria-label={`Prêmio do ${place}`}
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
      <h2 className="panel__title">{tournament.mainEvent ? "Main Event salvo! 🏆" : "Torneio salvo! 🏆"}</h2>
      <p className="panel__sub">
        Torneio {tournament.id} · {new Date(tournament.date + "T00:00").toLocaleDateString("pt-BR")} ·
        pote {brl(tournament.pot ?? 0)}
        {tournament.bounty && <> · cabeças {brl(tournament.bounty.total)}</>}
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
