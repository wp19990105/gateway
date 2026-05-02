import { db } from "../../src/db.js";
import { upstreamLLM, gatewayInstance } from "../../src/schema.js";
import { buildAdminApp } from "../helpers.js";
import type { FastifyInstance } from "fastify";

let app: FastifyInstance;

beforeAll(async () => {
  app = await buildAdminApp();
});

afterAll(async () => {
  await app.close();
});

afterEach(async () => {
  await db.delete(gatewayInstance);
  await db.delete(upstreamLLM);
});

describe("Upstream CRUD", () => {
  const validUpstream = {
    name: "Test OpenAI",
    protocol: "openai" as const,
    base_url: "https://api.openai.com",
    api_key: "sk-test123",
  };

  describe("POST /upstreams", () => {
    it("creates a new upstream and returns 201", async () => {
      const res = await app.inject({
        method: "POST",
        url: "/api/admin/upstreams",
        payload: validUpstream,
      });

      expect(res.statusCode).toBe(201);
      const body = res.json();
      expect(body.name).toBe(validUpstream.name);
      expect(body.protocol).toBe(validUpstream.protocol);
      expect(body.baseUrl).toBe(validUpstream.base_url);
      expect(body.apiKey).toBe(validUpstream.api_key);
      expect(body.id).toBeDefined();
    });

    it("rejects missing required fields", async () => {
      const res = await app.inject({
        method: "POST",
        url: "/api/admin/upstreams",
        payload: { name: "Test" },
      });

      expect(res.statusCode).toBe(400);
    });
  });

  describe("GET /upstreams", () => {
    it("returns empty list when no upstreams exist", async () => {
      const res = await app.inject({ method: "GET", url: "/api/admin/upstreams" });
      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual([]);
    });

    it("returns all upstreams ordered by created_at desc", async () => {
      await app.inject({
        method: "POST",
        url: "/api/admin/upstreams",
        payload: validUpstream,
      });
      await app.inject({
        method: "POST",
        url: "/api/admin/upstreams",
        payload: { ...validUpstream, name: "Second" },
      });

      const res = await app.inject({ method: "GET", url: "/api/admin/upstreams" });
      const list = res.json<Array<{ name: string }>>();
      expect(list).toHaveLength(2);
      // desc order: newest first
      expect(list[0].name).toBe("Second");
      expect(list[1].name).toBe("Test OpenAI");
    });
  });

  describe("GET /upstreams/:id", () => {
    it("returns a single upstream", async () => {
      const create = await app.inject({
        method: "POST",
        url: "/api/admin/upstreams",
        payload: validUpstream,
      });
      const created = create.json<{ id: string }>();

      const res = await app.inject({
        method: "GET",
        url: `/api/admin/upstreams/${created.id}`,
      });

      expect(res.statusCode).toBe(200);
      expect(res.json().name).toBe(validUpstream.name);
    });

    it("returns 404 for non-existent id", async () => {
      const res = await app.inject({
        method: "GET",
        url: "/api/admin/upstreams/00000000-0000-0000-0000-000000000000",
      });
      expect(res.statusCode).toBe(404);
      expect(res.json()).toEqual({ detail: "Upstream not found" });
    });
  });

  describe("PUT /upstreams/:id", () => {
    it("updates an upstream", async () => {
      const create = await app.inject({
        method: "POST",
        url: "/api/admin/upstreams",
        payload: validUpstream,
      });
      const created = create.json<{ id: string }>();

      const res = await app.inject({
        method: "PUT",
        url: `/api/admin/upstreams/${created.id}`,
        payload: { name: "Updated Name" },
      });

      expect(res.statusCode).toBe(200);
      expect(res.json().name).toBe("Updated Name");
    });

    it("returns 404 for non-existent id", async () => {
      const res = await app.inject({
        method: "PUT",
        url: "/api/admin/upstreams/00000000-0000-0000-0000-000000000000",
        payload: { name: "x" },
      });
      expect(res.statusCode).toBe(404);
    });
  });

  describe("DELETE /upstreams/:id", () => {
    it("deletes an upstream", async () => {
      const create = await app.inject({
        method: "POST",
        url: "/api/admin/upstreams",
        payload: validUpstream,
      });
      const created = create.json<{ id: string }>();

      const res = await app.inject({
        method: "DELETE",
        url: `/api/admin/upstreams/${created.id}`,
      });

      expect(res.statusCode).toBe(204);

      // Verify it's gone
      const getRes = await app.inject({
        method: "GET",
        url: `/api/admin/upstreams/${created.id}`,
      });
      expect(getRes.statusCode).toBe(404);
    });

    it("returns 404 for non-existent id", async () => {
      const res = await app.inject({
        method: "DELETE",
        url: "/api/admin/upstreams/00000000-0000-0000-0000-000000000000",
      });
      expect(res.statusCode).toBe(404);
    });
  });
});

