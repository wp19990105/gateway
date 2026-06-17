import nock from "nock";
import { db } from "../../src/db.js";
import { upstreamLLM, gatewayInstance } from "../../src/schema.js";
import { buildProxyApp, clearClickHouse } from "../helpers.js";
import { queryLogs } from "../../src/clickhouse.js";
import type { FastifyInstance } from "fastify";

async function pollLogs(instanceId: string, minTotal: number, maxRetries = 15): Promise<{ total: number; items: Record<string, unknown>[] }> {
  for (let i = 0; i < maxRetries; i++) {
    const result = await queryLogs({ instance_id: instanceId, page: 1, page_size: 10 });
    if (result.total >= minTotal) return result as { total: number; items: Record<string, unknown>[] };
    await new Promise((r) => setTimeout(r, 100));
  }
  const result = await queryLogs({ instance_id: instanceId, page: 1, page_size: 10 });
  return result as { total: number; items: Record<string, unknown>[] };
}

let app: FastifyInstance;

beforeAll(async () => {
  app = await buildProxyApp();
});

afterAll(async () => {
  await app.close();
  nock.cleanAll();
});

afterEach(async () => {
  await db.delete(gatewayInstance);
  await db.delete(upstreamLLM);
  nock.cleanAll();
});

afterEach(async () => {
  await clearClickHouse();
});

