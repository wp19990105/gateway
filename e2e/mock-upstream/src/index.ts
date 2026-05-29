import Fastify from "fastify";
import cors from "@fastify/cors";
import { existsSync, readFileSync } from "node:fs";
import config from "./config.js";
import { controlRoutes } from "./routes/control.js";
import { llmRoutes } from "./routes/llm.js";
import { uiConfigRoutes } from "./routes/ui-config.js";
import { mockllmUIRoutes } from "./routes/mockllm-ui.js";
import { setConfig, getDefaultConfig, persistConfig } from "./services/config-store.js";
import { trackRequest } from "./services/request-tracker.js";
import { findFirstMatch } from "./services/rule-engine.js";
import {
  LEGACY_SSE_EVENTS,
  LEGACY_DEFAULT_RESPONSE,
  sleep,
} from "./services/response-formatter.js";

// Load or create config.json
function loadOrCreateConfig(): void {
  if (existsSync(config.configPath)) {
    try {
      const raw = readFileSync(config.configPath, "utf-8");
      setConfig(JSON.parse(raw));
      return;
    } catch (err) {
      console.error("Failed to load config, using defaults:", err);
    }
  }
  const defaults = getDefaultConfig();
  setConfig(defaults);
  persistConfig(config.configPath);
}

async function main() {
  loadOrCreateConfig();

  const app = Fastify({ logger: true });
  await app.register(cors, { origin: true });

  // Share configPath with routes
  (app as any).configPath = config.configPath;

  // Register routes (specific paths take precedence over wildcard)
  await app.register(controlRoutes);
  await app.register(uiConfigRoutes, { prefix: "/api/config" });
  await app.register(llmRoutes);
  await app.register(mockllmUIRoutes);

  // setNotFoundHandler for all other paths (legacy behavior)
  app.setNotFoundHandler(async (req, reply) => {
    const pathname = new URL(req.url, `http://${req.headers.host}`).pathname;

    // Skip if it's a path that should have been handled (safety net)
    if (
      pathname.startsWith("/__control/") ||
      pathname.startsWith("/api/config") ||
      pathname === "/mockllm" ||
      pathname === "/v1/chat/completions" ||
      pathname === "/v1/messages"
    ) {
      return reply.status(404).send({ error: "Not found" });
    }

    // Track request
    let bodyStr = "";
    if (req.body) {
      bodyStr =
        typeof req.body === "string" ? req.body : JSON.stringify(req.body);
    }
    trackRequest(req.method, req.url, req.headers as Record<string, string>, bodyStr);

    // Check config rules (including path-based E2E rules)
    const rules = (await import("./services/config-store.js")).getConfig().rules;
    const matchedRule = findFirstMatch(rules, {
      pathname,
      userMessage: "",
    });

    if (matchedRule) {
      const statusCode = matchedRule.statusCode ?? 200;
      if (statusCode !== 200) {
        return reply
          .status(statusCode)
          .type("application/json")
          .send(Buffer.from(matchedRule.responseText));
      }
      // Non-error config rule matched on path — return its text
      return reply.status(statusCode).send(matchedRule.responseText);
    }

    // Legacy SSE behavior for /sse* paths
    if (pathname.startsWith("/sse")) {
      reply.raw.writeHead(200, {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
      });
      for (const event of LEGACY_SSE_EVENTS) {
        reply.raw.write(event);
        await sleep(50);
      }
      reply.raw.end();
      return;
    }

    // Default: OpenAI chat completion JSON
    return reply.send({
      ...LEGACY_DEFAULT_RESPONSE,
      created: Math.floor(Date.now() / 1000),
    });
  });

  await app.listen({ port: config.port, host: config.host });
  console.log(`Mock upstream listening on port ${config.port}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
