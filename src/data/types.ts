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
  /**
   * `startedAt` do jogo ao vivo que gerou este torneio. O servidor usa como
   * chave para não gravar o mesmo torneio duas vezes ao encerrar.
   */
  liveKey?: number;
}

// ─────────────────────────────────────────────────────────────────────────────
// Torneio AO VIVO
//
// Um único estado ativo por vez, guardado no Neon (linha `id = "current"`).
// O controle (/live) grava o estado inteiro; a TV (/tv) só lê, por polling.
// O relógio conta localmente a partir de `levelEndsAt` (timestamp absoluto),
// então o polling pode ser lento sem travar a contagem.
// ─────────────────────────────────────────────────────────────────────────────

export interface LivePlayer {
  id: string;
  name: string;
  /** Quantidade de rebuys deste jogador. */
  rebuys: number;
}

export interface LiveTimer {
  /** true = contando; false = pausado. */
  running: boolean;
  /** Nível atual (1-based). */
  level: number;
  smallBlind: number;
  bigBlind: number;
  /** Ante opcional (0 = sem ante). */
  ante: number;
  /** Duração configurada do nível atual, em ms. */
  levelDurationMs: number;
  /** Quando `running`: epoch ms em que o nível termina. */
  levelEndsAt: number | null;
  /** Quando pausado: ms restantes no nível. */
  remainingMs: number | null;
}

export interface LiveState {
  /** Sempre "current" (linha única no banco). */
  id: string;
  /** Data ISO (yyyy-mm-dd) do torneio. */
  date: string;
  buyIn: number;
  rebuy: number;
  /** epoch ms do início do torneio. */
  startedAt: number;
  players: LivePlayer[];
  timer: LiveTimer;
  status: "running" | "finished";
  /** epoch ms da última atualização (preenchido pelo servidor). */
  updatedAt?: number;
}
