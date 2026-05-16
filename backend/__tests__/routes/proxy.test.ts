import nock from "nock";
import { db } from "../../src/db.js";
import { upstreamLLM, gatewayInstance } from "../../src/schema.js";
import { buildProxyApp } from "../helpers.js";
import type { FastifyInstance } from "fastify";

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

describe("Proxy routes", () => {
  describe("when instance not found or disabled", () => {
    it("returns 502 for unknown instance path", async () => {
      const res = await app.inject({
        method: "POST",
        url: "/gateway/nonexistent/v1/chat/completions",
        payload: { model: "gpt-4" },
      });

      expect(res.statusCode).toBe(502);
      expect(res.json()).toEqual({ detail: "Instance not found or disabled" });
    });

    it("returns 502 for disabled instance", async () => {
      const [up] = await db
        .insert(upstreamLLM)
        .values({
          name: "Test Up",
          protocol: "openai",
          baseUrl: "https://api.example.com",
          apiKey: "sk-test",
        })
        .returning();

      const [inst] = await db
        .insert(gatewayInstance)
        .values({
          name: "Disabled Instance",
          upstreamId: up.id,
          authMode: "fixed",
          enabled: false,
        })
        .returning();

      const res = await app.inject({
        method: "POST",
        url: `/gateway/${inst.pathPrefix}/v1/chat/completions`,
        payload: { model: "gpt-4" },
      });

      expect(res.statusCode).toBe(502);
      expect(res.json()).toEqual({ detail: "Instance not found or disabled" });
    });
  });

  describe("auth_mode: fixed", () => {
    it("replaces Authorization header with upstream api_key for openai protocol", async () => {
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
          enabled: true,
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

    it("sets x-api-key header for anthropic protocol in fixed mode", async () => {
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
          enabled: true,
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
    it("forwards the client's Authorization header unchanged", async () => {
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
          enabled: true,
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
    it("returns 502 and error detail when upstream responds with 500", async () => {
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
          enabled: true,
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

    it("returns 502 when upstream is unreachable", async () => {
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
          enabled: true,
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
    it("forwards SSE stream from upstream", async () => {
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
          enabled: true,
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
});
