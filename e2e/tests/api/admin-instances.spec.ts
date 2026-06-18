import { test, expect } from "@playwright/test";
import { resetAll, clearMockUpstreamRequests, resetMockRules } from "../../helpers/db";
import { upstreamPayload, instancePayload } from "../../fixtures/test-data";

test.describe("Admin Instances API", () => {
  test.beforeEach(async () => {
    await resetAll();
    await clearMockUpstreamRequests();
    await resetMockRules();
  });

  async function createTestUpstream(request: any) {
    const res = await request.post("/api/admin/upstreams", { data: upstreamPayload() });
    return (await res.json()).id;
  }

  test("[TC-I-create-fixed-mode] create fixed-mode instance and read back via HTTP", async ({
    request,
  }) => {
    const upstreamId = await createTestUpstream(request);
    const payload = instancePayload(upstreamId, { auth_mode: "fixed" });

    const createRes = await request.post("/api/admin/instances", { data: payload });
    expect(createRes.status()).toBe(201);
    const created = await createRes.json();
    expect(created.name).toBe(payload.name);
    expect(created.authMode).toBe("fixed");
    expect(created.pathPrefix).toBeDefined();

    // Read back
    const getRes = await request.get(`/api/admin/instances/${created.id}`);
    expect(getRes.status()).toBe(200);
    expect(await getRes.json()).toMatchObject({ id: created.id, name: payload.name });

    // List contains it
    const listRes = await request.get("/api/admin/instances");
    const list = await listRes.json();
    expect(list).toHaveLength(1);
  });

  test("[TC-I-create-passthrough-mode] create passthrough-mode instance via HTTP", async ({
    request,
  }) => {
    const upstreamId = await createTestUpstream(request);
    const res = await request.post("/api/admin/instances", {
      data: { name: "Passthrough Instance", upstream_id: upstreamId, auth_mode: "passthrough" },
    });
    expect(res.status()).toBe(201);
    const body = await res.json();
    expect(body.authMode).toBe("passthrough");
    expect(body.pathPrefix).toBeDefined();
  });

  test("[TC-I-update-name] update instance via HTTP", async ({ request }) => {
    const upstreamId = await createTestUpstream(request);
    const createRes = await request.post("/api/admin/instances", {
      data: instancePayload(upstreamId),
    });
    const created = await createRes.json();

    const res = await request.put(`/api/admin/instances/${created.id}`, {
      data: { name: "Updated Instance" },
    });
    expect(res.status()).toBe(200);
    expect(await res.json()).toMatchObject({ id: created.id, name: "Updated Instance" });
  });

  test("[TC-I-delete-by-id] delete instance via HTTP", async ({ request }) => {
    const upstreamId = await createTestUpstream(request);
    const createRes = await request.post("/api/admin/instances", {
      data: instancePayload(upstreamId),
    });
    const created = await createRes.json();

    const res = await request.delete(`/api/admin/instances/${created.id}`);
    expect(res.status()).toBe(204);

    const getRes = await request.get(`/api/admin/instances/${created.id}`);
    expect(getRes.status()).toBe(404);
  });

  test("[TC-I-create-missing-upstream-id] validation error via HTTP", async ({ request }) => {
    const res = await request.post("/api/admin/instances", {
      data: { name: "test", auth_mode: "passthrough" },
    });
    expect(res.status()).toBe(400);
  });
});