describe("Instance CRUD", () => {
  let upstream: { id: string };

  beforeEach(async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/admin/upstreams",
      payload: {
        name: "Parent Upstream",
        protocol: "openai",
        base_url: "https://api.openai.com",
        api_key: "sk-test",
      },
    });
    upstream = res.json<{ id: string }>();
  });

  describe("POST /instances", () => {
    it("creates an instance with valid data", async () => {
      const res = await app.inject({
        method: "POST",
        url: "/api/admin/instances",
        payload: {
          name: "Test Instance",
          upstream_id: upstream.id,
          auth_mode: "fixed",
        },
      });

      expect(res.statusCode).toBe(201);
      const body = res.json();
      expect(body.name).toBe("Test Instance");
      expect(body.authMode).toBe("fixed");
      expect(body.pathPrefix).toBeDefined();
    });

    it("rejects invalid auth_mode", async () => {
      const res = await app.inject({
        method: "POST",
        url: "/api/admin/instances",
        payload: {
          name: "Bad",
          upstream_id: upstream.id,
          auth_mode: "invalid",
        },
      });
      expect(res.statusCode).toBe(400);
    });
  });

  describe("GET /instances", () => {
    it("returns instances with created_at ordering", async () => {
      await app.inject({
        method: "POST",
        url: "/api/admin/instances",
        payload: {
          name: "First",
          upstream_id: upstream.id,
          auth_mode: "passthrough",
        },
      });

      const res = await app.inject({ method: "GET", url: "/api/admin/instances" });
      const list = res.json<Array<{ name: string }>>();
      expect(list).toHaveLength(1);
      expect(list[0].name).toBe("First");
    });
  });

  describe("GET /instances/:id", () => {
    it("returns 404 for non-existent id", async () => {
      const res = await app.inject({
        method: "GET",
        url: "/api/admin/instances/00000000-0000-0000-0000-000000000000",
      });
      expect(res.statusCode).toBe(404);
    });
  });

  describe("PUT /instances/:id", () => {
    it("updates an instance", async () => {
      const create = await app.inject({
        method: "POST",
        url: "/api/admin/instances",
        payload: {
          name: "Original",
          upstream_id: upstream.id,
          auth_mode: "fixed",
        },
      });
      const created = create.json<{ id: string }>();

      const res = await app.inject({
        method: "PUT",
        url: `/api/admin/instances/${created.id}`,
        payload: { enabled: false, name: "Updated" },
      });
      expect(res.statusCode).toBe(200);
      expect(res.json().enabled).toBe(false);
      expect(res.json().name).toBe("Updated");
    });
  });

  describe("DELETE /instances/:id", () => {
    it("deletes an instance", async () => {
      const create = await app.inject({
        method: "POST",
        url: "/api/admin/instances",
        payload: {
          name: "ToDelete",
          upstream_id: upstream.id,
          auth_mode: "passthrough",
        },
      });
      const created = create.json<{ id: string }>();

      const res = await app.inject({
        method: "DELETE",
        url: `/api/admin/instances/${created.id}`,
      });
      expect(res.statusCode).toBe(204);
    });
  });
});
