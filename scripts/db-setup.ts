// Cria as tabelas no Neon e semeia o histórico a partir de `src/data/tournaments.ts`.
//
//   npm run db:setup
//
// Idempotente: pode rodar quantas vezes quiser. As tabelas são criadas se não
// existirem e os torneios do arquivo são "upsertados" por id (não duplica).
import "dotenv/config";
import { neon } from "@neondatabase/serverless";
import { tournaments } from "../src/data/tournaments";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("Faltando DATABASE_URL no .env");
  process.exit(1);
}

const sql = neon(url);

async function main() {
  // Histórico + torneios finalizados. Guardamos o objeto Tournament inteiro em
  // JSONB (lossless); `date` fica em coluna própria só para ordenar.
  await sql`
    create table if not exists tournaments (
      id    integer primary key,
      date  date not null,
      data  jsonb not null
    )
  `;

  // Estado do torneio ao vivo — uma linha só (id = 'current').
  await sql`
    create table if not exists live_tournament (
      id          text primary key,
      state       jsonb not null,
      updated_at  timestamptz not null default now()
    )
  `;

  // Semeia o histórico versionado no repo (upsert por id).
  for (const t of tournaments) {
    await sql`
      insert into tournaments (id, date, data)
      values (${t.id}, ${t.date}, ${JSON.stringify(t)})
      on conflict (id) do update set date = excluded.date, data = excluded.data
    `;
  }

  const [{ count }] = (await sql`select count(*)::int as count from tournaments`) as {
    count: number;
  }[];
  console.log(`OK — ${count} torneios no banco.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
