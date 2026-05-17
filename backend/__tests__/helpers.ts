import Fastify from "fastify";
import { adminRoutes } from "../src/routes/admin.js";
import { proxyRoutes } from "../src/routes/proxy.js";
import { getClickHouseClient } from "../src/clickhouse.js";
import { checkDB } from "../src/db.js";
import { pingClickHouse } from "../src/clickhouse.js";
import settings from "../src/config.js";

export async function buildAdminApp() {
  const app = Fastify({ logger: false });
  await app.register(adminRoutes, { prefix: "/api/admin" });
  await app.ready();
  return app;
}

export async function buildProxyApp() {
  const app = Fastify({ logger: false });
  await app.register(proxyRoutes, { prefix: settings.gatewayBasePath });
  await app.ready();
  return app;
}

export async function buildFullApp() {
  const app = Fastify({ logger: false });
  await app.register(adminRoutes, { prefix: "/api/admin" });
  await app.register(proxyRoutes, { prefix: settings.gatewayBasePath });

  app.get("/health", async (_request, reply) => {
    const pgOk = await checkDB();
    const chOk = await pingClickHouse();
    const healthy = pgOk && chOk;
    return reply.status(healthy ? 200 : 503).send({
      status: healthy ? "ok" : "degraded",
      postgres: pgOk ? "ok" : "error",
      clickhouse: chOk ? "ok" : "error",
    });
  });

  await app.ready();
  return app;
}

export async function clearClickHouse() {
  const ch = getClickHouseClient();
  await ch.command({ query: "TRUNCATE TABLE request_log" });
}
