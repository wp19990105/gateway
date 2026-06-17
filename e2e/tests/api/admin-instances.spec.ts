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
    const res = await request.post("/api/admin/upstreams", {
      data: upstreamPayload(),
    });
    return (await res.json()).id;
  }

  test("[TC-I-list-empty] GET /instances returns empty list", async ({ request }) => {
    const res = await request.get("/api/admin/instances");
    expect(res.status()).toBe(200);
    expect(await res.json()).toEqual([]);
  });

  test("[TC-I-create-fixed-mode] POST /instances creates an instance", async ({ request }) => {
    const upstreamId = await createTestUpstream(request);
    const payload = instancePayload(upstreamId);
    const res = await request.post("/api/admin/instances", {
      data: payload,
    });
    expect(res.status()).toBe(201);
    const body = await res.json();
    expect(body.id).toBeDefined();
    expect(body.name).toBe(payload.name);
    expect(body.upstreamId).toBe(upstreamId);
    expect(body.authMode).toBe(payload.auth_mode);
    expect(body.pathPrefix).toBeDefined();
  });

  test("[TC-I-list-with-items] GET /instances returns list with created instances", async ({
    request,
  }) => {
    const upstreamId = await createTestUpstream(request);
    await request.post("/api/admin/instances", {
      data: instancePayload(upstreamId),
    });
    const res = await request.get("/api/admin/instances");
    expect(res.status()).toBe(200);
    const list = await res.json();
    expect(list).toHaveLength(1);
    expect(list[0].name).toBe("E2E Test Instance");
  });

  test("[TC-I-list-with-items] GET /instances/:id returns single instance", async ({ request }) => {
    const upstreamId = await createTestUpstream(request);
    const createRes = await request.post("/api/admin/instances", {
      data: instancePayload(upstreamId),
    });
    const created = await createRes.json();
    const res = await request.get(`/api/admin/instances/${created.id}`);
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.id).toBe(created.id);
    expect(body.upstreamId).toBe(upstreamId);
  });

  test("[TC-I-get-not-found] GET /instances/:id returns 404 for non-existent", async ({
    request,
  }) => {
    const res = await request.get(
      "/api/admin/instances/00000000-0000-0000-0000-000000000000",
    );
    expect(res.status()).toBe(404);
  });

  test("[TC-I-update-name] PUT /instances/:id updates an instance", async ({ request }) => {
    const upstreamId = await createTestUpstream(request);
    const createRes = await request.post("/api/admin/instances", {
      data: instancePayload(upstreamId),
    });
    const created = await createRes.json();
    const res = await request.put(`/api/admin/instances/${created.id}`, {
      data: { name: "Updated Instance", auth_mode: "fixed" },
    });
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.name).toBe("Updated Instance");
    expect(body.authMode).toBe("fixed");
  });

  test("[TC-I-update-not-found] PUT /instances/:id returns 404 for non-existent", async ({
    request,
  }) => {
    const res = await request.put(
      "/api/admin/instances/00000000-0000-0000-0000-000000000000",
      { data: { name: "nope" } },
    );
    expect(res.status()).toBe(404);
  });

  test("[TC-I-create-passthrough-mode] POST /instances creates an instance with passthrough auth mode", async ({
    request,
  }) => {
    const upstreamId = await createTestUpstream(request);
    const res = await request.post("/api/admin/instances", {
      data: {
        name: "Passthrough Instance",
        upstream_id: upstreamId,
        auth_mode: "passthrough",
      },
    });
    expect(res.status()).toBe(201);
    const body = await res.json();
    expect(body.authMode).toBe("passthrough");
    expect(body.pathPrefix).toBeDefined();
  });

  test("[TC-I-create-missing-upstream-id,TC-I-create-validation-missing-upstream] POST /instances validation error — missing upstream_id", async ({
    request,
  }) => {
    const res = await request.post("/api/admin/instances", {
      data: { name: "test", auth_mode: "passthrough" },
    });
    expect(res.status()).toBe(400);
  });

  test("[TC-I-create-invalid-auth-mode,TC-I-create-validation-auth-mode] POST /instances validation error — invalid auth_mode", async ({
    request,
  }) => {
    const upstreamId = await createTestUpstream(request);
    const res = await request.post("/api/admin/instances", {
      data: {
        name: "test",
        upstream_id: upstreamId,
        auth_mode: "invalid_mode",
      },
    });
    expect(res.status()).toBe(400);
  });

  test("[TC-I-delete-by-id] DELETE /instances/:id returns 204 and removes instance", async ({
    request,
  }) => {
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

  test("[TC-I-delete-not-found] DELETE /instances/:id returns 404 for non-existent", async ({
    request,
  }) => {
    const res = await request.delete(
      "/api/admin/instances/00000000-0000-0000-0000-000000000000",
    );
    expect(res.status()).toBe(404);
  });
});
