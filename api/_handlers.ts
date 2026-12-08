// Lógica de API independente de framework — usada tanto pela função serverless
// da Vercel (api/*.ts) quanto pelo middleware de dev do Vite (vite.config.ts).
// Assim a mesma regra roda em produção e no `npm run dev`.
//
// O armazenamento é plugável: Neon em produção, memória no `npm run dev:mock`
// (ver `api/_memory.ts`) — dá para ensaiar sem tocar no banco real.
import { neon } from "@neondatabase/serverless";
import type { LiveState, Tournament } from "../src/data/types.ts";

export interface ApiRequest {
  method: string;
  query: Record<string, string | undefined>;
  body: unknown;
  token: string | undefined;
}

export interface ApiResult {
  status: number;
  body: unknown;
}

/** Onde os dados moram. */
export interface Store {
  listTournaments(): Promise<Tournament[]>;
  findByLiveKey(liveKey: number): Promise<Tournament | null>;
  nextTournamentId(): Promise<number>;
  insertTournament(t: Tournament): Promise<void>;
  getLive(): Promise<{ state: LiveState; updatedAt: number } | null>;
  putLive(state: LiveState): Promise<void>;
  deleteLive(): Promise<void>;
}

const ok = (body: unknown): ApiResult => ({ status: 200, body });
const bad = (status: number, message: string): ApiResult => ({ status, body: { error: message } });

function checkToken(req: ApiRequest): boolean {
  const expected = process.env.LIVE_TOKEN;
  // Se não houver token configurado, não bloqueia (dev). Em produção, configure.
  if (!expected) return true;
  return req.token === expected;
}

export function createHandlers(
  store: Store,
  /** `false` só no modo mock (dados em memória): sem PIN para ensaiar. */
  opts: { requireToken?: boolean } = {},
) {
  const authorized = (req: ApiRequest) => opts.requireToken === false || checkToken(req);

  // ── /api/tournaments ───────────────────────────────────────────────────────
  async function handleTournaments(req: ApiRequest): Promise<ApiResult> {
    if (req.method === "GET") return ok(await store.listTournaments());

    if (req.method === "POST") {
      if (!authorized(req)) return bad(401, "não autorizado");
      const input = req.body as Partial<Tournament>;
      if (!input || typeof input.date !== "string") return bad(400, "torneio inválido");

      // Encerrar é repetível: se este jogo ao vivo já virou torneio (ex.: o
      // salvar funcionou mas apagar o ao vivo falhou), devolve o que já existe.
      if (typeof input.liveKey === "number") {
        const existing = await store.findByLiveKey(input.liveKey);
        if (existing) return ok(existing);
      }

      const tournament: Tournament = {
        id: await store.nextTournamentId(),
        date: input.date,
        buyIn: input.buyIn ?? 0,
        rebuy: input.rebuy ?? null,
        pot: input.pot ?? null,
        potEstimated: input.potEstimated,
        podium: input.podium ?? [],
        note: input.note,
        rebuys: input.rebuys,
        liveKey: input.liveKey,
        mainEvent: input.mainEvent,
        bounty: input.bounty,
      };

      await store.insertTournament(tournament);
      return ok(tournament);
    }

    return bad(405, "método não suportado");
  }

  // ── /api/live ──────────────────────────────────────────────────────────────
  async function handleLive(req: ApiRequest): Promise<ApiResult> {
    if (req.method === "GET") {
      const row = await store.getLive();
      if (!row) return ok({ state: null });
      return ok({ state: { ...row.state, updatedAt: row.updatedAt } });
    }

    if (req.method === "PUT") {
      if (!authorized(req)) return bad(401, "não autorizado");
      const state = req.body as LiveState;
      if (!state || typeof state !== "object") return bad(400, "estado inválido");
      await store.putLive({ ...state, id: "current" });
      return ok({ ok: true });
    }

    if (req.method === "DELETE") {
      if (!authorized(req)) return bad(401, "não autorizado");
      await store.deleteLive();
      return ok({ ok: true });
    }

    return bad(405, "método não suportado");
  }

  return { handleTournaments, handleLive };
}

// ── Neon (produção) ──────────────────────────────────────────────────────────
// A conexão é criada só no primeiro uso, para o modo mock não exigir DATABASE_URL.
let _sql: ReturnType<typeof neon> | null = null;
const db = () => (_sql ??= neon(process.env.DATABASE_URL!));

export const neonStore: Store = {
  async listTournaments() {
    const rows = (await db()`
      select data from tournaments order by date asc, id asc
    `) as { data: Tournament }[];
    return rows.map((r) => r.data);
  },
  async findByLiveKey(liveKey) {
    const rows = (await db()`
      select data from tournaments where (data->>'liveKey')::bigint = ${liveKey} limit 1
    `) as { data: Tournament }[];
    return rows[0]?.data ?? null;
  },
  async nextTournamentId() {
    const [{ next }] = (await db()`
      select coalesce(max(id), 0) + 1 as next from tournaments
    `) as { next: number }[];
    return next;
  },
  async insertTournament(t) {
    await db()`
      insert into tournaments (id, date, data)
      values (${t.id}, ${t.date}, ${JSON.stringify(t)})
    `;
  },
  async getLive() {
    const rows = (await db()`
      select state, extract(epoch from updated_at) * 1000 as updated_at
      from live_tournament where id = 'current'
    `) as { state: LiveState; updated_at: number }[];
    if (rows.length === 0) return null;
    return { state: rows[0].state, updatedAt: Math.round(rows[0].updated_at) };
  },
  async putLive(state) {
    await db()`
      insert into live_tournament (id, state, updated_at)
      values ('current', ${JSON.stringify(state)}, now())
      on conflict (id) do update set state = excluded.state, updated_at = now()
    `;
  },
  async deleteLive() {
    await db()`delete from live_tournament where id = 'current'`;
  },
};

export const { handleTournaments, handleLive } = createHandlers(neonStore);
