import { test, expect } from "@playwright/test";
import { resetAll, clearMockUpstreamRequests, resetMockRules } from "../../helpers/db";
import { upstreamPayload, instancePayload } from "../../fixtures/test-data";

const MOCK_UPSTREAM = process.env.MOCK_UPSTREAM_URL || "http://mock-upstream:8090";
const BACKEND = process.env.API_BASE_URL || "http://backend:8000";

test.describe("Proxy Gateway", () => {
  test.beforeEach(async () => {
    await resetAll();
    await clearMockUpstreamRequests();
    await resetMockRules();
  });

  async function setupProxy(
    authMode: "fixed" | "passthrough" = "passthrough",
    baseUrl = MOCK_UPSTREAM,
  ) {
    const upRes = await fetch(`${BACKEND}/api/admin/upstreams`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(upstreamPayload({ base_url: baseUrl })),
    });
    const upstream = await upRes.json();
    const instRes = await fetch(`${BACKEND}/api/admin/instances`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(instancePayload(upstream.id, { auth_mode: authMode })),
    });
    const instance = await instRes.json();
    return { upstream, instance };
  }

  async function proxyRequest(instance: any, path: string, opts: { headers?: Record<string, string>; body?: any; method?: string } = {}) {
    return fetch(`${BACKEND}/gateway/${instance.pathPrefix}${path}`, {
      method: opts.method || "POST",
      headers: { "Content-Type": "application/json", ...opts.headers },
      body: JSON.stringify(opts.body || { model: "gpt-4", messages: [{ role: "user", content: "hi" }] }),
    });
  }

  async function getMockUpstreamRequests() {
    const res = await fetch(`${MOCK_UPSTREAM}/__control/requests`);
    return res.json();
  }

  test("[TC-P-route-not-found,E2E-PROXY-route-not-found] non-existent instance returns 502", async ({ request }) => {
    const res = await request.post("/gateway/nonexistent-0000/chat/completions", {
      data: { model: "gpt-4", messages: [{ role: "user", content: "hi" }] },
    });
    expect(res.status()).toBe(502);
    const body = await res.json();
    expect(body.detail).toContain("not found");
  });

  test("[TC-P-auth-fixed-openai,E2E-PROXY-auth-fixed] auth_mode=fixed replaces Authorization header with upstream key", async () => {
    const { instance } = await setupProxy("fixed");

    const res = await proxyRequest(instance, "/chat/completions", {
      headers: { Authorization: "Bearer client-should-be-replaced" },
    });
    expect(res.status).toBe(200);

    const reqs = await getMockUpstreamRequests();
    expect(reqs.length).toBeGreaterThan(0);
    const forwardedAuth = reqs[0].headers.authorization || reqs[0].headers.Authorization || "";
    expect(forwardedAuth).toContain("sk-test-key-12345");
    expect(forwardedAuth).not.toContain("client-should-be-replaced");
  });

  test("[TC-P-auth-passthrough,E2E-PROXY-auth-passthrough] auth_mode=passthrough forwards client Authorization header", async () => {
    const { instance } = await setupProxy("passthrough");

    await proxyRequest(instance, "/chat/completions", {
      headers: { Authorization: "Bearer client-key-98765" },
    });

    const reqs = await getMockUpstreamRequests();
    const forwardedAuth = reqs[0].headers.authorization || reqs[0].headers.Authorization || "";
    expect(forwardedAuth).toContain("client-key-98765");
  });

  test("[TC-P-upstream-error-500,E2E-PROXY-upstream-error] upstream error status is propagated via real HTTP", async () => {
    await fetch(`${MOCK_UPSTREAM}/api/config/rules`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "E2E error 500",
        matchType: "contains",
        pattern: "",
        path: "/error-path",
        statusCode: 500,
        responseText: '{"error":"internal"}',
      }),
    });

    const { instance } = await setupProxy();
    const res = await proxyRequest(instance, "/error-path");
    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body.error).toBe("internal");
  });

  test("[TC-P-sse-stream-forward,E2E-PROXY-sse-stream] SSE streaming response is forwarded correctly", async () => {
    const { instance } = await setupProxy();

    const res = await proxyRequest(instance, "/sse", {
      body: { stream: true },
      headers: { Accept: "text/event-stream" },
    });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/event-stream");

    const text = await res.text();
    expect(text).toContain("data:");
    expect(text).toContain("[DONE]");
    const lines = text.split("\n").filter((l) => l.startsWith("data:"));
    expect(lines.length).toBeGreaterThanOrEqual(3);
  });

  test("[TC-P-log-success,E2E-PROXY-clickhouse-log] proxy request is logged to ClickHouse", async () => {
    const { instance, upstream } = await setupProxy();

    await proxyRequest(instance, "/chat/completions", {
      headers: { Authorization: "Bearer test-log-key" },
    });

    // Poll until ClickHouse async write completes
    let logs: any = { total: 0, items: [] };
    for (let i = 0; i < 15; i++) {
      const logRes = await fetch(`${BACKEND}/api/admin/logs?page=1&page_size=10`);
      logs = await logRes.json();
      if (logs.total > 0) break;
      await new Promise((r) => setTimeout(r, 200));
    }
    expect(logs.total).toBeGreaterThanOrEqual(1);
    const logEntry = logs.items[0];
    expect(logEntry.method).toBe("POST");
    expect(logEntry.status_code).toBe(200);
    expect(logEntry.upstream_name).toBe(upstream.name);
  });

  test("[TC-P-body-nested-forward,E2E-PROXY-body-forward] POST body is forwarded to upstream unchanged", async () => {
    const { instance } = await setupProxy();

    await proxyRequest(instance, "/chat/completions", {
      body: { custom: "payload-123" },
    });

    const reqs = await getMockUpstreamRequests();
    expect(reqs.length).toBe(1);
    expect(reqs[0].body).toContain("payload-123");
  });

  test("[E2E-PROXY-get-request] GET request works through proxy", async () => {
    const { instance } = await setupProxy();

    const res = await proxyRequest(instance, "/models", { method: "GET", body: undefined });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.object).toBe("chat.completion");
  });

  test("[TC-P-upstream-unreachable,E2E-PROXY-upstream-unreachable] unreachable upstream returns 502 and logs error", async () => {
    const { instance } = await setupProxy("passthrough", "http://nonexistent-host:9999");

    const res = await proxyRequest(instance, "/chat/completions");
    expect(res.status).toBe(502);

    // Verify error was logged to ClickHouse
    let logs: any = { total: 0, items: [] };
    for (let i = 0; i < 15; i++) {
      const logRes = await fetch(`${BACKEND}/api/admin/logs?page=1&page_size=10&status_code=502`);
      logs = await logRes.json();
      if (logs.total > 0) break;
      await new Promise((r) => setTimeout(r, 200));
    }
    expect(logs.total).toBeGreaterThanOrEqual(1);
    expect(logs.items[0].error_msg).toBeTruthy();
  });
});
