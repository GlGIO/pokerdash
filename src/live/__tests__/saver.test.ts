import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LiveState } from "../../data/types";
import { newLiveState } from "../logic";
import { createSaver, UnauthorizedError, type SaveStatus } from "../saver";

/** PUT controlável: cada chamada fica pendente até resolvermos à mão. */
function fakePut() {
  const calls: { state: LiveState; resolve: () => void; reject: (e: unknown) => void }[] = [];
  const put = (state: LiveState) =>
    new Promise<void>((resolve, reject) => calls.push({ state, resolve, reject }));
  return { put, calls };
}

const withLevel = (level: number): LiveState => {
  const s = newLiveState(100, 60);
  return { ...s, timer: { ...s.timer, level } };
};

const flush = () => vi.advanceTimersByTimeAsync(0);

describe("createSaver", () => {
  let statuses: SaveStatus[];
  beforeEach(() => {
    vi.useFakeTimers();
    statuses = [];
  });
  afterEach(() => vi.useRealTimers());

  it("mantém um PUT por vez e manda só o estado mais recente depois", async () => {
    const { put, calls } = fakePut();
    const saver = createSaver(put, (s) => statuses.push(s));

    saver.save(withLevel(1));
    saver.save(withLevel(2));
    saver.save(withLevel(3));
    expect(calls).toHaveLength(1);

    calls[0].resolve();
    await flush();
    expect(calls).toHaveLength(2);
    expect(calls[1].state.timer.level).toBe(3); // o 2 foi pulado

    calls[1].resolve();
    await flush();
    expect(statuses.at(-1)).toBe("idle");
  });

  it("tenta de novo com espera crescente sem perder o estado", async () => {
    const { put, calls } = fakePut();
    const saver = createSaver(put, (s) => statuses.push(s));

    saver.save(withLevel(1));
    calls[0].reject(new Error("offline"));
    await flush();
    expect(statuses.at(-1)).toBe("retrying");

    await vi.advanceTimersByTimeAsync(999);
    expect(calls).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(calls).toHaveLength(2);
    expect(calls[1].state.timer.level).toBe(1);

    calls[1].reject(new Error("offline"));
    await flush();
    await vi.advanceTimersByTimeAsync(1999);
    expect(calls).toHaveLength(2); // segunda espera = 2s
    await vi.advanceTimersByTimeAsync(1);
    expect(calls).toHaveLength(3);
  });

  it("na falha, um estado mais novo vence o que falhou", async () => {
    const { put, calls } = fakePut();
    const saver = createSaver(put, (s) => statuses.push(s));

    saver.save(withLevel(1));
    saver.save(withLevel(2)); // chega enquanto o 1 está em voo
    calls[0].reject(new Error("offline"));
    await vi.advanceTimersByTimeAsync(1000);
    expect(calls[1].state.timer.level).toBe(2);
  });

  it("PIN errado vira status próprio", async () => {
    const { put, calls } = fakePut();
    const saver = createSaver(put, (s) => statuses.push(s));
    saver.save(withLevel(1));
    calls[0].reject(new UnauthorizedError());
    await flush();
    expect(statuses.at(-1)).toBe("unauthorized");
  });

  it("retryNow não espera o intervalo", async () => {
    const { put, calls } = fakePut();
    const saver = createSaver(put, (s) => statuses.push(s));
    saver.save(withLevel(1));
    calls[0].reject(new Error("offline"));
    await flush();
    saver.retryNow();
    expect(calls).toHaveLength(2);
  });

  it("stop espera o PUT em voo e não manda mais nada depois", async () => {
    const { put, calls } = fakePut();
    const saver = createSaver(put, (s) => statuses.push(s));

    saver.save(withLevel(1));
    saver.save(withLevel(2));
    let stopped = false;
    const stopping = saver.stop().then(() => (stopped = true));
    await flush();
    expect(stopped).toBe(false); // ainda tem PUT em voo

    calls[0].reject(new Error("offline"));
    await stopping;
    await vi.advanceTimersByTimeAsync(60_000);
    expect(calls).toHaveLength(1); // nada de retry nem do estado 2
    expect(statuses.at(-1)).toBe("idle");
  });
});
