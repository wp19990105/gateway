import type { FastifyPluginAsync } from "fastify";
import { getConfig, addRule, updateRule, deleteRule, deleteAllRules, reorderRules, updateDefaultResponse } from "../services/config-store.js";
import { findFirstMatch } from "../services/rule-engine.js";
import type { ConfigRule, TestMatchBody, TestMatchResult, ApiError } from "../types.js";

export const uiConfigRoutes: FastifyPluginAsync = async (app) => {
  const getConfigPath = () => (app as any).configPath as string;

  // GET /api/config — full config
  app.get("/", async (_req, reply) => {
    return reply.send(getConfig());
  });

  // PUT /api/config — replace full config
  app.put("/", async (req, reply) => {
    const body = req.body as any;
    const { setConfig } = await import("../services/config-store.js");
    setConfig(body);
    const { persistConfig } = await import("../services/config-store.js");
    persistConfig(getConfigPath());
    return reply.send(getConfig());
  });

  // GET /api/config/rules
  app.get("/rules", async (_req, reply) => {
    return reply.send(getConfig().rules);
  });

  // POST /api/config/rules — add rule
  app.post("/rules", async (req, reply) => {
    const body = req.body as Omit<ConfigRule, "id"> & { id?: string };
    const rule: ConfigRule = {
      id: body.id || crypto.randomUUID(),
      name: body.name,
      matchType: body.matchType,
      pattern: body.pattern,
      path: body.path,
      statusCode: body.statusCode,
      responseText: body.responseText,
      stream: body.stream ?? false,
    };
    addRule(rule, getConfigPath());
    return reply.status(201).send(rule);
  });

  // DELETE /api/config/rules — delete all rules (E2E reset)
  app.delete("/rules", async (_req, reply) => {
    deleteAllRules(getConfigPath());
    return reply.status(204).send();
  });

  // PUT /api/config/rules/reorder
  app.put("/rules/reorder", async (req, reply) => {
    const { ids } = req.body as { ids: string[] };
    reorderRules(ids, getConfigPath());
    return reply.send(getConfig().rules);
  });

  // PUT /api/config/rules/:id — update rule
  app.put("/rules/:id", async (req, reply) => {
    const { id } = req.params as { id: string };
    const updates = req.body as Partial<ConfigRule>;
    const updated = updateRule(id, updates, getConfigPath());
    if (!updated) {
      return reply.status(404).send({ error: "Rule not found" } as ApiError);
    }
    return reply.send(updated);
  });

  // DELETE /api/config/rules/:id — delete single rule
  app.delete("/rules/:id", async (req, reply) => {
    const { id } = req.params as { id: string };
    const deleted = deleteRule(id, getConfigPath());
    if (!deleted) {
      return reply.status(404).send({ error: "Rule not found" } as ApiError);
    }
    return reply.status(204).send();
  });

  // PUT /api/config/default — update default response
  app.put("/default", async (req, reply) => {
    const { text } = req.body as { text: string };
    updateDefaultResponse(text, getConfigPath());
    return reply.send({ defaultResponse: text });
  });

  // POST /api/config/test — test message matching
  app.post("/test", async (req, reply) => {
    const { message } = req.body as TestMatchBody;
    const userMessage = message;
    const rules = getConfig().rules;
    const matched = findFirstMatch(rules, { pathname: "", userMessage });
    const result: TestMatchResult = {
      matched: matched !== null,
      ruleName: matched?.name ?? null,
      responseText: matched?.responseText ?? getConfig().defaultResponse,
    };
    return reply.send(result);
  });
};
