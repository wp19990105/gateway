import Fastify from "fastify";
import { adminRoutes } from "../src/routes/admin.js";
import { proxyRoutes } from "../src/routes/proxy.js";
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
