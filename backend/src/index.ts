import Fastify from "fastify";
import cors from "@fastify/cors";
import swagger from "@fastify/swagger";
import swaggerUi from "@fastify/swagger-ui";
import { initDB, closeDB, checkDB } from "./db.js";
import { initClickHouse, closeClickHouse, pingClickHouse } from "./clickhouse.js";
import { adminRoutes } from "./routes/admin.js";
import { proxyRoutes } from "./routes/proxy.js";
import settings from "./config.js";

const fastify = Fastify({
  logger: true,
  ajv: {
    customOptions: {
      coerceTypes: true,
    },
  },
});

await fastify.register(cors, {
  origin: "*",
  methods: ["*"],
  allowedHeaders: ["*"],
});

// OpenAPI docs (registered before routes so it can inspect their schemas)
await fastify.register(swagger, {
  openapi: {
    info: {
      title: "LLM Gateway Admin API",
      description: "管理上游 LLM 提供商、网关实例，查询请求日志与会话分析",
      version: "1.0.0",
    },
    tags: [
      { name: "Upstreams", description: "上游 LLM 提供商管理" },
      { name: "Instances", description: "网关实例管理" },
      { name: "Logs", description: "请求日志查询" },
      { name: "Sessions", description: "会话分析" },
    ],
  },
});

// Register routes
await fastify.register(adminRoutes, { prefix: "/api/admin" });
await fastify.register(proxyRoutes, { prefix: settings.gatewayBasePath });

// Swagger UI
await fastify.register(swaggerUi, {
  routePrefix: "/api/docs",
});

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
