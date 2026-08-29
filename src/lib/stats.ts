import type { Tournament } from "../data/types";

export interface PlayerRank {
  rank: number;
  player: string;
  first: number;
  second: number;
  third: number;
  podiums: number;
  totalWon: number;
}

export interface Totals {
  tournaments: number;
  /** Soma dos potes conhecidos ou estimados. */
  moved: number;
  /** Soma de todos os prêmios registrados. */
  prizes: number;
  /** Jogadores distintos que já subiram ao pódio. */
  podiumPlayers: number;
  /** Intervalo de datas com pelo menos um torneio. */
  firstDate: string;
  lastDate: string;
}

/**
 * Ranking geral. Ordena por títulos, depois vices, depois terceiros, depois
 * total de pódios, depois total ganho — a mesma regra do relatório original.
 */
export function computeRanking(tournaments: Tournament[]): PlayerRank[] {
  const map = new Map<string, Omit<PlayerRank, "rank">>();

  for (const t of tournaments) {
    for (const p of t.podium) {
      const cur =
        map.get(p.player) ??
        { player: p.player, first: 0, second: 0, third: 0, podiums: 0, totalWon: 0 };
      if (p.place === 1) cur.first += 1;
      else if (p.place === 2) cur.second += 1;
      else if (p.place === 3) cur.third += 1;
      cur.podiums += 1;
      cur.totalWon += p.prize ?? 0;
      map.set(p.player, cur);
    }
  }

  return [...map.values()]
    .sort(
      (a, b) =>
        b.first - a.first ||
        b.second - a.second ||
        b.third - a.third ||
        b.podiums - a.podiums ||
        b.totalWon - a.totalWon ||
        a.player.localeCompare(b.player, "pt-BR"),
    )
    .map((r, i) => ({ rank: i + 1, ...r }));
}

export function computeTotals(tournaments: Tournament[]): Totals {
  let moved = 0;
  let prizes = 0;
  const podiumPlayers = new Set<string>();
  const dates: string[] = [];

  for (const t of tournaments) {
    if (t.pot != null) moved += t.pot;
    for (const p of t.podium) {
      if (p.prize != null) prizes += p.prize;
      podiumPlayers.add(p.player);
    }
    dates.push(t.date);
  }

  dates.sort();

  return {
    tournaments: tournaments.length,
    moved,
    prizes,
    podiumPlayers: podiumPlayers.size,
    firstDate: dates[0] ?? "",
    lastDate: dates[dates.length - 1] ?? "",
  };
}

/** Total de rebuys em dinheiro de um torneio (quando registrado). */
export function rebuyTotal(t: Tournament): number | null {
  return t.rebuys?.total ?? null;
}
