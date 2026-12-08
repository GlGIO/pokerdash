// Cálculos e helpers do torneio ao vivo, compartilhados entre controle e TV.
import type { LivePlayer, LiveState, LiveTimer, PodiumEntry, Tournament } from "../data/types";

export const DEFAULT_LEVEL_MIN = 15;

export interface LiveTotals {
  /** Nº de jogadores (buy-ins). */
  entries: number;
  /** Soma dos rebuys de todos. */
  totalRebuys: number;
  /**
   * Prêmio do pódio em BRL = entradas × (buy-in − cabeça) + rebuys × (rebuy − cabeça).
   * Sem bounty, é o total arrecadado.
   */
  pot: number;
  /** Total das cabeças = cabeça × (entradas + rebuys). 0 sem bounty. */
  bountyPool: number;
  /** Jogadores ainda vivos (só faz sentido com bounty; sem bounty = todos). */
  alive: number;
}

export function liveTotals(s: LiveState): LiveTotals {
  const entries = s.players.length;
  const totalRebuys = s.players.reduce((sum, p) => sum + p.rebuys, 0);
  const head = s.bounty;
  const pot =
    entries * Math.max(0, s.buyIn - head) + totalRebuys * Math.max(0, s.rebuy - head);
  const bountyPool = head * (entries + totalRebuys);
  const alive = s.players.filter((p) => !isOut(s, p.id)).length;
  return { entries, totalRebuys, pot, bountyPool, alive };
}

// ── Bounty ao vivo ──────────────────────────────────────────────────────────

/** Quantas vezes a pessoa foi eliminada. */
export function timesEliminated(s: LiveState, playerId: string): number {
  return s.knockouts.filter((k) => k.eliminatedId === playerId).length;
}

/** Cabeças que a pessoa já colocou na mesa (buy-in + rebuys). */
export function headsOf(p: LivePlayer): number {
  return 1 + p.rebuys;
}

/** Fora = já perdeu todas as cabeças que colocou. */
export function isOut(s: LiveState, playerId: string): boolean {
  const p = s.players.find((x) => x.id === playerId);
  if (!p) return true;
  return timesEliminated(s, playerId) >= headsOf(p);
}

/** Quem pode ser marcado como eliminado agora. */
export function canBeEliminated(s: LiveState, playerId: string): boolean {
  return s.bounty > 0 && !isOut(s, playerId);
}

/** Quem pode ter eliminado `eliminatedId` (vivos, exceto a própria pessoa). */
export function possibleHunters(s: LiveState, eliminatedId: string): LivePlayer[] {
  return s.players.filter((p) => p.id !== eliminatedId && !isOut(s, p.id));
}

export interface Hunter {
  id: string;
  name: string;
  knockouts: number;
  /** knockouts × cabeça (sem a cabeça do campeão — essa só no fim). */
  won: number;
}

/** Caçadores ordenados por eliminações (empate: quem chegou primeiro). */
export function hunters(s: LiveState): Hunter[] {
  const order = new Map<string, number>();
  const count = new Map<string, number>();
  s.knockouts.forEach((k, i) => {
    count.set(k.byId, (count.get(k.byId) ?? 0) + 1);
    order.set(k.byId, i); // última eliminação
  });
  return s.players
    .filter((p) => count.has(p.id))
    .map((p) => ({ id: p.id, name: p.name, knockouts: count.get(p.id)!, won: count.get(p.id)! * s.bounty }))
    .sort((a, b) => b.knockouts - a.knockouts || order.get(a.id)! - order.get(b.id)!);
}

/** Conferência: toda cabeça cai, menos a última do campeão. */
export function koCheck(s: LiveState): { expected: number; registered: number; diff: number } {
  const { entries, totalRebuys } = liveTotals(s);
  const expected = Math.max(0, entries + totalRebuys - 1);
  const registered = s.knockouts.length;
  return { expected, registered, diff: expected - registered };
}

/** O único vivo, quando sobra exatamente um (sugestão de campeão). */
export function lastStanding(s: LiveState): LivePlayer | null {
  if (s.bounty <= 0 || s.players.length < 2) return null;
  const alive = s.players.filter((p) => !isOut(s, p.id));
  return alive.length === 1 ? alive[0] : null;
}

/** Registra uma eliminação. Devolve o estado sem mudança se não for válida. */
export function addKnockout(
  s: LiveState,
  eliminatedId: string,
  byId: string,
  id: string,
  at = Date.now(),
): LiveState {
  if (eliminatedId === byId) return s;
  if (!canBeEliminated(s, eliminatedId) || isOut(s, byId)) return s;
  return { ...s, knockouts: [...s.knockouts, { id, eliminatedId, byId, at }] };
}

