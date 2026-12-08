import { describe, expect, it } from "vitest";
import { parseMoney } from "../../lib/format";
import { adjustTimer, nameKey, newLiveState, setLevelDuration, splitNewNames } from "../logic";

describe("parseMoney", () => {
  it.each([
    ["50", 50],
    ["50,5", 50.5],
    ["62,50", 62.5],
    ["1.000", 1000],
    ["12.500", 12500],
    ["1.000,50", 1000.5],
    ["50.5", 50.5],
    ["R$ 350", 350],
    [" 0 ", 0],
  ])("%s → %d", (raw, expected) => {
    expect(parseMoney(raw)).toBe(expected);
  });

  it.each(["", "abc", "-5", "1,2,3", "1.00.0", "50,"])("%s → null", (raw) => {
    expect(parseMoney(raw)).toBeNull();
  });
});

describe("nomes", () => {
  it("nameKey ignora caixa, acento e espaços", () => {
    expect(nameKey("  João   Marcos ")).toBe(nameKey("joao marcos"));
  });

  it("splitNewNames separa novos e repetidos (mesa e colagem)", () => {
    const r = splitNewNames("Aldo, joão marcos\nCecatto, cecatto,  ", ["João Marcos"]);
    expect(r.added).toEqual(["Aldo", "Cecatto"]);
    expect(r.dupes).toEqual(["joão marcos", "cecatto"]);
  });
});

describe("timer", () => {
  const base = newLiveState(100, 60).timer; // parado, 15 min cheios
  const now = 1_000_000;

  it("+1 min com nível vencido conta a partir de agora", () => {
    const expired = { ...base, running: true, levelEndsAt: now - 5 * 60_000, remainingMs: null };
    expect(adjustTimer(expired, 60_000, now).levelEndsAt).toBe(now + 60_000);
  });

  it("+1 min com nível rodando soma ao fim", () => {
    const running = { ...base, running: true, levelEndsAt: now + 30_000, remainingMs: null };
    expect(adjustTimer(running, 60_000, now).levelEndsAt).toBe(now + 90_000);
  });

  it("−1 min não passa de agora", () => {
    const running = { ...base, running: true, levelEndsAt: now + 30_000, remainingMs: null };
    expect(adjustTimer(running, -60_000, now).levelEndsAt).toBe(now);
  });

  it("duração nova aplica no relógio parado", () => {
    const paused = { ...base, remainingMs: 7 * 60_000 };
    expect(setLevelDuration(paused, 30).remainingMs).toBe(30 * 60_000);
  });

  it("duração nova reprograma o fim com o relógio rodando", () => {
    const running = { ...base, running: true, levelEndsAt: now + 1000, remainingMs: null };
    expect(setLevelDuration(running, 20, now).levelEndsAt).toBe(now + 20 * 60_000);
  });
});
