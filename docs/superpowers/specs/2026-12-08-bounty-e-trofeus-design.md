# Bounty, troféus e caça a bugs — design

**Data:** 2026-12-08 · **Edição especial (Main Event 2026):** 2026-12-11 (sexta)

## Objetivo

1. Deixar o `/live` confiável para a edição especial (bugs da rodada 1).
2. Suportar torneio com **bounty fixo** no `/live`, na `/tv` e no histórico.
3. Criar **troféus por ano**: Campeão da Temporada (pontos) e Campeão do Main Event, numa
   Sala de troféus no dashboard.

## Decisões

| Tema | Decisão |
|---|---|
| Formato do bounty | Fixo (knockout clássico) |
| Valores da edição especial | Buy-in R$ 100 = R$ 70 pote + R$ 30 cabeça · Rebuy R$ 60 = R$ 30 pote + R$ 30 cabeça |
| Rebuy | Volta com cabeça nova (cada entrada = uma cabeça) |
| Pagamento da cabeça | Cada eliminação paga o valor da cabeça a quem eliminou; o campeão leva a própria última cabeça |
| Histórico | Bounty fica gravado no torneio e entra no prêmio total do jogador |
| Troféus | Campeão da Temporada + Campeão do Main Event. "Caçador de cabeças" é recorde, não troféu |
| Regra da temporada | Pontos 5 / 3 / 1 (1º/2º/3º); desempate pelo prêmio total (pódio + bounty); empate completo = co-campeões |
| Peso do Main Event na temporada | Igual aos outros (5/3/1) |
| Retroativo | Sim. 2025 → Aldo (11 pts × Matheus Dias 10). 2024 → Giuseppe Sandrini e João Rafael co-campeões |
| Classificação do dashboard | Passa a ser por pontos (mesma regra do campeão da temporada) |
| Fechamento da temporada | Ao salvar o Main Event do ano; sem Main Event, ao virar o ano (fecha quando a data atual é posterior a 31/12 daquele ano) |
| Armazenamento | Tudo derivado dos torneios (sem tabela de troféus) |

## Modelo de dados

Os torneios já são guardados inteiros em JSONB no Neon, então campos novos não exigem migração.

### `Tournament` (salvo)

```ts
interface Knockout {
  eliminated: string; // nome
  by: string;         // nome
}

interface TournamentBounty {
  /** Valor de cada cabeça em BRL. */
  value: number;
  /** value × (entradas + rebuys), gravado ao encerrar. */
  total: number;
  knockouts: Knockout[];
}

interface Tournament {
  // ...campos atuais
  /** Edição especial de fim de ano. */
  mainEvent?: boolean;
  bounty?: TournamentBounty;
  /** Chave do jogo ao vivo de origem (startedAt). Usada para não duplicar ao encerrar. */
  liveKey?: number;
}
```

- `pot` passa a significar **só o prêmio do pódio**: (buy-in − bounty) × entradas + (rebuy − bounty) × rebuys.
- Total de bounties de um torneio = `bounty.total`, calculado ao encerrar a partir do jogo ao vivo para não depender de reconstrução.

### `LiveState` (ao vivo)

```ts
interface LiveKnockout {
  id: string;
  eliminatedId: string;
  byId: string;
  at: number; // epoch ms
}

interface LivePlayer {
  id: string;
  name: string;
  rebuys: number;
  /** true = eliminado sem rebuy (fora do torneio). */
  out?: boolean;
}

interface LiveState {
  // ...campos atuais (buyIn e rebuy = preço cheio)
  /** Valor da cabeça. 0 = torneio sem bounty. */
  bounty: number;
  mainEvent: boolean;
  knockouts: LiveKnockout[];
}
```

Estados antigos sem `bounty`/`mainEvent`/`knockouts` são lidos como `0`/`false`/`[]`.

## Regras derivadas (`src/lib/`)

Funções puras, todas cobertas por teste:

