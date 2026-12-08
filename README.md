# Pokerzinho 🃏

Ranking, histórico **e torneio ao vivo** dos jogos de poker do grupo. Front em
**Vite + React + TypeScript**; dados no **Neon (Postgres)** via funções
serverless da **Vercel**. Ranking, totais e pódios são **calculados
automaticamente** a partir dos torneios.

Três telas (mesma URL, caminhos diferentes):

| Rota    | Para quê |
|---------|----------|
| `/`     | Dashboard — ranking, recordes, histórico. |
| `/live` | Controle do torneio ao vivo (celular): jogadores, rebuys, timer/blinds. Protegido por PIN. |
| `/tv`   | Tela da TV — timer gigante, blinds e total na mesa. Só leitura, atualiza por polling. |

Ao **encerrar** em `/live` você escolhe o pódio 1º/2º/3º e o torneio é gravado no
banco, aparecendo no ranking na hora.

## Rodar localmente

```bash
npm install
cp .env.example .env   # preencha DATABASE_URL (Neon) e LIVE_TOKEN
npm run db:setup       # cria as tabelas e semeia o histórico de tournaments.ts
npm run dev            # http://localhost:5173
```

O `npm run dev` também serve a API (`/api/*`) via um middleware do Vite, igual à
Vercel — não precisa de `vercel dev`. **Atenção:** ele usa o `DATABASE_URL` do
`.env`, ou seja, grava no banco de verdade.

Para ensaiar o `/live` e a `/tv` sem tocar no banco, use o modo mock:

```bash
npm run dev:mock   # dados em memória (semeados com tournaments.ts), sem PIN
```

Tudo some quando o servidor reinicia.

Outros comandos:

```bash
npm test         # testes (Vitest) das regras: pontos, bounty, troféus, fila de gravação
npm run build    # gera o site em dist/ (roda o type-check antes)
npm run preview  # serve o build de produção localmente
```

## Deploy na Vercel

1. Importe o repo na Vercel (framework detectado: **Vite**; a pasta `api/` vira
   funções serverless automaticamente).
2. Em **Settings → Environment Variables**, configure `DATABASE_URL` e
   `LIVE_TOKEN` (os mesmos do `.env`).
3. Rode `npm run db:setup` uma vez (local, com o `.env` apontando pro Neon) para
   criar as tabelas e semear o histórico.

O `LIVE_TOKEN` é o PIN que a tela `/live` pede para poder gravar; a `/tv` não
precisa dele. Guarde-o só com quem vai operar o torneio.

## Adicionar um torneio manualmente

O jeito normal de lançar um torneio é jogar ao vivo em `/live` e **Encerrar** — o
registro entra no banco sozinho. Para lançar/corrigir na mão, o histórico-semente
fica em [`src/data/tournaments.ts`](src/data/tournaments.ts); edite e rode
`npm run db:setup` (faz *upsert* por `id`, não duplica). Formato de um bloco:

```ts
{
  id: 23,
  date: "2026-09-12",        // yyyy-mm-dd
  buyIn: 30,
  rebuy: 20,                 // null se não teve/foi registrado
  pot: 480,                  // null se não registrado
  // potEstimated: true,     // use quando o pote for estimativa (mostra "≈")
  podium: [
    { place: 1, player: "Giovanni", prize: 240 },
    { place: 2, player: "Aldo", prize: 144 },
    { place: 3, player: "Cecatto", prize: 96 },
    // prize: null + prizeNote: "sem prêmio em R$"  → quando não teve valor
  ],
  note: "9 buy-ins + 7 rebuys.",   // opcional
  // rebuys: { unit: 20, totalCount: 7, total: 140, entries: [...] }  // opcional
},
```

Salvou o arquivo, o ranking se recalcula sozinho. Não precisa editar nenhum
componente. Regras de contagem e ordenação ficam em
[`src/lib/stats.ts`](src/lib/stats.ts).

## Estrutura

```
api/
  _handlers.ts        lógica da API (GET/POST torneios, GET/PUT/DELETE live)
  tournaments.ts      função serverless /api/tournaments (Vercel)
  live.ts             função serverless /api/live (Vercel)
scripts/
  db-setup.ts         cria as tabelas no Neon e semeia o histórico
src/
  data/
    types.ts          modelo de dados (Tournament + LiveState, ...)
    tournaments.ts    histórico-semente para popular o banco
  lib/
    stats.ts          ranking, totais, recordes, campeão e filtro por temporada
    format.ts         formatação de R$, datas e contagens
  live/
    api.ts            cliente HTTP; logic.ts   cálculos + helpers do timer
    LiveControl.tsx   tela /live (controle);  TvDisplay.tsx  tela /tv
  components/         Masthead, Controls, ChampionFeature, Leaderboard,
                      PotChart, Ledger, Notes
  App.tsx / App.css   dashboard + estilos (busca torneios da API)
  main.tsx            roteia / , /live e /tv
  index.css           tokens de design (paleta e fontes)
```

O dev server serve a API via plugin em [`vite.config.ts`](vite.config.ts).

O visual segue a direção descrita em [`design.md`](design.md) — pele inspirada
em **Balatro** (mesa de feltro, tipografia pixel, cartas adesivo). Há filtro por
temporada, filtro por jogador (toque num nome) e um gráfico das boladas ao longo
do tempo.

## Fonte dos dados

Reconstruído da exportação do grupo no WhatsApp (jul/2024 a ago/2026). Detalhes,
estimativas e ressalvas estão na seção **Metodologia** dentro do próprio site.
