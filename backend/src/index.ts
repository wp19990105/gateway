import Fastify from "fastify";
import cors from "@fastify/cors";
import { initDB, closeDB, checkDB } from "./db.js";
import { initClickHouse, closeClickHouse, pingClickHouse } from "./clickhouse.js";
import { adminRoutes } from "./routes/admin.js";
import { proxyRoutes } from "./routes/proxy.js";
import settings from "./config.js";

const fastify = Fastify({ logger: true });

await fastify.register(cors, {
  origin: "*",
  methods: ["*"],
  allowedHeaders: ["*"],
});

// Register routes
await fastify.register(adminRoutes, { prefix: "/api/admin" });
await fastify.register(proxyRoutes, { prefix: settings.gatewayBasePath });

// Health check
fastify.get("/health", async (_request, reply) => {
  const pgOk = await checkDB();
  const chOk = await pingClickHouse();
  const healthy = pgOk && chOk;
  return reply.status(healthy ? 200 : 503).send({
    status: healthy ? "ok" : "degraded",
    postgres: pgOk ? "ok" : "error",
    clickhouse: chOk ? "ok" : "error",
  });
});

// Lifecycle
fastify.addHook("onReady", async () => {
  await initDB(fastify.log);
  await initClickHouse();
  fastify.log.info("Database and ClickHouse initialized");
});

fastify.addHook("onClose", async () => {
  await closeClickHouse();
  await closeDB();
  fastify.log.info("Connections closed");
});

try {
  await fastify.listen({ host: "0.0.0.0", port: 8000 });
} catch (err) {
  fastify.log.error(err);
  process.exit(1);
}
