// Cálculos e helpers do torneio ao vivo, compartilhados entre controle e TV.
import type { LiveState, LiveTimer } from "../data/types";

export const DEFAULT_LEVEL_MIN = 15;

export interface LiveTotals {
  /** Nº de jogadores (buy-ins). */
  entries: number;
  /** Soma dos rebuys de todos. */
  totalRebuys: number;
  /** Total arrecadado em BRL = entries × buyIn + totalRebuys × rebuy. */
  pot: number;
}

export function liveTotals(s: LiveState): LiveTotals {
  const entries = s.players.length;
  const totalRebuys = s.players.reduce((sum, p) => sum + p.rebuys, 0);
  const pot = entries * s.buyIn + totalRebuys * s.rebuy;
  return { entries, totalRebuys, pot };
}

/** ms restantes no nível atual, calculado localmente a partir do estado. */
export function remainingMs(timer: LiveTimer, now = Date.now()): number {
  if (timer.running && timer.levelEndsAt != null) {
    return Math.max(0, timer.levelEndsAt - now);
  }
  return timer.remainingMs ?? timer.levelDurationMs;
}

/** Formata ms como mm:ss (ou h:mm:ss se passar de 1h). */
export function formatClock(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

/** Tempo decorrido do torneio, formatado (ex.: "1h23"). */
export function elapsedLabel(startedAt: number, now = Date.now()): string {
  const total = Math.max(0, Math.round((now - startedAt) / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  if (h > 0) return `${h}h${String(m).padStart(2, "0")}`;
  return `${m}min`;
}

/** Horário HH:MM de um epoch ms. */
export function clockTime(epoch: number): string {
  return new Date(epoch).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

export const brl = (n: number) =>
  n.toLocaleString("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 0 });

/**
 * Data yyyy-mm-dd no fuso do aparelho. Não use `toISOString()`: ele é UTC e,
 * num jogo depois das 21h (UTC-3), gravaria o dia seguinte.
 */
export function todayLocal(d = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** Estado inicial de um torneio novo. */
export function newLiveState(buyIn: number, rebuy: number): LiveState {
  const now = Date.now();
  return {
    id: "current",
    date: todayLocal(),
    buyIn,
    rebuy,
    startedAt: now,
    players: [],
    timer: {
      running: false,
      level: 1,
      smallBlind: 25,
      bigBlind: 50,
      ante: 0,
      levelDurationMs: DEFAULT_LEVEL_MIN * 60_000,
      levelEndsAt: null,
      remainingMs: DEFAULT_LEVEL_MIN * 60_000,
    },
    status: "running",
  };
}

export function uid(): string {
  return Math.random().toString(36).slice(2, 9);
}

/** Chave para comparar nomes: ignora caixa, acentos e espaços extras. */
export function nameKey(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}

/**
 * Separa nomes colados (linhas ou vírgulas) em novos e repetidos — repetido é
 * quem já está na mesa ou aparece duas vezes na mesma colagem.
 */
export function splitNewNames(raw: string, existing: string[]): { added: string[]; dupes: string[] } {
  const seen = new Set(existing.map(nameKey));
  const added: string[] = [];
  const dupes: string[] = [];
  for (const n of raw.split(/[\n,]+/).map((x) => x.trim().replace(/\s+/g, " ")).filter(Boolean)) {
    const key = nameKey(n);
    if (seen.has(key)) dupes.push(n);
    else {
      seen.add(key);
      added.push(n);
    }
  }
  return { added, dupes };
}

/**
 * Ajusta o fim do nível em `deltaMs`. Com o nível já vencido, "+1 min" conta a
 * partir de agora (antes somava a um horário no passado e não fazia nada).
 */
export function adjustTimer(timer: LiveTimer, deltaMs: number, now = Date.now()): LiveTimer {
  if (timer.running && timer.levelEndsAt != null) {
    const levelEndsAt =
      deltaMs > 0
        ? Math.max(now, timer.levelEndsAt) + deltaMs
        : Math.max(now, timer.levelEndsAt + deltaMs);
    return { ...timer, levelEndsAt };
  }
  const base = timer.remainingMs ?? timer.levelDurationMs;
  return { ...timer, remainingMs: Math.max(0, base + deltaMs) };
}

/**
 * Troca a duração do nível. Se o nível está parado e intocado (cheio), o
 * restante acompanha a nova duração; senão, o restante atual é mantido.
 */
export function setLevelDuration(timer: LiveTimer, minutes: number): LiveTimer {
  const levelDurationMs = minutes * 60_000;
  const untouched = !timer.running && timer.remainingMs === timer.levelDurationMs;
  return { ...timer, levelDurationMs, remainingMs: untouched ? levelDurationMs : timer.remainingMs };
}
