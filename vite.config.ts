import "dotenv/config";
import react from "@vitejs/plugin-react";
import { defineConfig, type Connect, type Plugin } from "vite";
import type { IncomingMessage } from "node:http";

// Em produção a Vercel serve /api/* como funções serverless (pasta `api/`).
// No `npm run dev` não há Vercel, então este plugin mapeia as mesmas rotas
// para os mesmos handlers, lendo o corpo e devolvendo JSON.
//
// Com `npm run dev:mock` (vite --mode mock) os dados ficam em memória, semeados com
// o histórico do repositório — para ensaiar sem tocar no Neon de produção.
function apiDevServer(): Plugin {
  return {
    name: "pokerzinho-api-dev",
    configureServer(server) {
      const mock = server.config.mode === "mock";
      if (mock) server.config.logger.info("  ♠ API em modo MOCK (memória) — nada vai para o Neon");
      let handlers: ReturnType<typeof import("./api/_handlers.ts").createHandlers> | null = null;
      const getHandlers = async () => {
        if (handlers) return handlers;
        const mod = await import("./api/_handlers.ts");
        if (mock) {
          const { createMemoryStore } = await import("./api/_memory.ts");
          handlers = mod.createHandlers(createMemoryStore(), { requireToken: false });
        } else {
          handlers = { handleTournaments: mod.handleTournaments, handleLive: mod.handleLive };
        }
        return handlers;
      };

      const routes: Record<string, "tournaments" | "live"> = {
        "/api/tournaments": "tournaments",
        "/api/live": "live",
      };

      const middleware: Connect.NextHandleFunction = async (req, res, next) => {
        const url = (req.url ?? "").split("?")[0];
        const which = routes[url];
        if (!which) return next();

        try {
          const body = await readJsonBody(req);
          const token = (req.headers["x-live-token"] as string | undefined) ?? undefined;
          const { handleTournaments, handleLive } = await getHandlers();
          const handler = which === "tournaments" ? handleTournaments : handleLive;
          const result = await handler({ method: req.method ?? "GET", query: {}, body, token });
          res.statusCode = result.status;
          res.setHeader("Content-Type", "application/json");
          res.setHeader("Cache-Control", "no-store");
          res.end(JSON.stringify(result.body));
        } catch (err) {
          console.error("[api-dev]", err);
          res.statusCode = 500;
          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify({ error: String(err) }));
        }
      };

      server.middlewares.use(middleware);
    },
  };
}

function readJsonBody(req: IncomingMessage): Promise<unknown> {
  return new Promise((resolve) => {
    if (req.method === "GET" || req.method === "HEAD") return resolve(undefined);
    const chunks: Buffer[] = [];
    req.on("data", (c) => chunks.push(c as Buffer));
    req.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8");
      if (!raw) return resolve(undefined);
      try {
        resolve(JSON.parse(raw));
      } catch {
        resolve(undefined);
      }
    });
    req.on("error", () => resolve(undefined));
  });
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), apiDevServer()],
});
