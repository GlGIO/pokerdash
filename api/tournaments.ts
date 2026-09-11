// Função serverless da Vercel: /api/tournaments
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { handleTournaments } from "./_handlers.js";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const result = await handleTournaments({
    method: req.method ?? "GET",
    query: {},
    body: req.body,
    token: (req.headers["x-live-token"] as string | undefined) ?? undefined,
  });
  res.setHeader("Cache-Control", "no-store");
  res.status(result.status).json(result.body);
}
