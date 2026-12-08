// Armazenamento em memória para o `npm run dev:mock`: começa com o histórico do
// repositório (`src/data/tournaments.ts`) e some quando o servidor reinicia.
// Serve para ensaiar o /live e a /tv sem tocar no Neon de produção.
import type { LiveState, Tournament } from "../src/data/types.ts";
import { tournaments as seed } from "../src/data/tournaments.ts";
import type { Store } from "./_handlers.ts";

export function createMemoryStore(): Store {
  const tournaments: Tournament[] = structuredClone(seed);
  let live: { state: LiveState; updatedAt: number } | null = null;

  return {
    async listTournaments() {
      return [...tournaments].sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);
    },
    async findByLiveKey(liveKey) {
      return tournaments.find((t) => t.liveKey === liveKey) ?? null;
    },
    async nextTournamentId() {
      return Math.max(0, ...tournaments.map((t) => t.id)) + 1;
    },
    async insertTournament(t) {
      tournaments.push(structuredClone(t));
    },
    async getLive() {
      return live ? structuredClone(live) : null;
    },
    async putLive(state) {
      live = { state: structuredClone(state), updatedAt: Date.now() };
    },
    async deleteLive() {
      live = null;
    },
  };
}
