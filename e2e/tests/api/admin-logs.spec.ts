import { test, expect } from "@playwright/test";
import { resetAll, clearMockUpstreamRequests, resetMockRules } from "../../helpers/db";
import { upstreamPayload, instancePayload } from "../../fixtures/test-data";

const MOCK_UPSTREAM = process.env.MOCK_UPSTREAM_URL || "http://mock-upstream:8090";
const BACKEND = process.env.API_BASE_URL || "http://backend:8000";

async function pollLogs(params: string, minTotal = 1): Promise<any> {
  // ClickHouse inserts are async, retry until enough logs appear
  for (let i = 0; i < 15; i++) {
    const res = await fetch(
      `${BACKEND}/api/admin/logs?${params}`,
    );
    const body = await res.json();
    if (body.total >= minTotal) return body;
    await new Promise((r) => setTimeout(r, 200));
  }
  const res = await fetch(
    `${BACKEND}/api/admin/logs?${params}`,
  );
  return res.json();
}

test.describe("Admin Logs API", () => {
  test.beforeEach(async () => {
    await resetAll();
    await clearMockUpstreamRequests();
    await resetMockRules();
  });

  async function createProxyAndMakeRequest(
    statusCode: number,
    path: string,
  ): Promise<any> {
    // Configure mock response
    await fetch(`${MOCK_UPSTREAM}/api/config/rules`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: `E2E log test ${path}`,
        matchType: "contains",
        pattern: "",
        path,
        statusCode,
        responseText: '{"result":"ok"}',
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

    await fetch(`${BACKEND}/gateway/${instance.pathPrefix}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ hello: "world" }),
    });

    return instance;
  }

  test("[TC-L-list-empty] GET /logs returns empty result when no requests", async ({
    request,
  }) => {
    const res = await request.get("/api/admin/logs", {
      params: { page: "1", page_size: "20" },
    });
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.total).toBe(0);
    expect(body.items).toHaveLength(0);
  });

  test("[TC-L-list-default-pagination] GET /logs returns logged requests after proxy call", async () => {
    await createProxyAndMakeRequest(200, "/test-path");

    const body = await pollLogs("page=1&page_size=10");
    expect(body.total).toBeGreaterThanOrEqual(1);
    expect(body.items[0].method).toBe("POST");
    expect(body.items[0].status_code).toBe(200);
    expect(body.items[0].path).toContain("/test-path");
  });

  test("[TC-L-filter-status-code] GET /logs filters by status_code", async () => {
    await createProxyAndMakeRequest(200, "/ok-path");
    await createProxyAndMakeRequest(500, "/error-path");

    const body = await pollLogs("page=1&page_size=10&status_code=500");
    expect(body.total).toBeGreaterThanOrEqual(1);
    for (const item of body.items) {
      expect(item.status_code).toBe(500);
    }
  });

  test("[TC-L-filter-instance-id] GET /logs filters by instance_id", async () => {
    // instance_id in ClickHouse logs is the pathPrefix (URL param), not the DB UUID
    const { pathPrefix } = await createProxyAndMakeRequest(200, "/instance-filter");

    const body = await pollLogs(
      `page=1&page_size=10&instance_id=${pathPrefix}`,
    );
    expect(body.total).toBeGreaterThanOrEqual(1);
    for (const item of body.items) {
      expect(item.instance_id).toBe(pathPrefix);
    }
  });

  test("[TC-L-filter-path-search] GET /logs filters by path_search", async () => {
    await createProxyAndMakeRequest(200, "/unique-search-path");

    const body = await pollLogs(
      "page=1&page_size=10&path_search=unique-search-path",
    );
    expect(body.total).toBeGreaterThanOrEqual(1);
    expect(body.items[0].path).toContain("unique-search-path");
  });

  test("[TC-L-list-custom-pagination,TC-L-list-page-two] GET /logs supports pagination", async () => {
    for (const p of ["/a", "/b", "/c"]) {
      await createProxyAndMakeRequest(200, p);
    }

    // Wait for all 3 logs to appear in ClickHouse
    const p1 = await pollLogs("page=1&page_size=2", 3);
    expect(p1.items.length).toBeLessThanOrEqual(2);
    expect(p1.total).toBeGreaterThanOrEqual(3);
    expect(p1.page).toBe(1);

    const p2Res = await fetch(
      `${BACKEND}/api/admin/logs?page=2&page_size=2`,
    );
    const p2 = await p2Res.json();
    expect(p2.items.length).toBeGreaterThan(0);
    expect(p2.page).toBe(2);
  });
});
