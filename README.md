# Pokerzinho 🃏

Ranking geral e histórico dos torneios de poker do grupo. Site estático em
**Vite + React + TypeScript**, com todos os dados versionados no próprio repo.
Ranking, totais e pódios são **calculados automaticamente** a partir da lista de
torneios — você só cadastra o torneio, o resto se atualiza sozinho.

## Rodar localmente

```bash
npm install
npm run dev      # http://localhost:5173
```

Outros comandos:

```bash
npm run build    # gera o site em dist/ (roda o type-check antes)
npm run preview  # serve o build de produção localmente
```

## Adicionar um torneio novo

Todos os dados ficam em [`src/data/tournaments.ts`](src/data/tournaments.ts).
Para lançar o torneio do mês, copie o último bloco, incremente o `id` e preencha:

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
src/
  data/
    types.ts          modelo de dados (Tournament, PodiumEntry, ...)
    tournaments.ts     ← a fonte da verdade; edite aqui
  lib/
    stats.ts          ranking, totais, recordes, campeão e filtro por temporada
    format.ts         formatação de R$, datas e contagens
  components/         Masthead, Controls (filtros), ChampionFeature,
                      Leaderboard, PotChart, Ledger, Notes
  App.tsx / App.css   página + estilos
  index.css           tokens de design (paleta e fontes)
```

O visual segue a direção descrita em [`design.md`](design.md) — pele inspirada
em **Balatro** (mesa de feltro, tipografia pixel, cartas adesivo). Há filtro por
temporada, filtro por jogador (toque num nome) e um gráfico das boladas ao longo
do tempo.

## Fonte dos dados

Reconstruído da exportação do grupo no WhatsApp (jul/2024 a ago/2026). Detalhes,
estimativas e ressalvas estão na seção **Metodologia** dentro do próprio site.
