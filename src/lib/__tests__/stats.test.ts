import { describe, expect, it } from "vitest";
import type { Tournament } from "../../data/types";
import { tournaments as seed } from "../../data/tournaments";
import {
  bountyEarnings,
  bySeason,
  computeRanking,
  computeRecords,
  computeTotals,
  seasonRace,
  seasonStatus,
  trophies,
} from "../stats";

const t = (over: Partial<Tournament> & Pick<Tournament, "id" | "date">): Tournament => ({
  buyIn: 100,
  rebuy: 60,
  pot: null,
  podium: [],
  ...over,
});

// Main Event fictício: A vence, B vice, C 3º. Cabeça de R$ 30.
const main = t({
  id: 100,
  date: "2026-12-11",
  pot: 700,
  mainEvent: true,
  podium: [
    { place: 1, player: "A", prize: 400 },
    { place: 2, player: "B", prize: 200 },
    { place: 3, player: "C", prize: 100 },
  ],
  bounty: {
    value: 30,
    total: 300,
    knockouts: [
      { eliminated: "D", by: "A" },
      { eliminated: "E", by: "B" },
      { eliminated: "C", by: "A" },
      { eliminated: "B", by: "A" },
    ],
  },
});

describe("bountyEarnings", () => {
  it("paga uma cabeça por eliminação e a própria cabeça ao campeão", () => {
    const e = bountyEarnings(main);
    expect(e.get("A")).toEqual({ knockouts: 3, won: 120 }); // 3 × 30 + 30
    expect(e.get("B")).toEqual({ knockouts: 1, won: 30 });
    expect(e.has("C")).toBe(false);
  });

  it("torneio sem bounty não paga nada", () => {
    expect(bountyEarnings(t({ id: 1, date: "2026-01-01" })).size).toBe(0);
  });
});

describe("computeRanking", () => {
  it("pontua 5/3/1 e soma bounty ao prêmio total", () => {
    const r = computeRanking([main]);
    const a = r.find((x) => x.player === "A")!;
    expect(a.points).toBe(5);
    expect(a.podiumWon).toBe(400);
    expect(a.bountyWon).toBe(120);
    expect(a.totalWon).toBe(520);
    expect(a.knockouts).toBe(3);
  });

  it("desempata pontos pelo prêmio total", () => {
    const r = computeRanking([
      t({ id: 1, date: "2026-01-01", podium: [{ place: 1, player: "X", prize: 100 }] }),
      t({ id: 2, date: "2026-02-01", podium: [{ place: 1, player: "Y", prize: 300 }] }),
    ]);
    expect(r.map((x) => [x.player, x.rank])).toEqual([
      ["Y", 1],
      ["X", 2],
    ]);
  });

  it("empate completo divide a posição", () => {
    const r = computeRanking([
      t({ id: 1, date: "2026-01-01", podium: [{ place: 1, player: "X", prize: null }] }),
      t({ id: 2, date: "2026-02-01", podium: [{ place: 1, player: "Y", prize: null }] }),
    ]);
    expect(r.map((x) => x.rank)).toEqual([1, 1]);
  });

  it("2025 (semente): Aldo lidera por pontos", () => {
    const r = computeRanking(bySeason(seed, "2025"));
    expect(r[0].player).toBe("Aldo");
    expect(r[0].points).toBe(11);
    expect(r[1].player).toBe("Matheus Dias");
  });
});

describe("seasonStatus", () => {
  it("fecha quando o ano acaba", () => {
    expect(seasonStatus([], "2025", "2026-01-01")).toBe("closed");
    expect(seasonStatus([], "2026", "2026-12-08")).toBe("open");
  });

  it("fecha quando o Main Event do ano é salvo", () => {
    expect(seasonStatus([main], "2026", "2026-12-11")).toBe("closed");
  });
});

describe("trophies", () => {
  const today = "2026-12-08";

  it("2024 (semente): co-campeões", () => {
    const y = trophies(seed, today).find((x) => x.year === "2024")!;
    expect(y.status).toBe("closed");
    expect(y.season?.players.sort()).toEqual(["Giuseppe Sandrini", "João Rafael"]);
  });

  it("2025 (semente): Aldo campeão, sem Main Event", () => {
    const y = trophies(seed, today).find((x) => x.year === "2025")!;
    expect(y.season?.players).toEqual(["Aldo"]);
    expect(y.mainEvent).toBeNull();
  });

  it("ano aberto não tem campeão da temporada ainda", () => {
    const y = trophies(seed, today).find((x) => x.year === "2026")!;
    expect(y.status).toBe("open");
    expect(y.season).toBeNull();
  });

  it("Main Event salvo fecha o ano e dá os dois troféus", () => {
    const y = trophies([main], "2026-12-11").find((x) => x.year === "2026")!;
    expect(y.status).toBe("closed");
    expect(y.season?.players).toEqual(["A"]);
    expect(y.mainEvent).toMatchObject({ player: "A", prize: 400, bountyWon: 120, knockouts: 3 });
  });
});

describe("totais e recordes", () => {
  it("distribuído soma pote + bounties", () => {
    expect(computeTotals([main]).distributed).toBe(1000);
  });

  it("recordes incluem caçador e maior bounty", () => {
    const recs = computeRecords([main], computeRanking([main]));
    const byLabel = Object.fromEntries(recs.map((r) => [r.label, r]));
    expect(byLabel["Caçador de cabeças"].headline).toBe("A");
    expect(byLabel["Maior bounty numa noite"].sub).toContain("A");
  });

  it("seasonRace mostra a vantagem do líder", () => {
    const race = seasonRace(computeRanking([main]))!;
    expect(race.leaders.map((l) => l.player)).toEqual(["A"]);
    expect(race.gap).toBe(2); // 5 − 3
  });
});
