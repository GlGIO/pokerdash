import type { Place, Tournament } from "../data/types";

// ── Classificação ────────────────────────────────────────────────────────────

/** Pontos da temporada por colocação. */
export const POINTS: Record<Place, number> = { 1: 5, 2: 3, 3: 1 };

export interface PlayerRank {
  /** Posição; empate completo (pontos e prêmio total) divide a posição. */
  rank: number;
  player: string;
  first: number;
  second: number;
  third: number;
  podiums: number;
  /** 5 por título, 3 por vice, 1 por 3º. */
  points: number;
  /** Prêmios de pódio em BRL. */
  podiumWon: number;
  /** Cabeças em BRL (eliminações + a própria cabeça do campeão). */
  bountyWon: number;
  /** podiumWon + bountyWon — desempate da temporada. */
  totalWon: number;
  /** Eliminações feitas (só torneios com bounty). */
  knockouts: number;
}

export interface BountyTake {
  knockouts: number;
  won: number;
}

/**
 * Quanto cada um levou de bounty num torneio: cada eliminação paga uma cabeça a
 * quem eliminou, e o campeão leva também a própria última cabeça.
 */
export function bountyEarnings(t: Tournament): Map<string, BountyTake> {
  const out = new Map<string, BountyTake>();
  if (!t.bounty) return out;
  const { value, knockouts } = t.bounty;
  const add = (player: string, ko: number) => {
    const cur = out.get(player) ?? { knockouts: 0, won: 0 };
    cur.knockouts += ko;
    cur.won += value;
    out.set(player, cur);
  };
  for (const k of knockouts) add(k.by, 1);
  const winner = t.podium.find((p) => p.place === 1);
  if (winner) add(winner.player, 0);
  return out;
}

/** Total de bounties de um torneio em BRL (0 se não teve). */
export function bountyTotal(t: Tournament): number {
  return t.bounty?.total ?? 0;
}

/**
 * Classificação por pontos (5/3/1). Desempate: prêmio total (pódio + bounty),
 * depois títulos, depois nome.
 */
export function computeRanking(tournaments: Tournament[]): PlayerRank[] {
  const map = new Map<string, Omit<PlayerRank, "rank">>();
  const get = (player: string) => {
    let cur = map.get(player);
    if (!cur) {
      cur = {
        player,
        first: 0,
        second: 0,
        third: 0,
        podiums: 0,
        points: 0,
        podiumWon: 0,
        bountyWon: 0,
        totalWon: 0,
        knockouts: 0,
      };
      map.set(player, cur);
    }
    return cur;
  };

  for (const t of tournaments) {
    for (const p of t.podium) {
      const cur = get(p.player);
      if (p.place === 1) cur.first += 1;
      else if (p.place === 2) cur.second += 1;
      else if (p.place === 3) cur.third += 1;
      cur.podiums += 1;
      cur.points += POINTS[p.place];
      cur.podiumWon += p.prize ?? 0;
    }
    for (const [player, take] of bountyEarnings(t)) {
      const cur = get(player);
      cur.bountyWon += take.won;
      cur.knockouts += take.knockouts;
    }
  }

  const sorted = [...map.values()]
    .map((r) => ({ ...r, totalWon: r.podiumWon + r.bountyWon }))
    .sort(
      (a, b) =>
        b.points - a.points ||
        b.totalWon - a.totalWon ||
        b.first - a.first ||
        a.player.localeCompare(b.player, "pt-BR"),
    );

  let rank = 0;
  return sorted.map((r, i) => {
    const prev = sorted[i - 1];
    if (!prev || prev.points !== r.points || prev.totalWon !== r.totalWon) rank = i + 1;
    return { rank, ...r };
  });
}

// ── Totais ───────────────────────────────────────────────────────────────────

export interface Totals {
  tournaments: number;
  /**
   * Dinheiro distribuído em prêmios = soma dos potes conhecidos + bounties.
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

export function computeTotals(tournaments: Tournament[]): Totals {
  let distributed = 0;
  const podiumPlayers = new Set<string>();
  const champions = new Set<string>();
  const dates: string[] = [];

  for (const t of tournaments) {
    if (t.pot != null) distributed += t.pot;
    distributed += bountyTotal(t);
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

// ── Recordes ─────────────────────────────────────────────────────────────────

export interface RecordItem {
  label: string;
  /** Manchete do recorde (nome do jogador ou uma cifra). */
  headline: string;
  /** true quando a manchete é um número/cifra (renderiza em mono). */
  numeric: boolean;
  /** Linha de contexto abaixo da manchete. */
  sub: string;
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

  // Mais títulos.
  const titleLeader = [...ranking]
    .filter((r) => r.first > 0)
    .sort((a, b) => b.first - a.first || b.podiums - a.podiums)[0];
  if (titleLeader) {
    records.push({
      label: "Mais títulos",
      headline: titleLeader.player,
      numeric: false,
      sub: `${titleLeader.first} ${titleLeader.first === 1 ? "título" : "títulos"} em ${titleLeader.podiums} pódios`,
    });
  }

  // Maior faturamento acumulado (pódio + bounty).
  const earner = [...ranking].sort((a, b) => b.totalWon - a.totalWon)[0];
  if (earner && earner.totalWon > 0) {
    records.push({
      label: "Maior faturamento",
      headline: earner.player,
      numeric: false,
      sub: `${brl0(earner.totalWon)} acumulados`,
    });
  }

