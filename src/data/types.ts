// Modelo de dados do Pokerzinho.
// Fonte da verdade: a lista de torneios em `tournaments.ts`.
// Ranking, totais e pódios são derivados daqui (ver `lib/stats.ts`).

export type Place = 1 | 2 | 3;

export interface PodiumEntry {
  place: Place;
  player: string;
  /** Prêmio em BRL. `null` = prêmio não registrado ou sem prêmio em dinheiro. */
  prize: number | null;
  /** Observação quando não há valor (ex.: "prêmio não registrado", "sem prêmio em R$"). */
  prizeNote?: string;
}

export interface RebuyEntry {
  player: string;
  /** Quantidade de rebuys (pode ser fracionário, ex.: split 0.5). */
  count: number;
  amount: number;
}

export interface RebuyBreakdown {
  /** Valor unitário do rebuy. */
  unit: number;
  /** Total de rebuys contados. */
  totalCount: number;
  /** Soma em BRL. */
  total: number;
  /** Lista parcial ou completa por jogador. */
  partial?: boolean;
  entries: RebuyEntry[];
}

export interface Tournament {
  id: number;
  /** Data ISO (yyyy-mm-dd). */
  date: string;
  buyIn: number;
  /** `null` = não registrado ("n/d"). */
  rebuy: number | null;
  /** Pote em BRL. `null` = não registrado. */
  pot: number | null;
  /** Pote estimado a partir das conversas. */
  potEstimated?: boolean;
  /** Pódio conhecido, ordenado por colocação. Pode ter menos de 3 entradas. */
  podium: PodiumEntry[];
  /** Nota curta do torneio (contexto, contagem de buy-ins, curiosidades). */
  note?: string;
  /** Detalhe de rebuys por jogador, quando a lista foi postada no grupo. */
  rebuys?: RebuyBreakdown;
}
