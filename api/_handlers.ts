// Lógica de API independente de framework — usada tanto pela função serverless
// da Vercel (api/*.ts) quanto pelo middleware de dev do Vite (vite.config.ts).
// Assim a mesma regra roda em produção e no `npm run dev`.
import { neon } from "@neondatabase/serverless";
import type { LiveState, Tournament } from "../src/data/types.ts";

const sql = neon(process.env.DATABASE_URL!);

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

const ok = (body: unknown): ApiResult => ({ status: 200, body });
const bad = (status: number, message: string): ApiResult => ({ status, body: { error: message } });

function authorized(req: ApiRequest): boolean {
  const expected = process.env.LIVE_TOKEN;
  // Se não houver token configurado, não bloqueia (dev). Em produção, configure.
  if (!expected) return true;
  return req.token === expected;
}

// ── /api/tournaments ─────────────────────────────────────────────────────────
export async function handleTournaments(req: ApiRequest): Promise<ApiResult> {
  if (req.method === "GET") {
    const rows = (await sql`
      select data from tournaments order by date asc, id asc
    `) as { data: Tournament }[];
    return ok(rows.map((r) => r.data));
  }

  if (req.method === "POST") {
    if (!authorized(req)) return bad(401, "não autorizado");
    const input = req.body as Partial<Tournament>;
    if (!input || typeof input.date !== "string") return bad(400, "torneio inválido");

    // Encerrar é repetível: se este jogo ao vivo já virou torneio (ex.: o
    // salvar funcionou mas apagar o ao vivo falhou), devolve o que já existe.
    if (typeof input.liveKey === "number") {
      const existing = (await sql`
        select data from tournaments where (data->>'liveKey')::bigint = ${input.liveKey} limit 1
      `) as { data: Tournament }[];
      if (existing.length > 0) return ok(existing[0].data);
    }

    const [{ next }] = (await sql`
      select coalesce(max(id), 0) + 1 as next from tournaments
    `) as { next: number }[];

    const tournament: Tournament = {
      id: next,
      date: input.date,
      buyIn: input.buyIn ?? 0,
      rebuy: input.rebuy ?? null,
      pot: input.pot ?? null,
      potEstimated: input.potEstimated,
      podium: input.podium ?? [],
      note: input.note,
      rebuys: input.rebuys,
      liveKey: input.liveKey,
    };

    await sql`
      insert into tournaments (id, date, data)
      values (${tournament.id}, ${tournament.date}, ${JSON.stringify(tournament)})
    `;
    return ok(tournament);
  }

  return bad(405, "método não suportado");
}

// ── /api/live ────────────────────────────────────────────────────────────────
export async function handleLive(req: ApiRequest): Promise<ApiResult> {
  if (req.method === "GET") {
    const rows = (await sql`
      select state, extract(epoch from updated_at) * 1000 as updated_at
      from live_tournament where id = 'current'
    `) as { state: LiveState; updated_at: number }[];
    if (rows.length === 0) return ok({ state: null });
    const state = { ...rows[0].state, updatedAt: Math.round(rows[0].updated_at) };
    return ok({ state });
  }

  if (req.method === "PUT") {
    if (!authorized(req)) return bad(401, "não autorizado");
    const state = req.body as LiveState;
    if (!state || typeof state !== "object") return bad(400, "estado inválido");
    const toSave: LiveState = { ...state, id: "current" };
    await sql`
      insert into live_tournament (id, state, updated_at)
      values ('current', ${JSON.stringify(toSave)}, now())
      on conflict (id) do update set state = excluded.state, updated_at = now()
    `;
    return ok({ ok: true });
  }

  if (req.method === "DELETE") {
    if (!authorized(req)) return bad(401, "não autorizado");
    await sql`delete from live_tournament where id = 'current'`;
    return ok({ ok: true });
  }

  return bad(405, "método não suportado");
}