  // Maior pote de uma noite (pódio + bounties).
  const nightTotal = (t: Tournament) => (t.pot ?? 0) + bountyTotal(t);
  const potTourney = [...tournaments]
    .filter((t) => t.pot != null)
    .sort((a, b) => nightTotal(b) - nightTotal(a))[0];
  if (potTourney) {
    records.push({
      label: "Maior pote",
      headline: brl0(nightTotal(potTourney)),
      numeric: true,
      sub: `Torneio ${potTourney.id} · ${dmy(potTourney.date)}`,
    });
  }

  // Caçador de cabeças: mais eliminações no recorte.
  const hunter = [...ranking]
    .filter((r) => r.knockouts > 0)
    .sort((a, b) => b.knockouts - a.knockouts || b.bountyWon - a.bountyWon)[0];
  if (hunter) {
    records.push({
      label: "Caçador de cabeças",
      headline: hunter.player,
      numeric: false,
      sub: `${hunter.knockouts} ${hunter.knockouts === 1 ? "eliminação" : "eliminações"} · ${brl0(hunter.bountyWon)} em cabeças`,
    });
  }

  // Maior bounty numa noite (por jogador).
  let best: { player: string; won: number; t: Tournament } | null = null;
  for (const t of tournaments) {
    for (const [player, take] of bountyEarnings(t)) {
      if (!best || take.won > best.won) best = { player, won: take.won, t };
    }
  }
  if (best) {
    records.push({
      label: "Maior bounty numa noite",
      headline: brl0(best.won),
      numeric: true,
      sub: `${best.player} · Torneio ${best.t.id}`,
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

// ── Temporada e troféus ─────────────────────────────────────────────────────

export type SeasonStatus = "open" | "closed";

/**
 * A temporada fecha quando o Main Event daquele ano é salvo (é o grand finale)
 * ou quando o ano acaba. `today` = yyyy-mm-dd local.
 */
export function seasonStatus(tournaments: Tournament[], year: string, today: string): SeasonStatus {
  if (today.slice(0, 4) > year) return "closed";
  const hasMain = tournaments.some((t) => t.mainEvent && t.date.slice(0, 4) === year);
  return hasMain ? "closed" : "open";
}

export interface SeasonTrophy {
  /** Mais de um = co-campeões (empate em pontos e prêmio total). */
  players: string[];
  points: number;
  first: number;
  second: number;
  third: number;
  totalWon: number;
}

export interface MainEventTrophy {
  player: string;
  date: string;
  tournamentId: number;
  prize: number | null;
  bountyWon: number;
  knockouts: number;
}

export interface YearTrophies {
  year: string;
  status: SeasonStatus;
  /** Campeão da temporada (só com a temporada fechada). */
  season: SeasonTrophy | null;
  /** Vencedor do Main Event do ano, se houve. */
  mainEvent: MainEventTrophy | null;
}

/** Os empatados no topo da classificação (pontos e prêmio total). */
export function leaders(ranking: PlayerRank[]): PlayerRank[] {
  return ranking.filter((r) => r.rank === 1);
}

function seasonTrophy(ranking: PlayerRank[]): SeasonTrophy | null {
  const top = leaders(ranking);
  if (top.length === 0 || top[0].points === 0) return null;
  const r = top[0];
  return {
    players: top.map((x) => x.player),
    points: r.points,
    first: r.first,
    second: r.second,
    third: r.third,
    totalWon: r.totalWon,
  };
}

function mainEventTrophy(tournaments: Tournament[]): MainEventTrophy | null {
  const t = [...tournaments]
    .filter((x) => x.mainEvent)
    .sort((a, b) => b.date.localeCompare(a.date))[0];
  const winner = t?.podium.find((p) => p.place === 1);
  if (!t || !winner) return null;
  const take = bountyEarnings(t).get(winner.player);
  return {
    player: winner.player,
    date: t.date,
    tournamentId: t.id,
    prize: winner.prize,
    bountyWon: take?.won ?? 0,
    knockouts: take?.knockouts ?? 0,
  };
}

/** Troféus de cada ano, do mais recente ao mais antigo. */
export function trophies(tournaments: Tournament[], today: string): YearTrophies[] {
  return seasonsOf(tournaments).map((year) => {
    const inYear = bySeason(tournaments, year);
    const status = seasonStatus(tournaments, year, today);
    return {
      year,
      status,
      season: status === "closed" ? seasonTrophy(computeRanking(inYear)) : null,
      mainEvent: mainEventTrophy(inYear),
    };
  });
}

export interface SeasonRace {
  leaders: PlayerRank[];
  /** Primeiro perseguidor (null se não há). */
  chaser: PlayerRank | null;
  /** Pontos de vantagem sobre o perseguidor. */
  gap: number | null;
}

/** Quem lidera a temporada e por quanto. */
export function seasonRace(ranking: PlayerRank[]): SeasonRace | null {
  const top = leaders(ranking);
  if (top.length === 0) return null;
  const chaser = ranking.find((r) => r.rank > 1) ?? null;
  return { leaders: top, chaser, gap: chaser ? top[0].points - chaser.points : null };
}
