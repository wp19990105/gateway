import { test, expect } from "@playwright/test";
import { resetAll, clearMockUpstreamRequests, resetMockRules } from "../../helpers/db";
import { upstreamPayload } from "../../fixtures/test-data";

test.describe("Admin Upstreams API", () => {
  test.beforeEach(async () => {
    await resetAll();
    await clearMockUpstreamRequests();
    await resetMockRules();
  });

  test("[TC-U004] GET /upstreams returns empty list", async ({ request }) => {
    const res = await request.get("/api/admin/upstreams");
    expect(res.status()).toBe(200);
    expect(await res.json()).toEqual([]);
  });

  test("[TC-U001] POST /upstreams creates an upstream", async ({ request }) => {
    const payload = upstreamPayload();
    const res = await request.post("/api/admin/upstreams", {
      data: payload,
    });
    expect(res.status()).toBe(201);
    const body = await res.json();
    expect(body.id).toBeDefined();
    expect(body.name).toBe(payload.name);
    expect(body.protocol).toBe(payload.protocol);
    expect(body.baseUrl).toBe(payload.base_url);
    expect(body.apiKey).toBe(payload.api_key);
    expect(body.createdAt).toBeDefined();
  });

  test("[TC-U005] GET /upstreams returns list with created upstreams", async ({
    request,
  }) => {
    await request.post("/api/admin/upstreams", { data: upstreamPayload() });
    const res = await request.get("/api/admin/upstreams");
    expect(res.status()).toBe(200);
    const list = await res.json();
    expect(list).toHaveLength(1);
    expect(list[0].name).toBe("E2E Test Upstream");
  });

  test("[TC-U006] GET /upstreams/:id returns single upstream", async ({ request }) => {
    const createRes = await request.post("/api/admin/upstreams", {
      data: upstreamPayload(),
    });
    const created = await createRes.json();
    const res = await request.get(`/api/admin/upstreams/${created.id}`);
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.id).toBe(created.id);
    expect(body.name).toBe(created.name);
  });

  test("[TC-U007] GET /upstreams/:id returns 404 for non-existent", async ({
    request,
  }) => {
    const res = await request.get(
      "/api/admin/upstreams/00000000-0000-0000-0000-000000000000",
    );
    expect(res.status()).toBe(404);
  });

  test("[TC-U008] PUT /upstreams/:id updates an upstream", async ({ request }) => {
    const createRes = await request.post("/api/admin/upstreams", {
      data: upstreamPayload(),
    });
    const created = await createRes.json();
    const res = await request.put(`/api/admin/upstreams/${created.id}`, {
      data: { name: "Updated Upstream" },
    });
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.name).toBe("Updated Upstream");
    expect(body.protocol).toBe(created.protocol);
  });

  test("[TC-U009] PUT /upstreams/:id returns 404 for non-existent", async ({
    request,
  }) => {
    const res = await request.put(
      "/api/admin/upstreams/00000000-0000-0000-0000-000000000000",
      { data: { name: "nope" } },
    );
    expect(res.status()).toBe(404);
  });

  test("[TC-U010] DELETE /upstreams/:id deletes and returns 204", async ({
    request,
  }) => {
    const createRes = await request.post("/api/admin/upstreams", {
      data: upstreamPayload(),
    });
    const created = await createRes.json();
    const res = await request.delete(`/api/admin/upstreams/${created.id}`);
    expect(res.status()).toBe(204);

    // Verify it's gone
    const getRes = await request.get(`/api/admin/upstreams/${created.id}`);
    expect(getRes.status()).toBe(404);
  });

  test("[TC-U011] DELETE /upstreams/:id returns 404 for non-existent", async ({
    request,
  }) => {
    const res = await request.delete(
      "/api/admin/upstreams/00000000-0000-0000-0000-000000000000",
    );
    expect(res.status()).toBe(404);
  });

  test("[TC-U002] POST /upstreams validation error — missing name", async ({
    request,
  }) => {
    const res = await request.post("/api/admin/upstreams", {
      data: { protocol: "openai", base_url: "http://example.com", api_key: "sk" },
    });
    expect(res.status()).toBe(400);
  });

  test("[TC-U003] POST /upstreams validation error — invalid protocol", async ({
    request,
  }) => {
    const res = await request.post("/api/admin/upstreams", {
      data: {
        name: "test",
        protocol: "invalid",
        base_url: "http://example.com",
        api_key: "sk",
      },
    });
    expect(res.status()).toBe(400);
  });
});
