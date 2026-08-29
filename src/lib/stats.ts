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
  /**
   * Dinheiro distribuído em prêmios = soma dos potes conhecidos.
   * Em poker caseiro o pote é a premiação (buy-ins + rebuys viram o pote e
   * são pagos ao pódio), então é uma cifra só — não faz sentido separar
   * "movimentado" de "prêmios".
   */
  distributed: number;
  /** Vencedores distintos (pessoas com pelo menos um título). */
  champions: number;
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
  let distributed = 0;
  const podiumPlayers = new Set<string>();
  const champions = new Set<string>();
  const dates: string[] = [];

  for (const t of tournaments) {
    if (t.pot != null) distributed += t.pot;
    for (const p of t.podium) {
      podiumPlayers.add(p.player);
      if (p.place === 1) champions.add(p.player);
    }
    dates.push(t.date);
  }

  dates.sort();

  return {
    tournaments: tournaments.length,
    distributed,
    champions: champions.size,
    podiumPlayers: podiumPlayers.size,
    firstDate: dates[0] ?? "",
    lastDate: dates[dates.length - 1] ?? "",
  };
}

/** Total de rebuys em dinheiro de um torneio (quando registrado). */
export function rebuyTotal(t: Tournament): number | null {
  return t.rebuys?.total ?? null;
}

/** Anos distintos com torneio, do mais recente ao mais antigo. */
export function seasonsOf(tournaments: Tournament[]): string[] {
  const years = new Set(tournaments.map((t) => t.date.slice(0, 4)));
  return [...years].sort((a, b) => b.localeCompare(a));
}

/** Filtra por temporada (ano) ou devolve tudo quando `season` é "all". */
export function bySeason(tournaments: Tournament[], season: string): Tournament[] {
  if (season === "all") return tournaments;
  return tournaments.filter((t) => t.date.slice(0, 4) === season);
}

export interface Champion {
  player: string;
  prize: number | null;
  date: string;
  tournamentId: number;
  pot: number | null;
  note?: string;
}

export interface RecordItem {
  label: string;
  /** Manchete do recorde (nome do jogador ou uma cifra). */
  headline: string;
  /** true quando a manchete é um número/cifra (renderiza em mono). */
  numeric: boolean;
  /** Linha de contexto abaixo da manchete. */
  sub: string;
}

/** Vencedor do torneio mais recente que teve resultado registrado. */
export function reigningChampion(tournaments: Tournament[]): Champion | null {
  const withWinner = tournaments
    .filter((t) => t.podium.some((p) => p.place === 1))
    .sort((a, b) => b.date.localeCompare(a.date));
  const t = withWinner[0];
  if (!t) return null;
  const winner = t.podium.find((p) => p.place === 1)!;
  return {
    player: winner.player,
    prize: winner.prize,
    date: t.date,
    tournamentId: t.id,
    pot: t.pot,
    note: t.note,
  };
}

/**
 * "Destaques" do almanaque — os recordes que valem virar manchete.
 * Recebe o ranking já calculado para evitar recomputar.
 */
export function computeRecords(
  tournaments: Tournament[],
  ranking: PlayerRank[],
): RecordItem[] {
  const records: RecordItem[] = [];
  const brl0 = (n: number) =>
    n.toLocaleString("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 0 });
  const dmy = (iso: string) => {
    const [y, m, d] = iso.split("-");
    return `${d}/${m}/${y}`;
  };

  // Mais títulos (o ranking já ordena por títulos, então o topo vence o desempate).
  const titleLeader = [...ranking].sort((a, b) => b.first - a.first || b.podiums - a.podiums)[0];
  if (titleLeader) {
    records.push({
      label: "Mais títulos",
      headline: titleLeader.player,
      numeric: false,
      sub: `${titleLeader.first} ${titleLeader.first === 1 ? "título" : "títulos"} em ${titleLeader.podiums} pódios`,
    });
  }

  // Maior faturamento acumulado.
  const earner = [...ranking].sort((a, b) => b.totalWon - a.totalWon)[0];
  if (earner) {
    records.push({
      label: "Maior faturamento",
      headline: earner.player,
      numeric: false,
      sub: `${brl0(earner.totalWon)} acumulados`,
    });
  }

  // Maior pote de uma noite.
  const potTourney = [...tournaments]
    .filter((t) => t.pot != null)
    .sort((a, b) => (b.pot ?? 0) - (a.pot ?? 0))[0];
  if (potTourney) {
    records.push({
      label: "Maior pote",
      headline: brl0(potTourney.pot!),
      numeric: true,
      sub: `Torneio ${potTourney.id} · ${dmy(potTourney.date)}`,
    });
  }

  // Aproveitamento perfeito: só vitórias, com 2+ títulos.
  const perfect = ranking.find((r) => r.first >= 2 && r.second === 0 && r.third === 0);
  if (perfect) {
    records.push({
      label: "Aproveitamento perfeito",
      headline: perfect.player,
      numeric: false,
      sub: `${perfect.first} jogos no pódio, ${perfect.first} títulos`,
    });
  }

  return records;
}
