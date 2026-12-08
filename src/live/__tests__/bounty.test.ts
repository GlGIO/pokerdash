import { describe, expect, it } from "vitest";
import type { LiveState } from "../../data/types";
import {
  addKnockout,
  hunters,
  isOut,
  koCheck,
  lastStanding,
  liveTotals,
  newLiveState,
  normalizeLive,
  possibleHunters,
  rebuyAfterKnockout,
  removeKnockout,
  removePlayer,
  suggestSplit,
  toTournamentDraft,
  waSummary,
} from "../logic";

/** Main Event: buy-in 100 (70 + 30), rebuy 60 (30 + 30), 4 jogadores. */
function mesa(): LiveState {
  const s = newLiveState(100, 60, { bounty: 30, mainEvent: true });
  return {
    ...s,
    players: ["a", "b", "c", "d"].map((id) => ({ id, name: id.toUpperCase(), rebuys: 0 })),
  };
}

describe("liveTotals com bounty", () => {
  it("separa prêmio do pódio e cabeças", () => {
    let s = mesa();
    s = { ...s, players: s.players.map((p) => (p.id === "a" ? { ...p, rebuys: 2 } : p)) };
    const t = liveTotals(s);
    expect(t.pot).toBe(4 * 70 + 2 * 30); // 340
    expect(t.bountyPool).toBe(6 * 30); // 180
    expect(t.alive).toBe(4);
  });

  it("sem bounty o pote é o total arrecadado", () => {
    const s = { ...newLiveState(30, 20), players: [{ id: "a", name: "A", rebuys: 1 }] };
    expect(liveTotals(s).pot).toBe(50);
    expect(liveTotals(s).bountyPool).toBe(0);
  });
});

describe("eliminações", () => {
  it("eliminado sem rebuy fica fora e não pode eliminar", () => {
    let s = addKnockout(mesa(), "d", "a", "k1");
    expect(isOut(s, "d")).toBe(true);
    expect(possibleHunters(s, "c").map((p) => p.id)).toEqual(["a", "b"]);
    s = addKnockout(s, "c", "d", "k2"); // d está fora
    expect(s.knockouts).toHaveLength(1);
  });

  it("ninguém elimina a si mesmo nem cai duas vezes com uma cabeça", () => {
    let s = addKnockout(mesa(), "a", "a", "k1");
    expect(s.knockouts).toHaveLength(0);
    s = addKnockout(s, "d", "a", "k1");
    s = addKnockout(s, "d", "b", "k2");
    expect(s.knockouts).toHaveLength(1);
  });

  it("rebuy depois da eliminação devolve a pessoa com cabeça nova", () => {
    let s = addKnockout(mesa(), "d", "a", "k1");
    s = rebuyAfterKnockout(s, "k1");
    expect(isOut(s, "d")).toBe(false);
    expect(s.players.find((p) => p.id === "d")!.rebuys).toBe(1);
    s = rebuyAfterKnockout(s, "k1"); // não soma duas vezes
    expect(s.players.find((p) => p.id === "d")!.rebuys).toBe(1);
  });

  it("desfazer tira a eliminação e o rebuy que veio junto", () => {
    let s = addKnockout(mesa(), "d", "a", "k1");
    s = rebuyAfterKnockout(s, "k1");
    s = removeKnockout(s, "k1");
    expect(s.knockouts).toHaveLength(0);
    expect(s.players.find((p) => p.id === "d")!.rebuys).toBe(0);
  });

  it("remover jogador apaga as eliminações dele", () => {
    let s = addKnockout(mesa(), "d", "a", "k1");
    s = removePlayer(s, "a");
    expect(s.knockouts).toHaveLength(0);
    expect(isOut(s, "d")).toBe(false);
  });

  it("caçadores, conferência e último vivo", () => {
    let s = mesa();
    s = addKnockout(s, "d", "a", "k1");
    s = addKnockout(s, "c", "b", "k2");
    s = addKnockout(s, "b", "a", "k3");
    expect(hunters(s).map((h) => [h.name, h.knockouts, h.won])).toEqual([
      ["A", 2, 60],
      ["B", 1, 30],
    ]);
    expect(koCheck(s)).toEqual({ expected: 3, registered: 3, diff: 0 });
    expect(lastStanding(s)?.id).toBe("a");
  });
});

describe("toTournamentDraft", () => {
  it("grava pote do pódio, cabeças com nomes, Main Event e liveKey", () => {
    let s = addKnockout(mesa(), "d", "a", "k1");
    s = rebuyAfterKnockout(s, "k1");
    const d = toTournamentDraft(s, [{ place: 1, player: "A", prize: 300 }]);
    expect(d.pot).toBe(4 * 70 + 30);
    expect(d.mainEvent).toBe(true);
    expect(d.bounty).toEqual({ value: 30, total: 5 * 30, knockouts: [{ eliminated: "D", by: "A" }] });
    expect(d.liveKey).toBe(s.startedAt);
  });

  it("sem bounty não grava o bloco de cabeças", () => {
    const d = toTournamentDraft(newLiveState(30, 20), []);
    expect(d.bounty).toBeUndefined();
    expect(d.mainEvent).toBeUndefined();
  });
});

it("normalizeLive completa estados antigos", () => {
  const old = { ...newLiveState(30, 20) } as Partial<LiveState>;
  delete old.bounty;
  delete old.knockouts;
  delete old.mainEvent;
  const s = normalizeLive(old as LiveState);
  expect([s.bounty, s.mainEvent, s.knockouts]).toEqual([0, false, []]);
});

describe("encerramento", () => {
  it("suggestSplit fecha com o pote", () => {
    expect(suggestSplit(310)).toEqual([155, 93, 62]);
    expect(suggestSplit(0)).toEqual([0, 0, 0]);
  });

  it("waSummary do Main Event mostra pódio, cabeças e caçadores", () => {
    let s = mesa();
    s = addKnockout(s, "d", "a", "k1");
    s = addKnockout(s, "c", "a", "k2");
    s = addKnockout(s, "b", "a", "k3");
    const draft = toTournamentDraft(s, [
      { place: 1, player: "A", prize: 200 },
      { place: 2, player: "B", prize: 80 },
    ]);
    const msg = waSummary({ id: 99, ...draft }, liveTotals(s), s.players);
    expect(msg).toContain("MAIN EVENT 2026".slice(0, 10));
    expect(msg).toContain("Cabeças: R$");
    expect(msg).toMatch(/A ×3 — R\$\s?120 \(com a própria\)/);
  });
});
