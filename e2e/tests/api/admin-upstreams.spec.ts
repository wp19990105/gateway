import { test, expect } from "@playwright/test";
import { resetAll, clearMockUpstreamRequests, resetMockRules } from "../../helpers/db";
import { upstreamPayload } from "../../fixtures/test-data";

test.describe("Admin Upstreams API", () => {
  test.beforeEach(async () => {
    await resetAll();
    await clearMockUpstreamRequests();
    await resetMockRules();
  });

  test("[TC-U-create-upstream] create and read back upstream via HTTP", async ({ request }) => {
    // Create
    const payload = upstreamPayload();
    const createRes = await request.post("/api/admin/upstreams", { data: payload });
    expect(createRes.status()).toBe(201);
    const created = await createRes.json();
    expect(created.name).toBe(payload.name);
    expect(created.apiKey).toBe("******");

    // Get by id
    const getRes = await request.get(`/api/admin/upstreams/${created.id}`);
    expect(getRes.status()).toBe(200);
    expect(await getRes.json()).toMatchObject({ id: created.id, name: payload.name });

    // List
    const listRes = await request.get("/api/admin/upstreams");
    expect(listRes.status()).toBe(200);
    const list = await listRes.json();
    expect(list).toHaveLength(1);
    expect(list[0].id).toBe(created.id);
  });

  test("[TC-U-update-name] update upstream via HTTP", async ({ request }) => {
    const createRes = await request.post("/api/admin/upstreams", { data: upstreamPayload() });
    const created = await createRes.json();

    const res = await request.put(`/api/admin/upstreams/${created.id}`, {
      data: { name: "Updated Upstream" },
    });
    expect(res.status()).toBe(200);
    expect(await res.json()).toMatchObject({ id: created.id, name: "Updated Upstream" });
  });

  test("[TC-U-delete-by-id] delete upstream via HTTP", async ({ request }) => {
    const createRes = await request.post("/api/admin/upstreams", { data: upstreamPayload() });
    const created = await createRes.json();

    const res = await request.delete(`/api/admin/upstreams/${created.id}`);
    expect(res.status()).toBe(204);

    const getRes = await request.get(`/api/admin/upstreams/${created.id}`);
    expect(getRes.status()).toBe(404);
  });

  test("[TC-U-create-empty-fields] validation error via HTTP", async ({ request }) => {
    const res = await request.post("/api/admin/upstreams", {
      data: { protocol: "openai", base_url: "http://example.com", api_key: "sk" },
    });
    expect(res.status()).toBe(400);
  });
});