/** "Fez rebuy?" → Sim: volta com cabeça nova e marca a eliminação. */
export function rebuyAfterKnockout(s: LiveState, knockoutId: string): LiveState {
  const ko = s.knockouts.find((k) => k.id === knockoutId);
  if (!ko || ko.rebuy) return s;
  return {
    ...s,
    knockouts: s.knockouts.map((k) => (k.id === knockoutId ? { ...k, rebuy: true } : k)),
    players: s.players.map((p) => (p.id === ko.eliminatedId ? { ...p, rebuys: p.rebuys + 1 } : p)),
  };
}

/** Desfaz uma eliminação (e o rebuy que veio junto, se houve). */
export function removeKnockout(s: LiveState, knockoutId: string): LiveState {
  const ko = s.knockouts.find((k) => k.id === knockoutId);
  if (!ko) return s;
  return {
    ...s,
    knockouts: s.knockouts.filter((k) => k.id !== knockoutId),
    players: ko.rebuy
      ? s.players.map((p) =>
          p.id === ko.eliminatedId ? { ...p, rebuys: Math.max(0, p.rebuys - 1) } : p,
        )
      : s.players,
  };
}

/** Remove um jogador e as eliminações em que ele aparece. */
export function removePlayer(s: LiveState, playerId: string): LiveState {
  return {
    ...s,
    players: s.players.filter((p) => p.id !== playerId),
    knockouts: s.knockouts.filter((k) => k.eliminatedId !== playerId && k.byId !== playerId),
  };
}

/**
 * Estados gravados antes do bounty não têm os campos novos — completa com os
 * padrões de um torneio sem bounty.
 */
