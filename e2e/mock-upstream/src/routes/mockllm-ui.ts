import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import type { FastifyPluginAsync } from "fastify";

const __dirname = dirname(fileURLToPath(import.meta.url));

export const mockllmUIRoutes: FastifyPluginAsync = async (app) => {
  const html = readFileSync(
    join(__dirname, "..", "static", "ui.html"),
    "utf-8",
  );

  app.get("/mockllm", async (_req, reply) => {
    return reply.type("text/html").send(html);
  });
};
