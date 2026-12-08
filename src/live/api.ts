// Cliente da API do Pokerzinho (torneios + torneio ao vivo).
import type { LiveState, Tournament } from "../data/types";
import { normalizeLive } from "./logic";
import { UnauthorizedError } from "./saver";

const TOKEN_KEY = "pokerzinho.live.token";

export function getToken(): string {
  try {
    return localStorage.getItem(TOKEN_KEY) ?? "";
  } catch {
    return "";
  }
}

export function setToken(token: string): void {
  try {
    localStorage.setItem(TOKEN_KEY, token);
  } catch {
    /* ignora (modo privado etc.) */
  }
}

export async function fetchTournaments(): Promise<Tournament[]> {
  const r = await fetch("/api/tournaments");
  if (!r.ok) throw new Error("Erro ao carregar torneios");
  return r.json();
}

export async function fetchLive(): Promise<LiveState | null> {
  const r = await fetch("/api/live");
  if (!r.ok) throw new Error("Erro ao carregar o torneio ao vivo");
  const data = (await r.json()) as { state: LiveState | null };
  return data.state ? normalizeLive(data.state) : null;
}

export async function putLive(state: LiveState): Promise<void> {
  const r = await fetch("/api/live", {
    method: "PUT",
    headers: { "Content-Type": "application/json", "x-live-token": getToken() },
    body: JSON.stringify(state),
  });
  if (r.status === 401) throw new UnauthorizedError();
  if (!r.ok) throw new Error("Erro ao salvar o estado");
}

export async function clearLive(): Promise<void> {
  const r = await fetch("/api/live", {
    method: "DELETE",
    headers: { "x-live-token": getToken() },
  });
  if (r.status === 401) throw new Error("PIN incorreto");
  if (!r.ok) throw new Error("Erro ao encerrar");
}

export async function createTournament(t: Omit<Tournament, "id">): Promise<Tournament> {
  const r = await fetch("/api/tournaments", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-live-token": getToken() },
    body: JSON.stringify(t),
  });
  if (r.status === 401) throw new Error("PIN incorreto");
  if (!r.ok) throw new Error("Erro ao salvar o torneio");
  return r.json();
}