export function normalizeLive(s: LiveState): LiveState {
  return {
    ...s,
    bounty: s.bounty ?? 0,
    mainEvent: s.mainEvent ?? false,
    knockouts: s.knockouts ?? [],
  };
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
export function newLiveState(
  buyIn: number,
  rebuy: number,
  opts: { bounty?: number; mainEvent?: boolean } = {},
): LiveState {
  const now = Date.now();
  return {
    id: "current",
    date: todayLocal(),
    buyIn,
    rebuy,
    bounty: opts.bounty ?? 0,
    mainEvent: opts.mainEvent ?? false,
    knockouts: [],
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
 * Troca a duração do nível e aplica no relógio na hora (ex.: 30 → 30:00):
 * pausado, o restante vira a duração nova; rodando, o fim do nível é
 * reprogramado a partir de agora.
 */
export function setLevelDuration(timer: LiveTimer, minutes: number, now = Date.now()): LiveTimer {
  const levelDurationMs = Math.max(1, minutes) * 60_000;
  return {
    ...timer,
    levelDurationMs,
    remainingMs: timer.running ? null : levelDurationMs,
    levelEndsAt: timer.running ? now + levelDurationMs : null,
  };
}

/**
 * Monta o torneio que vai para o histórico a partir do jogo ao vivo. O `pot` é
 * o prêmio do pódio; as cabeças vão em `bounty` (com os nomes, não ids).
 */
export function toTournamentDraft(s: LiveState, podium: PodiumEntry[]): Omit<Tournament, "id"> {
  const totals = liveTotals(s);
  const nameOf = new Map(s.players.map((p) => [p.id, p.name]));
  const rebuyEntries = s.players
    .filter((p) => p.rebuys > 0)
    .map((p) => ({ player: p.name, count: p.rebuys, amount: p.rebuys * s.rebuy }));

  return {
    date: s.date,
    buyIn: s.buyIn,
    rebuy: s.rebuy,
    pot: totals.pot,
    podium,
    note: `${totals.entries} buy-ins + ${totals.totalRebuys} rebuys.`,
    rebuys:
      totals.totalRebuys > 0
        ? {
            unit: s.rebuy,
            totalCount: totals.totalRebuys,
            total: totals.totalRebuys * s.rebuy,
            entries: rebuyEntries,
          }
        : undefined,
    liveKey: s.startedAt,
    mainEvent: s.mainEvent || undefined,
    bounty:
      s.bounty > 0
        ? {
            value: s.bounty,
            total: totals.bountyPool,
            knockouts: s.knockouts
              .filter((k) => nameOf.has(k.eliminatedId) && nameOf.has(k.byId))
              .map((k) => ({ eliminated: nameOf.get(k.eliminatedId)!, by: nameOf.get(k.byId)! })),
          }
        : undefined,
  };
}

// ── Encerramento: divisão sugerida e resumo para o WhatsApp ─────────────────

/**
 * Divisão padrão do prêmio: 50% / 30% / 20% do pote (do pódio, com bounty).
 * Arredonda para reais inteiros e joga a sobra no 3º para o total bater com o pote.
 */
export function suggestSplit(pot: number): [number, number, number] {
  if (pot <= 0) return [0, 0, 0];
  const p1 = Math.round(pot * 0.5);
  const p2 = Math.round(pot * 0.3);
  const p3 = Math.max(0, pot - p1 - p2);
  return [p1, p2, p3];
}

const MEDALS = ["🥇", "🥈", "🥉"];

/** dd/mm/aaaa a partir de "aaaa-mm-dd" (sem fuso). */
function brDate(iso: string): string {
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

/** Formata contagem de rebuy permitindo meio (0.5 → "½", 1.5 → "1½"). */
function rebuyCount(count: number): string {
  const whole = Math.floor(count);
  const half = count - whole >= 0.5;
  if (whole === 0 && half) return "½";
  return half ? `${whole}½` : String(whole);
}

/** Remove repetidos preservando a ordem. */
function dedupe(names: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const n of names) {
    const key = nameKey(n);
    if (n && !seen.has(key)) {
      seen.add(key);
      out.push(n.trim());
    }
  }
  return out;
}

/**
 * Mensagem pronta para colar no grupo do WhatsApp ao encerrar o torneio.
 * `players` (opcional) é a lista completa de participantes do ao vivo — quando
 * ausente, a lista é reconstruída do pódio + rebuys (pode faltar quem não
 * pontuou nem deu rebuy).
 */
export function waSummary(
  t: Tournament,
  totals: LiveTotals,
  players?: { name: string; rebuys: number }[],
): string {
  const lines: string[] = [];
  lines.push(
    t.mainEvent
      ? `🏆 *POKERZINHO · MAIN EVENT ${t.date.slice(0, 4)}* — ${brDate(t.date)}`
      : `🃏 *POKERZINHO* — ${brDate(t.date)}`,
  );
  lines.push("");
  lines.push(`👥 ${totals.entries} jogadores · 🔁 ${totals.totalRebuys} rebuys`);
  if (t.bounty) {
    lines.push(`💰 Pódio: ${brl(totals.pot)} · 🎯 Cabeças: ${brl(t.bounty.total)} (${brl(t.bounty.value)} cada)`);
  } else {
    lines.push(`💰 Arrecadado: ${brl(totals.pot)}`);
  }
  lines.push("");
  lines.push("🏆 *Pódio*");
  for (const p of t.podium) {
    const medal = MEDALS[p.place - 1] ?? `${p.place}º`;
    const prize = p.prize != null ? ` — ${brl(p.prize)}` : "";
    lines.push(`${medal} ${p.player}${prize}`);
  }

  // Cabeças por caçador (eliminações × valor; o campeão leva a própria cabeça).
  if (t.bounty && t.bounty.knockouts.length > 0) {
    const count = new Map<string, number>();
    for (const k of t.bounty.knockouts) count.set(k.by, (count.get(k.by) ?? 0) + 1);
    const winner = t.podium.find((p) => p.place === 1)?.player;
    const list = [...count].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "pt-BR"));
    lines.push("");
    lines.push("🎯 *Cabeças*");
    for (const [player, n] of list) {
      const won = (n + (player === winner ? 1 : 0)) * t.bounty.value;
      lines.push(`• ${player} ×${n} — ${brl(won)}${player === winner ? " (com a própria)" : ""}`);
    }
  }

  // Participantes: lista completa do ao vivo, ou reconstruída do que foi salvo.
  const names =
    players && players.length > 0
      ? dedupe(players.map((p) => p.name))
      : dedupe([
          ...t.podium.map((p) => p.player),
          ...(t.rebuys?.entries ?? []).map((r) => r.player),
        ]);
  if (names.length > 0) {
    lines.push("");
    lines.push(`👤 *Participantes* (${names.length})`);
    lines.push(names.join(", "));
  }

  // Rebuys por jogador (maior primeiro). Usa a lista do ao vivo se veio dela.
  const rebuyList = (
    players && players.length > 0
      ? players.filter((p) => p.rebuys > 0).map((p) => ({ player: p.name, count: p.rebuys }))
      : (t.rebuys?.entries ?? []).map((r) => ({ player: r.player, count: r.count }))
  ).sort((a, b) => b.count - a.count || a.player.localeCompare(b.player, "pt-BR"));
  if (rebuyList.length > 0) {
    lines.push("");
    const amount = t.rebuys?.total;
    lines.push(`🔁 *Rebuys*${amount ? ` — ${brl(amount)}` : ""}`);
    for (const r of rebuyList) lines.push(`• ${r.player} ×${rebuyCount(r.count)}`);
  }

  const prizeTotal = t.podium.reduce((sum, p) => sum + (p.prize ?? 0), 0);
  if (prizeTotal > 0) {
    lines.push("");
    lines.push(`Prêmios distribuídos: ${brl(prizeTotal)}`);
  }
  return lines.join("\n");
}
