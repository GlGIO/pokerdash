import { afterEach, describe, expect, it, vi } from "vitest";
import { newLiveState, todayLocal } from "../logic";

describe("todayLocal", () => {
  afterEach(() => vi.useRealTimers());

  it("usa a data local, não UTC", () => {
    // 23h de 11/12 no horário local: em UTC-3 já seria dia 12.
    expect(todayLocal(new Date(2026, 11, 11, 23, 30))).toBe("2026-12-11");
  });

  it("preenche mês e dia com zero", () => {
    expect(todayLocal(new Date(2027, 0, 5))).toBe("2027-01-05");
  });

  it("newLiveState grava a data local", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 31, 23, 59));
    expect(newLiveState(100, 60).date).toBe("2026-12-31");
  });
});