- `liveTotals(state)`: `entries`, `totalRebuys`, `pot` (pódio), `bountyPool` (= bounty × (entries + rebuys)), `alive`.
- `bountyEarnings(tournament)`: mapa jogador → R$. Cada knockout soma `value` a quem eliminou e o 1º lugar soma mais um `value` (a própria cabeça).
- `koCheck(state)`: eliminações esperadas = entradas + rebuys − 1; compara com as registradas e devolve a diferença para o aviso.
- `canEliminate(state, eliminatedId)`: a pessoa ainda não está fora e as eliminações dela ainda não passam de 1 + rebuys. Ninguém elimina a si mesmo, e um jogador fora não elimina ninguém.
- `computeRanking`: adiciona `points` (5/3/1), `podiumWon`, `bountyWon` e `totalWon = podiumWon + bountyWon`. Ordem: pontos → prêmio total → títulos → nome. Jogadores com bounty e sem pódio também aparecem (0 pts).
- `seasonStatus(tournaments, year, today)`: `"closed"` se houver Main Event salvo naquele ano ou se `today` for posterior a 31/12/`year`; senão, `"open"`.
- `trophies(tournaments, today)`: por ano, `{ year, status, season: { players[], points, campaign } | null, mainEvent: { player, date, prize, bounty } | null }`. Co-campeões quando pontos e prêmio total empatam no topo.
- `computeTotals.distributed`: soma pote + `bounty.total`.
- Recordes novos: "Caçador de cabeças" (mais eliminações no recorte) e "Maior bounty numa noite".
- `todayLocal()`: data `yyyy-mm-dd` no fuso local (substitui o `toISOString()`).
- `parseMoney(str)`: aceita "50", "50,5", "1.000", "1.000,50" e devolve `number | null` (null = inválido, sem virar 0 em silêncio).

## `/live` (controle)

### Iniciar
- Campos: Buy-in, Rebuy, **Bounty (R$)**, **☐ Main Event**.
- Prévia da divisão: "Buy-in R$ 100 → R$ 70 pote + R$ 30 cabeça · Rebuy R$ 60 → R$ 30 pote + R$ 30 cabeça".
- Aviso (não bloqueia) se o bounty for maior que o rebuy ou maior/igual ao buy-in.

### Durante
- Jogador: nome, contador de rebuys (−/+), **🎯 cabeças · R$**, botão **💀 Caiu** (só quando há bounty) e remover.
- "Caiu" abre a lista "Quem eliminou?" com os jogadores vivos (exceto a própria pessoa). Escolher grava o knockout e abre **"Fez rebuy?" [Sim] [Não]**. "Sim" soma 1 rebuy; "Não" marca `out`.
- Jogadores `out` ficam acinzentados no fim da lista, com "voltar" (desfaz o `out`).
- Barra com a última eliminação + **Desfazer** (remove o knockout; se gerou rebuy ou `out` naquele fluxo, desfaz também).
- Lista "Eliminações da noite" (recolhível), com remover em cada item.
- Nomes duplicados não são aceitos ao adicionar (comparação sem caixa/acentos); o nome repetido é ignorado com aviso.

### Encerrar
- 1º lugar pré-selecionado com o único jogador vivo, quando houver exatamente um.
- O mesmo jogador não pode ser escolhido em duas colocações (opções já usadas ficam desabilitadas).
- Prêmio via `parseMoney`; valor inválido mostra erro no campo.
- Resumo: "Pote do pódio R$ X · Bounties R$ Y" e a conferência "esperado N eliminações, registradas M" (aviso, não bloqueia).
- Salva com `mainEvent`, `bounty` e `liveKey = startedAt`.

## `/tv`

Só muda quando `bounty > 0` ou `mainEvent`:
- Card de pote dividido: **PRÊMIO DO PÓDIO** e **BOUNTIES**.
- Bloco **CAÇADORES**: top 3 por eliminações (contagem + R$).
- Faixa **última eliminação**: "💀 Aldo eliminado por Cecatto · +R$ 30", destacada por 8 s quando chega um knockout novo pelo polling (detecta pelo id).
- Contador "7 de 10 vivos" no lugar de "jogadores".
- Main Event: topo "MAIN EVENT 2026" com troféu dourado.

## Dashboard

