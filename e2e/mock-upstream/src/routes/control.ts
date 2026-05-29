import type { FastifyPluginAsync } from "fastify";
import { getRequests, clearRequests } from "../services/request-tracker.js";

export const controlRoutes: FastifyPluginAsync = async (app) => {
  // GET /__control/health
  app.get("/__control/health", async (_req, reply) => {
    return reply.send({ status: "ok" });
  });

  // GET /__control/requests
  app.get("/__control/requests", async (_req, reply) => {
    return reply.send(getRequests());
  });

  // DELETE /__control/requests
  app.delete("/__control/requests", async (_req, reply) => {
    clearRequests();
    return reply.status(204).send();
  });
};