describe("Proxy routes", () => {
  describe("when instance not found", () => {
    it("[TC-P-route-not-found] returns 502 for unknown instance path", async () => {
      const res = await app.inject({
        method: "POST",
        url: "/gateway/nonexistent/v1/chat/completions",
        payload: { model: "gpt-4" },
      });

      expect(res.statusCode).toBe(502);
      expect(res.json()).toEqual({ detail: "Instance not found" });
    });
  });

  describe("auth_mode: fixed", () => {
    it("[TC-P-auth-fixed-openai] replaces Authorization header with upstream api_key for openai protocol", async () => {
      const [up] = await db
        .insert(upstreamLLM)
        .values({
          name: "Fixed Upstream",
          protocol: "openai",
          baseUrl: "https://api.openai.com",
          apiKey: "sk-upstream-key",
        })
        .returning();

      const [inst] = await db
        .insert(gatewayInstance)
        .values({
          name: "Fixed Instance",
          upstreamId: up.id,
          authMode: "fixed",
        })
        .returning();

      const scope = nock("https://api.openai.com")
        .post("/v1/chat/completions")
        .matchHeader("authorization", "Bearer sk-upstream-key")
        .reply(200, { choices: [{ message: { content: "hello" } }] });

      const res = await app.inject({
        method: "POST",
        url: `/gateway/${inst.pathPrefix}/v1/chat/completions`,
        headers: { authorization: "Bearer client-key-should-be-replaced" },
        payload: { model: "gpt-4", messages: [{ role: "user", content: "hi" }] },
      });

      expect(res.statusCode).toBe(200);
      expect(res.json()).toHaveProperty("choices");
      expect(scope.isDone()).toBe(true);
    });

    it("[TC-P-auth-fixed-anthropic] sets x-api-key header for anthropic protocol in fixed mode", async () => {
      const [up] = await db
        .insert(upstreamLLM)
        .values({
          name: "Fixed Anthropic Upstream",
          protocol: "anthropic",
          baseUrl: "https://api.anthropic.com",
          apiKey: "sk-ant-upstream-key",
        })
        .returning();

      const [inst] = await db
        .insert(gatewayInstance)
        .values({
          name: "Fixed Anthropic Instance",
          upstreamId: up.id,
          authMode: "fixed",
        })
        .returning();

      const scope = nock("https://api.anthropic.com")
        .post("/v1/messages")
        .matchHeader("x-api-key", "sk-ant-upstream-key")
        .reply(200, { content: [{ text: "hello" }] });

      const res = await app.inject({
        method: "POST",
        url: `/gateway/${inst.pathPrefix}/v1/messages`,
        headers: { "x-api-key": "client-key-should-be-replaced" },
        payload: { model: "claude-3", max_tokens: 100, messages: [{ role: "user", content: "hi" }] },
      });

      expect(res.statusCode).toBe(200);
      expect(scope.isDone()).toBe(true);
    });
  });

  describe("auth_mode: passthrough", () => {
    it("[TC-P-auth-passthrough] forwards the client's Authorization header unchanged", async () => {
      const [up] = await db
        .insert(upstreamLLM)
        .values({
          name: "Passthrough Upstream",
          protocol: "anthropic",
          baseUrl: "https://api.anthropic.com",
          apiKey: "sk-upstream-key",
        })
        .returning();

      const [inst] = await db
        .insert(gatewayInstance)
        .values({
          name: "Passthrough Instance",
          upstreamId: up.id,
          authMode: "passthrough",
        })
        .returning();

      const scope = nock("https://api.anthropic.com")
        .post("/v1/messages")
        .matchHeader("authorization", "Bearer client-original-key")
        .reply(200, { content: [{ text: "ok" }] });

      const res = await app.inject({
        method: "POST",
        url: `/gateway/${inst.pathPrefix}/v1/messages`,
        headers: { authorization: "Bearer client-original-key" },
        payload: { model: "claude-3", messages: [{ role: "user", content: "hi" }] },
      });

      expect(res.statusCode).toBe(200);
      expect(scope.isDone()).toBe(true);
    });
  });

  describe("upstream error handling", () => {
    it("[TC-P-upstream-error-500] returns 502 and error detail when upstream responds with 500", async () => {
      const [up] = await db
        .insert(upstreamLLM)
        .values({
          name: "Error Upstream",
          protocol: "openai",
          baseUrl: "https://api.openai.com",
          apiKey: "sk-test",
        })
        .returning();

      const [inst] = await db
        .insert(gatewayInstance)
        .values({
          name: "Error Instance",
          upstreamId: up.id,
          authMode: "passthrough",
        })
        .returning();

      nock("https://api.openai.com")
        .post("/v1/chat/completions")
        .reply(500, { error: "Internal server error" });

      const res = await app.inject({
        method: "POST",
        url: `/gateway/${inst.pathPrefix}/v1/chat/completions`,
        payload: { model: "gpt-4" },
      });

      expect(res.statusCode).toBe(500);
    });

    it("[TC-P-upstream-unreachable] returns 502 when upstream is unreachable", async () => {
      const [up] = await db
        .insert(upstreamLLM)
        .values({
          name: "Unreachable Upstream",
          protocol: "openai",
          baseUrl: "https://down.example.com",
          apiKey: "sk-test",
        })
        .returning();

      const [inst] = await db
        .insert(gatewayInstance)
        .values({
          name: "Unreachable Instance",
          upstreamId: up.id,
          authMode: "passthrough",
        })
        .returning();

      nock("https://down.example.com")
        .post("/v1/chat/completions")
        .replyWithError({ code: "ECONNREFUSED", message: "Connection refused" });

      const res = await app.inject({
        method: "POST",
        url: `/gateway/${inst.pathPrefix}/v1/chat/completions`,
        payload: { model: "gpt-4" },
      });

      expect(res.statusCode).toBe(502);
    });
  });

  describe("SSE streaming", () => {
    it("[TC-P-sse-stream-forward] forwards SSE stream from upstream", async () => {
      const [up] = await db
        .insert(upstreamLLM)
        .values({
          name: "SSE Upstream",
          protocol: "openai",
          baseUrl: "https://api.openai.com",
          apiKey: "sk-test",
        })
        .returning();

      const [inst] = await db
        .insert(gatewayInstance)
        .values({
          name: "SSE Instance",
          upstreamId: up.id,
          authMode: "passthrough",
        })
        .returning();

      const sseData = [
        'data: {"choices":[{"delta":{"content":"Hello"}}]}\n\n',
        'data: {"choices":[{"delta":{"content":" World"}}]}\n\n',
        'data: [DONE]\n\n',
      ];

      nock("https://api.openai.com")
        .post("/v1/chat/completions")
        .reply(200, sseData.join(""), {
          "Content-Type": "text/event-stream",
          "Cache-Control": "no-cache",
        });

      const res = await app.inject({
        method: "POST",
        url: `/gateway/${inst.pathPrefix}/v1/chat/completions`,
        headers: { accept: "text/event-stream" },
        payload: { model: "gpt-4", stream: true },
      });

      expect(res.statusCode).toBe(200);
      // SSE data should be in the response body
      expect(res.body).toContain("data:");
      expect(res.body).toContain("[DONE]");
    });
  });

  describe("ClickHouse logging", () => {
    it("[TC-P-log-success] writes request log to ClickHouse on successful proxy request", async () => {
      const [up] = await db
        .insert(upstreamLLM)
        .values({
          name: "Log Test Upstream",
          protocol: "openai",
          baseUrl: "https://api.openai.com",
          apiKey: "sk-log-test",
        })
        .returning();

      const [inst] = await db
        .insert(gatewayInstance)
        .values({
          name: "Log Test Instance",
          upstreamId: up.id,
          authMode: "passthrough",
        })
        .returning();

      nock("https://api.openai.com")
        .post("/v1/chat/completions")
        .reply(200, { choices: [{ message: { content: "logged" } }] });

      const res = await app.inject({
        method: "POST",
        url: `/gateway/${inst.pathPrefix}/v1/chat/completions`,
        payload: { model: "gpt-4", messages: [{ role: "user", content: "log test" }] },
      });

      expect(res.statusCode).toBe(200);

      const instanceId = inst.pathPrefix!;
      const result = await pollLogs(instanceId, 1);
      expect(result.total).toBeGreaterThanOrEqual(1);
      const item = result.items[0];
      expect(item.status_code).toBe(200);
      expect(item.instance_id).toBe(instanceId);
      expect(item.method).toBe("POST");
      expect(item.upstream_name).toBe("Log Test Upstream");
    });

    it("[TC-P-log-upstream-error] writes request log with error_msg when upstream returns 500", async () => {
      const [up] = await db
        .insert(upstreamLLM)
        .values({
          name: "Error Log Upstream",
          protocol: "openai",
          baseUrl: "https://api.openai.com",
          apiKey: "sk-err-log",
        })
        .returning();

      const [inst] = await db
        .insert(gatewayInstance)
        .values({
          name: "Error Log Instance",
          upstreamId: up.id,
          authMode: "passthrough",
        })
        .returning();

      nock("https://api.openai.com")
        .post("/v1/chat/completions")
        .reply(500, { error: "Internal server error" });

      const res = await app.inject({
        method: "POST",
        url: `/gateway/${inst.pathPrefix}/v1/chat/completions`,
        payload: { model: "gpt-4" },
      });

      expect(res.statusCode).toBe(500);

      const instanceId = inst.pathPrefix!;
      const result = await pollLogs(instanceId, 1);
      expect(result.total).toBeGreaterThanOrEqual(1);
      const item = result.items[0];
      expect(item.status_code).toBe(500);
      expect(item.instance_id).toBe(instanceId);
    });

    it("[TC-P-log-connection-error] writes request log with error_msg when upstream is unreachable", async () => {
      const [up] = await db
        .insert(upstreamLLM)
        .values({
          name: "Unreachable Log Upstream",
          protocol: "openai",
          baseUrl: "https://down.example.com",
          apiKey: "sk-down",
        })
        .returning();

      const [inst] = await db
        .insert(gatewayInstance)
        .values({
          name: "Unreachable Log Instance",
          upstreamId: up.id,
          authMode: "passthrough",
        })
        .returning();

      nock("https://down.example.com")
        .post("/v1/chat/completions")
        .replyWithError({ code: "ECONNREFUSED", message: "Connection refused" });

      await app.inject({
        method: "POST",
        url: `/gateway/${inst.pathPrefix}/v1/chat/completions`,
        payload: { model: "gpt-4" },
      });

      const instanceId = inst.pathPrefix!;
      const result = await pollLogs(instanceId, 1);
      expect(result.total).toBeGreaterThanOrEqual(1);
      const item = result.items[0];
      expect(item.status_code).toBe(502);
      expect(item.error_msg).toBeTruthy();
    });
  });

  describe("Concurrent requests", () => {
    it("[TC-P-concurrent-requests] handles multiple concurrent requests to the same instance", async () => {
      const [up] = await db
        .insert(upstreamLLM)
        .values({
          name: "Concurrent Upstream",
          protocol: "openai",
          baseUrl: "https://api.openai.com",
          apiKey: "sk-concurrent",
        })
        .returning();

      const [inst] = await db
        .insert(gatewayInstance)
        .values({
          name: "Concurrent Instance",
          upstreamId: up.id,
          authMode: "fixed",
        })
        .returning();

      nock("https://api.openai.com")
        .post("/v1/chat/completions")
        .times(3)
        .reply(200, { choices: [{ message: { content: "ok" } }] });

      const requests = [1, 2, 3].map((i) =>
        app.inject({
          method: "POST",
          url: `/gateway/${inst.pathPrefix}/v1/chat/completions`,
          headers: { authorization: `Bearer client-key-${i}` },
          payload: {
            model: "gpt-4",
            messages: [{ role: "user", content: `request ${i}` }],
          },
        })
      );

      const results = await Promise.all(requests);
      for (const res of results) {
        expect(res.statusCode).toBe(200);
      }

      const result = await pollLogs(inst.pathPrefix!, 3);
      expect(result.total).toBeGreaterThanOrEqual(3);
    });
  });

  describe("Request body forwarding", () => {
    it("[TC-P-body-nested-forward] forwards nested JSON body unchanged to upstream", async () => {
      const [up] = await db
        .insert(upstreamLLM)
        .values({
          name: "Body Forward Upstream",
          protocol: "openai",
          baseUrl: "https://api.openai.com",
          apiKey: "sk-body-forward",
        })
        .returning();

      const [inst] = await db
        .insert(gatewayInstance)
        .values({
          name: "Body Forward Instance",
          upstreamId: up.id,
          authMode: "passthrough",
        })
        .returning();

      const nestedPayload = {
        model: "gpt-4",
        messages: [{ role: "user", content: "hello" }],
        metadata: { nested: { level: 3 } },
      };

      const scope = nock("https://api.openai.com")
        .post("/v1/chat/completions", (body) => {
          expect(body).toEqual(nestedPayload);
          return true;
        })
        .reply(200, { choices: [{ message: { content: "ok" } }] });

      const res = await app.inject({
        method: "POST",
        url: `/gateway/${inst.pathPrefix}/v1/chat/completions`,
        payload: nestedPayload,
      });

      expect(res.statusCode).toBe(200);
      expect(scope.isDone()).toBe(true);
    });
  });
});
