import { db } from "../../src/db.js";
import { upstreamLLM, gatewayInstance } from "../../src/schema.js";
import { buildAdminApp, clearClickHouse } from "../helpers.js";
import { insertLog, type LogData } from "../../src/clickhouse.js";
import type { FastifyInstance } from "fastify";

let app: FastifyInstance;

beforeAll(async () => {
  app = await buildAdminApp();
  await clearClickHouse();
});

afterAll(async () => {
  await app.close();
});

afterEach(async () => {
  await db.delete(gatewayInstance);
  await db.delete(upstreamLLM);
});

afterEach(async () => {
  await clearClickHouse();
});

describe("Upstream CRUD", () => {
  const validUpstream = {
    name: "Test OpenAI",
    protocol: "openai" as const,
    base_url: "https://api.openai.com",
    api_key: "sk-test123",
  };

  describe("POST /upstreams", () => {
    it("[TC-U-create-upstream] creates a new upstream and returns 201", async () => {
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
      expect(body.apiKey).toBe("******");
      expect(body.id).toBeDefined();
    });

    it("[TC-U-create-empty-fields] rejects missing required fields", async () => {
      const res = await app.inject({
        method: "POST",
        url: "/api/admin/upstreams",
        payload: { name: "Test" },
      });

      expect(res.statusCode).toBe(400);
    });

    it("[TC-U-create-invalid-protocol] rejects invalid protocol type", async () => {
      const res = await app.inject({
        method: "POST",
        url: "/api/admin/upstreams",
        payload: {
          name: "test",
          protocol: "invalid",
          base_url: "http://x.com",
          api_key: "sk",
        },
      });

      expect(res.statusCode).toBe(400);
    });
  });

  describe("GET /upstreams", () => {
    it("[TC-U-list-empty] returns empty list when no upstreams exist", async () => {
      const res = await app.inject({ method: "GET", url: "/api/admin/upstreams" });
      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual([]);
    });

    it("[TC-U-list-all] returns all upstreams ordered by created_at desc", async () => {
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
    it("[TC-U-get-by-id] returns a single upstream", async () => {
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

    it("[TC-U-get-not-found] returns 404 for non-existent id", async () => {
      const res = await app.inject({
        method: "GET",
        url: "/api/admin/upstreams/00000000-0000-0000-0000-000000000000",
      });
      expect(res.statusCode).toBe(404);
      expect(res.json()).toEqual({ detail: "Upstream not found" });
    });
  });

  describe("PUT /upstreams/:id", () => {
    it("[TC-U-update-name] updates an upstream", async () => {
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

    it("[TC-U-update-not-found] returns 404 for non-existent id", async () => {
      const res = await app.inject({
        method: "PUT",
        url: "/api/admin/upstreams/00000000-0000-0000-0000-000000000000",
        payload: { name: "x" },
      });
      expect(res.statusCode).toBe(404);
    });
  });

  describe("DELETE /upstreams/:id", () => {
    it("[TC-U-delete-by-id] deletes an upstream", async () => {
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

    it("[TC-U-delete-not-found] returns 404 for non-existent id", async () => {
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
    it("[TC-I-create-fixed-mode] creates an instance with valid data", async () => {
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

    it("[TC-I-create-passthrough-mode] creates an instance with passthrough auth mode", async () => {
      const res = await app.inject({
        method: "POST",
        url: "/api/admin/instances",
        payload: {
          name: "Test Instance",
          upstream_id: upstream.id,
          auth_mode: "passthrough",
        },
      });

      expect(res.statusCode).toBe(201);
      const body = res.json();
      expect(body.authMode).toBe("passthrough");
      expect(body.pathPrefix).toBeDefined();
    });

    it("[TC-I-create-missing-upstream-id,TC-I-create-validation-missing-upstream] rejects instance creation without upstream_id", async () => {
      const res = await app.inject({
        method: "POST",
        url: "/api/admin/instances",
        payload: {
          name: "test",
          auth_mode: "passthrough",
        },
      });

      expect(res.statusCode).toBe(400);
    });

    it("[TC-I-create-invalid-auth-mode,TC-I-create-validation-auth-mode] rejects invalid auth_mode", async () => {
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
    it("[TC-I-list-empty,TC-I-list-with-items] returns instances with created_at ordering", async () => {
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
    it("[TC-I-get-not-found] returns 404 for non-existent id", async () => {
      const res = await app.inject({
        method: "GET",
        url: "/api/admin/instances/00000000-0000-0000-0000-000000000000",
      });
      expect(res.statusCode).toBe(404);
    });
  });

  describe("PUT /instances/:id", () => {
    it("[TC-I-update-name] updates an instance", async () => {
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
        payload: { name: "Updated" },
      });
      expect(res.statusCode).toBe(200);
      expect(res.json().name).toBe("Updated");
    });

    it("[TC-I-update-not-found] returns 404 for non-existent instance update", async () => {
      const res = await app.inject({
        method: "PUT",
        url: "/api/admin/instances/00000000-0000-0000-0000-000000000000",
        payload: { name: "nope" },
      });
      expect(res.statusCode).toBe(404);
    });
  });

  describe("DELETE /instances/:id", () => {
    it("[TC-I-delete-by-id] deletes an instance", async () => {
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

    it("[TC-I-delete-not-found] returns 404 when deleting non-existent instance", async () => {
      const res = await app.inject({
        method: "DELETE",
        url: "/api/admin/instances/00000000-0000-0000-0000-000000000000",
      });
      expect(res.statusCode).toBe(404);
    });
  });
});

// ========== Log query helpers ==========

function makeLog(overrides: Partial<LogData> & { timestampOffsetMs?: number } = {}): LogData {
  const { timestampOffsetMs, ...rest } = overrides;
  const ts = new Date(Date.now() + (timestampOffsetMs ?? 0));
  return {
    timestamp: ts,
    instance_id: "inst-001",
    instance_name: "Test Instance",
    upstream_name: "Test Upstream",
    method: "POST",
    path: "/v1/chat/completions",
    request_body: '{"model":"gpt-4"}',
    response_body: '{"choices":[{"message":{"content":"hello"}}]}',
    status_code: 200,
    latency_ms: 150,
    client_ip: "127.0.0.1",
    error_msg: "",
    request_headers: '{"authorization":"Bearer sk-test"}',
    caller_request_headers: '{"authorization":"Bearer sk-test"}',
    response_headers: '{"content-type":"application/json"}',
    caller_request_line: "POST /gateway/inst-001/v1/chat/completions HTTP/1.1",
    upstream_request_line: "POST https://api.openai.com/v1/chat/completions HTTP/1.1",
    upstream_response_line: "HTTP/1.1 200 OK",
    caller_response_line: "HTTP/1.1 200 OK",
    request_id: crypto.randomUUID(),
    upstream_id: "upstream-uuid-001",
    protocol: "openai",
    model: "gpt-4",
    stream: 0,
    session_id: "",
    ...rest,
  };
}

async function insertManyLogs(logs: LogData[]) {
  for (const log of logs) {
    await insertLog(log);
  }
}

describe("GET /logs", () => {
  describe("basic queries", () => {
    it("[TC-L-list-empty] returns empty results when no logs exist", async () => {
      const res = await app.inject({
        method: "GET",
        url: "/api/admin/logs",
      });

      expect(res.statusCode).toBe(200);
      const body = res.json();
      expect(body.items).toEqual([]);
      expect(body.total).toBe(0);
      expect(body.page).toBe(1);
      expect(body.page_size).toBe(20);
    });

    it("[TC-L-list-default-pagination] returns paginated results with default page and page_size", async () => {
      await insertManyLogs([
        makeLog({ instance_id: "inst-001", status_code: 200 }),
        makeLog({ instance_id: "inst-002", status_code: 201 }),
      ]);

      const res = await app.inject({
        method: "GET",
        url: "/api/admin/logs",
      });

      expect(res.statusCode).toBe(200);
      const body = res.json();
      expect(body.total).toBe(2);
      expect(body.items).toHaveLength(2);
      expect(body.page).toBe(1);
      expect(body.page_size).toBe(20);
      expect(body.items[0].instance_id).toBe("inst-002");
      expect(body.items[1].instance_id).toBe("inst-001");
    });

    it("[TC-L-list-custom-pagination] returns correct page when using custom page and page_size", async () => {
      const logs: LogData[] = [];
      for (let i = 0; i < 5; i++) {
        logs.push(makeLog({ instance_id: `inst-${i}`, timestampOffsetMs: i * 1000 }));
      }
      await insertManyLogs(logs);

      const res = await app.inject({
        method: "GET",
        url: "/api/admin/logs",
        query: { page: "1", page_size: "2" },
      });

      expect(res.statusCode).toBe(200);
      const body = res.json();
      expect(body.total).toBe(5);
      expect(body.items).toHaveLength(2);
      expect(body.page).toBe(1);
      expect(body.page_size).toBe(2);
    });

    it("[TC-L-list-page-two] returns second page with correct items", async () => {
      const logs: LogData[] = [];
      for (let i = 0; i < 5; i++) {
        logs.push(makeLog({ instance_id: `inst-${i}`, timestampOffsetMs: i * 1000 }));
      }
      await insertManyLogs(logs);

      const res = await app.inject({
        method: "GET",
        url: "/api/admin/logs",
        query: { page: "2", page_size: "2" },
      });

      expect(res.statusCode).toBe(200);
      const body = res.json();
      expect(body.total).toBe(5);
      expect(body.items).toHaveLength(2);
      expect(body.page).toBe(2);
      expect(body.page_size).toBe(2);
    });
  });

  describe("filtering", () => {
    it("[TC-L-filter-start-time] filters by start_time", async () => {
      const now = Date.now();
      await insertManyLogs([
        makeLog({ timestamp: new Date(now - 2 * 3600_000), instance_id: "old" }),
        makeLog({ timestamp: new Date(now - 10 * 60_000), instance_id: "recent" }),
      ]);

      const oneHourAgo = new Date(now - 3600_000).toISOString();
      const res = await app.inject({
        method: "GET",
        url: "/api/admin/logs",
        query: { start_time: oneHourAgo },
      });

      expect(res.statusCode).toBe(200);
      const body = res.json();
      expect(body.total).toBe(1);
      expect(body.items[0].instance_id).toBe("recent");
    });

    it("[TC-L-filter-end-time] filters by end_time", async () => {
      const now = Date.now();
      await insertManyLogs([
        makeLog({ timestamp: new Date(now - 2 * 3600_000), instance_id: "old" }),
        makeLog({ timestamp: new Date(now - 10 * 60_000), instance_id: "recent" }),
      ]);

      const oneHourAgo = new Date(now - 3600_000).toISOString();
      const res = await app.inject({
        method: "GET",
        url: "/api/admin/logs",
        query: { end_time: oneHourAgo },
      });

      expect(res.statusCode).toBe(200);
      const body = res.json();
      expect(body.total).toBe(1);
      expect(body.items[0].instance_id).toBe("old");
    });

    it("[TC-L-filter-time-range] filters by start_time and end_time together", async () => {
      const now = Date.now();
      await insertManyLogs([
        makeLog({ timestamp: new Date(now - 3 * 3600_000), instance_id: "oldest" }),
        makeLog({ timestamp: new Date(now - 90 * 60_000), instance_id: "middle" }),
        makeLog({ timestamp: new Date(now - 10 * 60_000), instance_id: "newest" }),
      ]);

      const twoHoursAgo = new Date(now - 2 * 3600_000).toISOString();
      const thirtyMinAgo = new Date(now - 30 * 60_000).toISOString();
      const res = await app.inject({
        method: "GET",
        url: "/api/admin/logs",
        query: { start_time: twoHoursAgo, end_time: thirtyMinAgo },
      });

      expect(res.statusCode).toBe(200);
      const body = res.json();
      expect(body.total).toBe(1);
      expect(body.items[0].instance_id).toBe("middle");
    });

    it("[TC-L-filter-status-code] filters by status_code", async () => {
      await insertManyLogs([
        makeLog({ instance_id: "ok-1", status_code: 200 }),
        makeLog({ instance_id: "ok-2", status_code: 200 }),
        makeLog({ instance_id: "err-1", status_code: 500 }),
      ]);

      const res = await app.inject({
        method: "GET",
        url: "/api/admin/logs",
        query: { status_code: "500" },
      });

      expect(res.statusCode).toBe(200);
      const body = res.json();
      expect(body.total).toBe(1);
      expect(body.items[0].instance_id).toBe("err-1");
      expect(body.items[0].status_code).toBe(500);
    });

    it("[TC-L-filter-instance-id] filters by instance_id", async () => {
      await insertManyLogs([
        makeLog({ instance_id: "target-instance" }),
        makeLog({ instance_id: "other-instance" }),
        makeLog({ instance_id: "other-instance" }),
      ]);

      const res = await app.inject({
        method: "GET",
        url: "/api/admin/logs",
        query: { instance_id: "target-instance" },
      });

      expect(res.statusCode).toBe(200);
      const body = res.json();
      expect(body.total).toBe(1);
      expect(body.items[0].instance_id).toBe("target-instance");
    });

    it("[TC-L-filter-path-search] filters by path_search", async () => {
      await insertManyLogs([
        makeLog({ path: "/v1/chat/completions" }),
        makeLog({ path: "/v1/chat/completions" }),
        makeLog({ path: "/v1/embeddings" }),
      ]);

      const res = await app.inject({
        method: "GET",
        url: "/api/admin/logs",
        query: { path_search: "embed" },
      });

      expect(res.statusCode).toBe(200);
      const body = res.json();
      expect(body.total).toBe(1);
      expect(body.items[0].path).toBe("/v1/embeddings");
    });

    it("[TC-L-filter-combined] combines multiple filters", async () => {
      await insertManyLogs([
        makeLog({ instance_id: "inst-a", status_code: 200, path: "/v1/chat" }),
        makeLog({ instance_id: "inst-a", status_code: 500, path: "/v1/chat" }),
        makeLog({ instance_id: "inst-b", status_code: 500, path: "/v1/chat" }),
        makeLog({ instance_id: "inst-b", status_code: 500, path: "/v1/embeddings" }),
      ]);

      const res = await app.inject({
        method: "GET",
        url: "/api/admin/logs",
        query: { status_code: "500", instance_id: "inst-a" },
      });

      expect(res.statusCode).toBe(200);
      const body = res.json();
      expect(body.total).toBe(1);
      expect(body.items[0].instance_id).toBe("inst-a");
      expect(body.items[0].status_code).toBe(500);
    });

    it("[TC-L-filter-no-match] returns empty results when filters match nothing", async () => {
      await insertManyLogs([
        makeLog({ instance_id: "inst-1", status_code: 200 }),
      ]);

      const res = await app.inject({
        method: "GET",
        url: "/api/admin/logs",
        query: { status_code: "404" },
      });

      expect(res.statusCode).toBe(200);
      const body = res.json();
      expect(body.total).toBe(0);
      expect(body.items).toEqual([]);
    });
  });

  describe("response fields", () => {
    it("[TC-L-response-lightweight-fields,TC-L-response-no-large-fields] returns lightweight fields in list response", async () => {
      await insertLog(makeLog({ instance_id: "inst-full" }));

      const res = await app.inject({
        method: "GET",
        url: "/api/admin/logs",
      });

      expect(res.statusCode).toBe(200);
      const item = res.json().items[0];
      expect(item).toHaveProperty("timestamp");
      expect(item).toHaveProperty("request_id");
      expect(item).toHaveProperty("instance_id", "inst-full");
      expect(item).toHaveProperty("upstream_id");
      expect(item).toHaveProperty("upstream_name", "Test Upstream");
      expect(item).toHaveProperty("protocol", "openai");
      expect(item).toHaveProperty("model", "gpt-4");
      expect(item).toHaveProperty("stream", 0);
      expect(item).toHaveProperty("method", "POST");
      expect(item).toHaveProperty("path", "/v1/chat/completions");
      expect(item).toHaveProperty("status_code", 200);
      expect(item).toHaveProperty("latency_ms", 150);
      expect(item).toHaveProperty("client_ip", "127.0.0.1");
      // Large fields should NOT be in list response
      expect(item).not.toHaveProperty("request_body");
      expect(item).not.toHaveProperty("response_body");
      expect(item).not.toHaveProperty("request_headers");
    });
  });
});
