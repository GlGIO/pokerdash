// Cálculos e helpers do torneio ao vivo, compartilhados entre controle e TV.
import type { LiveState, LiveTimer, Tournament } from "../data/types";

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

/** Estado inicial de um torneio novo. */
export function newLiveState(buyIn: number, rebuy: number): LiveState {
  const now = Date.now();
  return {
    id: "current",
    date: new Date().toISOString().slice(0, 10),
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

/**
 * Divisão padrão do prêmio: 50% / 30% / 20% do pote.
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
    const key = n.trim().toLowerCase();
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
  lines.push(`🃏 *POKERZINHO* — ${brDate(t.date)}`);
  lines.push("");
  lines.push(`👥 ${totals.entries} jogadores · 🔁 ${totals.totalRebuys} rebuys`);
  lines.push(`💰 Arrecadado: ${brl(totals.pot)}`);
  lines.push("");
  lines.push("🏆 *Pódio*");
  for (const p of t.podium) {
    const medal = MEDALS[p.place - 1] ?? `${p.place}º`;
    const prize = p.prize != null ? ` — ${brl(p.prize)}` : "";
    lines.push(`${medal} ${p.player}${prize}`);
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