- **Classificação (I):** ordenada por pontos, número de pontos em destaque, pips mantidos, nota da regra. O prêmio total soma pódio + bounty, com tooltip da divisão.
- **Card de destaque:** temporada aberta → "Corrida 2026": líder, pontos e vantagem para o 2º. Temporada fechada → "Campeão de AAAA" com troféu (e co-campeões). "Todas" → campeão da temporada mais recente fechada. O "Campeão em exercício" sai.
- **Sala de troféus (nova seção):** prateleira por ano (mais recente primeiro), sempre com todos os anos e sem filtro. Cartas douradas no estilo da pele Balatro (`design.md`): Campeão da Temporada (nome, pontos, campanha; selo "dividido" em co-campeões) e Main Event (vencedor, data, prêmio + cabeças; só existe a partir de 2026). Ano aberto mostra silhuetas "em disputa".
- **Recordes:** + "Caçador de cabeças", + "Maior bounty numa noite".
- **Torneio a torneio (II):** selo 🏆 MAIN EVENT e fundo dourado sutil; detalhe com bloco "Cabeças" (jogador · eliminações · R$) e "Pote R$ X + bounties R$ Y". No gráfico das boladas, a parte de bounty fica empilhada em outro tom.
- **Masthead:** "Distribuído" inclui bounties.

## Correções de bugs (rodada 1)

**Graves:**
1. Data do torneio em UTC → `todayLocal()`.
2. Falha ao carregar o `/live` caía no formulário de novo torneio (risco de sobrescrever) → tela de erro com "tentar de novo".
3. "Descartar" sem confirmação e com erro engolido → confirmação inline em dois toques; erro exibido e estado mantido se falhar.
4. Encerrar podia duplicar o torneio → `POST /api/tournaments` com `liveKey`: se já existir torneio com essa chave, devolve o existente. Na nova tentativa, refaz só o que faltou.
5. PUTs concorrentes fora de ordem → fila com um PUT por vez, sempre do estado mais recente; nova tentativa com backoff (1 s, 2 s, 4 s, até 15 s) quando falha. "Salvo" só quando não há nada pendente.

**Médios:**
6. Números com vírgula viravam 0 → `parseMoney`.
7. Mesma pessoa em várias colocações e nomes duplicados → validação (ver `/live`).
8. Campo Min/nível não deixava apagar → input com estado local em texto, grava no blur/Enter.
9. Nível zerado: o botão principal vira "Próximo nível ⏭"; "+1 min" com o nível vencido passa a valer "agora + 1 min".
10. "Campeão em exercício" errado ao filtrar ano passado → substituído pelo card da seção Dashboard.

## Fases e prazo

O Main Event é **sexta, 11/12**. As fases 1–4 precisam estar em produção até **quinta, 10/12**, para dar tempo do ensaio. A fase 5 só lê dados que a fase 4 já grava, então pode ir depois do evento sem perder nada.

| Fase | Conteúdo | Meta |
|---|---|---|
| 1 | Bugs graves 1–5 | 09/12 |
| 2 | Bugs médios 6–9 + Vitest | 09/12 |
| 3 | Tipos e regras em `lib/` (bounty, pontos, troféus) com testes | 10/12 |
| 4 | Bounty no `/live` e na `/tv` + ensaio geral | 10/12 |
| 5 | Dashboard: pontos, corrida, Sala de troféus, recordes, histórico | após 11/12 (ou antes, se sobrar tempo) |

## Testes

- **Vitest** (novo, dev dependency) para `src/lib/` e `src/live/logic.ts`: pontos e desempate, co-campeões 2024, campeão 2025 = Aldo, conta do bounty (inclui a cabeça do campeão), `koCheck`, `canEliminate`, `seasonStatus`, `todayLocal`, `parseMoney`.
- `npm run lint`, `npm test` e `npm run build` antes de cada commit.
- **Ensaio geral no navegador** (fim da fase 4): Main Event simulado com 10 jogadores, rebuys, eliminações, desfazer, queda de rede (DevTools offline) e encerrar; `/live` no celular e `/tv` aberta ao mesmo tempo.
- O ensaio roda contra um **branch do Neon**, com o `.env` local apontando para ele, nunca contra o banco de produção.

## Fora do escopo

- Bounty progressivo (PKO) e cabeças premiadas.
- Troféus manuais ou inventados (tabela de troféus).
- Mais de um controle simultâneo no `/live` (continua last-write-wins, um celular por vez).
- Edição de torneios já salvos pelo app.
