// Fila de gravação do torneio ao vivo.
//
// Cada toque no /live gera um estado novo. Mandar um PUT por toque, em paralelo,
// deixava respostas chegarem fora de ordem (o banco podia ficar com um estado
// velho). Aqui só existe um PUT em voo por vez e, ao terminar, manda o estado
// mais recente que chegou enquanto isso. Falhou? Tenta de novo com espera
// crescente (1s, 2s, 4s… até 15s), sem perder o que foi feito no meio.
import type { LiveState } from "../data/types";

export type SaveStatus = "idle" | "saving" | "retrying" | "unauthorized";

/** PUT recusado por PIN errado. */
export class UnauthorizedError extends Error {
  constructor() {
    super("PIN incorreto");
    this.name = "UnauthorizedError";
  }
}

export interface Saver {
  /** Agenda o estado para gravar (substitui qualquer estado pendente). */
  save(state: LiveState): void;
  /** Tenta de novo agora, sem esperar o próximo intervalo. */
  retryNow(): void;
  /**
   * Para a fila: descarta o pendente, cancela tentativas e espera o PUT em voo
   * terminar. Use antes de apagar o estado no servidor, para nenhum PUT
   * atrasado recriá-lo depois.
   */
  stop(): Promise<void>;
}

const MAX_DELAY_MS = 15_000;

export function createSaver(
  put: (state: LiveState) => Promise<void>,
  onStatus: (status: SaveStatus) => void,
): Saver {
  let pending: LiveState | null = null;
  let inflight: Promise<void> | null = null;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let attempt = 0;
  let stopped = false;

  function clearRetry() {
    if (retryTimer) {
      clearTimeout(retryTimer);
      retryTimer = null;
    }
  }

  function run() {
    if (stopped || inflight || retryTimer || !pending) return;
    const state = pending;
    pending = null;
    onStatus("saving");

    inflight = put(state)
      .then(
        () => {
          attempt = 0;
        },
        (err: unknown) => {
          // Se chegou um estado mais novo enquanto isso, ele vence.
          if (pending === null) pending = state;
          if (stopped) return;
          attempt += 1;
          const delay = Math.min(MAX_DELAY_MS, 1000 * 2 ** (attempt - 1));
          onStatus(err instanceof UnauthorizedError ? "unauthorized" : "retrying");
          retryTimer = setTimeout(() => {
            retryTimer = null;
            run();
          }, delay);
        },
      )
      .finally(() => {
        inflight = null;
        if (stopped) return;
        if (retryTimer) return; // status de erro já foi avisado
        if (pending) run();
        else onStatus("idle");
      });
  }

  return {
    save(state) {
      stopped = false;
      pending = state;
      run();
    },
    retryNow() {
      clearRetry();
      attempt = 0;
      run();
    },
    async stop() {
      stopped = true;
      pending = null;
      clearRetry();
      attempt = 0;
      if (inflight) await inflight;
      onStatus("idle");
    },
  };
}
