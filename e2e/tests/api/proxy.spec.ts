import { test, expect } from "@playwright/test";
import { resetAll, clearMockUpstreamRequests, resetMockRules } from "../../helpers/db";
import { upstreamPayload, instancePayload } from "../../fixtures/test-data";

const MOCK_UPSTREAM = process.env.MOCK_UPSTREAM_URL || "http://mock-upstream:8090";
const BACKEND = process.env.API_BASE_URL || "http://backend:8000";

async function setupProxyTest(request: any, authMode: "fixed" | "passthrough" = "passthrough") {
  // Create upstream pointing to mock
  const upRes = await request.post("/api/admin/upstreams", {
    data: upstreamPayload({ base_url: MOCK_UPSTREAM }),
  });
  const upstream = await upRes.json();

  // Create instance
  const instRes = await request.post("/api/admin/instances", {
    data: instancePayload(upstream.id, { auth_mode: authMode }),
  });
  return await instRes.json();
}

test.describe("Proxy Gateway", () => {
  test.beforeEach(async () => {
    await resetAll();
    await clearMockUpstreamRequests();
    await resetMockRules();
  });

  test("[TC-P-route-not-found,E2E-PROXY-route-not-found] non-existent instance returns 502", async ({ request }) => {
    const res = await request.post("/gateway/nonexistent-0000/chat/completions", {
      data: { model: "gpt-4", messages: [{ role: "user", content: "hi" }] },
    });
    expect(res.status()).toBe(502);
    const body = await res.json();
    expect(body.detail).toContain("not found");
  });

  test("[TC-P-auth-fixed-openai,E2E-PROXY-auth-fixed] auth_mode=fixed replaces Authorization header with upstream key", async () => {
    // Use raw fetch for auth_mode test to verify headers on mock-upstream side
    const instance = await setupProxyTest(
      { post: async (url: string, opts?: any) => {
        const res = await fetch(`${BACKEND}${url}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(opts?.data),
        });
        const json = await res.json();
        return { status: () => res.status, json: async () => json };
      }},
      "fixed",
    );
    // Make request via proxy
    const res = await fetch(
      `${BACKEND}/gateway/${instance.pathPrefix}/chat/completions`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer client-should-be-replaced",
        },
        body: JSON.stringify({
          model: "gpt-4",
          messages: [{ role: "user", content: "hi" }],
        }),
      },
    );
    expect(res.status).toBe(200);

    // Verify mock-upstream received the replaced auth header
    const reqsRes = await fetch(`${MOCK_UPSTREAM}/__control/requests`);
    const reqs = await reqsRes.json();
    expect(reqs.length).toBeGreaterThan(0);
    const forwardedAuth = reqs[0].headers.authorization || reqs[0].headers.Authorization || "";
    expect(forwardedAuth).toContain("sk-test-key-12345");
    expect(forwardedAuth).not.toContain("client-should-be-replaced");
  });

  test("[TC-P-auth-passthrough,E2E-PROXY-auth-passthrough] auth_mode=passthrough forwards client Authorization header", async () => {
    // Create setup via admin API
    const upRes = await fetch(`${BACKEND}/api/admin/upstreams`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(upstreamPayload({ base_url: MOCK_UPSTREAM })),
    });
    const upstream = await upRes.json();
    const instRes = await fetch(`${BACKEND}/api/admin/instances`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(instancePayload(upstream.id, { auth_mode: "passthrough" })),
    });
    const instance = await instRes.json();

    const res = await fetch(
      `${BACKEND}/gateway/${instance.pathPrefix}/chat/completions`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer client-key-98765",
        },
        body: JSON.stringify({
          model: "gpt-4",
          messages: [{ role: "user", content: "hi" }],
        }),
      },
    );
    expect(res.status).toBe(200);

    const reqsRes = await fetch(`${MOCK_UPSTREAM}/__control/requests`);
    const reqs = await reqsRes.json();
    const forwardedAuth = reqs[0].headers.authorization || reqs[0].headers.Authorization || "";
    expect(forwardedAuth).toContain("client-key-98765");
  });

  test("[TC-P-upstream-error-500,E2E-PROXY-upstream-error] upstream error status code is propagated", async () => {
    // Configure mock to return 500 for /error-path
    await fetch(`${MOCK_UPSTREAM}/api/config/rules`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "E2E error simulation",
        matchType: "contains",
        pattern: "",
        path: "/error-path",
        statusCode: 500,
        responseText: '{"error":"internal"}',
      }),
    });

    const upRes = await fetch(`${BACKEND}/api/admin/upstreams`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(upstreamPayload({ base_url: MOCK_UPSTREAM })),
    });
    const upstream = await upRes.json();
    const instRes = await fetch(`${BACKEND}/api/admin/instances`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(instancePayload(upstream.id)),
    });
    const instance = await instRes.json();

    const res = await fetch(
      `${BACKEND}/gateway/${instance.pathPrefix}/error-path`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ test: true }),
      },
    );
    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body.error).toBe("internal");
  });

  test("[TC-P-sse-stream-forward,E2E-PROXY-sse-stream] SSE streaming response is forwarded correctly", async () => {
    const upRes = await fetch(`${BACKEND}/api/admin/upstreams`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(upstreamPayload({ base_url: MOCK_UPSTREAM })),
    });
    const upstream = await upRes.json();
    const instRes = await fetch(`${BACKEND}/api/admin/instances`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(instancePayload(upstream.id)),
    });
    const instance = await instRes.json();

    const res = await fetch(
      `${BACKEND}/gateway/${instance.pathPrefix}/sse`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "text/event-stream",
        },
        body: JSON.stringify({ stream: true }),
      },
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/event-stream");

    const text = await res.text();
    expect(text).toContain("data:");
    expect(text).toContain("[DONE]");
    // Should have multiple chunks
    const lines = text.split("\n").filter((l) => l.startsWith("data:"));
    expect(lines.length).toBeGreaterThanOrEqual(3);
  });

  test("[TC-P-log-success,E2E-PROXY-clickhouse-log] gateway logs request to ClickHouse after proxy call", async () => {
    const upRes = await fetch(`${BACKEND}/api/admin/upstreams`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(upstreamPayload({ base_url: MOCK_UPSTREAM })),
    });
    const upstream = await upRes.json();
    const instRes = await fetch(`${BACKEND}/api/admin/instances`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(instancePayload(upstream.id)),
    });
    const instance = await instRes.json();

    await fetch(
      `${BACKEND}/gateway/${instance.pathPrefix}/chat/completions`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer test-log-key",
        },
        body: JSON.stringify({
          model: "gpt-4",
          messages: [{ role: "user", content: "log-me" }],
        }),
      },
    );

    // Query logs via admin API (poll until ClickHouse async write completes)
    let logs: any = { total: 0, items: [] };
    for (let i = 0; i < 15; i++) {
      const logRes = await fetch(
        `${BACKEND}/api/admin/logs?page=1&page_size=10`,
      );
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

  test("[TC-P-body-nested-forward,E2E-PROXY-body-forward] POST body is forwarded to upstream", async () => {
    const upRes = await fetch(`${BACKEND}/api/admin/upstreams`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(upstreamPayload({ base_url: MOCK_UPSTREAM })),
    });
    const upstream = await upRes.json();
    const instRes = await fetch(`${BACKEND}/api/admin/instances`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(instancePayload(upstream.id)),
    });
    const instance = await instRes.json();

    await fetch(
      `${BACKEND}/gateway/${instance.pathPrefix}/chat/completions`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ custom: "payload-123" }),
      },
    );

    const reqsRes = await fetch(`${MOCK_UPSTREAM}/__control/requests`);
    const reqs = await reqsRes.json();
    expect(reqs.length).toBe(1);
    expect(reqs[0].body).toContain("payload-123");
  });

  test("[E2E-PROXY-get-request] GET request works through proxy", async () => {
    const upRes = await fetch(`${BACKEND}/api/admin/upstreams`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(upstreamPayload({ base_url: MOCK_UPSTREAM })),
    });
    const upstream = await upRes.json();
    const instRes = await fetch(`${BACKEND}/api/admin/instances`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(instancePayload(upstream.id)),
    });
    const instance = await instRes.json();

    const res = await fetch(
      `${BACKEND}/gateway/${instance.pathPrefix}/models`,
      { method: "GET" },
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.object).toBe("chat.completion");
  });

  test("[TC-P-upstream-unreachable,E2E-PROXY-upstream-unreachable] upstream connection error returns 502", async () => {
    // Create upstream pointing to non-existent service
    const upRes = await fetch(`${BACKEND}/api/admin/upstreams`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        upstreamPayload({ base_url: "http://nonexistent-host:9999" }),
      ),
    });
    const upstream = await upRes.json();
    const instRes = await fetch(`${BACKEND}/api/admin/instances`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(instancePayload(upstream.id)),
    });
    const instance = await instRes.json();

    const res = await fetch(
      `${BACKEND}/gateway/${instance.pathPrefix}/chat/completions`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ test: true }),
      },
    );
    expect(res.status).toBe(502);

    // Verify error was logged to ClickHouse (async writes, poll until log appears)
    let logs: any = { total: 0, items: [] };
    for (let i = 0; i < 15; i++) {
      const logRes = await fetch(
        `${BACKEND}/api/admin/logs?page=1&page_size=10&status_code=502`,
      );
      logs = await logRes.json();
      if (logs.total > 0) break;
      await new Promise((r) => setTimeout(r, 200));
    }
    expect(logs.total).toBeGreaterThanOrEqual(1);
    expect(logs.items[0].error_msg).toBeTruthy();
  });
});
